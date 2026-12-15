// Pure validation logic for the citizenship question bank.
// Booklet parsing rules: docs/plan.md §2.10. Checks: docs/plan.md §6.V1.
// No npm dependencies. Never throws on bad question data: problems are returned as issues.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ALLOWED_SOURCE_FILES,
  BANK_RULES,
  GLOSSARY_FILE,
  OPTION_IDS,
  PARTS,
  QUESTION_PACKAGE_IDS,
  TOPICS,
} from '../src/types.ts'

/** @typedef {'error' | 'warning'} Level */
/**
 * @typedef {{ level: Level, code: string, file?: string, id?: string, message: string }} Issue
 * @typedef {{ kind: string, file: string, lineNo: number, content: string, section: string, headingPath: string[] }} BookletUnit
 */

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))

/** The five booklet files: the four part files, then the glossary. */
const SOURCE_FILES = [PARTS[1].file, PARTS[2].file, PARTS[3].file, PARTS[4].file, GLOSSARY_FILE]
const PART_NUMBERS = [1, 2, 3, 4]
const OFFICIAL_FILE = 'off.json'
const OFFICIAL_PACKAGE = 'off'
const QUESTION_FIELDS = [
  'id', 'part', 'isValues', 'topic', 'section', 'prompt', 'options', 'correctOptionId',
  'sourceFile', 'sourceQuote', 'sourceContext', 'keyFact', 'origin', 'difficulty',
]
const REQUIRED_STRING_FIELDS = [
  'id', 'topic', 'section', 'prompt', 'correctOptionId', 'sourceFile', 'sourceQuote', 'keyFact', 'origin',
]
const REQUIRED_NUMBER_FIELDS = ['part', 'difficulty']
const BANNED_PATTERNS = [
  /\b(all|none) of (the above|these)\b/i,
  /\b[Bb]oth [A-C] and [A-C]\b/,
  /\b([Oo]ption|[Aa]nswer) [A-C]\b/,
]

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** @param {unknown} v @returns {v is Record<string, unknown>} */
function isObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Short description of a value for messages: what was found. */
function show(v) {
  if (v === undefined) return 'nothing (missing)'
  if (typeof v === 'string') return JSON.stringify(v.length > 60 ? `${v.slice(0, 57)}...` : v)
  if (Array.isArray(v)) return `an array of ${v.length}`
  if (v !== null && typeof v === 'object') return 'an object'
  return String(v)
}

/** "1 question", "2 questions". */
function plural(n, word) {
  return n === 1 ? word : `${word}s`
}

/** Lower-case, non-alphanumerics to one space, trimmed. Used for prompt comparisons. */
function normalise(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

/** First character that is outside printable ASCII and is not the allowed "ü". */
function firstBadChar(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if ((c < 0x20 || c > 0x7e) && c !== 0xfc) return { index: i, code: c }
  }
  return null
}

/** @returns {Issue} */
function issue(level, code, file, id, message) {
  return { level, code, file, id, message }
}

// ---------------------------------------------------------------------------
// Booklet parsing (§2.10)
// ---------------------------------------------------------------------------

/**
 * Splits one booklet markdown file into content units (rules in §2.10).
 * @param {string} file
 * @param {string} markdown
 * @returns {BookletUnit[]}
 */
export function parseBooklet(file, markdown) {
  /** @type {BookletUnit[]} */
  const units = []
  /** @type {(string | undefined)[]} */
  const stack = []
  let currentSection = ''

  markdown.split(/\r?\n/).forEach((raw, index) => {
    const lineNo = index + 1
    const t = raw.trimEnd()
    if (t === '') return
    if (t.startsWith('<!--')) return

    const heading = /^(#{1,4})\s+(.*)$/.exec(t)
    if (heading) {
      const level = heading[1].length
      const text = heading[2].trim()
      stack[level - 1] = text
      stack.length = level
      currentSection = text
      return
    }

    const headingPath = () => stack.filter((s) => typeof s === 'string' && s !== '')
    const push = (kind, content, section, path) => {
      units.push({ kind, file, lineNo, content, section, headingPath: path })
    }

    if (t.startsWith('|')) {
      if (/^\|[\s:|-]+\|?$/.test(t)) return
      for (const cell of t.split('|').map((c) => c.trim())) {
        if (cell !== '') push('table-cell', cell, currentSection, headingPath())
      }
      return
    }
    if (t.startsWith('- ')) {
      push('list', t.slice(2), currentSection, headingPath())
      return
    }
    if (/^\d+\.\s/.test(t)) {
      push('numbered', t.replace(/^\d+\.\s+/, ''), currentSection, headingPath())
      return
    }
    if (t.startsWith('> ')) {
      // Rule 9 exception: the Part 4 call-out belongs to the nearest "##" heading.
      if (file === GLOSSARY_FILE) {
        push('quote', t.slice(2), currentSection, headingPath())
      } else {
        const section = stack[1] ?? currentSection
        push('quote', t.slice(2), section, stack.slice(0, 2).filter((s) => typeof s === 'string' && s !== ''))
      }
      return
    }
    push('paragraph', t, currentSection, headingPath())
  })

  return units
}

/**
 * Loads the five booklet files.
 * @param {string} bookletDir absolute, or relative to the repo root
 * @returns {Map<string, BookletUnit[]>}
 */
export function loadBooklet(bookletDir) {
  const dir = path.resolve(REPO_ROOT, bookletDir)
  const map = new Map()
  for (const file of SOURCE_FILES) {
    map.set(file, parseBooklet(file, readFileSync(path.join(dir, file), 'utf8')))
  }
  return map
}

/**
 * Parses the official practice markdown into 20 entries, in the file's order.
 * @param {string} markdown
 * @returns {{ part: number, prompt: string, options: string[], correct: string }[]}
 */
export function parseOfficialPractice(markdown) {
  /** @type {{ part: number, prompt: string, options: string[], correct: string }[]} */
  const entries = []
  let part = 0
  /** @type {{ part: number, prompt: string, options: string[], correct: string } | null} */
  let current = null

  for (const raw of markdown.split(/\r?\n/)) {
    const t = raw.trimEnd()
    const partHeading = /^## Part (\d) - /.exec(t)
    if (partHeading) {
      part = Number(partHeading[1])
      current = null
      continue
    }
    if (t.startsWith('#')) {
      // Any other heading ends the current question (e.g. "## Style notes").
      current = null
      continue
    }
    if (t.startsWith('Question: ')) {
      current = { part, prompt: t.slice('Question: '.length), options: [], correct: '' }
      entries.push(current)
      continue
    }
    if (current === null) continue
    if (t.startsWith('Correct answer: ')) {
      current.correct = t.slice('Correct answer: '.length)
      current = null
      continue
    }
    if (t.startsWith('- ')) {
      current.options.push(t.slice(2))
    }
  }
  return entries
}

// ---------------------------------------------------------------------------
// Per-question checks
// ---------------------------------------------------------------------------

/**
 * Checks one question against the booklet, returning [code, message] pairs.
 * Order: not found, then section, then short or context.
 */
function checkQuoteAgainstBooklet({ quote, sourceFile, section, context, units }) {
  /** @type {[string, string][]} */
  const out = []

  const markers = []
  if (quote !== quote.trim()) markers.push('has leading or trailing whitespace')
  for (const m of ['- ', '> ', '|', '#']) {
    if (quote.startsWith(m)) markers.push(`starts with "${m}"`)
  }
  if (quote.includes('...')) markers.push('contains "..."')
  if (markers.length > 0) {
    out.push(['E_QUOTE_MARKERS', `sourceQuote ${markers.join(', ')}; quote a plain substring of one booklet line`])
  }

  const fileUnits = units.get(sourceFile) ?? []
  const found = fileUnits.filter((u) => u.content.includes(quote))
  if (found.length === 0) {
    const elsewhere = SOURCE_FILES.filter(
      (f) => f !== sourceFile && (units.get(f) ?? []).some((u) => u.content.includes(quote)),
    )
    const hint = elsewhere.length > 0 ? ` It is in ${elsewhere.join(', ')}; set sourceFile to that file.` : ''
    out.push(['E_QUOTE_NOT_FOUND', `sourceQuote is not a substring of any line in ${sourceFile}.${hint}`])
    return out
  }

  const inSection = found.filter((u) => u.section === section)
  if (inSection.length === 0) {
    const sections = [...new Set(found.map((u) => u.section))]
    out.push([
      'E_QUOTE_SECTION',
      `section is "${section}", but sourceQuote is found in ${sourceFile} under: ${sections.map((s) => `"${s}"`).join(', ')}`,
    ])
    return out
  }

  const minLen = BANK_RULES.minQuoteLength
  const short = quote.length < minLen
  const whole = inSection.filter((u) => u.content === quote)
  if (short && whole.length === 0) {
    out.push([
      'E_QUOTE_SHORT',
      `sourceQuote is ${quote.length} characters; the minimum is ${minLen}, unless the quote is a whole line under "${section}"`,
    ])
  }

  if (context === undefined) {
    if (short) {
      out.push([
        'E_CONTEXT_REQUIRED',
        `sourceQuote is shorter than ${minLen} characters, so sourceContext is required (the lead-in line from the same section)`,
      ])
    } else if (whole.some((u) => (u.kind === 'list' || u.kind === 'numbered') && /^[a-z]/.test(u.content))) {
      out.push([
        'E_CONTEXT_REQUIRED',
        'sourceQuote is a whole list item starting with a lowercase letter, so it needs sourceContext to say what it belongs to',
      ])
    }
  }
  return out
}

/**
 * Validates one question object.
 * @param {unknown} q
 * @param {{ units: Map<string, BookletUnit[]>, packageId: string, fileName: string }} ctx
 * @returns {Issue[]}
 */
export function validateQuestion(q, ctx) {
  const file = ctx.fileName
  const packageId = ctx.packageId
  if (!isObject(q)) {
    return [issue('error', 'E_FIELD', file, undefined, `expected a question object, found ${show(q)}`)]
  }

  const id = typeof q.id === 'string' ? q.id : undefined
  /** @type {Issue[]} */
  const issues = []
  const err = (code, message) => issues.push(issue('error', code, file, id, message))
  const warn = (code, message) => issues.push(issue('warning', code, file, id, message))

  // E_FIELD: required fields and their JS types.
  for (const f of REQUIRED_STRING_FIELDS) {
    if (typeof q[f] !== 'string') err('E_FIELD', `${f} must be a string, found ${show(q[f])}`)
  }
  for (const f of REQUIRED_NUMBER_FIELDS) {
    if (typeof q[f] !== 'number') err('E_FIELD', `${f} must be a number, found ${show(q[f])}`)
  }
  if (typeof q.isValues !== 'boolean') err('E_FIELD', `isValues must be a boolean, found ${show(q.isValues)}`)
  if (!Array.isArray(q.options)) err('E_FIELD', `options must be an array of 3 options, found ${show(q.options)}`)
  if (q.sourceContext !== undefined && typeof q.sourceContext !== 'string') {
    err('E_FIELD', `sourceContext, when present, must be a string, found ${show(q.sourceContext)}`)
  }

  for (const k of Object.keys(q)) {
    if (!QUESTION_FIELDS.includes(k)) {
      warn('W_UNKNOWN_FIELD', `field "${k}" is not in the Question interface; remove it`)
    }
  }

  // E_ID_FORMAT and E_ORIGIN.
  const isOfficialPackage = packageId === OFFICIAL_PACKAGE
  if (typeof q.id === 'string') {
    if (isOfficialPackage) {
      if (!/^off-\d{2}$/.test(q.id)) err('E_ID_FORMAT', `expected id like off-01, found ${show(q.id)}`)
    } else if (!/^p[1-4][ab]-\d{3}$/.test(q.id)) {
      err('E_ID_FORMAT', `expected id like ${packageId}-001 (p[1-4][ab]-ddd), found ${show(q.id)}`)
    } else if (q.id.split('-')[0] !== packageId) {
      err('E_ID_FORMAT', `id prefix must be ${packageId}, found ${show(q.id)}`)
    }
  }
  if (typeof q.origin === 'string' && q.origin !== 'generated' && q.origin !== 'official-practice') {
    err('E_ORIGIN', `origin must be "generated" or "official-practice", found ${show(q.origin)}`)
  } else if (typeof q.id === 'string' && typeof q.origin === 'string') {
    if (q.id.startsWith('off-') && q.origin !== 'official-practice') {
      err('E_ORIGIN', `id ${q.id} is an official id, so origin must be "official-practice", found ${show(q.origin)}`)
    }
    if (q.id.startsWith('p') && q.origin !== 'generated') {
      err('E_ORIGIN', `id ${q.id} is a generated id, so origin must be "generated", found ${show(q.origin)}`)
    }
  }

  // E_PART and E_IS_VALUES.
  if (typeof q.part === 'number') {
    if (!PART_NUMBERS.includes(q.part)) {
      err('E_PART', `part must be 1, 2, 3 or 4, found ${show(q.part)}`)
    } else if (!isOfficialPackage && typeof q.id === 'string' && Number(q.id[1]) !== q.part) {
      err('E_PART', `part must match the id (id ${q.id} is part ${q.id[1]}), found part ${q.part}`)
    }
  }
  if (typeof q.isValues === 'boolean' && typeof q.part === 'number' && q.isValues !== (q.part === 4)) {
    err('E_IS_VALUES', `isValues must be ${q.part === 4} for part ${q.part}, found ${q.isValues}`)
  }

  // E_TOPIC.
  if (typeof q.topic === 'string') {
    if (!Object.hasOwn(TOPICS, q.topic)) {
      err('E_TOPIC', `topic ${show(q.topic)} is not in the TOPICS list in src/types.ts`)
    } else {
      const info = TOPICS[/** @type {keyof typeof TOPICS} */ (q.topic)]
      if (typeof q.part === 'number' && info.part !== q.part) {
        err('E_TOPIC', `topic ${q.topic} belongs to part ${info.part}, but the question is part ${q.part}`)
      }
      if (!isOfficialPackage && info.pkg !== packageId) {
        err('E_TOPIC', `topic ${q.topic} belongs to package ${info.pkg}, but this file is ${packageId}`)
      }
    }
  }

  // E_OPTIONS, E_OPTION_TEXT_DUP.
  const options = Array.isArray(q.options) ? q.options : undefined
  /** @type {string[]} */
  const optionTexts = []
  /** @type {string[]} */
  const optionExplanations = []
  /** @type {string[]} */
  const optionIds = []
  if (options) {
    if (options.length !== 3) err('E_OPTIONS', `expected exactly 3 options, found ${options.length}`)
    const ids = options.map((o) => (isObject(o) ? o.id : undefined))
    const idsExact = options.length === 3 && ids.every((x) => OPTION_IDS.includes(x)) && new Set(ids).size === 3
    if (!idsExact) err('E_OPTIONS', `option ids must be exactly a, b and c, found ${JSON.stringify(ids)}`)
    options.forEach((o, i) => {
      if (!isObject(o)) {
        err('E_OPTIONS', `option ${i + 1} must be an object with id, text and explanation, found ${show(o)}`)
        return
      }
      if (typeof o.text !== 'string') err('E_OPTIONS', `option ${i + 1} text must be a string, found ${show(o.text)}`)
      if (typeof o.explanation !== 'string') {
        err('E_OPTIONS', `option ${i + 1} explanation must be a string, found ${show(o.explanation)}`)
      }
      if (typeof o.id === 'string') optionIds.push(o.id)
      if (typeof o.text === 'string') optionTexts.push(o.text)
      if (typeof o.explanation === 'string') optionExplanations.push(o.explanation)
    })

    const seen = new Map()
    for (const t of optionTexts) {
      const key = t.trim().toLowerCase()
      if (seen.has(key)) err('E_OPTION_TEXT_DUP', `option texts must be distinct; "${t}" appears more than once`)
      seen.set(key, true)
    }
  }

  // E_CORRECT_ID.
  if (typeof q.correctOptionId === 'string' && !OPTION_IDS.includes(/** @type {never} */ (q.correctOptionId))) {
    err('E_CORRECT_ID', `correctOptionId must be a, b or c, found ${show(q.correctOptionId)}`)
  }

  // E_KEY_EXPLANATION_MISMATCH: by convention only the correct option's explanation starts with "Correct".
  if (options && typeof q.correctOptionId === 'string') {
    const startsCorrect = (text) => /^\s*Correct\b/.test(text)
    const keyNotCorrect = []
    const wrongSaysCorrect = []
    for (const o of options) {
      if (!isObject(o) || typeof o.id !== 'string' || typeof o.explanation !== 'string') continue
      if (o.id === q.correctOptionId) {
        if (!startsCorrect(o.explanation)) keyNotCorrect.push(o.id)
      } else if (startsCorrect(o.explanation)) {
        wrongSaysCorrect.push(o.id)
      }
    }
    const parts = []
    if (keyNotCorrect.length > 0) {
      parts.push(`the correct option "${keyNotCorrect.join('", "')}" has an explanation that does not start with "Correct."`)
    }
    if (wrongSaysCorrect.length > 0) {
      const many = wrongSaysCorrect.length > 1
      parts.push(`wrong option${many ? 's' : ''} "${wrongSaysCorrect.join('", "')}" ${many ? 'have explanations that start' : 'has an explanation that starts'} with "Correct."`)
    }
    if (parts.length > 0) {
      err('E_KEY_EXPLANATION_MISMATCH', `key and explanations disagree: ${parts.join('; ')}; correctOptionId is ${q.correctOptionId}`)
    }
  }

  // E_BANNED_PHRASE: prompt and option texts.
  const bannedCandidates = [['prompt', q.prompt]]
  options?.forEach((o, i) => bannedCandidates.push([`option ${i + 1} text`, isObject(o) ? o.text : undefined]))
  for (const [label, value] of bannedCandidates) {
    if (typeof value !== 'string') continue
    for (const re of BANNED_PATTERNS) {
      const m = re.exec(value)
      if (m) {
        err('E_BANNED_PHRASE', `${label} contains "${m[0]}"; do not use "all/none of the above/these", "both A and B" or "option/answer A"`)
      }
    }
  }

  // W_NEGATIVE_STEM.
  if (typeof q.prompt === 'string' && /\b(not|except|never)\b/i.test(q.prompt)) {
    warn('W_NEGATIVE_STEM', 'prompt has a negative (not, except or never); this is allowed but discouraged')
  }

  // E_NON_ASCII: every string field, including options.
  /** @type {[string, unknown][]} */
  const stringFields = [
    ['id', q.id], ['topic', q.topic], ['section', q.section], ['prompt', q.prompt],
    ['correctOptionId', q.correctOptionId], ['sourceFile', q.sourceFile], ['sourceQuote', q.sourceQuote],
    ['sourceContext', q.sourceContext], ['keyFact', q.keyFact], ['origin', q.origin],
  ]
  options?.forEach((o, i) => {
    if (!isObject(o)) return
    stringFields.push([`option ${i + 1} id`, o.id], [`option ${i + 1} text`, o.text], [`option ${i + 1} explanation`, o.explanation])
  })
  for (const [label, value] of stringFields) {
    if (typeof value !== 'string') continue
    const bad = firstBadChar(value)
    if (bad) {
      const hex = bad.code.toString(16).toUpperCase().padStart(4, '0')
      err('E_NON_ASCII', `${label} contains U+${hex} at character ${bad.index + 1}; use printable ASCII only (replace curly quotes, dashes, ellipses and non-breaking spaces). "ü" is the only exception`)
    }
  }

  // E_LENGTH.
  const lengthRule = (label, value, min, max) => {
    if (typeof value === 'string' && (value.length < min || value.length > max)) {
      err('E_LENGTH', `${label} is ${value.length} characters; expected ${min} to ${max}`)
    }
  }
  lengthRule('prompt', q.prompt, BANK_RULES.minPromptLength, BANK_RULES.maxPromptLength)
  for (const t of optionTexts) {
    if (t.length < 1 || t.length > BANK_RULES.maxOptionLength) {
      err('E_LENGTH', `option text "${t}" is ${t.length} characters; expected 1 to ${BANK_RULES.maxOptionLength}`)
    }
  }
  for (const e of optionExplanations) {
    lengthRule('option explanation', e, BANK_RULES.minExplanationLength, BANK_RULES.maxExplanationLength)
  }
  lengthRule('keyFact', q.keyFact, BANK_RULES.minKeyFactLength, BANK_RULES.maxKeyFactLength)

  // E_DIFFICULTY.
  if (typeof q.difficulty === 'number' && ![1, 2, 3].includes(q.difficulty)) {
    err('E_DIFFICULTY', `difficulty must be 1, 2 or 3, found ${q.difficulty}`)
  }

  // E_SOURCE_FILE and E_SOURCE_FILE_PART.
  const sourceFile = typeof q.sourceFile === 'string' && SOURCE_FILES.includes(q.sourceFile) ? q.sourceFile : undefined
  if (typeof q.sourceFile === 'string' && sourceFile === undefined) {
    err('E_SOURCE_FILE', `sourceFile must be one of ${SOURCE_FILES.join(', ')}, found ${show(q.sourceFile)}`)
  }
  if (!isOfficialPackage && sourceFile !== undefined && typeof q.part === 'number' && Object.hasOwn(ALLOWED_SOURCE_FILES, q.part)) {
    const allowed = ALLOWED_SOURCE_FILES[/** @type {1 | 2 | 3 | 4} */ (q.part)]
    if (!allowed.includes(sourceFile)) {
      err('E_SOURCE_FILE_PART', `part ${q.part} questions may quote only ${allowed.join(', ')}, found ${sourceFile}`)
    }
  }

  // Quote and context checks against the booklet.
  const section = typeof q.section === 'string' ? q.section : undefined
  const context = typeof q.sourceContext === 'string' ? q.sourceContext : undefined
  if (sourceFile !== undefined && typeof q.sourceQuote === 'string' && section !== undefined) {
    for (const [code, message] of checkQuoteAgainstBooklet({
      quote: q.sourceQuote, sourceFile, section, context, units: ctx.units,
    })) {
      err(code, message)
    }
  }
  if (sourceFile !== undefined && section !== undefined && context !== undefined) {
    // An empty or blank context would match every line, so it is rejected explicitly.
    const found = context.trim() !== '' &&
      (ctx.units.get(sourceFile) ?? []).some((u) => u.section === section && u.content.includes(context))
    if (!found) {
      err('E_CONTEXT_NOT_FOUND', `sourceContext is not a substring of any line in ${sourceFile} under "${section}"`)
    }
  }

  return issues
}

// ---------------------------------------------------------------------------
// Per-file checks
// ---------------------------------------------------------------------------

/**
 * Validates one question file, including every question in it.
 * @param {unknown} json parsed file contents
 * @param {string} fileName file path or base name; only the base name is used
 * @param {{ units: Map<string, BookletUnit[]>, official: ReturnType<typeof parseOfficialPractice> }} ctx
 * @returns {Issue[]}
 */
export function validateFile(json, fileName, ctx) {
  if (!Array.isArray(ctx.official)) {
    throw new TypeError('validateFile: ctx.official must be the result of parseOfficialPractice()')
  }
  const base = path.basename(fileName)
  const stem = base.replace(/\.json$/, '')

  if (
    !isObject(json) ||
    json.schemaVersion !== 1 ||
    !QUESTION_PACKAGE_IDS.includes(/** @type {never} */ (json.packageId)) ||
    !Array.isArray(json.questions)
  ) {
    const o = isObject(json) ? json : {}
    return [issue('error', 'E_FILE_SHAPE', base, undefined,
      `expected { schemaVersion: 1, packageId: one of ${QUESTION_PACKAGE_IDS.join(', ')}, questions: [] }; ` +
      `found schemaVersion ${show(o.schemaVersion)}, packageId ${show(o.packageId)}, questions ${show(o.questions)}`)]
  }

  const packageId = json.packageId
  const questions = json.questions
  const objs = questions.filter(isObject)
  /** @type {Issue[]} */
  const issues = []
  const err = (code, id, message) => issues.push(issue('error', code, base, id, message))
  const warn = (code, id, message) => issues.push(issue('warning', code, base, id, message))

  if (packageId !== stem) {
    err('E_PACKAGE_ID', undefined, `packageId is "${packageId}", but the file name gives "${stem}"; they must match`)
  }

  for (const q of questions) {
    issues.push(...validateQuestion(q, { units: ctx.units, packageId, fileName: base }))
  }

  // E_ID_DUPLICATE and E_PROMPT_DUPLICATE.
  const firstById = new Map()
  const firstByPrompt = new Map()
  objs.forEach((q, i) => {
    if (typeof q.id === 'string') {
      if (firstById.has(q.id)) {
        err('E_ID_DUPLICATE', q.id, `id ${q.id} is used more than once (questions ${firstById.get(q.id)} and ${i + 1})`)
      } else {
        firstById.set(q.id, i + 1)
      }
    }
    if (typeof q.prompt === 'string') {
      const key = normalise(q.prompt)
      if (firstByPrompt.has(key)) {
        err('E_PROMPT_DUPLICATE', typeof q.id === 'string' ? q.id : undefined,
          `prompt duplicates question ${firstByPrompt.get(key)} (after lower-casing and ignoring punctuation)`)
      } else {
        firstByPrompt.set(key, i + 1)
      }
    }
  })

  // E_TOPIC_COUNT and W_TOPIC_THIN (generated packages only).
  if (packageId !== OFFICIAL_PACKAGE) {
    const counts = new Map()
    for (const q of objs) {
      if (typeof q.topic === 'string') counts.set(q.topic, (counts.get(q.topic) ?? 0) + 1)
    }
    for (const [topic, info] of Object.entries(TOPICS)) {
      if (info.pkg !== packageId) continue
      const n = counts.get(topic) ?? 0
      if (n < BANK_RULES.minPerTopic) {
        err('E_TOPIC_COUNT', undefined,
          `topic ${topic} has ${n} ${plural(n, 'question')} in ${base}; expected at least ${BANK_RULES.minPerTopic}`)
      } else if (n < BANK_RULES.targetPerTopic) {
        warn('W_TOPIC_THIN', undefined,
          `topic ${topic} has ${n} ${plural(n, 'question')} in ${base}; the target is ${BANK_RULES.targetPerTopic}`)
      }
    }
  }

  // W_QUOTE_REUSE.
  const quoteCounts = new Map()
  for (const q of objs) {
    if (typeof q.sourceQuote === 'string') quoteCounts.set(q.sourceQuote, (quoteCounts.get(q.sourceQuote) ?? 0) + 1)
  }
  for (const [quote, n] of quoteCounts) {
    if (n > BANK_RULES.maxQuestionsPerQuote) {
      const shown = quote.length > 50 ? `${quote.slice(0, 47)}...` : quote
      warn('W_QUOTE_REUSE', undefined,
        `sourceQuote "${shown}" is used by ${n} questions; the maximum is ${BANK_RULES.maxQuestionsPerQuote}`)
    }
  }

  // W_OPTION_LENGTH (per question) and W_CORRECT_LONGEST (per file).
  let correctLongest = 0
  for (const q of objs) {
    const opts = Array.isArray(q.options) && q.options.length === 3 && q.options.every((o) => isObject(o) && typeof o.text === 'string')
      ? q.options
      : undefined
    if (!opts) continue
    const lengths = opts.map((o) => o.text.length)
    const max = Math.max(...lengths)
    const min = Math.min(...lengths)
    if (max > 2.5 * min && max - min > 25) {
      warn('W_OPTION_LENGTH', typeof q.id === 'string' ? q.id : undefined,
        `option lengths range from ${min} to ${max} characters; keep the options closer in length`)
    }
    const correct = opts.find((o) => o.id === q.correctOptionId)
    if (correct && opts.every((o) => o === correct || correct.text.length > o.text.length)) correctLongest++
  }
  if (questions.length > 0 && correctLongest * 2 > questions.length) {
    warn('W_CORRECT_LONGEST', undefined,
      `the correct option is the strictly longest in ${correctLongest} of ${questions.length} questions; keep it at 50% or fewer`)
  }

  // E_OFFICIAL_PROMPT_REUSE: generated questions must not copy official prompts.
  if (packageId !== OFFICIAL_PACKAGE) {
    const officialPrompts = new Set(ctx.official.map((o) => normalise(o.prompt)))
    for (const q of objs) {
      if (typeof q.prompt === 'string' && officialPrompts.has(normalise(q.prompt))) {
        err('E_OFFICIAL_PROMPT_REUSE', typeof q.id === 'string' ? q.id : undefined,
          'prompt is the same as an official practice question; write a new question')
      }
    }
  }

  // E_OFFICIAL_MISMATCH: off.json must equal the official practice markdown.
  if (base === OFFICIAL_FILE) {
    if (questions.length !== ctx.official.length) {
      err('E_OFFICIAL_MISMATCH', undefined,
        `expected ${ctx.official.length} official questions, found ${questions.length}`)
    }
    ctx.official.forEach((exp, i) => {
      const expectedId = `off-${String(i + 1).padStart(2, '0')}`
      const q = questions[i]
      if (!isObject(q)) {
        err('E_OFFICIAL_MISMATCH', expectedId, `expected question ${i + 1} to be an object, found ${show(q)}`)
        return
      }
      const id = typeof q.id === 'string' ? q.id : undefined
      if (q.id !== expectedId) {
        err('E_OFFICIAL_MISMATCH', id, `expected id ${expectedId} at position ${i + 1}, found ${show(q.id)}`)
      }
      if (q.prompt !== exp.prompt) {
        err('E_OFFICIAL_MISMATCH', id, `expected prompt ${JSON.stringify(exp.prompt)}, found ${show(q.prompt)}`)
      }
      const opts = Array.isArray(q.options) ? q.options : []
      const texts = OPTION_IDS.map((oid) => {
        const o = opts.find((x) => isObject(x) && x.id === oid)
        return isObject(o) ? o.text : undefined
      })
      if (JSON.stringify(texts) !== JSON.stringify(exp.options)) {
        err('E_OFFICIAL_MISMATCH', id,
          `option texts in a, b, c order must be ${JSON.stringify(exp.options)}, found ${JSON.stringify(texts)}`)
      }
      const correct = opts.find((x) => isObject(x) && x.id === q.correctOptionId)
      const correctText = isObject(correct) ? correct.text : undefined
      if (correctText !== exp.correct) {
        err('E_OFFICIAL_MISMATCH', id, `correct option text must be ${JSON.stringify(exp.correct)}, found ${show(correctText)}`)
      }
      if (q.part !== exp.part) {
        err('E_OFFICIAL_MISMATCH', id, `part must be ${exp.part} (## Part ${exp.part} heading), found ${show(q.part)}`)
      }
    })
  }

  return issues
}

// ---------------------------------------------------------------------------
// Bank-level checks
// ---------------------------------------------------------------------------

/**
 * Checks the whole bank across files.
 * @param {{ fileName: string, json: unknown }[]} files
 * @param {unknown} [_ctx] accepted for symmetry with validateFile; bank checks need only the files
 * @returns {Issue[]}
 */
export function validateBank(files, _ctx) {
  if (files.length === 0) {
    return [issue('error', 'E_NO_FILES', undefined, undefined, 'no question files found in src/data/questions/ (or the --file paths given)')]
  }

  /** @type {Issue[]} */
  const issues = []
  /** @type {{ file: string, q: Record<string, unknown> }[]} */
  const all = []
  for (const { fileName, json } of files) {
    const base = path.basename(fileName)
    if (!isObject(json) || !Array.isArray(json.questions)) continue
    for (const q of json.questions) {
      if (isObject(q)) all.push({ file: base, q })
    }
  }

  // E_ID_DUPLICATE and E_PROMPT_DUPLICATE across files (same-file repeats are validateFile's job).
  const firstById = new Map()
  const firstByPrompt = new Map()
  for (const { file, q } of all) {
    if (typeof q.id === 'string') {
      const prev = firstById.get(q.id)
      if (prev && prev.file !== file) {
        issues.push(issue('error', 'E_ID_DUPLICATE', file, q.id, `id ${q.id} is also used in ${prev.file}`))
      } else if (!prev) {
        firstById.set(q.id, { file })
      }
    }
    if (typeof q.prompt === 'string') {
      const key = normalise(q.prompt)
      const prev = firstByPrompt.get(key)
      if (prev && prev.file !== file) {
        issues.push(issue('error', 'E_PROMPT_DUPLICATE', file, typeof q.id === 'string' ? q.id : undefined,
          `prompt duplicates a question in ${prev.file} (after lower-casing and ignoring punctuation)`))
      } else if (!prev) {
        firstByPrompt.set(key, { file })
      }
    }
  }

  // E_PART_COUNT.
  for (const part of PART_NUMBERS) {
    const n = all.filter(({ q }) => q.part === part).length
    if (n < BANK_RULES.minPerPart) {
      issues.push(issue('error', 'E_PART_COUNT', undefined, undefined,
        `part ${part} has ${n} questions (generated plus official); expected at least ${BANK_RULES.minPerPart}`))
    }
  }

  // E_TOPIC_COUNT across the bank.
  for (const topic of Object.keys(TOPICS)) {
    const n = all.filter(({ q }) => q.topic === topic).length
    if (n < BANK_RULES.minPerTopic) {
      issues.push(issue('error', 'E_TOPIC_COUNT', undefined, undefined,
        `topic ${topic} has ${n} questions across the bank; expected at least ${BANK_RULES.minPerTopic}`))
    }
  }

  // E_OFFICIAL_SET.
  const offEntry = files.find(({ fileName }) => path.basename(fileName) === OFFICIAL_FILE)
  if (!offEntry) {
    issues.push(issue('error', 'E_OFFICIAL_SET', undefined, undefined,
      `${OFFICIAL_FILE} is missing; expected ${BANK_RULES.officialCount} official questions`))
  } else {
    const offQs = isObject(offEntry.json) && Array.isArray(offEntry.json.questions)
      ? offEntry.json.questions.filter(isObject)
      : []
    const perPart = BANK_RULES.officialCount / PART_NUMBERS.length
    const countsOk = offQs.length === BANK_RULES.officialCount &&
      PART_NUMBERS.every((p) => offQs.filter((q) => q.part === p).length === perPart)
    if (!countsOk) {
      const byPart = PART_NUMBERS.map((p) => offQs.filter((q) => q.part === p).length).join(', ')
      issues.push(issue('error', 'E_OFFICIAL_SET', OFFICIAL_FILE, undefined,
        `expected ${BANK_RULES.officialCount} official questions, ${perPart} per part; found ${offQs.length} (per part 1-4: ${byPart})`))
    }
  }

  // W_NEAR_DUPLICATE: same correct answer text and a similar prompt.
  const scored = []
  for (const { file, q } of all) {
    if (typeof q.prompt !== 'string' || !Array.isArray(q.options) || typeof q.correctOptionId !== 'string') continue
    const correct = q.options.find((o) => isObject(o) && o.id === q.correctOptionId)
    if (!isObject(correct) || typeof correct.text !== 'string') continue
    scored.push({
      file,
      id: typeof q.id === 'string' ? q.id : '?',
      answer: normalise(correct.text),
      tokens: new Set(normalise(q.prompt).split(' ').filter(Boolean)),
    })
  }
  for (let i = 0; i < scored.length; i++) {
    for (let j = i + 1; j < scored.length; j++) {
      const a = scored[i]
      const b = scored[j]
      if (a.answer !== b.answer) continue
      const union = new Set([...a.tokens, ...b.tokens]).size
      const shared = [...a.tokens].filter((t) => b.tokens.has(t)).length
      const jaccard = union === 0 ? 0 : shared / union
      if (jaccard >= 0.8) {
        issues.push(issue('warning', 'W_NEAR_DUPLICATE', undefined, undefined,
          `${a.id} (${a.file}) and ${b.id} (${b.file}) have the same correct answer and similar prompts (Jaccard ${jaccard.toFixed(2)})`))
      }
    }
  }

  return issues
}

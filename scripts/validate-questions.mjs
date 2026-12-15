#!/usr/bin/env node
// Question-bank validator CLI. Rules: docs/plan.md §2.13 and §6.V1.
//
//   node scripts/validate-questions.mjs                 full-bank mode: src/data/questions/*.json plus bank-level checks
//   node scripts/validate-questions.mjs --file <path>   per-file mode (repeatable): per-question and per-file checks only
//
// Exit code 1 if there is any error. Warnings alone give exit code 0.

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BOOKLET_DIR, BANK_RULES, TOPICS } from '../src/types.ts'
import { loadBooklet, parseOfficialPractice, validateBank, validateFile } from './validate-core.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const QUESTIONS_DIR = path.join(ROOT, 'src', 'data', 'questions')
const BOOKLET_ABS = path.join(ROOT, BOOKLET_DIR)
const OFFICIAL_MD = path.join(BOOKLET_ABS, 'official-practice-questions.md')
const USAGE = `Usage:
  node scripts/validate-questions.mjs                 full-bank mode
  node scripts/validate-questions.mjs --file <path>   per-file mode (repeatable)`

/** @returns {{ files: string[] | null, help: boolean, badArg: string | null }} */
function parseArgs(argv) {
  /** @type {string[]} */
  const files = []
  let help = false
  let badArg = null
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      help = true
    } else if (arg === '--file') {
      const value = argv[++i]
      if (value === undefined) badArg = '--file needs a path'
      else files.push(path.resolve(process.cwd(), value))
    } else if (arg.startsWith('--file=')) {
      files.push(path.resolve(process.cwd(), arg.slice('--file='.length)))
    } else {
      badArg = `unknown argument: ${arg}`
    }
  }
  return { files: files.length > 0 ? files : null, help, badArg }
}

/** Full-bank mode: every .json file in src/data/questions (none is fine; the bank check reports it). */
function bankFiles() {
  if (!existsSync(QUESTIONS_DIR)) return []
  return readdirSync(QUESTIONS_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => path.join(QUESTIONS_DIR, f))
}

/**
 * Reads and parses each file. A file that is not JSON is reported as E_FILE_SHAPE
 * and is left out of the per-file checks.
 * @param {string[]} paths
 */
function readEntries(paths) {
  /** @type {{ fileName: string, json: unknown }[]} */
  const entries = []
  /** @type {import('./validate-core.mjs').Issue[]} */
  const parseIssues = []
  for (const p of paths) {
    let json
    try {
      json = JSON.parse(readFileSync(p, 'utf8'))
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      parseIssues.push({
        level: 'error',
        code: 'E_FILE_SHAPE',
        file: path.basename(p),
        message: `could not read as JSON: ${message}`,
      })
      entries.push({ fileName: p, json: undefined })
      continue
    }
    entries.push({ fileName: p, json })
  }
  return { entries, parseIssues }
}

/** Questions from entries whose file shape is usable. */
function usableQuestions(entries) {
  /** @type {{ file: string, q: Record<string, unknown> }[]} */
  const out = []
  for (const { fileName, json } of entries) {
    if (typeof json !== 'object' || json === null || !Array.isArray(json.questions)) continue
    for (const q of json.questions) {
      if (typeof q === 'object' && q !== null) out.push({ file: path.basename(fileName), q })
    }
  }
  return out
}

/** Pads each cell to its column width and joins with two spaces. */
function table(headers, rows) {
  const all = [headers, ...rows].map((r) => r.map(String))
  const widths = headers.map((_, c) => Math.max(...all.map((r) => r[c].length)))
  const line = (r) => r.map((cell, c) => cell.padEnd(widths[c])).join('  ').trimEnd()
  return [line(all[0]), widths.map((w) => '-'.repeat(w)).join('  '), ...all.slice(1).map(line)].join('\n')
}

/** @param {import('./validate-core.mjs').Issue} issue */
function formatIssue(issue) {
  const level = issue.level === 'error' ? 'ERROR' : 'WARN'
  const where = issue.file ?? '(bank)'
  const id = issue.id ? ` [${issue.id}]` : ''
  return `${level} ${where}${id} ${issue.code}: ${issue.message}`
}

/**
 * @param {{ fileName: string, json: unknown }[]} entries
 * @param {boolean} fullBank
 */
function summarise(entries, fullBank, issues) {
  const questions = usableQuestions(entries)
  const lines = []

  lines.push('Questions per part:')
  const partRows = [1, 2, 3, 4].map((part) => {
    const inPart = questions.filter(({ q }) => q.part === part)
    const generated = inPart.filter(({ q }) => q.origin === 'generated').length
    const official = inPart.filter(({ q }) => q.origin === 'official-practice').length
    const total = inPart.length
    const status = total < BANK_RULES.minPerPart ? `below minimum ${BANK_RULES.minPerPart}` : 'ok'
    return [`Part ${part}`, generated, official, total, status]
  })
  lines.push(table(['Part', 'Generated', 'Official', 'Total', 'Status'], partRows))
  lines.push('')

  const packageIds = new Set(entries.map(({ fileName }) => path.basename(fileName, '.json')))
  const topicRows = Object.entries(TOPICS)
    .filter(([, info]) => fullBank || packageIds.has(info.pkg))
    .map(([topic, info]) => {
      const n = questions.filter(({ q }) => q.topic === topic).length
      let status = 'ok'
      if (n < BANK_RULES.minPerTopic) status = `below minimum ${BANK_RULES.minPerTopic}`
      else if (n < BANK_RULES.targetPerTopic) status = `below target ${BANK_RULES.targetPerTopic}`
      return [topic, `Part ${info.part}`, n, status]
    })
  if (topicRows.length > 0) {
    lines.push('Questions per topic:')
    lines.push(table(['Topic', 'Part', 'Count', 'Status'], topicRows))
    lines.push('')
  }

  const fileRows = entries.map(({ fileName, json }) => {
    const base = path.basename(fileName)
    const mine = issues.filter((i) => i.file === base)
    const n = typeof json === 'object' && json !== null && Array.isArray(json.questions) ? json.questions.length : 0
    return [base, n, mine.filter((i) => i.level === 'error').length, mine.filter((i) => i.level === 'warning').length]
  })
  if (fileRows.length > 0) {
    lines.push('Files:')
    lines.push(table(['File', 'Questions', 'Errors', 'Warnings'], fileRows))
    lines.push('')
  }
  return lines.join('\n')
}

function main() {
  const { files, help, badArg } = parseArgs(process.argv.slice(2))
  if (help) {
    console.log(USAGE)
    return 0
  }
  if (badArg) {
    console.error(`${badArg}\n${USAGE}`)
    return 2
  }

  const fullBank = files === null
  const paths = fullBank ? bankFiles() : files
  const units = loadBooklet(BOOKLET_ABS)
  const official = parseOfficialPractice(readFileSync(OFFICIAL_MD, 'utf8'))
  const { entries, parseIssues } = readEntries(paths)

  /** @type {import('./validate-core.mjs').Issue[]} */
  const issues = [...parseIssues]
  for (const { fileName, json } of entries) {
    if (json === undefined && parseIssues.some((i) => i.file === path.basename(fileName))) continue
    issues.push(...validateFile(json, fileName, { units, official }))
  }
  if (fullBank) issues.push(...validateBank(entries, { units, official }))

  const errors = issues.filter((i) => i.level === 'error').length
  const warnings = issues.length - errors

  const out = []
  out.push(fullBank
    ? `Checking the bank: ${entries.length} question file(s) in src/data/questions/`
    : `Checking ${entries.length} question file(s)`)
  out.push('')
  for (const i of issues) out.push(formatIssue(i))
  if (issues.length > 0) out.push('')
  out.push(summarise(entries, fullBank, issues))
  out.push(`Errors: ${errors}  Warnings: ${warnings}`)
  console.log(out.join('\n'))
  return errors > 0 ? 1 : 0
}

process.exitCode = main()

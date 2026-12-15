// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  loadBooklet,
  parseBooklet,
  parseOfficialPractice,
  validateBank,
  validateFile,
  validateQuestion,
} from './validate-core.mjs'

const units = loadBooklet('docs/research/booklet')
const officialMd = readFileSync(
  fileURLToPath(new URL('../docs/research/booklet/official-practice-questions.md', import.meta.url)),
  'utf8',
)
const official = parseOfficialPractice(officialMd)
const ctx = { units, packageId: 'p3b', fileName: 'p3b.json' }
const fileCtx = { units, official }

/** The worked example from docs/plan.md §7.6. */
const VALID = {
  id: 'p3b-001',
  part: 3,
  isValues: false,
  topic: 'p3-parliament-houses',
  section: 'The Senate',
  prompt: 'How many senators does each state elect?',
  options: [
    { id: 'a', text: '12.', explanation: 'Correct. The booklet says each state elects 12 senators, so all states are equally represented in the Senate.' },
    { id: 'b', text: '2.', explanation: 'Two senators each are elected by the Australian Capital Territory and the Northern Territory, not by each state.' },
    { id: 'c', text: '76.', explanation: '76 is the total number of senators in the Senate, not the number each state elects.' },
  ],
  correctOptionId: 'a',
  sourceFile: 'part3-government-and-the-law.md',
  sourceQuote: 'Each state elects 12 senators, and the Australian Capital Territory and Northern Territory elect two senators each.',
  keyFact: 'Each state elects 12 senators; the ACT and the NT elect 2 each (76 senators in total).',
  origin: 'generated',
  difficulty: 1,
}

/** A copy of VALID with some fields replaced; a value of `undefined` deletes the field. */
function withQ(patch) {
  const q = structuredClone(VALID)
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete q[k]
    else q[k] = v
  }
  return q
}

const codes = (issues) => issues.map((i) => i.code)
const errorCodes = (issues) => issues.filter((i) => i.level === 'error').map((i) => i.code)

function expectCode(issues, code) {
  expect(codes(issues)).toContain(code)
}

function fileOf(questions, packageId = 'p3b') {
  return { schemaVersion: 1, packageId, questions }
}

describe('parseBooklet', () => {
  it('puts the Part 4 bushfire call-out under "Our community", not the nearest ### heading', () => {
    const unit = units.get('part4-australian-values.md').find((u) => u.kind === 'quote')
    expect(unit.section).toBe('Our community')
    expect(unit.headingPath).toEqual(['Part 4: Australian values', 'Our community'])
  })

  it('gives list items the section of their ## heading and skips separator rows', () => {
    const unit = units.get('part3-government-and-the-law.md').find((u) => u.content === 'hospitals and health services')
    expect(unit.kind).toBe('list')
    expect(unit.section).toBe('What do the three levels of government do?')
    const cells = units.get('part1-australia-and-its-people.md').filter((u) => u.kind === 'table-cell')
    expect(cells.some((u) => u.content === 'Sydney')).toBe(true)
    expect(cells.some((u) => u.content.startsWith('---'))).toBe(false)
  })

  it('removes markers and skips comments and blank lines', () => {
    const units2 = parseBooklet('part1-australia-and-its-people.md', '# Title\n\n<!-- hidden -->\n## Sec\n- one\n2. two\n> three\nfour\n')
    expect(units2.map((u) => [u.kind, u.content, u.section])).toEqual([
      ['list', 'one', 'Sec'],
      ['numbered', 'two', 'Sec'],
      ['quote', 'three', 'Sec'],
      ['paragraph', 'four', 'Sec'],
    ])
  })
})

describe('parseOfficialPractice', () => {
  it('returns 20 entries, 5 per part', () => {
    expect(official).toHaveLength(20)
    for (const part of [1, 2, 3, 4]) {
      expect(official.filter((e) => e.part === part)).toHaveLength(5)
    }
  })

  it("reads Q16's correct answer and does not let the trailing style notes leak into Q20", () => {
    expect(official[15].prompt).toBe('Freedom of speech')
    expect(official[15].correct).toBe("underpins Australia's democratic system.")
    expect(official[19].options).toHaveLength(3)
    expect(official[19].options[2]).toBe('we have to do it by law.')
  })
})

describe('validateQuestion', () => {
  it('gives no issues for the §7.6 worked example', () => {
    expect(validateQuestion(VALID, ctx)).toEqual([])
  })

  it('does not throw on malformed input and reports E_FIELD', () => {
    expectCode(validateQuestion(null, ctx), 'E_FIELD')
    expectCode(validateQuestion({}, ctx), 'E_FIELD')
    expectCode(validateQuestion(withQ({ options: 'x' }), ctx), 'E_FIELD')
  })

  it('E_FIELD: a wrong JS type', () => {
    expectCode(validateQuestion(withQ({ part: '3' }), ctx), 'E_FIELD')
  })

  it('W_UNKNOWN_FIELD: an extra field is a warning', () => {
    const issues = validateQuestion(withQ({ notes: 'x' }), ctx)
    expect(issues.find((i) => i.code === 'W_UNKNOWN_FIELD').level).toBe('warning')
  })

  it('E_ID_FORMAT: a short number', () => {
    expectCode(validateQuestion(withQ({ id: 'p3b-1' }), ctx), 'E_ID_FORMAT')
  })

  it('E_ORIGIN: an official origin on a generated id', () => {
    expectCode(validateQuestion(withQ({ origin: 'official-practice' }), ctx), 'E_ORIGIN')
  })

  it('E_PART: a part that differs from the id', () => {
    expectCode(validateQuestion(withQ({ part: 2 }), ctx), 'E_PART')
  })

  it('E_IS_VALUES: isValues true on a part 3 question', () => {
    expectCode(validateQuestion(withQ({ isValues: true }), ctx), 'E_IS_VALUES')
  })

  it('E_TOPIC: a topic from another part and package', () => {
    expectCode(validateQuestion(withQ({ topic: 'p1-welcome-acknowledgement' }), ctx), 'E_TOPIC')
  })

  it('E_OPTIONS: only two options', () => {
    expectCode(validateQuestion(withQ({ options: VALID.options.slice(0, 2) }), ctx), 'E_OPTIONS')
  })

  it('E_OPTION_TEXT_DUP: two identical option texts', () => {
    const options = structuredClone(VALID.options)
    options[1].text = '12.'
    expectCode(validateQuestion(withQ({ options }), ctx), 'E_OPTION_TEXT_DUP')
  })

  it('E_CORRECT_ID: a correctOptionId outside a, b, c', () => {
    expectCode(validateQuestion(withQ({ correctOptionId: 'd' }), ctx), 'E_CORRECT_ID')
  })

  it('E_KEY_EXPLANATION_MISMATCH: a valid question has no key/explanation mismatch', () => {
    expect(codes(validateQuestion(VALID, ctx))).not.toContain('E_KEY_EXPLANATION_MISMATCH')
  })

  it('E_KEY_EXPLANATION_MISMATCH: key on b while a\'s explanation says "Correct." names both options', () => {
    const issues = validateQuestion(withQ({ correctOptionId: 'b' }), ctx)
    const found = issues.find((i) => i.code === 'E_KEY_EXPLANATION_MISMATCH')
    expect(found).toBeDefined()
    expect(found.level).toBe('error')
    expect(found.message).toContain('"a"')
    expect(found.message).toContain('"b"')
  })

  it('E_KEY_EXPLANATION_MISMATCH: two "Correct." explanations name the wrong option', () => {
    const options = structuredClone(VALID.options)
    options[1].explanation = 'Correct. Two senators each are elected by the ACT and the NT, not by each state.'
    const issues = validateQuestion(withQ({ options }), ctx)
    const found = issues.find((i) => i.code === 'E_KEY_EXPLANATION_MISMATCH')
    expect(found).toBeDefined()
    expect(found.message).toContain('"b"')
    expect(found.message).not.toContain('"c"')
  })

  it('E_BANNED_PHRASE: "option A" in the prompt', () => {
    expectCode(validateQuestion(withQ({ prompt: 'Pick option A: how many senators does each state elect?' }), ctx), 'E_BANNED_PHRASE')
  })

  it('E_BANNED_PHRASE does not fire on ordinary prose such as "answer a question"', () => {
    const issues = validateQuestion(withQ({ prompt: 'Do you know the answer a question needs?' }), ctx)
    expect(codes(issues)).not.toContain('E_BANNED_PHRASE')
  })

  it('W_NEGATIVE_STEM: a negative prompt is a warning', () => {
    const issues = validateQuestion(withQ({ prompt: 'Which of these is not a state senator count?' }), ctx)
    expect(issues.find((i) => i.code === 'W_NEGATIVE_STEM').level).toBe('warning')
  })

  it('E_NON_ASCII: an em dash in the prompt', () => {
    expectCode(validateQuestion(withQ({ prompt: 'How many senators does each state elect—exactly?' }), ctx), 'E_NON_ASCII')
  })

  it('E_NON_ASCII allows "ü"', () => {
    const issues = validateQuestion(withQ({ prompt: 'Which city is in Türkiye?' }), ctx)
    expect(codes(issues)).not.toContain('E_NON_ASCII')
  })

  it('E_LENGTH: a prompt under 8 characters', () => {
    expectCode(validateQuestion(withQ({ prompt: 'Why?' }), ctx), 'E_LENGTH')
  })

  it('E_DIFFICULTY: a difficulty of 4', () => {
    expectCode(validateQuestion(withQ({ difficulty: 4 }), ctx), 'E_DIFFICULTY')
  })

  it('E_SOURCE_FILE: a file that is not in the booklet', () => {
    expectCode(validateQuestion(withQ({ sourceFile: 'nope.md' }), ctx), 'E_SOURCE_FILE')
  })

  it('E_SOURCE_FILE_PART: a part 3 question quoting a Part 2 file', () => {
    expectCode(validateQuestion(withQ({ sourceFile: 'part2-democratic-beliefs-rights-liberties.md' }), ctx), 'E_SOURCE_FILE_PART')
  })

  it('E_QUOTE_MARKERS: a quote that starts with a list marker', () => {
    expectCode(validateQuestion(withQ({ sourceQuote: `- ${VALID.sourceQuote}` }), ctx), 'E_QUOTE_MARKERS')
  })

  it('E_QUOTE_NOT_FOUND: a quote that is not in the booklet, and it names the file that has it', () => {
    expectCode(validateQuestion(withQ({ sourceQuote: 'This sentence does not exist in the booklet.' }), ctx), 'E_QUOTE_NOT_FOUND')
    const issues = validateQuestion(withQ({ sourceFile: 'part1-australia-and-its-people.md' }), ctx)
    const found = issues.find((i) => i.code === 'E_QUOTE_NOT_FOUND')
    expect(found.message).toContain('part3-government-and-the-law.md')
  })

  it('E_QUOTE_SECTION: right quote, wrong section, and the message lists where it is', () => {
    const issues = validateQuestion(withQ({ section: 'The House of Representatives' }), ctx)
    const found = issues.find((i) => i.code === 'E_QUOTE_SECTION')
    expect(found).toBeDefined()
    expect(found.message).toContain('The Senate')
  })

  it('E_QUOTE_SHORT: a short quote that is not a whole line', () => {
    expectCode(validateQuestion(withQ({ sourceQuote: 'Each state elects' }), ctx), 'E_QUOTE_SHORT')
  })

  it('E_CONTEXT_REQUIRED: "defence" with no sourceContext', () => {
    const issues = validateQuestion(withQ({
      section: 'What do the three levels of government do?',
      sourceQuote: 'defence',
      sourceContext: undefined,
    }), ctx)
    expectCode(issues, 'E_CONTEXT_REQUIRED')
  })

  it('E_CONTEXT_REQUIRED: "hospitals and health services" (a lowercase list item) with no sourceContext', () => {
    const issues = validateQuestion(withQ({
      section: 'What do the three levels of government do?',
      sourceQuote: 'hospitals and health services',
      sourceContext: undefined,
    }), ctx)
    expectCode(issues, 'E_CONTEXT_REQUIRED')
  })

  it('"hospitals and health services" passes with its sourceContext', () => {
    const issues = validateQuestion(withQ({
      section: 'What do the three levels of government do?',
      sourceQuote: 'hospitals and health services',
      sourceContext: 'State and territory governments are primarily responsible for:',
    }), ctx)
    expect(errorCodes(issues)).toEqual([])
  })

  it('"defence" passes with sourceContext', () => {
    const issues = validateQuestion(withQ({
      section: 'What do the three levels of government do?',
      sourceFile: 'part3-government-and-the-law.md',
      sourceQuote: 'defence',
      sourceContext: 'The Australian Government is responsible for:',
    }), ctx)
    expect(issues).toEqual([])
  })

  it('E_CONTEXT_NOT_FOUND: a sourceContext that is not in the booklet section', () => {
    expectCode(validateQuestion(withQ({ sourceContext: 'This lead-in is not in the booklet.' }), ctx), 'E_CONTEXT_NOT_FOUND')
  })

  it('E_CONTEXT_NOT_FOUND: an empty or blank sourceContext cannot clear E_CONTEXT_REQUIRED', () => {
    const base = { section: 'What do the three levels of government do?', sourceQuote: 'defence' }
    for (const sourceContext of ['', '   ']) {
      const issues = validateQuestion(withQ({ ...base, sourceContext }), ctx)
      expectCode(issues, 'E_CONTEXT_NOT_FOUND')
    }
  })
})

describe('validateFile', () => {
  it('E_FILE_SHAPE: wrong schemaVersion', () => {
    expectCode(validateFile({ schemaVersion: 2, packageId: 'p3b', questions: [] }, 'p3b.json', fileCtx), 'E_FILE_SHAPE')
  })

  it('E_FILE_SHAPE: a package id that is not in QUESTION_PACKAGE_IDS', () => {
    expectCode(validateFile({ schemaVersion: 1, packageId: 'p9z', questions: [] }, 'p9z.json', fileCtx), 'E_FILE_SHAPE')
  })

  it('E_PACKAGE_ID: packageId does not match the file name', () => {
    expectCode(validateFile(fileOf([], 'p3a'), 'p3b.json', fileCtx), 'E_PACKAGE_ID')
  })

  it('E_ID_DUPLICATE: the same id twice in one file', () => {
    expectCode(validateFile(fileOf([VALID, withQ({ prompt: 'A different prompt here?' })]), 'p3b.json', fileCtx), 'E_ID_DUPLICATE')
  })

  it('E_PROMPT_DUPLICATE: the same prompt after normalising, with different ids', () => {
    const second = withQ({ id: 'p3b-002', prompt: 'how many senators does each state elect' })
    expectCode(validateFile(fileOf([VALID, second]), 'p3b.json', fileCtx), 'E_PROMPT_DUPLICATE')
  })

  it('E_TOPIC_COUNT: a generated package topic with fewer than 2 questions', () => {
    expectCode(validateFile(fileOf([VALID]), 'p3b.json', fileCtx), 'E_TOPIC_COUNT')
  })

  it('E_OFFICIAL_PROMPT_REUSE: a generated question copies an official prompt', () => {
    const copy = withQ({ prompt: "What is Australia's capital city?" })
    expectCode(validateFile(fileOf([copy], 'p1a'), 'p1a.json', fileCtx), 'E_OFFICIAL_PROMPT_REUSE')
  })

  it('W_QUOTE_REUSE: one quote used by more than 3 questions', () => {
    const qs = [1, 2, 3, 4].map((n) => withQ({ id: `p3b-00${n}`, prompt: `How many senators does each state elect, round ${n}?` }))
    const issues = validateFile(fileOf(qs), 'p3b.json', fileCtx)
    expect(issues.find((i) => i.code === 'W_QUOTE_REUSE').level).toBe('warning')
  })

  it('E_OFFICIAL_MISMATCH: off.json must hold the 20 official questions', () => {
    expectCode(validateFile(fileOf([], 'off'), 'off.json', fileCtx), 'E_OFFICIAL_MISMATCH')
  })

  /** A faithful off.json built from the official markdown, with placeholder quotes (only the official fields are compared). */
  function faithfulOffQuestions() {
    return official.map((e, i) => {
      const ids = ['a', 'b', 'c']
      const correctIndex = e.options.indexOf(e.correct)
      return {
        id: `off-${String(i + 1).padStart(2, '0')}`,
        part: e.part,
        isValues: e.part === 4,
        topic: 'p1-anzac-day',
        section: 'Anzac Day',
        prompt: e.prompt,
        options: ids.map((id, j) => ({ id, text: e.options[j], explanation: 'An explanation that is long enough to pass the rule.' })),
        correctOptionId: ids[correctIndex],
        sourceFile: 'part1-australia-and-its-people.md',
        sourceQuote: 'placeholder quote',
        keyFact: 'A key fact that is long enough.',
        origin: 'official-practice',
        difficulty: 1,
      }
    })
  }

  it('E_OFFICIAL_MISMATCH: a faithful off.json has no mismatch, and one changed prompt is reported', () => {
    const qs = faithfulOffQuestions()
    const clean = validateFile(fileOf(qs, 'off'), 'off.json', fileCtx)
    expect(clean.filter((i) => i.code === 'E_OFFICIAL_MISMATCH')).toEqual([])

    qs[15].prompt = 'Freedom of speech!'
    const changed = validateFile(fileOf(qs, 'off'), 'off.json', fileCtx)
    expect(changed.filter((i) => i.code === 'E_OFFICIAL_MISMATCH').map((i) => i.id)).toEqual(['off-16'])
  })
})

describe('validateBank', () => {
  it('E_NO_FILES when there are no question files', () => {
    expectCode(validateBank([], ctx), 'E_NO_FILES')
  })

  it('E_PART_COUNT with a tiny bank', () => {
    expectCode(validateBank([{ fileName: 'p3b.json', json: fileOf([VALID]) }], ctx), 'E_PART_COUNT')
  })

  it('E_ID_DUPLICATE across two files', () => {
    const files = [
      { fileName: 'p3a.json', json: fileOf([VALID], 'p3a') },
      { fileName: 'p3b.json', json: fileOf([VALID]) },
    ]
    expectCode(validateBank(files, ctx), 'E_ID_DUPLICATE')
  })

  it('E_OFFICIAL_SET when off.json is missing', () => {
    expectCode(validateBank([{ fileName: 'p3b.json', json: fileOf([VALID]) }], ctx), 'E_OFFICIAL_SET')
  })
})

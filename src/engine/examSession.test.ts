import { EXAM_RULES } from '../types'
import type { ExamItem, ExamSession, Question, TopicId } from '../types'
import {
  answeredCount,
  canSubmit,
  examReducer,
  isLocked,
  questionStatus,
  validateSession,
} from './examSession'

const PART_TOPICS = {
  1: 'p1-first-peoples',
  2: 'p2-rule-of-law',
  3: 'p3-federation',
  4: 'p4-rule-of-law',
} as const satisfies Record<1 | 2 | 3 | 4, TopicId>

function makeQuestion(index: number): Question {
  const part = (Math.floor((index - 1) / 5) + 1) as 1 | 2 | 3 | 4
  const id = `q${String(index).padStart(2, '0')}`
  return {
    id,
    part,
    isValues: part === 4,
    topic: PART_TOPICS[part],
    section: 'Test section',
    prompt: `Test prompt for ${id}?`,
    options: [
      { id: 'a', text: 'Option a.', explanation: 'Explanation for option a, long enough.' },
      { id: 'b', text: 'Option b.', explanation: 'Explanation for option b, long enough.' },
      { id: 'c', text: 'Option c.', explanation: 'Explanation for option c, long enough.' },
    ],
    correctOptionId: 'a',
    sourceFile: 'part1-australia-and-its-people.md',
    sourceQuote: 'A quote long enough to pass the length rule.',
    keyFact: 'A key fact that is long enough.',
    origin: 'generated',
    difficulty: 1,
  }
}

const QUESTIONS: readonly Question[] = Array.from({ length: EXAM_RULES.totalQuestions }, (_, i) =>
  makeQuestion(i + 1),
)

const BANK_BY_ID: ReadonlyMap<string, Question> = new Map(QUESTIONS.map((q) => [q.id, q]))

const ITEMS: readonly ExamItem[] = QUESTIONS.map(
  (q): ExamItem => ({ questionId: q.id, optionOrder: ['c', 'a', 'b'] }),
)

function makeSession(overrides: Partial<ExamSession> = {}): ExamSession {
  return {
    schemaVersion: 1,
    id: 'exam-test',
    config: { variant: 'standard', source: 'random' },
    startedAt: 1_000_000,
    durationMs: EXAM_RULES.durationMs.standard,
    bankVersion: 'v-test',
    items: ITEMS,
    answers: {},
    flagged: [],
    currentIndex: 0,
    warningShown: false,
    timeoutShownAt: null,
    ...overrides,
  }
}

function answerAll(session: ExamSession, count: number = ITEMS.length): ExamSession {
  return ITEMS.slice(0, count).reduce<ExamSession>(
    (s, item) => examReducer(s, { type: 'answer', questionId: item.questionId, optionId: 'a' }),
    session,
  )
}

describe('examReducer: answer', () => {
  it('records an answer and can overwrite it', () => {
    const first = examReducer(makeSession(), { type: 'answer', questionId: 'q01', optionId: 'a' })
    expect(first.answers).toEqual({ q01: 'a' })
    const second = examReducer(first, { type: 'answer', questionId: 'q01', optionId: 'b' })
    expect(second.answers).toEqual({ q01: 'b' })
    expect(second).not.toBe(first)
  })

  it('returns the same reference for an option not in optionOrder', () => {
    const items: readonly ExamItem[] = [{ questionId: 'q01', optionOrder: ['a', 'b', 'b'] }, ...ITEMS.slice(1)]
    const session = makeSession({ items })
    expect(examReducer(session, { type: 'answer', questionId: 'q01', optionId: 'c' })).toBe(session)
  })

  it('returns the same reference for an unknown question', () => {
    const session = makeSession()
    expect(examReducer(session, { type: 'answer', questionId: 'nope', optionId: 'a' })).toBe(session)
  })

  it('returns the same reference when the answer is already that option', () => {
    const session = examReducer(makeSession(), { type: 'answer', questionId: 'q01', optionId: 'a' })
    expect(examReducer(session, { type: 'answer', questionId: 'q01', optionId: 'a' })).toBe(session)
  })

  it('ignores answers when locked', () => {
    const session = makeSession({ timeoutShownAt: 1_500_000, warningShown: true })
    expect(examReducer(session, { type: 'answer', questionId: 'q01', optionId: 'a' })).toBe(session)
  })
})

describe('examReducer: toggleFlag', () => {
  it('turns a flag on and off', () => {
    const on = examReducer(makeSession(), { type: 'toggleFlag', questionId: 'q02' })
    expect(on.flagged).toEqual(['q02'])
    const off = examReducer(on, { type: 'toggleFlag', questionId: 'q02' })
    expect(off.flagged).toEqual([])
    expect(off.flagged).not.toBe(on.flagged)
  })

  it('ignores an unknown id', () => {
    const session = makeSession()
    expect(examReducer(session, { type: 'toggleFlag', questionId: 'zz' })).toBe(session)
  })

  it('ignores flags when locked', () => {
    const session = makeSession({ timeoutShownAt: 1_500_000, warningShown: true })
    expect(examReducer(session, { type: 'toggleFlag', questionId: 'q01' })).toBe(session)
  })
})

describe('examReducer: navigation', () => {
  it('goTo clamps to the valid range', () => {
    const session = makeSession()
    expect(examReducer(session, { type: 'goTo', index: 7 }).currentIndex).toBe(7)
    expect(examReducer(session, { type: 'goTo', index: 99 }).currentIndex).toBe(19)
    expect(examReducer(session, { type: 'goTo', index: -3 })).toBe(session)
  })

  it('goTo ignores non-integer indexes', () => {
    const session = makeSession()
    expect(examReducer(session, { type: 'goTo', index: 2.5 })).toBe(session)
    expect(examReducer(session, { type: 'goTo', index: Number.NaN })).toBe(session)
  })

  it('next and prev move by one and stop at the ends', () => {
    const start = makeSession()
    expect(examReducer(start, { type: 'prev' })).toBe(start)
    const atEnd = makeSession({ currentIndex: 19 })
    expect(examReducer(atEnd, { type: 'next' })).toBe(atEnd)
    expect(examReducer(start, { type: 'next' }).currentIndex).toBe(1)
    expect(examReducer(examReducer(start, { type: 'next' }), { type: 'prev' }).currentIndex).toBe(0)
  })

  it('navigation is allowed when locked', () => {
    const session = makeSession({ timeoutShownAt: 1_500_000, warningShown: true })
    expect(examReducer(session, { type: 'next' }).currentIndex).toBe(1)
    expect(examReducer(session, { type: 'goTo', index: 5 }).currentIndex).toBe(5)
  })
})

describe('examReducer: warning and timeout markers', () => {
  it('markWarningShown sets the flag once', () => {
    const shown = examReducer(makeSession(), { type: 'markWarningShown' })
    expect(shown.warningShown).toBe(true)
    expect(examReducer(shown, { type: 'markWarningShown' })).toBe(shown)
  })

  it('markTimeoutShown sets timeoutShownAt and warningShown, and is idempotent', () => {
    const first = examReducer(makeSession(), { type: 'markTimeoutShown', at: 1_234 })
    expect(first.timeoutShownAt).toBe(1_234)
    expect(first.warningShown).toBe(true)
    expect(examReducer(first, { type: 'markTimeoutShown', at: 9_999 })).toBe(first)
  })
})

describe('selectors', () => {
  it('answeredCount and canSubmit: false at 19 answers, true at 20', () => {
    const nineteen = answerAll(makeSession(), 19)
    expect(answeredCount(nineteen)).toBe(19)
    expect(canSubmit(nineteen)).toBe(false)
    const twenty = answerAll(makeSession(), 20)
    expect(answeredCount(twenty)).toBe(20)
    expect(canSubmit(twenty)).toBe(true)
  })

  it('canSubmit is false when locked even with all answers', () => {
    const locked = examReducer(answerAll(makeSession()), { type: 'markTimeoutShown', at: 1 })
    expect(isLocked(locked)).toBe(true)
    expect(canSubmit(locked)).toBe(false)
  })

  it('questionStatus gives flagged precedence over answered', () => {
    let s = makeSession()
    s = examReducer(s, { type: 'answer', questionId: 'q01', optionId: 'a' })
    s = examReducer(s, { type: 'toggleFlag', questionId: 'q01' })
    expect(questionStatus(s, 0)).toBe('flagged')
    expect(questionStatus(s, 1)).toBe('not-started')
    s = examReducer(s, { type: 'toggleFlag', questionId: 'q01' })
    expect(questionStatus(s, 0)).toBe('answered')
  })

  it('isLocked reflects timeoutShownAt', () => {
    expect(isLocked(makeSession())).toBe(false)
    expect(isLocked(makeSession({ timeoutShownAt: 5 }))).toBe(true)
  })
})

describe('validateSession', () => {
  it('round-trips a valid session through JSON', () => {
    const session = answerAll(makeSession(), 3)
    const parsed: unknown = JSON.parse(JSON.stringify(session))
    expect(validateSession(parsed, BANK_BY_ID)).toEqual(session)
  })

  it('returns null for non-object values', () => {
    expect(validateSession(null, BANK_BY_ID)).toBeNull()
    expect(validateSession('session', BANK_BY_ID)).toBeNull()
  })

  it('returns null for the wrong schemaVersion', () => {
    const bad = { ...makeSession(), schemaVersion: 2 }
    expect(validateSession(bad, BANK_BY_ID)).toBeNull()
  })

  it('returns null for 19 items', () => {
    const bad = makeSession({ items: ITEMS.slice(0, 19) })
    expect(validateSession(bad, BANK_BY_ID)).toBeNull()
  })

  it('returns null for an unknown question id', () => {
    const items = ITEMS.map((item, i) => (i === 4 ? { ...item, questionId: 'q99' } : item))
    expect(validateSession(makeSession({ items }), BANK_BY_ID)).toBeNull()
  })

  it('returns null for a bad optionOrder', () => {
    const items: readonly ExamItem[] = ITEMS.map((item, i) => (i === 0 ? { ...item, optionOrder: ['a', 'a', 'b'] } : item))
    expect(validateSession(makeSession({ items }), BANK_BY_ID)).toBeNull()
  })

  it('returns null for an answer keyed by a non-item id', () => {
    const bad = makeSession({ answers: { zz: 'a' } })
    expect(validateSession(bad, BANK_BY_ID)).toBeNull()
  })

  it('returns null for an out-of-range currentIndex', () => {
    expect(validateSession(makeSession({ currentIndex: 20 }), BANK_BY_ID)).toBeNull()
    expect(validateSession(makeSession({ currentIndex: -1 }), BANK_BY_ID)).toBeNull()
  })
})

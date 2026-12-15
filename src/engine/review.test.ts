import { describe, expect, it } from 'vitest'
import { pickCheckQuestion, pickPracticeQuestions, reviewItems } from './review'
import type {
  AttemptItem,
  AttemptRecord,
  Question,
  QuestionBank,
  QuestionStat,
  QuestionStatsMap,
  Rng,
  SourceFile,
  TopicId,
  PartNumber,
} from '../types'

const TOPIC_A: TopicId = 'p1-first-peoples'
const TOPIC_B: TopicId = 'p1-australia-day'
const FILE: SourceFile = 'part1-australia-and-its-people.md'
const OTHER_FILE: SourceFile = 'part3-government-and-the-law.md'

function makeQuestion(
  id: string,
  opts: { topic?: TopicId; sourceFile?: SourceFile; section?: string } = {},
): Question {
  return {
    id,
    part: 1,
    isValues: false,
    topic: opts.topic ?? TOPIC_A,
    section: opts.section ?? 'Section one',
    prompt: `Prompt for ${id}?`,
    options: [
      { id: 'a', text: 'Option a.', explanation: 'Explanation for a option.' },
      { id: 'b', text: 'Option b.', explanation: 'Explanation for b option.' },
      { id: 'c', text: 'Option c.', explanation: 'Explanation for c option.' },
    ],
    correctOptionId: 'a',
    sourceFile: opts.sourceFile ?? FILE,
    sourceQuote: 'A quote long enough to be valid.',
    keyFact: 'A key fact that is long enough.',
    origin: 'generated',
    difficulty: 1,
  }
}

function makeBank(questions: readonly Question[]): QuestionBank {
  const byPart: Record<PartNumber, Question[]> = { 1: [], 2: [], 3: [], 4: [] }
  const byTopic = new Map<TopicId, Question[]>()
  for (const question of questions) {
    byPart[question.part].push(question)
    const list = byTopic.get(question.topic) ?? []
    list.push(question)
    byTopic.set(question.topic, list)
  }
  return {
    questions,
    byId: new Map(questions.map((question) => [question.id, question])),
    byPart,
    byTopic,
    version: 'test',
  }
}

/** Seeded rng for deterministic tests (mulberry32). */
function mulberry32(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function item(questionId: string, correct: boolean): AttemptItem {
  return {
    questionId,
    part: 1,
    topic: TOPIC_A,
    isValues: false,
    optionOrder: ['a', 'b', 'c'],
    chosenOptionId: correct ? 'a' : null,
    correctOptionId: 'a',
    correct,
    flagged: false,
  }
}

function attempt(items: readonly AttemptItem[]): AttemptRecord {
  return {
    schemaVersion: 1,
    id: 'attempt-1',
    config: { variant: 'standard', source: 'random' },
    startedAt: 0,
    endedAt: 1,
    elapsedMs: 1,
    durationMs: 45 * 60_000,
    endReason: 'submitted',
    bankVersion: 'test',
    items,
    grade: {
      parts: [
        { part: 1, correct: 0, total: 0 },
        { part: 2, correct: 0, total: 0 },
        { part: 3, correct: 0, total: 0 },
        { part: 4, correct: 0, total: 0 },
      ],
      valuesCorrect: 0,
      valuesTotal: 0,
      valuesPercent: 0,
      totalCorrect: 0,
      totalQuestions: items.length,
      overallPercent: 0,
      valuesPassed: false,
      overallPassed: false,
      passed: false,
    },
    review: {},
  }
}

function stat(questionId: string, answered: number): QuestionStat {
  return {
    questionId,
    answered,
    correct: 0,
    wrong: 0,
    streak: 0,
    lastAnsweredAt: 0,
    lastWrongAt: null,
  }
}

describe('reviewItems', () => {
  it('returns only incorrect items in exam order and skips ids missing from the bank', () => {
    const bank = makeBank([makeQuestion('q1'), makeQuestion('q2'), makeQuestion('q3')])
    const result = reviewItems(
      attempt([
        item('q1', true),
        item('q2', false),
        item('ghost', false),
        item('q3', false),
      ]),
      bank,
    )
    expect(result.map((entry) => entry.question.id)).toEqual(['q2', 'q3'])
    expect(result.map((entry) => entry.index)).toEqual([1, 3])
    expect(result[0]?.item.questionId).toBe('q2')
  })
})

describe('pickCheckQuestion', () => {
  const rng = mulberry32(7)

  it('picks a same-topic sibling that is not excluded', () => {
    const target = makeQuestion('t', { topic: TOPIC_A })
    const s1 = makeQuestion('s1', { topic: TOPIC_A })
    const s2 = makeQuestion('s2', { topic: TOPIC_A })
    const bank = makeBank([target, s1, s2])
    const pick = pickCheckQuestion(target, bank, rng, new Set(['s1']))
    expect(pick).toEqual({ question: s2, kind: 'same-topic' })
  })

  it('falls back to an excluded same-topic sibling when only excluded ones remain', () => {
    const target = makeQuestion('t', { topic: TOPIC_A })
    const s1 = makeQuestion('s1', { topic: TOPIC_A })
    const s2 = makeQuestion('s2', { topic: TOPIC_A })
    const bank = makeBank([target, s1, s2])
    const pick = pickCheckQuestion(target, bank, rng, new Set(['s1', 's2']))
    expect(pick.kind).toBe('same-topic')
    expect(['s1', 's2']).toContain(pick.question.id)
  })

  it('falls back to the same file and section when there is no topic sibling', () => {
    const target = makeQuestion('t', { topic: TOPIC_A, section: 'Sec' })
    const sameSection = makeQuestion('x', { topic: TOPIC_B, section: 'Sec' })
    const otherSection = makeQuestion('y', { topic: TOPIC_B, section: 'Other' })
    const otherFile = makeQuestion('z', { topic: TOPIC_B, sourceFile: OTHER_FILE, section: 'Sec' })
    const bank = makeBank([target, sameSection, otherSection, otherFile])
    expect(pickCheckQuestion(target, bank, rng)).toEqual({
      question: sameSection,
      kind: 'same-section',
    })
  })

  it('retries the target when nothing else matches', () => {
    const target = makeQuestion('t', { topic: TOPIC_A })
    const other = makeQuestion('o', { topic: TOPIC_B, section: 'Elsewhere', sourceFile: OTHER_FILE })
    const bank = makeBank([target, other])
    expect(pickCheckQuestion(target, bank, rng)).toEqual({ question: target, kind: 'retry' })
  })

  it('never returns the target when another candidate exists', () => {
    const target = makeQuestion('t', { topic: TOPIC_A })
    const siblings = [makeQuestion('s1'), makeQuestion('s2'), makeQuestion('s3')]
    const bank = makeBank([target, ...siblings])
    for (let seed = 1; seed <= 50; seed += 1) {
      const pick = pickCheckQuestion(target, bank, mulberry32(seed))
      expect(pick.question.id).not.toBe('t')
    }
  })

  it('is deterministic for a given rng seed', () => {
    const target = makeQuestion('t', { topic: TOPIC_A })
    const siblings = [makeQuestion('s1'), makeQuestion('s2'), makeQuestion('s3'), makeQuestion('s4')]
    const bank = makeBank([target, ...siblings])
    const first = pickCheckQuestion(target, bank, mulberry32(42))
    const second = pickCheckQuestion(target, bank, mulberry32(42))
    expect(second.question.id).toBe(first.question.id)
  })

  it('consumes no rng when the tier has one candidate', () => {
    const target = makeQuestion('t', { topic: TOPIC_A })
    const only = makeQuestion('s1', { topic: TOPIC_A })
    const bank = makeBank([target, only])
    let calls = 0
    const countingRng: Rng = () => {
      calls += 1
      return 0.5
    }
    expect(pickCheckQuestion(target, bank, countingRng).question).toBe(only)
    expect(calls).toBe(0)
  })
})

describe('pickPracticeQuestions', () => {
  const candidates = [
    makeQuestion('q1'),
    makeQuestion('q2'),
    makeQuestion('q3'),
    makeQuestion('q4'),
  ]
  const stats: QuestionStatsMap = {
    q1: stat('q1', 5),
    q4: stat('q4', 2),
  }

  it('returns unanswered questions before answered ones', () => {
    const result = pickPracticeQuestions(candidates, 2, () => 0.5, stats)
    expect(result).toHaveLength(2)
    expect(result.map((question) => question.id).sort()).toEqual(['q2', 'q3'])
  })

  it('takes answered questions with the fewest answers once unanswered run out', () => {
    const result = pickPracticeQuestions(candidates, 3, () => 0.5, stats)
    expect(result.map((question) => question.id).slice(0, 2).sort()).toEqual(['q2', 'q3'])
    expect(result[2]?.id).toBe('q4')
  })

  it('never returns more than count or the candidate count, and no duplicates', () => {
    const many = pickPracticeQuestions(candidates, 10, mulberry32(3), stats)
    expect(many).toHaveLength(candidates.length)
    expect(new Set(many.map((question) => question.id)).size).toBe(many.length)

    const few = pickPracticeQuestions(candidates, 1, mulberry32(3), stats)
    expect(few).toHaveLength(1)
  })
})

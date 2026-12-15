import { describe, expect, it } from 'vitest'
import {
  applyAnswerEvents,
  eventsFromAttempt,
  isMistake,
  mistakeQuestions,
  topicStats,
  weakTopics,
} from './stats'
import { TOPICS } from '../types'
import type {
  AnswerEvent,
  AttemptItem,
  AttemptRecord,
  Question,
  QuestionBank,
  QuestionStat,
  QuestionStatsMap,
  TopicId,
  PartNumber,
} from '../types'

const P1_TOPIC: TopicId = 'p1-first-peoples'
const P1_TOPIC_2: TopicId = 'p1-australia-day'

function makeQuestion(id: string, topic: TopicId = P1_TOPIC): Question {
  return {
    id,
    part: 1,
    isValues: false,
    topic,
    section: 'Section',
    prompt: `Prompt for ${id}?`,
    options: [
      { id: 'a', text: 'Option a.', explanation: 'Explanation for a option.' },
      { id: 'b', text: 'Option b.', explanation: 'Explanation for b option.' },
      { id: 'c', text: 'Option c.', explanation: 'Explanation for c option.' },
    ],
    correctOptionId: 'a',
    sourceFile: 'part1-australia-and-its-people.md',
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

function ev(questionId: string, correct: boolean, at: number): AnswerEvent {
  return { questionId, correct, at, source: 'study' }
}

function stat(questionId: string, overrides: Partial<QuestionStat> = {}): QuestionStat {
  return {
    questionId,
    answered: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    lastAnsweredAt: 0,
    lastWrongAt: null,
    ...overrides,
  }
}

function item(questionId: string, correct: boolean): AttemptItem {
  return {
    questionId,
    part: 1,
    topic: P1_TOPIC,
    isValues: false,
    optionOrder: ['a', 'b', 'c'],
    chosenOptionId: correct ? 'a' : 'b',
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
    startedAt: 1000,
    endedAt: 5000,
    elapsedMs: 4000,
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

describe('eventsFromAttempt', () => {
  it('gives one exam event per attempt item', () => {
    const events = eventsFromAttempt(attempt([item('p1a-001', true), item('p1a-002', false)]))
    expect(events).toEqual([
      { questionId: 'p1a-001', correct: true, at: 5000, source: 'exam' },
      { questionId: 'p1a-002', correct: false, at: 5000, source: 'exam' },
    ])
  })
})

describe('applyAnswerEvents', () => {
  it('counts answers, resets the streak on a wrong answer and sets lastWrongAt', () => {
    const stats = applyAnswerEvents({}, [
      ev('q1', true, 10),
      ev('q1', true, 20),
      ev('q1', false, 30),
      ev('q1', true, 40),
    ])
    expect(stats.q1).toEqual({
      questionId: 'q1',
      answered: 4,
      correct: 3,
      wrong: 1,
      streak: 1,
      lastAnsweredAt: 40,
      lastWrongAt: 30,
    })
  })

  it('does not mutate a frozen input', () => {
    const input: QuestionStatsMap = Object.freeze({
      q1: Object.freeze(stat('q1', { answered: 1, wrong: 1, lastWrongAt: 5 })),
    })
    expect(() => applyAnswerEvents(input, [ev('q1', true, 9), ev('q2', false, 10)])).not.toThrow()
    expect(input.q1?.answered).toBe(1)
    expect(input.q2).toBeUndefined()
  })

  it('returns a new map and leaves the input stats unchanged', () => {
    const input: QuestionStatsMap = { q1: stat('q1', { answered: 1, correct: 1, streak: 1 }) }
    const output = applyAnswerEvents(input, [ev('q1', false, 7)])
    expect(output).not.toBe(input)
    expect(input.q1).toEqual(stat('q1', { answered: 1, correct: 1, streak: 1 }))
    expect(output.q1?.streak).toBe(0)
  })
})

describe('isMistake', () => {
  it('follows the wrong, streak and clear rules', () => {
    expect(isMistake(undefined)).toBe(false)
    let stats = applyAnswerEvents({}, [ev('q1', false, 1)])
    expect(isMistake(stats.q1)).toBe(true)
    stats = applyAnswerEvents(stats, [ev('q1', true, 2)])
    expect(isMistake(stats.q1)).toBe(true)
    stats = applyAnswerEvents(stats, [ev('q1', true, 3)])
    expect(isMistake(stats.q1)).toBe(false)
    stats = applyAnswerEvents(stats, [ev('q1', false, 4)])
    expect(isMistake(stats.q1)).toBe(true)
  })
})

describe('mistakeQuestions', () => {
  it('ignores ids not in the bank and sorts by lastWrongAt descending', () => {
    const bank = makeBank([makeQuestion('q1'), makeQuestion('q2'), makeQuestion('q3')])
    const stats: QuestionStatsMap = {
      q1: stat('q1', { wrong: 1, answered: 1, lastWrongAt: 100 }),
      q2: stat('q2', { wrong: 1, answered: 1, lastWrongAt: 300 }),
      q3: stat('q3', { wrong: 2, answered: 2, lastWrongAt: 200 }),
      ghost: stat('ghost', { wrong: 1, answered: 1, lastWrongAt: 999 }),
    }
    expect(mistakeQuestions(stats, bank).map((question) => question.id)).toEqual(['q2', 'q3', 'q1'])
  })
})

describe('topicStats', () => {
  it('returns one entry per TOPICS key and aggregates correctly', () => {
    const bank = makeBank([makeQuestion('q1'), makeQuestion('q2'), makeQuestion('q3', P1_TOPIC_2)])
    const stats: QuestionStatsMap = {
      q1: stat('q1', { answered: 4, correct: 3, wrong: 1 }),
      q2: stat('q2', { answered: 1, correct: 1 }),
      q3: stat('q3', { answered: 2, correct: 0, wrong: 2 }),
    }
    const result = topicStats(stats, bank)
    expect(result.map((entry) => entry.topic)).toEqual(Object.keys(TOPICS))

    const first = result.find((entry) => entry.topic === P1_TOPIC)
    expect(first).toEqual({
      topic: P1_TOPIC,
      part: 1,
      label: TOPICS[P1_TOPIC].label,
      answered: 5,
      correct: 4,
      accuracy: 0.8,
    })

    const second = result.find((entry) => entry.topic === P1_TOPIC_2)
    expect(second?.answered).toBe(2)
    expect(second?.accuracy).toBe(0)

    const untouched = result.find((entry) => entry.topic === 'p4-loyalty')
    expect(untouched).toMatchObject({ answered: 0, correct: 0, accuracy: 0 })
  })
})

describe('weakTopics', () => {
  it('respects minAnswered, excludes 100% topics, sorts and limits', () => {
    const topics: TopicId[] = [
      'p1-first-peoples',
      'p1-australia-day',
      'p1-anzac-day',
      'p1-languages',
      'p1-national-flag',
    ]
    const bank = makeBank(topics.map((topic, index) => makeQuestion(`q${index}`, topic)))
    const stats: QuestionStatsMap = {
      q0: stat('q0', { answered: 4, correct: 2 }), // 0.5, answered 4
      q1: stat('q1', { answered: 2, correct: 0 }), // too few answers
      q2: stat('q2', { answered: 5, correct: 5 }), // 100%, excluded
      q3: stat('q3', { answered: 4, correct: 1 }), // 0.25
      q4: stat('q4', { answered: 6, correct: 3 }), // 0.5, answered 6
    }
    const result = weakTopics(stats, bank)
    // 0.25 first, then the 0.5 ties broken by answered desc (6 before 4).
    expect(result.map((entry) => entry.topic)).toEqual([
      'p1-languages',
      'p1-national-flag',
      'p1-first-peoples',
    ])
  })
})

describe('weakTopics limit', () => {
  it('limits the weak topic list', () => {
    const topics: TopicId[] = ['p1-first-peoples', 'p1-australia-day', 'p1-anzac-day']
    const bank = makeBank(topics.map((topic, index) => makeQuestion(`q${index}`, topic)))
    const stats: QuestionStatsMap = {
      q0: stat('q0', { answered: 4, correct: 1 }),
      q1: stat('q1', { answered: 4, correct: 2 }),
      q2: stat('q2', { answered: 4, correct: 3 }),
    }
    expect(weakTopics(stats, bank, { limit: 2 }).map((entry) => entry.topic)).toEqual([
      'p1-first-peoples',
      'p1-australia-day',
    ])
  })
})

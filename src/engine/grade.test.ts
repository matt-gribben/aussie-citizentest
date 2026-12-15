import { EXAM_RULES } from '../types'
import type { GradeInput, OptionId, PartNumber, Question, QuestionBank, TopicId } from '../types'
import { createExamSession } from './draw'
import { floorPercent, finishExam, gradeItems } from './grade'
import { createRng } from './rng'

/** Builds 20 grade inputs: indices 0-4 part 1, ... 15-19 part 4 (values). */
function inputs(correctIdx: number[]): GradeInput[] {
  return Array.from({ length: 20 }, (_, i) => {
    const part = (Math.floor(i / 5) + 1) as PartNumber
    return { part, isValues: part === 4, correct: correctIdx.includes(i) }
  })
}

const ALL = Array.from({ length: 20 }, (_, i) => i)

describe('floorPercent', () => {
  it('floors the percentage', () => {
    expect(floorPercent(2, 3)).toBe(66)
    expect(floorPercent(13, 20)).toBe(65)
    expect(floorPercent(4, 5)).toBe(80)
  })

  it('is 0 when the total is 0', () => {
    expect(floorPercent(0, 0)).toBe(0)
  })
})

describe('gradeItems', () => {
  it('passes 20/20 with 100% and 100%', () => {
    const r = gradeItems(inputs(ALL))
    expect(r.totalCorrect).toBe(20)
    expect(r.overallPercent).toBe(100)
    expect(r.valuesPercent).toBe(100)
    expect(r.passed).toBe(true)
  })

  it('fails 19/20 when one values question is wrong, with valuesPassed false and overallPassed true', () => {
    const r = gradeItems(inputs(ALL.slice(0, 19)))
    expect(r.valuesPassed).toBe(false)
    expect(r.overallPassed).toBe(true)
    expect(r.passed).toBe(false)
  })

  it('passes 15/20 with 5/5 values', () => {
    const r = gradeItems(inputs([...ALL.slice(0, 10), 15, 16, 17, 18, 19]))
    expect(r.totalCorrect).toBe(15)
    expect(r.valuesCorrect).toBe(5)
    expect(r.overallPassed).toBe(true)
    expect(r.passed).toBe(true)
  })

  it('fails 14/20 with 5/5 values', () => {
    const r = gradeItems(inputs([...ALL.slice(0, 9), 15, 16, 17, 18, 19]))
    expect(r.totalCorrect).toBe(14)
    expect(r.valuesPassed).toBe(true)
    expect(r.overallPassed).toBe(false)
    expect(r.passed).toBe(false)
  })

  it('reports floored percentages: 13/20 gives 65 overall', () => {
    const r = gradeItems(inputs(ALL.slice(0, 13)))
    expect(r.totalCorrect).toBe(13)
    expect(r.overallPercent).toBe(65)
  })

  it('reports floored percentages: 4/5 values gives 80', () => {
    const r = gradeItems(inputs([...ALL.slice(0, 11), 15, 16, 17, 18]))
    expect(r.valuesCorrect).toBe(4)
    expect(r.valuesTotal).toBe(5)
    expect(r.valuesPercent).toBe(80)
  })

  it('always returns 4 parts in order 1..4', () => {
    const r = gradeItems(inputs(ALL.slice(0, 7)))
    expect(r.parts.map((p) => p.part)).toEqual([1, 2, 3, 4])
    expect(r.parts.map((p) => p.total)).toEqual([5, 5, 5, 5])
    expect(r.parts.map((p) => p.correct)).toEqual([5, 2, 0, 0])
  })

  it('returns 4 zero-total parts and zero percentages for no items', () => {
    const r = gradeItems([])
    expect(r.parts).toHaveLength(4)
    expect(r.parts.every((p) => p.total === 0)).toBe(true)
    expect(r.overallPercent).toBe(0)
    expect(r.valuesPercent).toBe(0)
    expect(r.valuesPassed).toBe(false)
    expect(r.passed).toBe(false)
  })
})

describe('finishExam', () => {
  function q(id: string, part: PartNumber, topic: TopicId): Question {
    return {
      id,
      part,
      isValues: part === 4,
      topic,
      section: 'Test section',
      prompt: `Prompt for ${id}?`,
      options: [
        { id: 'a', text: 'Option a.', explanation: 'This is the right answer because of the booklet.' },
        { id: 'b', text: 'Option b.', explanation: 'This is wrong because the booklet says otherwise.' },
        { id: 'c', text: 'Option c.', explanation: 'This is wrong because the booklet says otherwise.' },
      ],
      correctOptionId: 'a',
      sourceFile: 'part1-australia-and-its-people.md',
      sourceQuote: 'Some quoted booklet text here',
      keyFact: 'A plain key fact to remember.',
      origin: 'generated',
      difficulty: 1,
    }
  }

  const TOPICS: Record<PartNumber, TopicId> = {
    1: 'p1-anzac-day',
    2: 'p2-equality',
    3: 'p3-federation',
    4: 'p4-fair-go',
  }

  const questions: Question[] = []
  for (const part of [1, 2, 3, 4] as const) {
    for (let i = 0; i < 5; i++) questions.push(q(`g${part}-${i}`, part, TOPICS[part]))
  }
  const bank: QuestionBank = {
    questions,
    byId: new Map(questions.map((x) => [x.id, x] as const)),
    byPart: {
      1: questions.filter((x) => x.part === 1),
      2: questions.filter((x) => x.part === 2),
      3: questions.filter((x) => x.part === 3),
      4: questions.filter((x) => x.part === 4),
    },
    byTopic: new Map<TopicId, readonly Question[]>(),
    version: 'test-v1',
  }

  function newSession(startedAt = 1_000) {
    return createExamSession({
      config: { variant: 'standard', source: 'random' },
      bank,
      rng: createRng(5),
      now: startedAt,
    })
  }

  it('marks unanswered items as chosenOptionId null and incorrect', () => {
    const session = newSession()
    const record = finishExam(session, bank.byId, session.startedAt + 60_000, 'submitted')
    expect(record.items).toHaveLength(20)
    for (const item of record.items) {
      expect(item.chosenOptionId).toBeNull()
      expect(item.correct).toBe(false)
    }
    expect(record.grade.totalCorrect).toBe(0)
  })

  it('scores answers against correctOptionId and passes when all are right', () => {
    const session = newSession()
    const answers: Record<string, OptionId> = {}
    for (const item of session.items) answers[item.questionId] = 'a'
    const record = finishExam({ ...session, answers }, bank.byId, session.startedAt + 1, 'submitted')
    expect(record.items.every((i) => i.correct && i.chosenOptionId === 'a')).toBe(true)
    expect(record.grade.passed).toBe(true)
  })

  it('records a wrong chosen option as incorrect', () => {
    const session = newSession()
    const first = session.items[0].questionId
    const record = finishExam({ ...session, answers: { [first]: 'b' } }, bank.byId, session.startedAt + 1, 'submitted')
    expect(record.items[0].chosenOptionId).toBe('b')
    expect(record.items[0].correct).toBe(false)
  })

  it('copies flagged ids onto the items', () => {
    const session = newSession()
    const flaggedId = session.items[3].questionId
    const record = finishExam({ ...session, flagged: [flaggedId] }, bank.byId, session.startedAt + 1, 'submitted')
    expect(record.items.map((i) => i.flagged)).toEqual(
      record.items.map((i) => i.questionId === flaggedId),
    )
    expect(record.items[3].flagged).toBe(true)
  })

  it('clamps elapsedMs to durationMs when now is late', () => {
    const session = newSession(1_000)
    const record = finishExam(session, bank.byId, session.startedAt + 10 * session.durationMs, 'submitted')
    expect(record.elapsedMs).toBe(session.durationMs)
    expect(record.durationMs).toBe(EXAM_RULES.durationMs.standard)
    expect(record.endedAt).toBe(session.startedAt + 10 * session.durationMs)
  })

  it('keeps the endReason and copies the session fields', () => {
    const session = newSession(1_000)
    const record = finishExam(session, bank.byId, 5_000, 'timeout')
    expect(record.endReason).toBe('timeout')
    expect(record.id).toBe(session.id)
    expect(record.startedAt).toBe(1_000)
    expect(record.elapsedMs).toBe(4_000)
    expect(record.bankVersion).toBe('test-v1')
    expect(record.review).toEqual({})
  })

  it('throws on an unknown question id', () => {
    const session = newSession()
    const broken = {
      ...session,
      items: [{ questionId: 'does-not-exist', optionOrder: ['a', 'b', 'c'] as OptionId[] }],
    }
    expect(() => finishExam(broken, bank.byId, 2_000, 'submitted')).toThrow()
  })
})

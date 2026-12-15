import { EXAM_RULES } from '../types'
import type {
  ExamItem,
  OptionId,
  PartNumber,
  Question,
  QuestionBank,
  QuestionOrigin,
  TopicId,
} from '../types'
import { DrawError, createExamSession, drawExam, shuffledOptionOrder } from './draw'
import { createRng, makeId } from './rng'

const TOPICS_BY_PART: Record<PartNumber, readonly TopicId[]> = {
  1: ['p1-anzac-day', 'p1-australia-day', 'p1-national-flag', 'p1-territories', 'p1-languages'],
  2: ['p2-equality', 'p2-rule-of-law', 'p2-freedom-of-speech', 'p2-freedom-of-association', 'p2-freedom-of-religion'],
  3: ['p3-voting-and-elections', 'p3-representatives', 'p3-federation', 'p3-constitution', 'p3-separation-of-powers'],
  4: ['p4-fair-go', 'p4-mutual-respect', 'p4-racism', 'p4-contribution', 'p4-mateship-volunteering'],
}

function q(id: string, part: PartNumber, topic: TopicId, origin: QuestionOrigin = 'generated'): Question {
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
    origin,
    difficulty: 1,
  }
}

/** perPart questions per part; topics cycle through the part's topic list (5 distinct topics). */
function makeQuestions(perPart: number, origin: QuestionOrigin = 'generated'): Question[] {
  const prefix = origin === 'generated' ? 'g' : 'o'
  const out: Question[] = []
  for (const part of [1, 2, 3, 4] as const) {
    const topics = TOPICS_BY_PART[part]
    for (let i = 0; i < perPart; i++) {
      out.push(q(`${prefix}${part}-${i}`, part, topics[i % topics.length], origin))
    }
  }
  return out
}

function toBank(questions: readonly Question[]): QuestionBank {
  const byId = new Map<string, Question>()
  const byPart: Record<PartNumber, Question[]> = { 1: [], 2: [], 3: [], 4: [] }
  const byTopic = new Map<TopicId, Question[]>()
  for (const question of questions) {
    byId.set(question.id, question)
    byPart[question.part].push(question)
    const list = byTopic.get(question.topic) ?? []
    list.push(question)
    byTopic.set(question.topic, list)
  }
  return { questions, byId, byPart, byTopic, version: 'test-v1' }
}

function lookup(questions: readonly Question[]): Map<string, Question> {
  return new Map(questions.map((question) => [question.id, question] as const))
}

function partsOf(items: readonly ExamItem[], questions: readonly Question[]): PartNumber[] {
  const byId = lookup(questions)
  return items.map((item) => {
    const question = byId.get(item.questionId)
    if (!question) throw new Error(`unknown question ${item.questionId}`)
    return question.part
  })
}

describe('drawExam', () => {
  it('returns 20 items with parts [1,1,1,1,1,2,...,4] in order', () => {
    const questions = makeQuestions(10)
    const items = drawExam(questions, 'random', createRng(1))
    expect(items).toHaveLength(20)
    expect(partsOf(items, questions)).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4])
  })

  it('gives unique question ids', () => {
    const items = drawExam(makeQuestions(10), 'random', createRng(2))
    expect(new Set(items.map((i) => i.questionId)).size).toBe(20)
  })

  it('gives every optionOrder as a permutation of a, b, c', () => {
    const items = drawExam(makeQuestions(10), 'random', createRng(3))
    for (const item of items) {
      expect([...item.optionOrder].sort()).toEqual(['a', 'b', 'c'])
    }
  })

  it('gives deep-equal results for the same seed', () => {
    const questions = makeQuestions(10)
    expect(drawExam(questions, 'random', createRng(99))).toEqual(drawExam(questions, 'random', createRng(99)))
  })

  it('gives at least 2 distinct draws across 10 seeds', () => {
    const questions = makeQuestions(10)
    const draws = new Set<string>()
    for (let seed = 1; seed <= 10; seed++) {
      draws.add(JSON.stringify(drawExam(questions, 'random', createRng(seed)).map((i) => i.questionId)))
    }
    expect(draws.size).toBeGreaterThanOrEqual(2)
  })

  it("'official-sample' picks only official-practice questions", () => {
    const questions = [...makeQuestions(10), ...makeQuestions(5, 'official-practice')]
    const byId = lookup(questions)
    for (let seed = 1; seed <= 5; seed++) {
      const items = drawExam(questions, 'official-sample', createRng(seed))
      expect(items).toHaveLength(20)
      for (const item of items) {
        expect(byId.get(item.questionId)?.origin).toBe('official-practice')
      }
    }
  })

  it('throws DrawError when a part has only 4 questions', () => {
    const questions = makeQuestions(10).filter(
      (x) => x.part !== 2 || ['g2-0', 'g2-1', 'g2-2', 'g2-3'].includes(x.id),
    )
    expect(() => drawExam(questions, 'random', createRng(1))).toThrow(DrawError)
    expect(() => drawExam(questions, 'random', createRng(1))).toThrow('Part 2 has only 4 eligible questions')
  })

  it('gives distinct topics within a part when the part has at least 5 topics', () => {
    const questions = makeQuestions(10)
    const byId = lookup(questions)
    for (let seed = 1; seed <= 5; seed++) {
      const items = drawExam(questions, 'random', createRng(seed))
      for (let p = 0; p < 4; p++) {
        const topics = items.slice(p * 5, p * 5 + 5).map((i) => byId.get(i.questionId)?.topic)
        expect(new Set(topics).size).toBe(5)
      }
    }
  })

  it('respects avoidIds when at least 5 non-avoided questions exist per part', () => {
    const questions = makeQuestions(10)
    // avoid the first 5 of each part (ids ending -0 .. -4), leaving 5 per part
    const avoidIds = new Set(questions.filter((x) => Number(x.id.split('-')[1]) < 5).map((x) => x.id))
    for (let seed = 1; seed <= 5; seed++) {
      const items = drawExam(questions, 'random', createRng(seed), { avoidIds })
      for (const item of items) {
        expect(avoidIds.has(item.questionId)).toBe(false)
      }
    }
  })

  it('still returns 20 items when every question is avoided', () => {
    const questions = makeQuestions(10)
    const avoidIds = new Set(questions.map((x) => x.id))
    expect(drawExam(questions, 'random', createRng(4), { avoidIds })).toHaveLength(20)
  })
})

describe('shuffledOptionOrder', () => {
  it('returns a permutation of the option ids', () => {
    const order: OptionId[] = shuffledOptionOrder(q('x', 1, 'p1-anzac-day'), createRng(8))
    expect([...order].sort()).toEqual(['a', 'b', 'c'])
  })
})

describe('createExamSession', () => {
  it('sets the fields as specified', () => {
    const bank = toBank(makeQuestions(10))
    const now = 1_700_000_000_000
    const session = createExamSession({
      config: { variant: 'standard', source: 'random' },
      bank,
      rng: createRng(3),
      now,
    })
    expect(session.schemaVersion).toBe(1)
    expect(session.id).toBe(makeId(createRng(3), now))
    expect(session.config).toEqual({ variant: 'standard', source: 'random' })
    expect(session.startedAt).toBe(now)
    expect(session.durationMs).toBe(EXAM_RULES.durationMs.standard)
    expect(session.bankVersion).toBe('test-v1')
    expect(session.items).toHaveLength(20)
    expect(session.answers).toEqual({})
    expect(session.flagged).toEqual([])
    expect(session.currentIndex).toBe(0)
    expect(session.warningShown).toBe(false)
    expect(session.timeoutShownAt).toBeNull()
  })

  it('uses the assisted duration for the assisted variant', () => {
    const session = createExamSession({
      config: { variant: 'assisted', source: 'random' },
      bank: toBank(makeQuestions(10)),
      rng: createRng(3),
      now: 0,
    })
    expect(session.durationMs).toBe(EXAM_RULES.durationMs.assisted)
  })
})

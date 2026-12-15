import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildBank, hashString, parseQuestionModules } from './bankCore'
import { getBank } from './bank'
import { findExcerpt } from './booklet'
import { FIXTURE_SOURCES, makeFixtureBank, makeQuestion } from '../test/fixtures'
import { PART_NUMBERS, TOPICS } from '../types'
import type { Question } from '../types'

describe('buildBank', () => {
  const questions = [
    makeQuestion({ id: 'p1a-002', part: 1, topic: 'p1-anzac-day' }),
    makeQuestion({ id: 'p1a-001', part: 1, topic: 'p1-australia-day' }),
    makeQuestion({ id: 'p2a-001', part: 2, topic: 'p2-equality' }),
    makeQuestion({ id: 'p4b-001', part: 4, topic: 'p4-english', isValues: true }),
  ]

  it('indexes byId, byPart (all four keys) and byTopic', () => {
    const bank = buildBank(questions)
    expect(bank.byId.get('p2a-001')?.part).toBe(2)
    expect(bank.byId.size).toBe(4)
    expect(Object.keys(bank.byPart).sort()).toEqual(['1', '2', '3', '4'])
    expect(bank.byPart[1].map((q) => q.id)).toEqual(['p1a-001', 'p1a-002'])
    expect(bank.byPart[3]).toEqual([])
    expect(bank.byTopic.get('p1-anzac-day')?.map((q) => q.id)).toEqual(['p1a-002'])
    expect(bank.byTopic.has('p3-leaders')).toBe(false)
  })

  it('throws on a duplicate id', () => {
    expect(() => buildBank([...questions, makeQuestion({ id: 'p1a-001', part: 1 })])).toThrow(/p1a-001/)
  })

  it('has the same version for shuffled input and changes when a correctOptionId changes', () => {
    const version = buildBank(questions).version
    expect(buildBank([...questions].reverse()).version).toBe(version)

    const changed: Question[] = questions.map((q) =>
      q.id === 'p2a-001' ? { ...q, correctOptionId: 'b' as const } : q,
    )
    expect(buildBank(changed).version).not.toBe(version)
  })

  it('gives hashString a stable base36 result', () => {
    expect(hashString('')).toBe('45h')
    expect(hashString('abc')).toBe(hashString('abc'))
    expect(hashString('abc')).not.toBe(hashString('abd'))
  })
})

describe('parseQuestionModules', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('skips malformed files and questions with a warning, and sorts by id', () => {
    const valid1 = makeQuestion({ id: 'p1a-002', part: 1 })
    const valid2 = makeQuestion({ id: 'p1a-001', part: 1 })
    const badPart = { ...makeQuestion({ id: 'p1a-003', part: 1 }), part: 5 }
    const twoOptions = { ...makeQuestion({ id: 'p1a-004', part: 1 }), options: valid1.options.slice(0, 2) }
    const badCorrect = { ...makeQuestion({ id: 'p1a-005', part: 1 }), correctOptionId: 'z' }

    const modules: Record<string, unknown> = {
      './questions/p1a.json': {
        schemaVersion: 1,
        packageId: 'p1a',
        questions: [valid1, badPart, twoOptions, valid2, badCorrect, null],
      },
      './questions/broken.json': { nope: true },
      './questions/string.json': 'not a file',
      './questions/null.json': null,
    }

    const parsed = parseQuestionModules(modules)
    expect(parsed.map((q) => q.id)).toEqual(['p1a-001', 'p1a-002'])
    expect(console.warn).toHaveBeenCalled()
  })

  it('returns an empty list for an empty module set', () => {
    expect(parseQuestionModules({})).toEqual([])
  })
})

describe('makeFixtureBank', () => {
  const bank = makeFixtureBank()

  it('has 32 questions, 8 per part, and 20 official questions', () => {
    expect(bank.questions).toHaveLength(32)
    for (const part of PART_NUMBERS) {
      expect(bank.byPart[part]).toHaveLength(8)
    }
    expect(bank.questions.filter((q) => q.origin === 'official-practice')).toHaveLength(20)
  })

  it('gives every topic in byTopic at least 2 questions', () => {
    expect(bank.byTopic.size).toBeGreaterThan(0)
    for (const [topic, questions] of bank.byTopic) {
      expect(questions.length, topic).toBeGreaterThanOrEqual(2)
      expect(TOPICS[topic].part).toBe(questions[0]?.part)
    }
  })

  it('matches each fixture part to its verified source', () => {
    for (const part of PART_NUMBERS) {
      const source = FIXTURE_SOURCES[part]
      for (const q of bank.byPart[part]) {
        expect(q.sourceFile).toBe(source.sourceFile)
        expect(q.sourceQuote).toBe(source.sourceQuote)
        expect(q.isValues).toBe(part === 4)
      }
    }
  })

  it('gives every fixture question a non-null excerpt', () => {
    for (const q of bank.questions) {
      expect(findExcerpt(q), q.id).not.toBeNull()
    }
  })
})

describe('getBank', () => {
  it('does not throw and returns a bank', () => {
    expect(() => getBank()).not.toThrow()
    expect(Array.isArray(getBank().questions)).toBe(true)
  })
})

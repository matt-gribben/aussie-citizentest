import { getBank } from './bank'
import { findExcerpt } from './booklet'
import { drawExam } from '../engine/draw'
import { createRng } from '../engine/rng'
import { pickCheckQuestion } from '../engine/review'
import { BANK_RULES, PART_NUMBERS, TOPICS } from '../types'
import type { TopicId } from '../types'

// Runs against the real JSON bank in src/data/questions. It fails until the bank is complete.
describe('real question bank', () => {
  const bank = getBank()

  it('has at least minPerPart questions per part and exactly 20 official questions', () => {
    for (const part of PART_NUMBERS) {
      const count = bank.byPart[part].length
      expect(count, `part ${part}`).toBeGreaterThanOrEqual(BANK_RULES.minPerPart)
    }
    const official = bank.questions.filter((q) => q.origin === 'official-practice')
    expect(official).toHaveLength(BANK_RULES.officialCount)
  })

  it('gives every question a booklet excerpt in the same section', () => {
    for (const q of bank.questions) {
      const excerpt = findExcerpt(q)
      expect(excerpt, q.id).not.toBeNull()
      expect(excerpt?.section, q.id).toBe(q.section)
    }
  })

  it('has at least minPerTopic questions for every TOPICS key', () => {
    for (const topic of Object.keys(TOPICS) as TopicId[]) {
      const count = bank.byTopic.get(topic)?.length ?? 0
      expect(count, topic).toBeGreaterThanOrEqual(BANK_RULES.minPerTopic)
    }
  })

  it('draws an exam for 200 seeds with both sources', () => {
    const sources = ['random', 'official-sample'] as const
    for (const source of sources) {
      for (let seed = 1; seed <= 200; seed++) {
        expect(() => drawExam(bank.questions, source, createRng(seed)), `${source} seed ${seed}`).not.toThrow()
      }
    }
  })

  it('finds a same-topic check question for every question', () => {
    for (const q of bank.questions) {
      expect(pickCheckQuestion(q, bank, createRng(1)).kind, q.id).toBe('same-topic')
    }
  })
})

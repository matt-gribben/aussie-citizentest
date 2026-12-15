import { buildBank } from '../data/bankCore'
import { PART_NUMBERS } from '../types'
import type {
  OptionId,
  PartNumber,
  Question,
  QuestionBank,
  QuestionOption,
  SourceFile,
  TopicId,
} from '../types'

interface FixtureSource {
  readonly sourceFile: SourceFile
  readonly section: string
  readonly sourceQuote: string
  readonly topics: readonly [TopicId, TopicId]
}

/** Verified quotes from the booklet markdown, one per exam part. */
export const FIXTURE_SOURCES: Record<PartNumber, FixtureSource> = {
  1: {
    sourceFile: 'part1-australia-and-its-people.md',
    section: 'Anzac Day',
    sourceQuote: 'Anzac Day is commemorated on 25 April each year.',
    topics: ['p1-anzac-day', 'p1-australia-day'],
  },
  2: {
    sourceFile: 'part2-democratic-beliefs-rights-liberties.md',
    section: 'Gender equality',
    sourceQuote: 'Men and women have equal rights in Australia.',
    topics: ['p2-equality', 'p2-rule-of-law'],
  },
  3: {
    sourceFile: 'part3-government-and-the-law.md',
    section: 'The Senate',
    sourceQuote: 'There is a total of 76 senators.',
    topics: ['p3-parliament-houses', 'p3-constitution'],
  },
  4: {
    sourceFile: 'part4-australian-values.md',
    section: 'Mutual respect and tolerance for others',
    sourceQuote: 'It is against the law to be violent towards another person.',
    topics: ['p4-mutual-respect', 'p4-english'],
  },
}

/** Builds one question. Defaults are a valid part-1 question; overrides win. */
export function makeQuestion(overrides: Partial<Question> & Pick<Question, 'id' | 'part'>): Question {
  const source = FIXTURE_SOURCES[overrides.part]
  const options: readonly [QuestionOption, QuestionOption, QuestionOption] = [
    { id: 'a', text: `Correct answer for ${overrides.id}.`, explanation: `Explanation for option a of ${overrides.id}.` },
    { id: 'b', text: `Wrong answer one for ${overrides.id}.`, explanation: `Explanation for option b of ${overrides.id}.` },
    { id: 'c', text: `Wrong answer two for ${overrides.id}.`, explanation: `Explanation for option c of ${overrides.id}.` },
  ]
  const base: Question = {
    id: overrides.id,
    part: overrides.part,
    isValues: overrides.part === 4,
    topic: source.topics[0],
    section: source.section,
    prompt: `Fixture question for ${overrides.id}?`,
    options,
    correctOptionId: 'a',
    sourceFile: source.sourceFile,
    sourceQuote: source.sourceQuote,
    keyFact: 'Fixture key fact.',
    origin: 'generated',
    difficulty: 1,
  }
  return { ...base, ...overrides }
}

/** A valid bank with `perPart` questions per part (default 8). Question k of part p is fx<p>-<kk>. */
export function makeFixtureBank(perPart = 8): QuestionBank {
  const questions: Question[] = []

  for (const part of PART_NUMBERS) {
    const source = FIXTURE_SOURCES[part]
    for (let k = 1; k <= perPart; k += 1) {
      const num = `${part}.${k}`
      const optionText: Record<OptionId, string> = {
        a: `Correct answer ${num}.`,
        b: `Wrong answer one ${num}.`,
        c: `Wrong answer two ${num}.`,
      }
      const option = (id: OptionId): QuestionOption => ({
        id,
        text: optionText[id],
        explanation: `Explanation for option ${id} of ${num}.`,
      })

      questions.push({
        id: `fx${part}-${String(k).padStart(2, '0')}`,
        part,
        isValues: part === 4,
        topic: source.topics[k % 2],
        section: source.section,
        prompt: `Fixture question ${num}?`,
        options: [option('a'), option('b'), option('c')],
        correctOptionId: 'a',
        sourceFile: source.sourceFile,
        sourceQuote: source.sourceQuote,
        keyFact: `Key fact ${num}.`,
        origin: k <= 5 ? 'official-practice' : 'generated',
        difficulty: 1,
      })
    }
  }

  return buildBank(questions)
}

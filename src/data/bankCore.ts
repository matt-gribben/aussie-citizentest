import { OPTION_IDS } from '../types'
import type { OptionId, PartNumber, Question, QuestionBank, TopicId } from '../types'

// Pure bank helpers: no Date, Math.random, window or localStorage.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOptionId(value: unknown): value is OptionId {
  return OPTION_IDS.some((id) => id === value)
}

function isPartNumber(value: unknown): value is PartNumber {
  return value === 1 || value === 2 || value === 3 || value === 4
}

/** Light structural checks only. The full rules live in scripts/validate-questions.mjs. */
function isWellFormedQuestion(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string' || value.id === '') return false
  if (!isPartNumber(value.part)) return false
  if (!Array.isArray(value.options) || value.options.length !== 3) return false

  const optionIds: unknown[] = []
  for (const option of value.options) {
    if (!isRecord(option)) return false
    optionIds.push(option.id)
  }
  if (!optionIds.every(isOptionId)) return false
  if (new Set(optionIds).size !== 3) return false
  return isOptionId(value.correctOptionId) && optionIds.includes(value.correctOptionId)
}

function compareById(a: Question, b: Question): number {
  if (a.id < b.id) return -1
  if (a.id > b.id) return 1
  return 0
}

/**
 * Accepts the values of an import.meta.glob result (each should be a QuestionFile).
 * Malformed files or questions are skipped with console.warn. Returns the questions sorted by id.
 */
export function parseQuestionModules(modules: Readonly<Record<string, unknown>>): Question[] {
  const questions: Question[] = []

  for (const [path, mod] of Object.entries(modules)) {
    if (!isRecord(mod) || mod.schemaVersion !== 1 || !Array.isArray(mod.questions)) {
      console.warn(`Skipping malformed question file: ${path}`)
      continue
    }
    const entries: readonly unknown[] = mod.questions
    entries.forEach((entry, index) => {
      if (!isWellFormedQuestion(entry)) {
        console.warn(`Skipping malformed question ${index} in ${path}`)
        return
      }
      questions.push(entry as unknown as Question)
    })
  }

  return questions.sort(compareById)
}

/** djb2 hash of the input, as unsigned base36. */
export function hashString(input: string): string {
  let hash = 5381
  for (let i = 0; i < input.length; i += 1) {
    hash = (((hash << 5) + hash) + input.charCodeAt(i)) >>> 0
  }
  return hash.toString(36)
}

/** Throws on a duplicate id. byPart has all 4 keys; byTopic has only topics that have questions. */
export function buildBank(questions: readonly Question[]): QuestionBank {
  const sorted = [...questions].sort(compareById)

  const byId = new Map<string, Question>()
  for (const question of sorted) {
    if (byId.has(question.id)) {
      throw new Error(`Duplicate question id: ${question.id}`)
    }
    byId.set(question.id, question)
  }

  const byPart: Record<PartNumber, Question[]> = { 1: [], 2: [], 3: [], 4: [] }
  const byTopic = new Map<TopicId, Question[]>()
  for (const question of sorted) {
    byPart[question.part].push(question)
    const group = byTopic.get(question.topic)
    if (group === undefined) {
      byTopic.set(question.topic, [question])
    } else {
      group.push(question)
    }
  }

  const version = hashString(
    sorted.map((question) => `${question.id}:${question.correctOptionId}`).sort().join('|'),
  )

  return { questions: sorted, byId, byPart, byTopic, version }
}

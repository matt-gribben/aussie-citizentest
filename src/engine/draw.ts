import { EXAM_RULES, PART_NUMBERS } from '../types'
import type {
  ExamConfig,
  ExamItem,
  ExamSession,
  ExamSource,
  OptionId,
  Question,
  QuestionBank,
  Rng,
  TopicId,
} from '../types'
import { makeId, shuffle } from './rng'

export class DrawError extends Error {}

export interface DrawOptions {
  readonly avoidIds?: ReadonlySet<string>
}

const NO_AVOID: ReadonlySet<string> = new Set<string>()

/**
 * Returns 20 ExamItems: 5 per part, parts in order 1..4.
 * Pool for part p: source 'random' -> every question with part p (both origins);
 * 'official-sample' -> only origin 'official-practice' with part p.
 * Throws DrawError if a pool has fewer than EXAM_RULES.questionsPerPart questions.
 */
export function drawExam(
  bank: readonly Question[],
  source: ExamSource,
  rng: Rng,
  options: DrawOptions = {},
): ExamItem[] {
  const avoidIds = options.avoidIds ?? NO_AVOID
  const perPart = EXAM_RULES.questionsPerPart
  const picked: Question[] = []

  for (const part of PART_NUMBERS) {
    const pool = bank.filter(
      (q) => q.part === part && (source === 'random' || q.origin === 'official-practice'),
    )
    if (pool.length < perPart) {
      throw new DrawError(`Part ${part} has only ${pool.length} eligible questions (need ${perPart})`)
    }

    const shuffled = shuffle(pool, rng)
    const chosen: Question[] = []
    const chosenIds = new Set<string>()
    const usedTopics = new Set<TopicId>()

    const takeWhere = (eligible: (q: Question) => boolean): void => {
      for (const q of shuffled) {
        if (chosen.length >= perPart) return
        if (chosenIds.has(q.id) || !eligible(q)) continue
        chosen.push(q)
        chosenIds.add(q.id)
        usedTopics.add(q.topic)
      }
    }

    // pass A: not avoided and topic not yet used
    takeWhere((q) => !avoidIds.has(q.id) && !usedTopics.has(q.topic))
    // pass B: not avoided
    takeWhere((q) => !avoidIds.has(q.id))
    // pass C: topic not yet used
    takeWhere((q) => !usedTopics.has(q.topic))
    // pass D: anything
    takeWhere(() => true)

    picked.push(...chosen)
  }

  // Option orders are drawn last, in final exam order, so the draw is reproducible.
  return picked.map((q) => ({ questionId: q.id, optionOrder: shuffledOptionOrder(q, rng) }))
}

/** shuffle(question.options.map(o => o.id), rng) */
export function shuffledOptionOrder(question: Question, rng: Rng): OptionId[] {
  return shuffle(
    question.options.map((o) => o.id),
    rng,
  )
}

export function createExamSession(args: {
  readonly config: ExamConfig
  readonly bank: QuestionBank
  readonly rng: Rng
  readonly now: number
  readonly avoidIds?: ReadonlySet<string>
}): ExamSession {
  const { config, bank, rng, now, avoidIds } = args
  // The id is drawn before the items.
  const id = makeId(rng, now)
  const items = drawExam(bank.questions, config.source, rng, { avoidIds })
  return {
    schemaVersion: 1,
    id,
    config,
    startedAt: now,
    durationMs: EXAM_RULES.durationMs[config.variant],
    bankVersion: bank.version,
    items,
    answers: {},
    flagged: [],
    currentIndex: 0,
    warningShown: false,
    timeoutShownAt: null,
  }
}

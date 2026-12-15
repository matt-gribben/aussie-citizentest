import type {
  AttemptRecord,
  CheckPick,
  Question,
  QuestionBank,
  QuestionStatsMap,
  ReviewItem,
  Rng,
} from '../types'

/** Items with correct === false (wrong or unanswered), in exam order; ids missing from the bank are skipped. */
export function reviewItems(attempt: AttemptRecord, bank: QuestionBank): ReviewItem[] {
  const result: ReviewItem[] = []
  attempt.items.forEach((item, index) => {
    if (item.correct) return
    const question = bank.byId.get(item.questionId)
    if (question === undefined) return
    result.push({ index, item, question })
  })
  return result
}

/** Uniform pick from a non-empty list. Consumes no rng when there is only one candidate. */
function pickOne<T>(candidates: readonly T[], rng: Rng): T {
  if (candidates.length === 1) return candidates[0] as T
  const index = Math.floor(rng() * candidates.length)
  return candidates[index] as T
}

/** Fisher-Yates shuffle of a copy; does not mutate the input. */
function shuffleWith<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = out[i] as T
    out[i] = out[j] as T
    out[j] = tmp
  }
  return out
}

/**
 * Fallback tiers; the first non-empty tier wins, and one candidate is picked uniformly with rng:
 * 1. same topic, id !== target.id, id not in excludeIds        -> kind 'same-topic'
 * 2. same topic, id !== target.id (excludeIds ignored)          -> kind 'same-topic'
 * 3. same sourceFile AND section, id !== target.id              -> kind 'same-section'
 * 4. the target itself                                           -> kind 'retry'
 */
export function pickCheckQuestion(
  target: Question,
  bank: QuestionBank,
  rng: Rng,
  excludeIds?: ReadonlySet<string>,
): CheckPick {
  const sameTopic = (bank.byTopic.get(target.topic) ?? []).filter(
    (question) => question.id !== target.id,
  )

  const tier1 = sameTopic.filter((question) => !excludeIds?.has(question.id))
  if (tier1.length > 0) {
    return { question: pickOne(tier1, rng), kind: 'same-topic' }
  }

  if (sameTopic.length > 0) {
    return { question: pickOne(sameTopic, rng), kind: 'same-topic' }
  }

  const sameSection = bank.questions.filter(
    (question) =>
      question.id !== target.id &&
      question.sourceFile === target.sourceFile &&
      question.section === target.section,
  )
  if (sameSection.length > 0) {
    return { question: pickOne(sameSection, rng), kind: 'same-section' }
  }

  return { question: target, kind: 'retry' }
}

/**
 * Up to `count` questions, preferring the least answered: shuffle the candidates with rng,
 * then stable-sort by stats[id]?.answered ?? 0 ascending, then take the first `count`.
 */
export function pickPracticeQuestions(
  candidates: readonly Question[],
  count: number,
  rng: Rng,
  stats?: QuestionStatsMap,
): Question[] {
  if (count <= 0) return []
  const answeredCount = (question: Question): number => stats?.[question.id]?.answered ?? 0
  return shuffleWith(candidates, rng)
    .sort((a, b) => answeredCount(a) - answeredCount(b))
    .slice(0, count)
}

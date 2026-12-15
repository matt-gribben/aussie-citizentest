import {
  MISTAKE_CLEAR_STREAK,
  TOPICS,
} from '../types'
import type {
  AnswerEvent,
  AttemptRecord,
  Question,
  QuestionBank,
  QuestionStat,
  QuestionStatsMap,
  TopicId,
  TopicStat,
} from '../types'

/** One event per attempt item: correct = item.correct, at = attempt.endedAt, source 'exam'. */
export function eventsFromAttempt(attempt: AttemptRecord): AnswerEvent[] {
  return attempt.items.map((item): AnswerEvent => ({
    questionId: item.questionId,
    correct: item.correct,
    at: attempt.endedAt,
    source: 'exam',
  }))
}

function freshStat(questionId: string): QuestionStat {
  return {
    questionId,
    answered: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    lastAnsweredAt: 0,
    lastWrongAt: null,
  }
}

/** Pure; returns a new map. answered += 1. Correct: correct += 1, streak += 1. Wrong: wrong += 1, streak = 0, lastWrongAt = at. lastAnsweredAt = at. */
export function applyAnswerEvents(
  stats: QuestionStatsMap,
  events: readonly AnswerEvent[],
): QuestionStatsMap {
  const next: Record<string, QuestionStat | undefined> = { ...stats }
  for (const event of events) {
    const current = next[event.questionId] ?? freshStat(event.questionId)
    const updated: QuestionStat = event.correct
      ? {
          ...current,
          answered: current.answered + 1,
          correct: current.correct + 1,
          streak: current.streak + 1,
          lastAnsweredAt: event.at,
        }
      : {
          ...current,
          answered: current.answered + 1,
          wrong: current.wrong + 1,
          streak: 0,
          lastWrongAt: event.at,
          lastAnsweredAt: event.at,
        }
    next[event.questionId] = updated
  }
  return next
}

/** stat !== undefined && stat.wrong > 0 && stat.streak < MISTAKE_CLEAR_STREAK */
export function isMistake(stat: QuestionStat | undefined): boolean {
  return stat !== undefined && stat.wrong > 0 && stat.streak < MISTAKE_CLEAR_STREAK
}

/** Bank questions that are mistakes, sorted by lastWrongAt descending (ties by id). Ids not in the bank are ignored. */
export function mistakeQuestions(stats: QuestionStatsMap, bank: QuestionBank): Question[] {
  const mistakes = bank.questions.filter((question) => isMistake(stats[question.id]))
  return mistakes.sort((a, b) => {
    const diff = (stats[b.id]?.lastWrongAt ?? 0) - (stats[a.id]?.lastWrongAt ?? 0)
    if (diff !== 0) return diff
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
}

/** One TopicStat per TOPICS key, in TOPICS declaration order, summing the stats of bank.byTopic questions. */
export function topicStats(stats: QuestionStatsMap, bank: QuestionBank): TopicStat[] {
  const topics = Object.keys(TOPICS) as TopicId[]
  return topics.map((topic) => {
    const questions = bank.byTopic.get(topic) ?? []
    let answered = 0
    let correct = 0
    for (const question of questions) {
      const stat = stats[question.id]
      if (stat === undefined) continue
      answered += stat.answered
      correct += stat.correct
    }
    return {
      topic,
      part: TOPICS[topic].part,
      label: TOPICS[topic].label,
      answered,
      correct,
      accuracy: answered === 0 ? 0 : correct / answered,
    }
  })
}

/** topicStats filtered to answered >= minAnswered (default 3) and accuracy < 1, sorted by accuracy asc, then answered desc; first `limit` (default 5). */
export function weakTopics(
  stats: QuestionStatsMap,
  bank: QuestionBank,
  opts?: { readonly minAnswered?: number; readonly limit?: number },
): TopicStat[] {
  const minAnswered = opts?.minAnswered ?? 3
  const limit = opts?.limit ?? 5
  return topicStats(stats, bank)
    .filter((stat) => stat.answered >= minAnswered && stat.accuracy < 1)
    .sort((a, b) => {
      if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy
      return b.answered - a.answered
    })
    .slice(0, limit)
}

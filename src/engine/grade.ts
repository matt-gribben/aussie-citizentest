import { EXAM_RULES, PART_NUMBERS } from '../types'
import type {
  AttemptItem,
  AttemptRecord,
  EndReason,
  ExamSession,
  GradeInput,
  GradeResult,
  PartScore,
  Question,
} from '../types'

/** Math.floor(100 * correct / total); 0 when total is 0. */
export function floorPercent(correct: number, total: number): number {
  if (total === 0) return 0
  return Math.floor((100 * correct) / total)
}

export function gradeItems(items: readonly GradeInput[]): GradeResult {
  const parts: PartScore[] = PART_NUMBERS.map((part) => {
    const inPart = items.filter((i) => i.part === part)
    return {
      part,
      correct: inPart.filter((i) => i.correct).length,
      total: inPart.length,
    }
  })

  const values = items.filter((i) => i.isValues)
  const valuesTotal = values.length
  const valuesCorrect = values.filter((i) => i.correct).length

  const totalQuestions = items.length
  const totalCorrect = items.filter((i) => i.correct).length

  const valuesPassed = valuesTotal > 0 && valuesCorrect === valuesTotal
  const overallPassed = totalCorrect * 100 >= EXAM_RULES.passPercent * totalQuestions

  return {
    parts,
    valuesCorrect,
    valuesTotal,
    valuesPercent: floorPercent(valuesCorrect, valuesTotal),
    totalCorrect,
    totalQuestions,
    overallPercent: floorPercent(totalCorrect, totalQuestions),
    valuesPassed,
    overallPassed,
    passed: valuesPassed && overallPassed,
  }
}

/**
 * Builds the AttemptRecord. An item is correct iff answers[questionId] === question.correctOptionId;
 * unanswered gives chosenOptionId null and correct false. Throws if a questionId is missing from bankById.
 * endedAt = now; elapsedMs = clamp(now - startedAt, 0, durationMs); review = {}.
 */
export function finishExam(
  session: ExamSession,
  bankById: ReadonlyMap<string, Question>,
  now: number,
  endReason: EndReason,
): AttemptRecord {
  const flagged = new Set<string>(session.flagged)

  const items: AttemptItem[] = session.items.map((entry) => {
    const question = bankById.get(entry.questionId)
    if (!question) {
      throw new Error(`Exam session references unknown question id "${entry.questionId}"`)
    }
    const chosenOptionId = session.answers[entry.questionId] ?? null
    return {
      questionId: entry.questionId,
      part: question.part,
      topic: question.topic,
      isValues: question.isValues,
      optionOrder: entry.optionOrder,
      chosenOptionId,
      correctOptionId: question.correctOptionId,
      correct: chosenOptionId === question.correctOptionId,
      flagged: flagged.has(entry.questionId),
    }
  })

  const grade = gradeItems(
    items.map((i) => ({ part: i.part, isValues: i.isValues, correct: i.correct })),
  )

  return {
    schemaVersion: 1,
    id: session.id,
    config: session.config,
    startedAt: session.startedAt,
    endedAt: now,
    elapsedMs: Math.min(Math.max(now - session.startedAt, 0), session.durationMs),
    durationMs: session.durationMs,
    endReason,
    bankVersion: session.bankVersion,
    items,
    grade,
    review: {},
  }
}

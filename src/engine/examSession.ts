import { EXAM_RULES, OPTION_IDS } from '../types'
import type {
  ExamAction,
  ExamItem,
  ExamSession,
  OptionId,
  Question,
  QuestionStatus,
} from '../types'

function findItem(session: ExamSession, questionId: string): ExamItem | undefined {
  return session.items.find((item) => item.questionId === questionId)
}

function clampIndex(index: number, length: number): number {
  const max = Math.max(0, length - 1)
  return Math.min(Math.max(index, 0), max)
}

/** Pure. Returns the SAME object when the action changes nothing. The rules are in §6.E2. */
export function examReducer(session: ExamSession, action: ExamAction): ExamSession {
  switch (action.type) {
    case 'answer': {
      if (isLocked(session)) {
        return session
      }
      const item = findItem(session, action.questionId)
      if (!item || !item.optionOrder.includes(action.optionId)) {
        return session
      }
      if (session.answers[action.questionId] === action.optionId) {
        return session
      }
      return {
        ...session,
        answers: { ...session.answers, [action.questionId]: action.optionId },
      }
    }

    case 'toggleFlag': {
      if (isLocked(session) || !findItem(session, action.questionId)) {
        return session
      }
      const flagged = session.flagged.includes(action.questionId)
        ? session.flagged.filter((id) => id !== action.questionId)
        : [...session.flagged, action.questionId]
      return { ...session, flagged }
    }

    case 'goTo': {
      if (!Number.isInteger(action.index)) {
        return session
      }
      const index = clampIndex(action.index, session.items.length)
      if (index === session.currentIndex) {
        return session
      }
      return { ...session, currentIndex: index }
    }

    case 'next':
      return examReducer(session, { type: 'goTo', index: session.currentIndex + 1 })

    case 'prev':
      return examReducer(session, { type: 'goTo', index: session.currentIndex - 1 })

    case 'markWarningShown': {
      if (session.warningShown) {
        return session
      }
      return { ...session, warningShown: true }
    }

    case 'markTimeoutShown': {
      if (session.timeoutShownAt !== null) {
        return session
      }
      return { ...session, timeoutShownAt: action.at, warningShown: true }
    }

    default:
      return session
  }
}

export function answeredCount(session: ExamSession): number {
  return session.items.reduce(
    (count, item) => (session.answers[item.questionId] !== undefined ? count + 1 : count),
    0,
  )
}

/** answeredCount === items.length and not locked */
export function canSubmit(session: ExamSession): boolean {
  return answeredCount(session) === session.items.length && !isLocked(session)
}

/** 'flagged' if flagged, else 'answered' if answered, else 'not-started' */
export function questionStatus(session: ExamSession, index: number): QuestionStatus {
  const item = session.items[index]
  if (!item) {
    return 'not-started'
  }
  if (session.flagged.includes(item.questionId)) {
    return 'flagged'
  }
  if (session.answers[item.questionId] !== undefined) {
    return 'answered'
  }
  return 'not-started'
}

/** timeoutShownAt !== null */
export function isLocked(session: ExamSession): boolean {
  return session.timeoutShownAt !== null
}

// ---------------------------------------------------------------------------
// validateSession helpers (narrowing only, no exceptions)
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isArray(value: unknown): value is readonly unknown[] {
  return Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isOptionId(value: unknown): value is OptionId {
  return typeof value === 'string' && (OPTION_IDS as readonly string[]).includes(value)
}

function isPermutationOf(order: readonly unknown[], expected: readonly OptionId[]): boolean {
  if (order.length !== expected.length) {
    return false
  }
  const seen = new Set<string>()
  for (const id of order) {
    if (!isOptionId(id) || seen.has(id) || !expected.includes(id)) {
      return false
    }
    seen.add(id)
  }
  return true
}

/**
 * Validates an unknown value loaded from storage. It returns null unless all of these hold:
 * - schemaVersion === 1, and every field has the right type;
 * - items.length === EXAM_RULES.totalQuestions, and every questionId exists in bankById;
 * - every optionOrder is a permutation of that question's option ids;
 * - every answer key is an item questionId with a valid OptionId;
 * - currentIndex is in range.
 */
export function validateSession(value: unknown, bankById: ReadonlyMap<string, Question>): ExamSession | null {
  if (!isRecord(value)) {
    return null
  }
  if (value.schemaVersion !== 1 || typeof value.id !== 'string' || typeof value.bankVersion !== 'string') {
    return null
  }

  const config = value.config
  if (
    !isRecord(config) ||
    (config.variant !== 'standard' && config.variant !== 'assisted') ||
    (config.source !== 'random' && config.source !== 'official-sample')
  ) {
    return null
  }

  if (!isFiniteNumber(value.startedAt) || !isFiniteNumber(value.durationMs)) {
    return null
  }

  if (!isArray(value.items) || value.items.length !== EXAM_RULES.totalQuestions) {
    return null
  }
  const itemIds = new Set<string>()
  for (const rawItem of value.items) {
    if (!isRecord(rawItem) || typeof rawItem.questionId !== 'string' || !isArray(rawItem.optionOrder)) {
      return null
    }
    const question = bankById.get(rawItem.questionId)
    if (!question || itemIds.has(rawItem.questionId)) {
      return null
    }
    const expected = question.options.map((option) => option.id)
    if (!isPermutationOf(rawItem.optionOrder, expected)) {
      return null
    }
    itemIds.add(rawItem.questionId)
  }

  const answers = value.answers
  if (!isRecord(answers)) {
    return null
  }
  for (const [questionId, optionId] of Object.entries(answers)) {
    if (!itemIds.has(questionId) || !isOptionId(optionId)) {
      return null
    }
  }

  if (!isArray(value.flagged) || !value.flagged.every((id) => typeof id === 'string')) {
    return null
  }

  if (
    !isFiniteNumber(value.currentIndex) ||
    !Number.isInteger(value.currentIndex) ||
    value.currentIndex < 0 ||
    value.currentIndex >= value.items.length
  ) {
    return null
  }

  if (typeof value.warningShown !== 'boolean') {
    return null
  }

  if (value.timeoutShownAt !== null && !isFiniteNumber(value.timeoutShownAt)) {
    return null
  }

  return value as unknown as ExamSession
}

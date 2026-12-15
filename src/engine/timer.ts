import { EXAM_RULES } from '../types'
import type { ExamSession } from '../types'

/** clamp(durationMs - (now - startedAt), 0, durationMs) */
export function remainingMs(session: Pick<ExamSession, 'startedAt' | 'durationMs'>, now: number): number {
  const elapsed = now - session.startedAt
  const left = session.durationMs - elapsed
  return Math.min(Math.max(left, 0), session.durationMs)
}

/** "HH:MM:SS". Rounds UP to whole seconds; negative values give "00:00:00". 2_700_000 -> "00:45:00", 599_001 -> "00:10:00". */
export function formatHMS(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
}

export type TimerEvent = 'none' | 'warning' | 'timeout' | 'auto-submit'

/**
 * Checked in this order:
 * 1. timeoutShownAt !== null: 'auto-submit' if now - timeoutShownAt >= EXAM_RULES.autoSubmitGraceMs, else 'none'
 * 2. remainingMs <= 0: 'timeout'
 * 3. !warningShown && remainingMs <= EXAM_RULES.warningAtMs: 'warning'  (a crossing, not equality: ticks can skip)
 * 4. otherwise 'none'
 */
export function timerEvent(session: ExamSession, now: number): TimerEvent {
  if (session.timeoutShownAt !== null) {
    return now - session.timeoutShownAt >= EXAM_RULES.autoSubmitGraceMs ? 'auto-submit' : 'none'
  }
  const remaining = remainingMs(session, now)
  if (remaining <= 0) {
    return 'timeout'
  }
  if (!session.warningShown && remaining <= EXAM_RULES.warningAtMs) {
    return 'warning'
  }
  return 'none'
}

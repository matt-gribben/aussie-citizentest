import { EXAM_RULES } from '../types'
import type { ExamSession } from '../types'
import { formatHMS, remainingMs, timerEvent } from './timer'

const START = 1_000_000

function makeSession(overrides: Partial<ExamSession> = {}): ExamSession {
  return {
    schemaVersion: 1,
    id: 'timer-test',
    config: { variant: 'standard', source: 'random' },
    startedAt: START,
    durationMs: EXAM_RULES.durationMs.standard,
    bankVersion: 'v-test',
    items: [],
    answers: {},
    flagged: [],
    currentIndex: 0,
    warningShown: false,
    timeoutShownAt: null,
    ...overrides,
  }
}

/** The moment at which `remaining` ms are left in a session of `durationMs`. */
function atRemaining(durationMs: number, remaining: number): number {
  return START + durationMs - remaining
}

describe('formatHMS', () => {
  it('formats whole durations', () => {
    expect(formatHMS(2_700_000)).toBe('00:45:00')
    expect(formatHMS(5_400_000)).toBe('01:30:00')
  })

  it('rounds up to whole seconds', () => {
    expect(formatHMS(599_001)).toBe('00:10:00')
    expect(formatHMS(1)).toBe('00:00:01')
  })

  it('clamps zero and negative values to zero', () => {
    expect(formatHMS(0)).toBe('00:00:00')
    expect(formatHMS(-5)).toBe('00:00:00')
  })
})

describe('remainingMs', () => {
  it('is the full duration at the start', () => {
    expect(remainingMs(makeSession(), START)).toBe(EXAM_RULES.durationMs.standard)
  })

  it('clamps at the top when now is before startedAt', () => {
    expect(remainingMs(makeSession(), START - 10_000)).toBe(EXAM_RULES.durationMs.standard)
  })

  it('clamps at zero when far past the end', () => {
    expect(remainingMs(makeSession(), START + 10 * EXAM_RULES.durationMs.standard)).toBe(0)
  })
})

describe('timerEvent (45-minute session)', () => {
  const duration = EXAM_RULES.durationMs.standard

  it('is none at the start', () => {
    expect(timerEvent(makeSession(), START)).toBe('none')
  })

  it('warns at exactly 10 minutes remaining', () => {
    expect(timerEvent(makeSession(), atRemaining(duration, 600_000))).toBe('warning')
  })

  it('warns when the remaining time crosses 10 minutes between ticks', () => {
    expect(timerEvent(makeSession(), atRemaining(duration, 590_000))).toBe('warning')
  })

  it('is none once the warning has been shown', () => {
    const session = makeSession({ warningShown: true })
    expect(timerEvent(session, atRemaining(duration, 590_000))).toBe('none')
  })

  it('times out at zero remaining', () => {
    expect(timerEvent(makeSession(), atRemaining(duration, 0))).toBe('timeout')
  })

  it('times out when far past the end', () => {
    expect(timerEvent(makeSession(), START + 10 * duration)).toBe('timeout')
  })

  it('is none just before the grace period ends, then auto-submits', () => {
    const timeoutShownAt = atRemaining(duration, 0)
    const session = makeSession({ timeoutShownAt, warningShown: true })
    expect(timerEvent(session, timeoutShownAt + EXAM_RULES.autoSubmitGraceMs - 1)).toBe('none')
    expect(timerEvent(session, timeoutShownAt + EXAM_RULES.autoSubmitGraceMs)).toBe('auto-submit')
  })

  it('reports timeout, not warning, when resuming with zero remaining and the warning never shown', () => {
    expect(timerEvent(makeSession({ warningShown: false }), START + duration + 60_000)).toBe('timeout')
  })
})

describe('timerEvent (90-minute assisted session)', () => {
  const duration = EXAM_RULES.durationMs.assisted

  it('warns at 80 minutes elapsed', () => {
    const session = makeSession({ durationMs: duration, config: { variant: 'assisted', source: 'random' } })
    expect(timerEvent(session, START + 80 * 60_000)).toBe('warning')
    expect(timerEvent(session, START + 80 * 60_000 - 1)).toBe('none')
  })
})

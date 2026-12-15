import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ExamPage } from './ExamPage'
import { ExamStartPage } from './ExamStartPage'
import { makeFixtureBank } from '../test/fixtures'
import { createExamSession } from '../engine/draw'
import { createRng } from '../engine/rng'
import { validateSession } from '../engine/examSession'
import { storage } from '../storage/storage'
import { PARTS } from '../types'
import type { ExamSession, Navigate, QuestionBank } from '../types'

const MINUTE = 60_000
const START = 1_700_000_000_000

const bank: QuestionBank = makeFixtureBank()
let now = START
const clock = () => now

function newSession(source: 'random' | 'official-sample' = 'random'): ExamSession {
  return createExamSession({
    config: { variant: 'standard', source },
    bank,
    rng: createRng(1),
    now: START,
  })
}

function saveNewSession(): ExamSession {
  const session = newSession()
  storage.saveSession(session)
  return session
}

function tick(ms: number) {
  act(() => {
    now += ms
    vi.advanceTimersByTime(250)
  })
}

beforeEach(() => {
  localStorage.clear()
  now = START
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ExamStartPage', () => {
  it('starts with the defaults, saves a 20-item session and navigates to exam', () => {
    const navigate = vi.fn<Navigate>()
    render(<ExamStartPage navigate={navigate} bank={bank} clock={clock} rng={createRng(3)} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Practice citizenship test' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Start test' }))

    const saved = validateSession(storage.loadSession(), bank.byId)
    expect(saved).not.toBeNull()
    expect(saved?.items).toHaveLength(20)
    expect(saved?.durationMs).toBe(45 * MINUTE)
    expect(navigate).toHaveBeenCalledWith({ name: 'exam' })
  })

  it('uses a 90 minute duration for the assisted test', () => {
    render(<ExamStartPage navigate={vi.fn()} bank={bank} clock={clock} rng={createRng(3)} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Assisted test (90 minutes)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start test' }))

    const saved = validateSession(storage.loadSession(), bank.byId)
    expect(saved?.durationMs).toBe(5_400_000)
    expect(saved?.config.variant).toBe('assisted')
  })

  it('draws only official question ids for the official sample', () => {
    render(<ExamStartPage navigate={vi.fn()} bank={bank} clock={clock} rng={createRng(3)} />)
    fireEvent.click(screen.getByRole('radio', { name: 'The 20 official practice questions' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start test' }))

    const saved = validateSession(storage.loadSession(), bank.byId)
    expect(saved?.items.length).toBe(20)
    for (const item of saved?.items ?? []) {
      expect(item.questionId).toMatch(/^fx\d-0[1-5]$/)
      expect(bank.byId.get(item.questionId)?.origin).toBe('official-practice')
    }
  })

  it('shows Resume test when a session is in progress', () => {
    saveNewSession()
    render(<ExamStartPage navigate={vi.fn()} bank={bank} clock={clock} rng={createRng(3)} />)
    expect(screen.getByRole('button', { name: 'Resume test' })).toBeInTheDocument()
    expect(screen.getByText(/You have a test in progress \(0 of 20 answered, time remaining 00:45:00\)/)).toBeInTheDocument()
  })

  it('shows a discard confirmation and clears the session on Discard', () => {
    saveNewSession()
    render(<ExamStartPage navigate={vi.fn()} bank={bank} clock={clock} rng={createRng(3)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Discard test' }))
    const dialog = screen.getByRole('dialog', { name: 'Discard this test?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard' }))
    expect(storage.loadSession()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Resume test' })).not.toBeInTheDocument()
  })
})

describe('ExamPage', () => {
  it('shows No test in progress when there is no session', () => {
    render(<ExamPage navigate={vi.fn()} bank={bank} clock={clock} tickMs={250} />)
    expect(screen.getByRole('heading', { level: 1, name: 'No test in progress' })).toBeInTheDocument()
  })

  it('renders Q1 with the part label, counter and remaining time', () => {
    const session = saveNewSession()
    render(<ExamPage navigate={vi.fn()} bank={bank} clock={clock} tickMs={250} />)
    const question = bank.byId.get(session.items[0]?.questionId ?? '')
    expect(question).toBeDefined()
    expect(screen.getByText(PARTS[1].label)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Question 1' })).toBeInTheDocument()
    expect(screen.getByText('0 of 20 questions answered')).toBeInTheDocument()
    expect(screen.getByText('Time remaining: 00:45:00')).toBeInTheDocument()
  })

  it('updates the counter and the sidebar status when answering', () => {
    saveNewSession()
    render(<ExamPage navigate={vi.fn()} bank={bank} clock={clock} tickMs={250} />)
    fireEvent.click(screen.getAllByRole('radio')[0] as HTMLElement)

    expect(screen.getByText('1 of 20 questions answered')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Question list' })
    expect(within(nav).getAllByRole('button')[0]).toHaveTextContent('Answered')
  })

  it('marks an item for review from the Review later checkbox', () => {
    saveNewSession()
    render(<ExamPage navigate={vi.fn()} bank={bank} clock={clock} tickMs={250} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Review later' }))
    const nav = screen.getByRole('navigation', { name: 'Question list' })
    expect(within(nav).getAllByRole('button')[0]).toHaveTextContent('Marked for review')
  })

  it('hides Previous on Q1 and Next on Q20', () => {
    saveNewSession()
    render(<ExamPage navigate={vi.fn()} bank={bank} clock={clock} tickMs={250} />)
    expect(screen.queryByRole('button', { name: 'Previous' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Question list' })
    fireEvent.click(within(nav).getByRole('button', { name: /Question 20/ }))
    expect(screen.getByRole('heading', { level: 2, name: 'Question 20' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeInTheDocument()
  })

  it('enables Submit only at 20 answers, and Yes saves the attempt and navigates to results', () => {
    const session = newSession()
    const answersFor = (count: number): ExamSession['answers'] => {
      const answers: Record<string, 'a'> = {}
      for (const item of session.items.slice(0, count)) {
        answers[item.questionId] = 'a'
      }
      return answers
    }
    const navigate = vi.fn<Navigate>()

    storage.saveSession({ ...session, answers: answersFor(19) })
    const first = render(<ExamPage navigate={navigate} bank={bank} clock={clock} tickMs={250} />)
    expect(screen.getByText('19 of 20 questions answered')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled()
    first.unmount()

    storage.saveSession({ ...session, answers: answersFor(20) })
    render(<ExamPage navigate={navigate} bank={bank} clock={clock} tickMs={250} />)
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    const dialog = screen.getByRole('dialog', { name: 'Warning' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Yes' }))

    expect(navigate).toHaveBeenCalledTimes(1)
    const call = navigate.mock.calls[0]?.[0]
    expect(call?.name).toBe('results')
    const attemptId = call && call.name === 'results' ? call.attemptId : ''
    expect(attemptId).toBe(session.id)
    expect(storage.getAttempt(attemptId)).not.toBeNull()
    expect(storage.loadSession()).toBeNull()
  })

  it('shows the 10 minute warning exactly once', () => {
    vi.useFakeTimers()
    saveNewSession()
    render(<ExamPage navigate={vi.fn()} bank={bank} clock={clock} tickMs={250} />)
    tick(36 * MINUTE)
    const dialog = screen.getByRole('alertdialog', { name: 'Warning' })
    expect(within(dialog).getByText('The time limit of this assessment will be reached in 10 minutes.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }))
    tick(1_000)
    expect(screen.queryByRole('alertdialog', { name: 'Warning' })).not.toBeInTheDocument()
  })

  it('shows the timeout modal and locks answers after 45 minutes', () => {
    vi.useFakeTimers()
    saveNewSession()
    render(<ExamPage navigate={vi.fn()} bank={bank} clock={clock} tickMs={250} />)
    tick(46 * MINUTE)
    expect(screen.getByText('The assessment time limit has expired. It will now continue automatically.')).toBeInTheDocument()
    expect(screen.getByText(/Continuing in \d+ seconds\./)).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    for (const radio of radios) {
      expect(radio).toBeDisabled()
    }
  })

  it('auto-finishes 30 seconds after the timeout with reason timeout', () => {
    vi.useFakeTimers()
    saveNewSession()
    const navigate = vi.fn<Navigate>()
    render(<ExamPage navigate={navigate} bank={bank} clock={clock} tickMs={250} />)
    tick(45 * MINUTE)
    expect(navigate).not.toHaveBeenCalled()
    tick(30_000)
    expect(navigate).toHaveBeenCalledTimes(1)
    const call = navigate.mock.calls[0]?.[0]
    expect(call?.name).toBe('results')
    const attemptId = call && call.name === 'results' ? call.attemptId : ''
    const attempt = storage.getAttempt(attemptId)
    expect(attempt?.endReason).toBe('timeout')
    expect(attempt?.items.every((item) => item.correct === false)).toBe(true)
    expect(storage.loadSession()).toBeNull()
  })

  it('times out at once when a resumed session is already expired', () => {
    vi.useFakeTimers()
    const session = newSession()
    storage.saveSession({ ...session, startedAt: START - 50 * MINUTE })
    const navigate = vi.fn<Navigate>()
    render(<ExamPage navigate={navigate} bank={bank} clock={clock} tickMs={250} />)
    expect(screen.getByText('The assessment time limit has expired. It will now continue automatically.')).toBeInTheDocument()
  })
})

import { fireEvent, render, screen, within } from '@testing-library/react'
import { createExamSession } from '../engine/draw'
import { examReducer } from '../engine/examSession'
import { finishExam } from '../engine/grade'
import { createRng } from '../engine/rng'
import { storage } from '../storage/storage'
import { makeFixtureBank } from '../test/fixtures'
import { PARTS } from '../types'
import type { AttemptRecord, EndReason, ExamConfig, Navigate } from '../types'
import { ResultsPage } from './ResultsPage'

const START = 1_000_000
const bank = makeFixtureBank(8)

/**
 * Builds a finished attempt through the real engine. Item indices (0-based, exam order)
 * listed in `wrong` get a wrong option; every other item gets the correct option "a".
 * Items 0-4 are Part 1, 5-9 Part 2, 10-14 Part 3 and 15-19 Part 4 (values).
 */
function buildAttempt(
  wrong: readonly number[],
  opts: { endReason?: EndReason; elapsedMs?: number; config?: ExamConfig } = {},
): AttemptRecord {
  const config: ExamConfig = opts.config ?? { variant: 'standard', source: 'random' }
  let session = createExamSession({ config, bank, rng: createRng(7), now: START })
  session.items.forEach((item, index) => {
    session = examReducer(session, {
      type: 'answer',
      questionId: item.questionId,
      optionId: wrong.includes(index) ? 'b' : 'a',
    })
  })
  const now = START + (opts.elapsedMs ?? 12 * 60_000)
  return finishExam(session, bank.byId, now, opts.endReason ?? 'submitted')
}

function renderResults(attemptId: string, navigate: Navigate = vi.fn()) {
  return render(<ResultsPage attemptId={attemptId} navigate={navigate} />)
}

beforeEach(() => {
  localStorage.clear()
})

describe('ResultsPage', () => {
  it('shows a pass with full marks and no review button', () => {
    const attempt = buildAttempt([])
    storage.saveAttempt(attempt)

    renderResults(attempt.id)

    expect(screen.getByRole('heading', { level: 1, name: 'Test result' })).toBeInTheDocument()
    expect(screen.getByText('TEST RESULT: PASS')).toBeInTheDocument()
    expect(screen.getByText('Correct Australian values questions: 5/5 (100%)')).toBeInTheDocument()
    expect(screen.getByText('Overall mark: 20/20 (100%)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Review & learn/ })).not.toBeInTheDocument()
    expect(screen.getByText('You answered every question correctly.')).toBeInTheDocument()
    expect(screen.queryByText(/You did not answer/)).not.toBeInTheDocument()
  })

  it('shows a fail with 4/5 values and 17/20 overall, the reason and a review button', () => {
    // Items 0 and 1 (Part 1) and 15 (Part 4, a values question) are wrong: 4/5 values, 17/20 overall.
    const attempt = buildAttempt([0, 1, 15])
    storage.saveAttempt(attempt)
    const navigate = vi.fn()

    renderResults(attempt.id, navigate)

    expect(screen.getByText('TEST RESULT: FAIL')).toBeInTheDocument()
    expect(screen.getByText('Correct Australian values questions: 4/5 (80%)')).toBeInTheDocument()
    expect(screen.getByText('Overall mark: 17/20 (85%)')).toBeInTheDocument()
    expect(
      screen.getByText('You did not answer all 5 Australian values questions correctly.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Your overall mark was below 15/20.')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Review & learn (3 questions)' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'review', attemptId: attempt.id })
  })

  it('shows the overall-mark reason and the floored percentage for 13/20', () => {
    // Items 0-6 wrong: values 5/5 (passed), overall 13/20 = 65%.
    const attempt = buildAttempt([0, 1, 2, 3, 4, 5, 6])
    storage.saveAttempt(attempt)

    renderResults(attempt.id)

    expect(screen.getByText('TEST RESULT: FAIL')).toBeInTheDocument()
    expect(screen.getByText('Overall mark: 13/20 (65%)')).toBeInTheDocument()
    expect(screen.getByText('Your overall mark was below 15/20.')).toBeInTheDocument()
    expect(screen.queryByText(/You did not answer all/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review & learn (7 questions)' })).toBeInTheDocument()
  })

  it('renders the result table with one row per part and its label', () => {
    const attempt = buildAttempt([0])
    storage.saveAttempt(attempt)

    renderResults(attempt.id)

    const table = screen.getByRole('table', { name: 'Result details' })
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    for (const part of [1, 2, 3, 4] as const) {
      expect(within(table).getByRole('rowheader', { name: PARTS[part].label })).toBeInTheDocument()
    }
    expect(within(table).getByText('4/5')).toBeInTheDocument()
    expect(within(table).getAllByText('5/5')).toHaveLength(3)
  })

  it('shows the official pass rule text', () => {
    const attempt = buildAttempt([])
    storage.saveAttempt(attempt)

    renderResults(attempt.id)

    expect(
      screen.getByText(
        'To pass the test, you must get 5/5 (100%) in the Australian values questions and at least 15/20 (75%) correct in the overall mark.',
      ),
    ).toBeInTheDocument()
  })

  it('shows "Result not found" for an unknown id and goes home from its button', () => {
    const navigate = vi.fn()

    renderResults('no-such-attempt', navigate)

    expect(screen.getByRole('heading', { level: 1, name: 'Result not found' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'home' })
  })

  it('appends "Time expired" for a timeout attempt', () => {
    const attempt = buildAttempt([], { endReason: 'timeout', elapsedMs: 45 * 60_000 })
    storage.saveAttempt(attempt)

    renderResults(attempt.id)

    expect(screen.getByText(/Time expired/)).toBeInTheDocument()
    expect(
      screen.getByText('Standard test · Random questions · Time taken 00:45:00 · Time expired'),
    ).toBeInTheDocument()
  })

  it('does not show "Time expired" for a submitted attempt', () => {
    const attempt = buildAttempt([])
    storage.saveAttempt(attempt)

    renderResults(attempt.id)

    expect(screen.queryByText(/Time expired/)).not.toBeInTheDocument()
  })

  it('navigates from the secondary buttons', () => {
    const attempt = buildAttempt([])
    storage.saveAttempt(attempt)
    const navigate = vi.fn()

    renderResults(attempt.id, navigate)

    fireEvent.click(screen.getByRole('button', { name: 'Take another test' }))
    expect(navigate).toHaveBeenLastCalledWith({ name: 'exam-start' })
    fireEvent.click(screen.getByRole('button', { name: 'View history' }))
    expect(navigate).toHaveBeenLastCalledWith({ name: 'history' })
    fireEvent.click(screen.getByRole('button', { name: 'Back to home' }))
    expect(navigate).toHaveBeenLastCalledWith({ name: 'home' })
  })
})

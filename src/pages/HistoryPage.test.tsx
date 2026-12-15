import { fireEvent, render, screen, within } from '@testing-library/react'
import { gradeItems } from '../engine/grade'
import { makeFixtureBank } from '../test/fixtures'
import { storage } from '../storage/storage'
import { EXAM_RULES, PART_NUMBERS } from '../types'
import type {
  AttemptItem,
  AttemptRecord,
  Navigate,
  QuestionBank,
  QuestionStatsMap,
} from '../types'
import { HistoryPage } from './HistoryPage'

const bank: QuestionBank = makeFixtureBank(8)

/**
 * Five questions per part from the fixture bank. The first `wrongCount` questions of
 * parts 1 to 3 are answered wrongly; all Part 4 (values) questions are correct so the
 * attempt can pass overall.
 */
function makeAttempt(id: string, endedAt: number, wrongCount: number): AttemptRecord {
  const questions = PART_NUMBERS.flatMap((part) =>
    Array.from({ length: 5 }, (_, k) => bank.byId.get(`fx${part}-${String(k + 1).padStart(2, '0')}`)),
  )
  const items: AttemptItem[] = questions.map((question, index) => {
    if (question === undefined) throw new Error('fixture question missing')
    const correct = index >= wrongCount || question.part === 4
    return {
      questionId: question.id,
      part: question.part,
      topic: question.topic,
      isValues: question.isValues,
      optionOrder: ['a', 'b', 'c'],
      chosenOptionId: correct ? 'a' : 'b',
      correctOptionId: question.correctOptionId,
      correct,
      flagged: false,
    }
  })
  return {
    schemaVersion: 1,
    id,
    config: { variant: 'standard', source: 'random' },
    startedAt: endedAt - 600_000,
    endedAt,
    elapsedMs: 600_000,
    durationMs: EXAM_RULES.durationMs.standard,
    endReason: 'submitted',
    bankVersion: bank.version,
    items,
    grade: gradeItems(items.map((item) => ({ part: item.part, isValues: item.isValues, correct: item.correct }))),
    review: {},
  }
}

function renderPage(navigate: Navigate = vi.fn<Navigate>()) {
  render(<HistoryPage navigate={navigate} bank={bank} />)
  return navigate
}

beforeEach(() => {
  localStorage.clear()
})

describe('HistoryPage', () => {
  it('shows the empty state with a link to take a test', () => {
    const navigate = renderPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Your history' })).toBeInTheDocument()
    expect(screen.getByText('No tests yet. Your results and progress will appear here.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Take a practice test' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'exam-start' })
  })

  it('summarises two saved attempts and lists them newest first', () => {
    const older = makeAttempt('older', 1_700_000_000_000, 6)
    const newer = makeAttempt('newer', 1_800_000_000_000, 4)
    storage.saveAttempt(older)
    storage.saveAttempt(newer)

    renderPage()

    const summaryTaken = screen.getByText('Tests taken').nextElementSibling
    const summaryPassed = screen.getByText('Passed').nextElementSibling
    expect(summaryTaken).toHaveTextContent(/^2$/)
    expect(summaryPassed).toHaveTextContent(/^1$/)

    const table = screen.getByRole('table', { name: 'Past tests' })
    const rows = within(table).getAllByRole('row')
    // Header row plus two data rows.
    expect(rows).toHaveLength(3)
    expect(rows[1]).toHaveTextContent('PASS')
    expect(rows[1]).toHaveTextContent('16/20 (80%)')
    expect(rows[2]).toHaveTextContent('FAIL')
    expect(rows[2]).toHaveTextContent('14/20 (70%)')
  })

  it('shows Review only for the attempt with wrong answers and opens it', () => {
    const passing = makeAttempt('pass', 1_800_000_000_000, 0)
    const failing = makeAttempt('fail', 1_700_000_000_000, 6)
    storage.saveAttempt(passing)
    storage.saveAttempt(failing)

    const navigate = renderPage()

    const reviewButtons = screen.getAllByRole('button', { name: 'Review' })
    expect(reviewButtons).toHaveLength(1)

    const table = screen.getByRole('table', { name: 'Past tests' })
    const failRow = within(table).getAllByRole('row')[2]
    expect(failRow).toBeDefined()
    if (failRow === undefined) return
    fireEvent.click(within(failRow).getByRole('button', { name: 'Review' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'review', attemptId: 'fail' })
  })

  it('shows the percentage of a weak topic and offers to study its part', () => {
    // Topic "Australia Day" (part 1) gets fx1-01 (k = 1, odd), so this seeds 3 of 4 correct.
    const stats: QuestionStatsMap = {
      'fx1-01': {
        questionId: 'fx1-01',
        answered: 4,
        correct: 3,
        wrong: 1,
        streak: 0,
        lastAnsweredAt: 1,
        lastWrongAt: 1,
      },
    }
    storage.saveStats(stats)

    const navigate = renderPage()

    expect(screen.getByText('Topics to work on')).toBeInTheDocument()
    expect(screen.getByText('75% correct (3/4)')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Study this part' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'study', part: 1 })
  })

  it('clears history after confirming and empties the page', () => {
    storage.saveAttempt(makeAttempt('only', 1_800_000_000_000, 4))
    storage.saveStats({
      'fx1-01': {
        questionId: 'fx1-01',
        answered: 1,
        correct: 1,
        wrong: 0,
        streak: 1,
        lastAnsweredAt: 1,
        lastWrongAt: null,
      },
    })

    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Clear history?' })
    expect(
      within(dialog).getByText('This deletes all past test results and your learning progress. It cannot be undone.'),
    ).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear history' }))

    expect(screen.getByText('No tests yet. Your results and progress will appear here.')).toBeInTheDocument()
    expect(storage.listAttempts()).toHaveLength(0)
    expect(storage.loadStats()).toEqual({})
  })
})

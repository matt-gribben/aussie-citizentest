import { fireEvent, render, screen } from '@testing-library/react'
import { createRng } from '../engine/rng'
import { applyAnswerEvents } from '../engine/stats'
import { storage } from '../storage/storage'
import { makeFixtureBank } from '../test/fixtures'
import type { QuestionStat } from '../types'
import { MistakesPage } from './MistakesPage'
import { StudyPage } from './StudyPage'

vi.mock('../engine/stats', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/stats')>()
  return { ...actual, applyAnswerEvents: vi.fn(actual.applyAnswerEvents) }
})

const bank = makeFixtureBank(8)

/** The fixture prompt is "Fixture question 1.3?"; its correct option text is "Correct answer 1.3.". */
function currentNumber(): string {
  const heading = screen.getByRole('heading', { level: 2 })
  const match = /Fixture question (\d+\.\d+)\?/.exec(heading.textContent ?? '')
  if (match === null) throw new Error(`Not a fixture question: ${heading.textContent ?? ''}`)
  return match[1] ?? ''
}

function pickOption(text: string): void {
  fireEvent.click(screen.getByLabelText(text))
}

function checkAnswer(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }))
}

function nextOrSummary(): void {
  fireEvent.click(screen.getByRole('button', { name: /^(Next question|See summary)$/ }))
}

function seedStat(questionId: string, overrides: Partial<QuestionStat> = {}): void {
  const stat: QuestionStat = {
    questionId,
    answered: 1,
    correct: 0,
    wrong: 1,
    streak: 0,
    lastAnsweredAt: 1000,
    lastWrongAt: 1000,
    ...overrides,
  }
  storage.saveStats({ [questionId]: stat })
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('StudyPage (no part)', () => {
  it('shows four part cards and navigates to the chosen part', () => {
    const navigate = vi.fn()
    render(<StudyPage part={null} navigate={navigate} bank={bank} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Study by part' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Study Part \d$/ })).toHaveLength(4)
    expect(screen.getAllByText('Not started yet')).toHaveLength(4)

    fireEvent.click(screen.getByRole('button', { name: 'Study Part 2' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'study', part: 2 })
  })
})

describe('StudyPage (part 1)', () => {
  function renderPart1() {
    const navigate = vi.fn()
    const clock = () => 1000
    render(
      <StudyPage part={1} navigate={navigate} bank={bank} clock={clock} rng={createRng(7)} />,
    )
    return { navigate }
  }

  it('offers the fixture topics in the topic select', () => {
    renderPart1()
    expect(screen.getByRole('option', { name: 'All topics' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Anzac Day (4)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Australia Day (4)' })).toBeInTheDocument()
  })

  it('starts with 10 questions but only 8 exist, and records a correct answer with source study', () => {
    renderPart1()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.getByText('Question 1 of 8')).toBeInTheDocument()

    pickOption(`Correct answer ${currentNumber()}.`)
    checkAnswer()

    expect(screen.getByRole('status')).toHaveTextContent('Correct.')
    const calls = vi.mocked(applyAnswerEvents).mock.calls
    const last = calls.at(-1)
    expect(last?.[1]).toEqual([expect.objectContaining({ correct: true, source: 'study' })])
    expect(Object.values(storage.loadStats())).toHaveLength(1)
  })

  it('shows why your answer is wrong after a wrong answer', () => {
    renderPart1()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))

    pickOption(`Wrong answer one ${currentNumber()}.`)
    checkAnswer()

    expect(screen.getByText('Why your answer is wrong')).toBeInTheDocument()
  })

  it('finishes with the practice complete summary', () => {
    renderPart1()
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))

    for (let i = 0; i < 8; i += 1) {
      pickOption(`Correct answer ${currentNumber()}.`)
      checkAnswer()
      nextOrSummary()
    }

    expect(screen.getByRole('heading', { level: 2, name: 'Practice complete' })).toBeInTheDocument()
    expect(screen.getByText('You got 8 of 8 right.')).toBeInTheDocument()
  })
})

describe('MistakesPage', () => {
  it('shows the empty state when there are no mistakes', () => {
    const navigate = vi.fn()
    render(<MistakesPage navigate={navigate} bank={bank} />)

    expect(
      screen.getByText(
        'You have no mistakes to practise. Questions you get wrong in tests, study or reviews appear here.',
      ),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Take a practice test' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'exam-start' })
    fireEvent.click(screen.getByRole('button', { name: 'Study by part' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'study', part: null })
  })

  it('lists one mistake with the singular count, and removes it after two correct answers in a row', () => {
    seedStat('fx1-01')
    const clock = () => 1000
    render(<MistakesPage navigate={vi.fn()} bank={bank} clock={clock} rng={createRng(3)} />)

    expect(screen.getByText('You have 1 question to practise.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Start (up to 10 questions)' }))
    expect(screen.getByText('Question 1 of 1')).toBeInTheDocument()
    pickOption(`Correct answer ${currentNumber()}.`)
    checkAnswer()
    nextOrSummary()

    fireEvent.click(screen.getByRole('button', { name: 'Practise again' }))
    pickOption(`Correct answer ${currentNumber()}.`)
    checkAnswer()
    nextOrSummary()

    fireEvent.click(screen.getByRole('button', { name: 'Back to my mistakes' }))
    expect(
      screen.getByText(
        'You have no mistakes to practise. Questions you get wrong in tests, study or reviews appear here.',
      ),
    ).toBeInTheDocument()
  })
})

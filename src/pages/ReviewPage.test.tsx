import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ReviewPage } from './ReviewPage'
import { storage } from '../storage/storage'
import { buildBank } from '../data/bankCore'
import { createExamSession, shuffledOptionOrder } from '../engine/draw'
import { examReducer } from '../engine/examSession'
import { finishExam, gradeItems } from '../engine/grade'
import { createRng } from '../engine/rng'
import { EXAM_RULES, TOPICS } from '../types'
import type { AttemptRecord, OptionId, Question, QuestionBank, QuestionStat } from '../types'
import { makeFixtureBank, makeQuestion } from '../test/fixtures'

type Plan = 'correct' | 'wrong' | 'skip'

/** Builds a finished attempt from the bank, following a plan for each of the 20 exam questions. */
function buildAttempt(bank: QuestionBank, plan: readonly Plan[]): AttemptRecord {
  const config = { variant: 'standard', source: 'random' } as const
  let session = createExamSession({ config, bank, rng: createRng(11), now: 1_000 })
  session.items.forEach((item, index) => {
    const step = plan[index] ?? 'correct'
    if (step === 'skip') return
    // The fixture bank's correct option is always 'a'.
    const optionId: OptionId = step === 'correct' ? 'a' : 'b'
    session = examReducer(session, { type: 'answer', questionId: item.questionId, optionId })
  })
  return finishExam(session, bank.byId, 2_000, 'submitted')
}

/** Three wrong answers, one unanswered, the rest correct: four questions to review. */
function standardPlan(): Plan[] {
  return [
    'wrong',
    'wrong',
    'wrong',
    'skip',
    ...Array.from({ length: EXAM_RULES.totalQuestions - 4 }, (): Plan => 'correct'),
  ]
}

let now = 3_000
const clock = (): number => now

function renderReview(attemptId: string, bank: QuestionBank, navigate = vi.fn()) {
  return {
    navigate,
    ...render(
      <ReviewPage attemptId={attemptId} navigate={navigate} bank={bank} clock={clock} rng={createRng(5)} />,
    ),
  }
}

/** Skips the first `count` explain/check pairs. */
function skipSteps(count: number): void {
  for (let i = 0; i < count; i += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Check yourself' }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip this check' }))
  }
}

beforeEach(() => {
  localStorage.clear()
  now = 3_000
})

afterEach(() => {
  cleanup()
})

describe('ReviewPage', () => {
  it('shows the intro with the number of questions to review', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)

    renderReview(attempt.id, bank)

    expect(screen.getByRole('heading', { level: 1, name: 'Review & learn' })).toBeInTheDocument()
    expect(screen.getByText(/You got 4 questions wrong or left them unanswered/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  })

  it('explains a wrong answer with the answers, booklet excerpt and key fact', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    const { container } = renderReview(attempt.id, bank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))

    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Question 1 of 4 to review')
    expect(heading).toHaveFocus()
    expect(screen.getByText(/^Your answer:/)).toBeInTheDocument()
    expect(screen.getByText(/^Correct answer:/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Why your answer is wrong' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Remember this' })).toBeInTheDocument()
    expect(container.querySelector('mark')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Check yourself' })).toBeInTheDocument()
  })

  it('says the question was not answered for an unanswered item', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    renderReview(attempt.id, bank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    skipSteps(3)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Question 4 of 4 to review')
    expect(screen.getByText('You did not answer this question.')).toBeInTheDocument()
  })

  it('shows a check question on the same topic that is not the target', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    renderReview(attempt.id, bank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    const target = bank.byId.get(attempt.items[0]!.questionId) as Question
    fireEvent.click(screen.getByRole('button', { name: 'Check yourself' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Check yourself' })).toBeInTheDocument()
    expect(screen.getByText(`Check yourself: here is another question on ${TOPICS[target.topic].label}.`)).toBeInTheDocument()
    const prompt = screen.getByRole('heading', { level: 2 })
    expect(prompt.textContent).not.toBe(target.prompt)
  })

  it('records a correct check answer in stats and on the attempt', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    renderReview(attempt.id, bank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check yourself' }))
    fireEvent.click(screen.getByRole('radio', { name: /^Correct answer/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Check answer' }))

    expect(screen.getByRole('status')).toHaveTextContent('Correct')
    const stats = Object.values(storage.loadStats()).filter((stat): stat is QuestionStat => stat !== undefined)
    expect(stats.reduce((sum, stat) => sum + stat.answered, 0)).toBe(1)
    expect(stats.reduce((sum, stat) => sum + stat.correct, 0)).toBe(1)

    const saved = storage.getAttempt(attempt.id)
    const outcome = saved?.review[attempt.items[0]!.questionId]
    expect(outcome?.checkCorrect).toBe(true)
    expect(outcome?.checkKind).toBe('same-topic')
  })

  it('moves on without recording when the check is skipped', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    renderReview(attempt.id, bank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    skipSteps(1)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Question 2 of 4 to review')
    expect(storage.loadStats()).toEqual({})
    expect(storage.getAttempt(attempt.id)?.review).toEqual({})
  })

  it('shows the key facts and the check score on the summary', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    renderReview(attempt.id, bank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    // First check answered correctly, the other three skipped.
    fireEvent.click(screen.getByRole('button', { name: 'Check yourself' }))
    fireEvent.click(screen.getByRole('radio', { name: /^Correct answer/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }))
    skipSteps(2)
    fireEvent.click(screen.getByRole('button', { name: 'Check yourself' }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip this check' }))

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Review complete')
    expect(screen.getByText('Check-yourself score: 1/1')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Remember these' })).toBeInTheDocument()
    for (const item of attempt.items.filter((entry) => !entry.correct)) {
      const question = bank.byId.get(item.questionId) as Question
      expect(screen.getByText(question.keyFact)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Practise my mistakes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take another test' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to results' })).toBeInTheDocument()
  })

  it('uses the retry wording when the topic and section have no other question', () => {
    const solo = makeQuestion({ id: 'solo-1', part: 1, topic: 'p1-territories', section: 'Solo section' })
    const soloBank = buildBank([solo])
    const attempt: AttemptRecord = {
      schemaVersion: 1,
      id: 'solo-attempt',
      config: { variant: 'standard', source: 'random' },
      startedAt: 1_000,
      endedAt: 2_000,
      elapsedMs: 1_000,
      durationMs: EXAM_RULES.durationMs.standard,
      endReason: 'submitted',
      bankVersion: soloBank.version,
      items: [
        {
          questionId: 'solo-1',
          part: 1,
          topic: 'p1-territories',
          isValues: false,
          optionOrder: shuffledOptionOrder(solo, createRng(1)),
          chosenOptionId: 'b',
          correctOptionId: 'a',
          correct: false,
          flagged: false,
        },
      ],
      grade: gradeItems([{ part: 1, isValues: false, correct: false }]),
      review: {},
    }
    storage.saveAttempt(attempt)
    renderReview(attempt.id, soloBank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check yourself' }))

    expect(
      screen.getByText("There isn't another question on this topic yet, so try this one again. The options are in a new order."),
    ).toBeInTheDocument()
  })

  it('says there is nothing to review when every answer was correct', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, Array.from({ length: EXAM_RULES.totalQuestions }, (): Plan => 'correct'))
    storage.saveAttempt(attempt)
    const { navigate } = renderReview(attempt.id, bank)

    expect(screen.getByText('Nothing to review: you answered every question correctly.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    expect(navigate).toHaveBeenCalledWith({ name: 'home' })
    expect(screen.getByRole('button', { name: 'Take another test' })).toBeInTheDocument()
  })

  it('notes questions that are no longer in the bank and skips them', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    const removedId = attempt.items[0]!.questionId
    const smaller = buildBank(bank.questions.filter((question) => question.id !== removedId))

    renderReview(attempt.id, smaller)

    expect(
      screen.getByText('1 question(s) from this test are no longer in the question bank and are skipped.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/You got 3 questions/)).toBeInTheDocument()
  })

  it('shows Review not available when the attempt does not exist', () => {
    const bank = makeFixtureBank()
    renderReview('no-such-attempt', bank)

    expect(screen.getByRole('heading', { level: 1, name: 'Review not available' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument()
  })

  it('does not record a check answer when no option is chosen', () => {
    const bank = makeFixtureBank()
    const attempt = buildAttempt(bank, standardPlan())
    storage.saveAttempt(attempt)
    renderReview(attempt.id, bank)

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    fireEvent.click(screen.getByRole('button', { name: 'Check yourself' }))

    expect(screen.getByRole('button', { name: 'Check answer' })).toBeDisabled()
    expect(storage.loadStats()).toEqual({})
  })
})

import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { PART_NUMBERS, PARTS } from '../types'
import type {
  AttemptRecord,
  CheckPick,
  Clock,
  Navigate,
  Question,
  QuestionBank,
  ReviewItem,
  ReviewOutcome,
  Rng,
} from '../types'
import { getBank } from '../data/bank'
import { createRng, randomSeed } from '../engine/rng'
import { reviewItems } from '../engine/review'
import { applyAnswerEvents } from '../engine/stats'
import { storage } from '../storage/storage'
import { ReviewStep } from './review/ReviewStep'
import { CheckYourself } from './review/CheckYourself'
import './review/review.css'

type Phase =
  | { readonly kind: 'intro' }
  | { readonly kind: 'explain'; readonly step: number }
  | { readonly kind: 'check'; readonly step: number }
  | { readonly kind: 'summary' }

export function ReviewPage(props: {
  attemptId: string
  navigate: Navigate
  bank?: QuestionBank
  clock?: Clock
  rng?: Rng
}): JSX.Element {
  const { attemptId, navigate } = props
  const bank: QuestionBank = props.bank ?? getBank()
  const clock: Clock = props.clock ?? Date.now
  const [rng] = useState<Rng>(() => props.rng ?? createRng(randomSeed()))

  const [attempt, setAttempt] = useState<AttemptRecord | null>(() => storage.getAttempt(attemptId))
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' })
  const [usedCheckIds, setUsedCheckIds] = useState<ReadonlySet<string>>(() => new Set<string>())

  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [phase])

  if (attempt === null) {
    return (
      <section className="review-page">
        <h1 ref={headingRef} tabIndex={-1}>
          Review not available
        </h1>
        <p>This test could not be found. It may have been cleared from your history.</p>
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'home' })}>
            Home
          </button>
        </div>
      </section>
    )
  }

  const items: ReviewItem[] = reviewItems(attempt, bank)
  const missing = attempt.items.filter((item) => !item.correct && !bank.byId.has(item.questionId)).length
  const total = items.length

  function goToStep(step: number): void {
    if (step < total) {
      setPhase({ kind: 'explain', step })
    } else {
      setPhase({ kind: 'summary' })
    }
  }

  function recordCheck(target: Question, pick: CheckPick, correct: boolean): void {
    const at = clock()
    storage.saveStats(
      applyAnswerEvents(storage.loadStats(), [
        { questionId: pick.question.id, correct, at, source: 'check' },
      ]),
    )
    const outcome: ReviewOutcome = {
      checkQuestionId: pick.question.id,
      checkKind: pick.kind,
      checkCorrect: correct,
      at,
    }
    const updated = storage.updateAttempt(attemptId, (current) => ({
      ...current,
      review: { ...current.review, [target.id]: outcome },
    }))
    if (updated !== null) setAttempt(updated)
    setUsedCheckIds((previous) => new Set([...previous, pick.question.id]))
  }

  if (phase.kind === 'explain') {
    const item = items[phase.step]
    if (item !== undefined) {
      return (
        <div className="review-page">
          <ReviewStep
            key={`explain-${item.item.questionId}`}
            item={item}
            position={phase.step + 1}
            total={total}
            onContinue={() => setPhase({ kind: 'check', step: phase.step })}
          />
        </div>
      )
    }
  }

  if (phase.kind === 'check') {
    const item = items[phase.step]
    if (item !== undefined) {
      const excludeIds = new Set<string>([...attempt.items.map((entry) => entry.questionId), ...usedCheckIds])
      return (
        <div className="review-page">
          <CheckYourself
            key={`check-${phase.step}`}
            target={item.question}
            bank={bank}
            rng={rng}
            excludeIds={excludeIds}
            onAnswered={(pick, correct) => recordCheck(item.question, pick, correct)}
            onNext={() => goToStep(phase.step + 1)}
            isLast={phase.step === total - 1}
          />
        </div>
      )
    }
  }

  if (phase.kind === 'summary') {
    const outcomes = items.flatMap((item) => {
      const outcome = attempt.review[item.question.id]
      return outcome === undefined ? [] : [outcome]
    })
    const scored = outcomes.length
    const correctChecks = outcomes.filter((outcome) => outcome.checkCorrect).length

    return (
      <section className="review-page review-summary">
        <h1 ref={headingRef} tabIndex={-1}>
          Review complete
        </h1>
        <p className="review-summary__score">
          {scored === 0
            ? 'No check questions were answered, so there is no score.'
            : `Check-yourself score: ${correctChecks}/${scored}`}
        </p>

        <h2>Remember these</h2>
        {PART_NUMBERS.map((part) => {
          const group = items.filter((item) => item.item.part === part)
          if (group.length === 0) return null
          return (
            <section key={part} className="review-summary__group">
              <h3>{PARTS[part].label}</h3>
              <ul className="review-summary__list">
                {group.map((item) => (
                  <li key={item.question.id}>{item.question.keyFact}</li>
                ))}
              </ul>
            </section>
          )
        })}

        <div className="row review-summary__actions">
          <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'mistakes' })}>
            Practise my mistakes
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => navigate({ name: 'exam-start' })}>
            Take another test
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => navigate({ name: 'results', attemptId })}
          >
            Back to results
          </button>
        </div>
      </section>
    )
  }

  // Intro (also the fallback when a step has no item).
  const countText = total === 1 ? '1 question' : `${total} questions`

  return (
    <section className="review-page">
      <h1 ref={headingRef} tabIndex={-1}>
        Review &amp; learn
      </h1>
      {missing > 0 ? (
        <p className="alert alert--info">
          {`${missing} question(s) from this test are no longer in the question bank and are skipped.`}
        </p>
      ) : null}
      {total === 0 ? (
        <>
          <p>Nothing to review: you answered every question correctly.</p>
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'home' })}>
              Home
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => navigate({ name: 'exam-start' })}>
              Take another test
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            {`You got ${countText} wrong or left them unanswered. For each one, you'll see why, then check yourself on a similar question.`}
          </p>
          <div className="row">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setPhase({ kind: 'explain', step: 0 })}
            >
              Start
            </button>
          </div>
        </>
      )}
    </section>
  )
}

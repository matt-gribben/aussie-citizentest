import { useMemo } from 'react'
import type { JSX } from 'react'
import { storage } from '../storage/storage'
import { formatHMS } from '../engine/timer'
import { PARTS } from '../types'
import type { Navigate } from '../types'
import './results.css'

export interface ResultsPageProps {
  attemptId: string
  navigate: Navigate
}

export function ResultsPage({ attemptId, navigate }: ResultsPageProps): JSX.Element {
  const attempt = useMemo(() => storage.getAttempt(attemptId), [attemptId])

  if (!attempt) {
    return (
      <section className="results-page stack">
        <h1>Result not found</h1>
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'home' })}>
            Back to home
          </button>
        </div>
      </section>
    )
  }

  const { grade } = attempt
  const wrongCount = attempt.items.filter((item) => !item.correct).length

  const reasons: string[] = []
  if (!grade.valuesPassed) {
    reasons.push('You did not answer all 5 Australian values questions correctly.')
  }
  if (!grade.overallPassed) {
    reasons.push('Your overall mark was below 15/20.')
  }

  const variantLabel = attempt.config.variant === 'assisted' ? 'Assisted test' : 'Standard test'
  const sourceLabel =
    attempt.config.source === 'official-sample' ? 'Official practice questions' : 'Random questions'
  let details = `${variantLabel} · ${sourceLabel} · Time taken ${formatHMS(attempt.elapsedMs)}`
  if (attempt.endReason === 'timeout') {
    details += ' · Time expired'
  }

  const reviewLabel = wrongCount === 1 ? '1 question' : `${wrongCount} questions`

  return (
    <section className="results-page stack">
      <h1>Test result</h1>

      {grade.passed ? (
        <p className="badge badge--pass results-badge">
          <span aria-hidden="true">✓</span>
          TEST RESULT: PASS
        </p>
      ) : (
        <p className="badge badge--fail results-badge">
          <span aria-hidden="true">✗</span>
          TEST RESULT: FAIL
        </p>
      )}

      <div className="results-lines">
        <p>{`Correct Australian values questions: ${grade.valuesCorrect}/${grade.valuesTotal} (${grade.valuesPercent}%)`}</p>
        <p>{`Overall mark: ${grade.totalCorrect}/${grade.totalQuestions} (${grade.overallPercent}%)`}</p>
      </div>

      <table className="table results-table" aria-label="Result details">
        <tbody>
          {grade.parts.map((score) => {
            const pct = score.total === 0 ? 0 : (score.correct / score.total) * 100
            return (
              <tr key={score.part}>
                <th scope="row">{PARTS[score.part].label}</th>
                <td>
                  <div className="progress" aria-hidden="true">
                    <div className="progress__bar" style={{ width: `${pct}%` }} />
                  </div>
                </td>
                <td>{`${score.correct}/${score.total}`}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="alert alert--info">
        To pass the test, you must get 5/5 (100%) in the Australian values questions and at least
        15/20 (75%) correct in the overall mark.
      </div>

      {reasons.length > 0 && (
        <div className="results-reasons">
          <ul>
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="muted">{details}</p>

      {wrongCount > 0 ? (
        <div className="stack">
          <p>Go through each question you missed, see why, and check yourself on a similar question.</p>
          <div className="row">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => navigate({ name: 'review', attemptId })}
            >
              {`Review & learn (${reviewLabel})`}
            </button>
          </div>
        </div>
      ) : (
        <p>You answered every question correctly.</p>
      )}

      <div className="row">
        <button type="button" className="btn btn--secondary" onClick={() => navigate({ name: 'exam-start' })}>
          Take another test
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => navigate({ name: 'history' })}>
          View history
        </button>
        <button type="button" className="btn btn--secondary" onClick={() => navigate({ name: 'home' })}>
          Back to home
        </button>
      </div>
    </section>
  )
}

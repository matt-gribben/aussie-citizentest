import { formatHMS } from '../../engine/timer'
import './exam.css'

export interface ExamStatusBarProps {
  answered: number
  total: number
  remainingMs: number
}

const LOW_TIME_MS = 5 * 60_000

export function ExamStatusBar({ answered, total, remainingMs }: ExamStatusBarProps) {
  const low = remainingMs < LOW_TIME_MS
  const classes = low ? 'exam-status exam-status--low' : 'exam-status'

  return (
    <div className={classes}>
      <p className="exam-status__count">
        {answered} of {total} questions answered
      </p>
      <p className="exam-status__time-line">
        <span className="exam-status__time" role="timer" aria-live="off">
          Time remaining: {formatHMS(remainingMs)}
        </span>
        {low && <span className="exam-status__low-text">Less than 5 minutes left.</span>}
      </p>
    </div>
  )
}

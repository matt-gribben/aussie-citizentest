import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { JSX } from 'react'
import { Modal } from '../components/Modal'
import { ListenButton } from '../components/ListenButton'
import { OptionList } from '../components/OptionList'
import { getBank } from '../data/bank'
import { applyAnswerEvents, eventsFromAttempt } from '../engine/stats'
import { finishExam } from '../engine/grade'
import { answeredCount, canSubmit, examReducer, isLocked, validateSession } from '../engine/examSession'
import { remainingMs, timerEvent } from '../engine/timer'
import { storage } from '../storage/storage'
import { PARTS, EXAM_RULES } from '../types'
import type { Clock, EndReason, ExamSession, Navigate, Question, QuestionBank, QuestionOption } from '../types'
import { ExamSidebar } from './exam/ExamSidebar'
import { ExamStatusBar } from './exam/ExamStatusBar'
import './exam/exam.css'

export interface ExamPageProps {
  navigate: Navigate
  bank?: QuestionBank
  clock?: Clock
  tickMs?: number
}

const TIMEOUT_GRACE_MS = EXAM_RULES.autoSubmitGraceMs

export function ExamPage({ navigate, bank, clock = Date.now, tickMs = 250 }: ExamPageProps): JSX.Element {
  const resolvedBank = bank ?? getBank()
  const [loaded] = useState(() => validateSession(storage.loadSession(), resolvedBank.byId))

  if (loaded === null) {
    return (
      <div className="stack">
        <h1>No test in progress</h1>
        <p>
          <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'exam-start' })}>
            Start a practice test
          </button>
        </p>
      </div>
    )
  }

  return (
    <ExamRunner
      initial={loaded}
      bank={resolvedBank}
      navigate={navigate}
      clock={clock}
      tickMs={tickMs}
    />
  )
}

interface ExamRunnerProps {
  initial: ExamSession
  bank: QuestionBank
  navigate: Navigate
  clock: Clock
  tickMs: number
}

function ExamRunner({ initial, bank, navigate, clock, tickMs }: ExamRunnerProps): JSX.Element {
  const [session, dispatch] = useReducer(examReducer, initial)
  const [now, setNow] = useState<number>(() => clock())
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [warningOpen, setWarningOpen] = useState(false)
  const finishedRef = useRef(false)
  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const previousIndexRef = useRef(initial.currentIndex)

  // Save the session on every change, unless the exam has already been finished.
  useEffect(() => {
    if (!finishedRef.current) {
      storage.saveSession(session)
    }
  }, [session])

  // Move focus to the question heading when the question changes, but not on first mount.
  useEffect(() => {
    if (previousIndexRef.current === session.currentIndex) return
    previousIndexRef.current = session.currentIndex
    headingRef.current?.focus()
  }, [session.currentIndex])

  // Tick: keep `now` current.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(clock())
    }, tickMs)
    return () => {
      clearInterval(id)
    }
  }, [clock, tickMs])

  const finish = useCallback(
    (reason: EndReason) => {
      if (finishedRef.current) return
      finishedRef.current = true
      const attempt = finishExam(session, bank.byId, clock(), reason)
      storage.saveAttempt(attempt)
      storage.saveStats(applyAnswerEvents(storage.loadStats(), eventsFromAttempt(attempt)))
      storage.clearSession()
      navigate({ name: 'results', attemptId: attempt.id })
    },
    [session, bank, clock, navigate],
  )

  // Timer events. Runs on mount too, so a resumed expired session times out at once.
  useEffect(() => {
    if (finishedRef.current) return
    const event = timerEvent(session, now)
    if (event === 'warning') {
      dispatch({ type: 'markWarningShown' })
      setWarningOpen(true)
    } else if (event === 'timeout') {
      dispatch({ type: 'markTimeoutShown', at: now })
      setConfirmOpen(false)
      setWarningOpen(false)
    } else if (event === 'auto-submit') {
      finish('timeout')
    }
  }, [session, now, finish])

  const locked = isLocked(session)
  const remaining = remainingMs(session, now)
  const answered = answeredCount(session)
  const total = session.items.length
  const index = session.currentIndex
  const item = session.items[index]
  const question: Question | undefined = item ? bank.byId.get(item.questionId) : undefined
  const isLast = index >= total - 1

  const options: QuestionOption[] = []
  if (item && question) {
    for (const id of item.optionOrder) {
      const option = question.options.find((o) => o.id === id)
      if (option) options.push(option)
    }
  }

  const flagged = item ? session.flagged.includes(item.questionId) : false
  const selected = item ? (session.answers[item.questionId] ?? null) : null
  const submittable = canSubmit(session)
  const timeoutStarted = session.timeoutShownAt ?? now
  const secondsLeft = Math.max(0, Math.ceil((TIMEOUT_GRACE_MS - (now - timeoutStarted)) / 1000))

  return (
    <div className="exam-page">
      <h1>Practice citizenship test</h1>
      <ExamStatusBar answered={answered} total={total} remainingMs={remaining} />

      <div className="exam-layout">
        <div className="exam-main">
          {question && item ? (
            <>
              <p className="part-label">{PARTS[question.part].label}</p>
              <h2 className="exam-question__heading" tabIndex={-1} ref={headingRef}>
                Question {index + 1}
              </h2>
              <div className="exam-question__tools">
                <ListenButton text={[question.prompt, ...options.map((o) => o.text)].join(' ')} />
              </div>
              <OptionList
                name={`q-${question.id}`}
                legend={question.prompt}
                options={options}
                selectedId={selected}
                disabled={locked}
                onSelect={(optionId) => {
                  dispatch({ type: 'answer', questionId: question.id, optionId })
                }}
              />
              <label className="exam-question__flag">
                <input
                  type="checkbox"
                  checked={flagged}
                  disabled={locked}
                  title={flagged ? 'Remove the Mark from this question' : 'Mark this question'}
                  onChange={() => {
                    dispatch({ type: 'toggleFlag', questionId: question.id })
                  }}
                />
                <span>Review later</span>
              </label>
            </>
          ) : (
            <p>This question is not in the question bank.</p>
          )}

          <div className="exam-footer">
            <div className="exam-footer__group">
              {index > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  title="Previous question"
                  onClick={() => dispatch({ type: 'prev' })}
                >
                  Previous
                </button>
              )}
              {!isLast && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  title="Next question"
                  onClick={() => dispatch({ type: 'next' })}
                >
                  Next
                </button>
              )}
            </div>
            <div className="exam-footer__group">
              {!submittable && <p className="exam-footer__hint">Answer all 20 questions to submit.</p>}
              <button
                type="button"
                className="btn btn--primary"
                disabled={!submittable}
                title={submittable ? 'Submit your answers' : 'You must answer all questions'}
                onClick={() => setConfirmOpen(true)}
              >
                Submit
              </button>
            </div>
          </div>
        </div>

        <ExamSidebar
          session={session}
          onGoTo={(target) => dispatch({ type: 'goTo', index: target })}
        />
      </div>

      <Modal
        open={confirmOpen && !locked}
        title="Warning"
        actions={[
          { label: 'Yes', onClick: () => finish('submitted'), variant: 'primary', autoFocus: true },
          { label: 'No', onClick: () => setConfirmOpen(false), variant: 'secondary' },
        ]}
        onClose={() => setConfirmOpen(false)}
      >
        <p>Are you ready to submit your test attempt?</p>
      </Modal>

      <Modal
        open={warningOpen && !locked}
        title="Warning"
        role="alertdialog"
        actions={[{ label: 'OK', onClick: () => setWarningOpen(false), variant: 'primary', autoFocus: true }]}
      >
        <p>The time limit of this assessment will be reached in 10 minutes.</p>
      </Modal>

      <Modal
        open={locked}
        title="Warning"
        role="alertdialog"
        actions={[{ label: 'OK', onClick: () => finish('timeout'), variant: 'primary', autoFocus: true }]}
      >
        <p>The assessment time limit has expired. It will now continue automatically.</p>
        <p>Continuing in {secondsLeft} seconds.</p>
      </Modal>
    </div>
  )
}

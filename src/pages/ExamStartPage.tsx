import { useState } from 'react'
import type { JSX } from 'react'
import { Modal } from '../components/Modal'
import { getBank } from '../data/bank'
import { DrawError, createExamSession } from '../engine/draw'
import { answeredCount, validateSession } from '../engine/examSession'
import { createRng, randomSeed } from '../engine/rng'
import { remainingMs, formatHMS } from '../engine/timer'
import { storage } from '../storage/storage'
import { EXAM_RULES } from '../types'
import type { Clock, ExamConfig, ExamSession, ExamSource, ExamVariant, Navigate, QuestionBank, Rng } from '../types'
import './exam/exam.css'

export interface ExamStartPageProps {
  navigate: Navigate
  bank?: QuestionBank
  clock?: Clock
  rng?: Rng
}

type PendingDiscard = 'discard' | 'start'

export function ExamStartPage({ navigate, bank, clock = Date.now, rng: injectedRng }: ExamStartPageProps): JSX.Element {
  const [resolvedBank] = useState<QuestionBank>(() => bank ?? getBank())
  const [rng] = useState<Rng>(() => injectedRng ?? createRng(randomSeed()))
  const [inProgress, setInProgress] = useState<ExamSession | null>(() =>
    validateSession(storage.loadSession(), resolvedBank.byId),
  )
  const [mountedAt] = useState<number>(() => clock())
  const [variant, setVariant] = useState<ExamVariant>('standard')
  const [source, setSource] = useState<ExamSource>('random')
  const [drawFailed, setDrawFailed] = useState(false)
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null)

  const durationMinutes = EXAM_RULES.durationMs[variant] / 60_000

  function startNewTest(): boolean {
    const config: ExamConfig = { variant, source }
    const avoidIds = new Set<string>()
    for (const attempt of storage.listAttempts().slice(0, 2)) {
      for (const item of attempt.items) {
        avoidIds.add(item.questionId)
      }
    }
    try {
      const session = createExamSession({
        config,
        bank: resolvedBank,
        rng,
        now: clock(),
        avoidIds,
      })
      storage.saveSession(session)
      setDrawFailed(false)
      navigate({ name: 'exam' })
      return true
    } catch (error: unknown) {
      if (error instanceof DrawError) {
        setDrawFailed(true)
        return false
      }
      throw error
    }
  }

  function handleStart() {
    if (inProgress !== null) {
      setPendingDiscard('start')
      return
    }
    startNewTest()
  }

  function handleDiscardConfirm() {
    if (pendingDiscard === 'start') {
      setPendingDiscard(null)
      if (startNewTest()) {
        setInProgress(null)
      }
      return
    }
    storage.clearSession()
    setInProgress(null)
    setPendingDiscard(null)
  }

  return (
    <div className="exam-start stack">
      <h1>Practice citizenship test</h1>

      {inProgress !== null && (
        <div className="alert alert--info">
          <p>
            You have a test in progress ({answeredCount(inProgress)} of {inProgress.items.length} answered, time
            remaining {formatHMS(remainingMs(inProgress, mountedAt))}).
          </p>
          <div className="exam-start__resume-actions">
            <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'exam' })}>
              Resume test
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => setPendingDiscard('discard')}>
              Discard test
            </button>
          </div>
        </div>
      )}

      <section aria-labelledby="exam-start-instructions-heading" className="stack">
        <h2 id="exam-start-instructions-heading">Before you start</h2>
        <ul className="exam-start__instructions">
          <li>You will have {durationMinutes} minutes to answer 20 multiple choice questions.</li>
          <li>During the test, you can: answer the questions in any order; skip questions and come back to them later.</li>
          <li>
            To pass the test, you must: answer 5/5 (100%) of the Australian values questions correctly; achieve an
            overall mark of at least 15/20 (75%).
          </li>
        </ul>
      </section>

      <fieldset className="exam-start__fieldset">
        <legend>Test type</legend>
        <label className="exam-start__choice">
          <input
            type="radio"
            name="exam-variant"
            value="standard"
            checked={variant === 'standard'}
            onChange={() => setVariant('standard')}
          />
          <span>Standard test (45 minutes)</span>
        </label>
        <label className="exam-start__choice">
          <input
            type="radio"
            name="exam-variant"
            value="assisted"
            checked={variant === 'assisted'}
            aria-describedby="exam-assisted-hint"
            onChange={() => setVariant('assisted')}
          />
          <span>Assisted test (90 minutes)</span>
        </label>
        <p id="exam-assisted-hint" className="exam-start__hint">
          The same questions and pass mark, with extra time.
        </p>
      </fieldset>

      <fieldset className="exam-start__fieldset">
        <legend>Questions</legend>
        <label className="exam-start__choice">
          <input
            type="radio"
            name="exam-source"
            value="random"
            checked={source === 'random'}
            onChange={() => setSource('random')}
          />
          <span>Random questions from the full question bank</span>
        </label>
        <label className="exam-start__choice">
          <input
            type="radio"
            name="exam-source"
            value="official-sample"
            checked={source === 'official-sample'}
            onChange={() => setSource('official-sample')}
          />
          <span>The 20 official practice questions</span>
        </label>
      </fieldset>

      {drawFailed && (
        <div className="alert alert--error" role="alert">
          There are not enough questions in the bank to build a test.
        </div>
      )}

      <div className="exam-start__actions">
        <button type="button" className="btn btn--primary" onClick={handleStart}>
          Start test
        </button>
      </div>

      <Modal
        open={pendingDiscard !== null}
        title="Discard this test?"
        actions={[
          { label: 'Discard', onClick: handleDiscardConfirm, variant: 'primary', autoFocus: true },
          { label: 'Cancel', onClick: () => setPendingDiscard(null), variant: 'secondary' },
        ]}
        onClose={() => setPendingDiscard(null)}
      >
        <p>Your test in progress will be lost and cannot be resumed.</p>
      </Modal>
    </div>
  )
}

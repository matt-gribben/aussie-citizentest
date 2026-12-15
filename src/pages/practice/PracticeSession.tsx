import { useEffect, useRef, useState } from 'react'
import { findExcerpt } from '../../data/booklet'
import { shuffle } from '../../engine/rng'
import { applyAnswerEvents } from '../../engine/stats'
import { AnswerFeedback } from '../../components/AnswerFeedback'
import { ListenButton } from '../../components/ListenButton'
import { OptionList } from '../../components/OptionList'
import { storage } from '../../storage/storage'
import { PARTS } from '../../types'
import type { Clock, OptionId, Question, QuestionOption, Rng } from '../../types'
import './practice.css'

export interface PracticeSessionProps {
  questions: readonly Question[]
  source: 'study' | 'mistakes'
  rng: Rng
  clock: Clock
  onRestart: () => void
  onExit: () => void
  exitLabel: string
}

interface PracticeResult {
  readonly question: Question
  readonly chosen: OptionId
  readonly correct: boolean
}

function correctText(question: Question): string {
  return question.options.find((option) => option.id === question.correctOptionId)?.text ?? ''
}

export function PracticeSession({
  questions,
  source,
  rng,
  clock,
  onRestart,
  onExit,
  exitLabel,
}: PracticeSessionProps) {
  // Option orders are shuffled once per question at mount. The parent remounts (via key) for a new run.
  const [orders] = useState<readonly (readonly QuestionOption[])[]>(() =>
    questions.map((question) => shuffle(question.options, rng)),
  )
  const [index, setIndex] = useState(0)
  const [pending, setPending] = useState<OptionId | null>(null)
  const [results, setResults] = useState<readonly PracticeResult[]>([])
  const [finished, setFinished] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const done = finished || questions.length === 0
  const question = questions[index]
  const current = results[index]
  const checked = current !== undefined

  useEffect(() => {
    headingRef.current?.focus()
  }, [index, done])

  if (done) {
    const correctCount = results.filter((result) => result.correct).length
    const missed = results.filter((result) => !result.correct)
    return (
      <div className="practice-session">
        <h2 ref={headingRef} tabIndex={-1} className="practice-session__heading">
          Practice complete
        </h2>
        <p>{`You got ${correctCount} of ${questions.length} right.`}</p>

        {missed.length > 0 && (
          <section className="practice-session__missed">
            <h3>Questions you missed</h3>
            <ul className="practice-session__list stack">
              {missed.map((result) => (
                <li key={result.question.id} className="card">
                  <p className="practice-session__missed-prompt">{result.question.prompt}</p>
                  <p>{`Correct answer: ${correctText(result.question)}`}</p>
                  <p>{`Remember this: ${result.question.keyFact}`}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="row">
          <button type="button" className="btn btn--primary" onClick={onRestart}>
            Practise again
          </button>
          <button type="button" className="btn btn--secondary" onClick={onExit}>
            {exitLabel}
          </button>
        </div>
      </div>
    )
  }

  if (question === undefined) return null

  const order = orders[index]
  const isLast = index + 1 >= questions.length
  const selectedId = checked ? current.chosen : pending
  const excerpt = checked ? findExcerpt(question) : null

  const check = (): void => {
    if (checked || pending === null) return
    const correct = pending === question.correctOptionId
    setResults((prev) => [...prev, { question, chosen: pending, correct }])
    const stats = applyAnswerEvents(storage.loadStats(), [
      { questionId: question.id, correct, at: clock(), source },
    ])
    storage.saveStats(stats)
  }

  const next = (): void => {
    if (isLast) {
      setFinished(true)
      return
    }
    setIndex((i) => i + 1)
    setPending(null)
  }

  return (
    <div className="practice-session">
      <p className="practice-session__progress">{`Question ${index + 1} of ${questions.length}`}</p>
      <p className="part-label">{PARTS[question.part].label}</p>
      <h2 ref={headingRef} tabIndex={-1} className="practice-session__heading">
        {question.prompt}
      </h2>
      <div>
        <ListenButton text={question.prompt} />
      </div>

      <OptionList
        name={`q-${question.id}`}
        legend={question.prompt}
        options={order}
        selectedId={selectedId}
        onSelect={checked ? undefined : setPending}
        disabled={checked}
        reveal={checked ? { correctOptionId: question.correctOptionId } : undefined}
      />

      <div role="status" className="practice-session__verdict">
        {checked ? (current.correct ? 'Correct.' : 'Incorrect.') : ''}
      </div>

      {checked && (
        <AnswerFeedback question={question} chosenOptionId={current.chosen} excerpt={excerpt} />
      )}

      <div className="row">
        {checked ? (
          <button type="button" className="btn btn--primary" onClick={next}>
            {isLast ? 'See summary' : 'Next question'}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--primary"
            disabled={pending === null}
            onClick={check}
          >
            Check answer
          </button>
        )}
      </div>
    </div>
  )
}

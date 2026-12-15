import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { PARTS, TOPICS } from '../../types'
import type { CheckPick, OptionId, Question, QuestionBank, QuestionOption, Rng } from '../../types'
import { AnswerFeedback } from '../../components/AnswerFeedback'
import { OptionList } from '../../components/OptionList'
import { findExcerpt } from '../../data/booklet'
import { shuffledOptionOrder } from '../../engine/draw'
import { pickCheckQuestion } from '../../engine/review'
import './review.css'

interface CheckYourselfProps {
  target: Question
  bank: QuestionBank
  rng: Rng
  excludeIds: ReadonlySet<string>
  onAnswered: (pick: CheckPick, correct: boolean) => void
  onNext: () => void
  isLast: boolean
}

function introFor(pick: CheckPick): string {
  switch (pick.kind) {
    case 'same-topic':
      return `Check yourself: here is another question on ${TOPICS[pick.question.topic].label}.`
    case 'same-section':
      return 'Check yourself: here is a related question from the same part of the booklet.'
    case 'retry':
      return "There isn't another question on this topic yet, so try this one again. The options are in a new order."
  }
}

export function CheckYourself({
  target,
  bank,
  rng,
  excludeIds,
  onAnswered,
  onNext,
  isLast,
}: CheckYourselfProps): JSX.Element {
  // Pick the check question and its option order once, when this step mounts.
  const [setup] = useState(() => {
    const pick = pickCheckQuestion(target, bank, rng, excludeIds)
    return { pick, order: shuffledOptionOrder(pick.question, rng) }
  })
  const { pick } = setup
  const { question } = pick

  const [selected, setSelected] = useState<OptionId | null>(null)
  const [checked, setChecked] = useState(false)

  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const options: QuestionOption[] = []
  for (const id of setup.order) {
    const option = question.options.find((candidate) => candidate.id === id)
    if (option !== undefined) options.push(option)
  }
  const excerpt = findExcerpt(question)

  function handleCheck(): void {
    if (selected === null || checked) return
    setChecked(true)
    onAnswered(pick, selected === question.correctOptionId)
  }

  const correct = checked && selected === question.correctOptionId

  return (
    <section className="review-check">
      <h1 ref={headingRef} tabIndex={-1}>
        Check yourself
      </h1>
      <p className="review-check__intro">{introFor(pick)}</p>
      <p className="review-meta">
        {`${PARTS[question.part].label} · Topic: ${TOPICS[question.topic].label}`}
      </p>

      <h2 className="review-check__prompt">{question.prompt}</h2>
      <OptionList
        name={`check-${question.id}`}
        legend={question.prompt}
        options={options}
        selectedId={selected}
        onSelect={(id) => {
          if (!checked) setSelected(id)
        }}
        disabled={checked}
        reveal={checked ? { correctOptionId: question.correctOptionId } : undefined}
      />

      {checked ? (
        <>
          <p role="status" className={correct ? 'alert alert--success' : 'alert alert--warning'}>
            {correct
              ? 'Correct. Well done, you have understood this point.'
              : 'Not quite. Read the explanation below, then move on.'}
          </p>
          <AnswerFeedback question={question} chosenOptionId={selected} excerpt={excerpt} />
          <div className="row review-check__actions">
            <button type="button" className="btn btn--primary" onClick={onNext}>
              {isLast ? 'Finish review' : 'Next question'}
            </button>
          </div>
        </>
      ) : (
        <div className="row review-check__actions">
          <button type="button" className="btn btn--primary" disabled={selected === null} onClick={handleCheck}>
            Check answer
          </button>
          <button type="button" className="btn btn--link" onClick={onNext}>
            Skip this check
          </button>
        </div>
      )}
    </section>
  )
}

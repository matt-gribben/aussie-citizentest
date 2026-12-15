import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import { PARTS, TOPICS } from '../../types'
import type { OptionId, QuestionOption, ReviewItem } from '../../types'
import { AnswerFeedback } from '../../components/AnswerFeedback'
import { OptionList } from '../../components/OptionList'
import { findExcerpt } from '../../data/booklet'
import './review.css'

interface ReviewStepProps {
  item: ReviewItem
  /** 1-based position among the questions to review. */
  position: number
  total: number
  onContinue: () => void
}

export function ReviewStep({ item, position, total, onContinue }: ReviewStepProps): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const { question } = item
  const attemptItem = item.item
  const chosenOptionId: OptionId | null = attemptItem.chosenOptionId
  const options: QuestionOption[] = []
  for (const id of attemptItem.optionOrder) {
    const option = question.options.find((candidate) => candidate.id === id)
    if (option !== undefined) options.push(option)
  }
  const excerpt = findExcerpt(question)

  return (
    <section className="review-step">
      <h1 ref={headingRef} tabIndex={-1}>
        {`Question ${position} of ${total} to review`}
      </h1>
      <p className="review-meta">
        {`Q${item.index + 1} in your test · ${PARTS[attemptItem.part].label} · Topic: ${TOPICS[attemptItem.topic].label}`}
      </p>
      <p className="review-step__intro">
        Read why the correct answer is right and why your answer is wrong. Then check yourself on a similar question.
      </p>

      <h2 className="review-step__prompt">{question.prompt}</h2>
      <OptionList
        name={`review-${question.id}`}
        legend={question.prompt}
        options={options}
        selectedId={chosenOptionId}
        disabled
        reveal={{ correctOptionId: question.correctOptionId }}
      />

      <AnswerFeedback question={question} chosenOptionId={chosenOptionId} excerpt={excerpt} />

      <div className="row review-step__actions">
        <button type="button" className="btn btn--primary" onClick={onContinue}>
          Check yourself
        </button>
      </div>
    </section>
  )
}

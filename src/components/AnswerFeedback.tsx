import type { BookletExcerpt, OptionId, Question } from '../types'
import { BookletExcerptView } from './BookletExcerptView'
import './components.css'

export interface AnswerFeedbackProps {
  question: Question
  chosenOptionId: OptionId | null
  excerpt: BookletExcerpt | null
  /** Heading level for its sections. Default 3. */
  headingLevel?: 2 | 3 | 4
}

const VERDICT_TAGS = { 2: 'h2', 3: 'h3', 4: 'h4' } as const
const SECTION_TAGS = { 2: 'h3', 3: 'h4', 4: 'h4' } as const

export function AnswerFeedback({ question, chosenOptionId, excerpt, headingLevel = 3 }: AnswerFeedbackProps) {
  const correct = question.options.find((option) => option.id === question.correctOptionId)
  if (!correct) return null

  const chosen =
    chosenOptionId === null ? null : (question.options.find((option) => option.id === chosenOptionId) ?? null)
  const isUnanswered = chosen === null
  const isCorrect = chosen !== null && chosen.id === correct.id
  const isWrong = chosen !== null && !isCorrect

  const verdictClass = isUnanswered ? 'feedback--unanswered' : isCorrect ? 'feedback--correct' : 'feedback--incorrect'
  const VerdictTag = VERDICT_TAGS[headingLevel]
  const SectionTag = SECTION_TAGS[headingLevel]

  return (
    <div className={`feedback ${verdictClass}`}>
      <VerdictTag className="feedback__verdict">
        {isUnanswered ? (
          <span>Not answered</span>
        ) : isCorrect ? (
          <>
            <span aria-hidden="true">✓</span> <span>Correct</span>
          </>
        ) : (
          <>
            <span aria-hidden="true">✗</span> <span>Incorrect</span>
          </>
        )}
      </VerdictTag>

      <p className="feedback__answer">
        {chosen ? `Your answer: ${chosen.text}` : 'You did not answer this question.'}
      </p>
      <p className="feedback__answer">{`Correct answer: ${correct.text}`}</p>

      <section className="feedback__section">
        <SectionTag>Why this is the right answer</SectionTag>
        <p>{correct.explanation}</p>
      </section>

      {isWrong && (
        <section className="feedback__section">
          <SectionTag>Why your answer is wrong</SectionTag>
          <p>{chosen.explanation}</p>
        </section>
      )}

      <section className="feedback__section">
        <SectionTag>From the booklet</SectionTag>
        <BookletExcerptView
          excerpt={excerpt}
          fallbackQuote={question.sourceQuote}
          fallbackSection={question.section}
        />
      </section>

      <div className="key-fact">
        <SectionTag>Remember this</SectionTag>
        <p>{question.keyFact}</p>
      </div>
    </div>
  )
}

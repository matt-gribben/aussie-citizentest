import { useState } from 'react'
import type { JSX } from 'react'
import { getBank } from '../data/bank'
import { validateSession } from '../engine/examSession'
import { mistakeQuestions } from '../engine/stats'
import { storage } from '../storage/storage'
import { PARTS, PART_NUMBERS } from '../types'
import type { ExamSession, Navigate, QuestionBank } from '../types'
import { routeToHash } from '../lib/routes'

export interface HomePageProps {
  navigate: Navigate
  bank?: QuestionBank
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

export function HomePage({ navigate, bank: bankProp }: HomePageProps): JSX.Element {
  const [bank] = useState<QuestionBank>(() => bankProp ?? getBank())
  const [inProgress] = useState<ExamSession | null>(() =>
    validateSession(storage.loadSession(), bank.byId),
  )
  const [mistakeCount] = useState<number>(() => mistakeQuestions(storage.loadStats(), bank).length)

  const bankEmpty = bank.questions.length === 0

  return (
    <div className="stack stack--lg">
      <h1>Australian citizenship practice test</h1>
      <p>
        Practise for the Australian citizenship test with questions based on the testable section of
        Australian Citizenship: Our Common Bond. The practice test works like the real test: 20
        questions in 45 minutes, and to pass you need all 5 Australian values questions right and at
        least 15 out of 20 overall.
      </p>

      {bankEmpty ? (
        <div className="alert alert--warning" role="alert">
          <p>
            The question bank has no questions yet, so tests and study are unavailable. Check that the
            question files in src/data/questions are present, then reload the page.
          </p>
        </div>
      ) : null}

      {inProgress !== null ? (
        <div className="alert alert--info" role="status">
          <p>You have a test in progress.</p>
          <p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => navigate({ name: 'exam' })}
            >
              Resume test
            </button>
          </p>
        </div>
      ) : null}

      <section className="card stack" aria-labelledby="home-card-practice">
        <h2 id="home-card-practice">Practice test</h2>
        <p>Take a timed 20-question test, then review every question you got wrong.</p>
        <p>
          <button
            type="button"
            className="btn btn--primary"
            disabled={bankEmpty}
            onClick={() => navigate({ name: 'exam-start' })}
          >
            Start
          </button>
        </p>
      </section>

      <section className="card stack" aria-labelledby="home-card-study">
        <h2 id="home-card-study">Study by part</h2>
        <p>Read the booklet and answer questions on one part at a time.</p>
        <div className="row">
          {PART_NUMBERS.map((part) => (
            <button
              key={part}
              type="button"
              className="btn btn--secondary"
              disabled={bankEmpty}
              onClick={() => navigate({ name: 'study', part })}
            >
              {PARTS[part].label}
            </button>
          ))}
        </div>
      </section>

      <section className="card stack" aria-labelledby="home-card-mistakes">
        <h2 id="home-card-mistakes">Practise my mistakes</h2>
        <p>
          {mistakeCount === 0
            ? 'You have no questions to practise at the moment.'
            : `You have ${mistakeCount} ${plural(mistakeCount, 'question', 'questions')} to practise.`}
        </p>
        <p>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => navigate({ name: 'mistakes' })}
          >
            Open my mistakes
          </button>
        </p>
      </section>

      <section className="card stack" aria-labelledby="home-card-history">
        <h2 id="home-card-history">Your history</h2>
        <p>See your past practice tests and scores.</p>
        <p>
          <a href={routeToHash({ name: 'history' })}>View your history</a>
        </p>
      </section>

      <p className="muted">{bank.questions.length} questions in the bank.</p>
    </div>
  )
}

import { useRef, useState } from 'react'
import type { JSX } from 'react'
import { getBank } from '../data/bank'
import { createRng, randomSeed, shuffle } from '../engine/rng'
import { mistakeQuestions } from '../engine/stats'
import { storage } from '../storage/storage'
import { PART_NUMBERS, PARTS } from '../types'
import type { Clock, Navigate, Question, QuestionBank, Rng } from '../types'
import { PracticeSession } from './practice/PracticeSession'

export interface MistakesPageProps {
  navigate: Navigate
  bank?: QuestionBank
  clock?: Clock
  rng?: Rng
}

const SESSION_SIZE = 10

interface MistakesRun {
  readonly id: number
  readonly questions: readonly Question[]
}

function countLabel(n: number, noun: string): string {
  return `${n} ${n === 1 ? noun : `${noun}s`}`
}

export function MistakesPage({ navigate, bank = getBank(), clock = Date.now, rng }: MistakesPageProps): JSX.Element {
  const [ownRng] = useState(() => createRng(randomSeed()))
  const activeRng = rng ?? ownRng
  const [run, setRun] = useState<MistakesRun | null>(null)
  const runCounter = useRef(0)

  const drawRun = (): MistakesRun | null => {
    const mistakes = mistakeQuestions(storage.loadStats(), bank)
    if (mistakes.length === 0) return null
    runCounter.current += 1
    return {
      id: runCounter.current,
      questions: shuffle(mistakes.slice(0, SESSION_SIZE), activeRng),
    }
  }

  if (run !== null) {
    return (
      <div className="stack">
        <h1>Practise my mistakes</h1>
        <PracticeSession
          key={run.id}
          questions={run.questions}
          source="mistakes"
          rng={activeRng}
          clock={clock}
          exitLabel="Back to my mistakes"
          onRestart={() => setRun(drawRun())}
          onExit={() => setRun(null)}
        />
      </div>
    )
  }

  const mistakes = mistakeQuestions(storage.loadStats(), bank)

  if (mistakes.length === 0) {
    return (
      <div className="stack">
        <h1>Practise my mistakes</h1>
        <p>You have no mistakes to practise. Questions you get wrong in tests, study or reviews appear here.</p>
        <div className="row">
          <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'exam-start' })}>
            Take a practice test
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => navigate({ name: 'study', part: null })}>
            Study by part
          </button>
        </div>
      </div>
    )
  }

  const byPart = PART_NUMBERS.map((p) => ({
    part: p,
    count: mistakes.filter((question) => question.part === p).length,
  })).filter((entry) => entry.count > 0)

  return (
    <div className="stack">
      <h1>Practise my mistakes</h1>
      <p>{`You have ${countLabel(mistakes.length, 'question')} to practise.`}</p>
      <p>A question leaves this list after you answer it correctly twice in a row.</p>

      <ul className="stack--sm">
        {byPart.map((entry) => (
          <li key={entry.part}>
            {`${PARTS[entry.part].label}: ${countLabel(entry.count, 'question')}`}
          </li>
        ))}
      </ul>

      <div className="row">
        <button type="button" className="btn btn--primary" onClick={() => setRun(drawRun())}>
          Start (up to 10 questions)
        </button>
      </div>
    </div>
  )
}

import { useRef, useState } from 'react'
import type { JSX } from 'react'
import { getBank } from '../data/bank'
import { floorPercent } from '../engine/grade'
import { createRng, randomSeed } from '../engine/rng'
import { pickPracticeQuestions } from '../engine/review'
import { topicStats } from '../engine/stats'
import { routeToHash } from '../lib/routes'
import { storage } from '../storage/storage'
import { PART_NUMBERS, PARTS, TOPICS } from '../types'
import type { Clock, Navigate, PartNumber, Question, QuestionBank, Rng, TopicId } from '../types'
import { PracticeSession } from './practice/PracticeSession'

export interface StudyPageProps {
  part: PartNumber | null
  navigate: Navigate
  bank?: QuestionBank
  clock?: Clock
  rng?: Rng
}

type TopicChoice = 'all' | TopicId
const COUNT_CHOICES = ['10', '20', 'all'] as const
type CountChoice = (typeof COUNT_CHOICES)[number]

function isCountChoice(value: string): value is CountChoice {
  return (COUNT_CHOICES as readonly string[]).includes(value)
}

function countLabel(n: number, noun: string): string {
  return `${n} ${n === 1 ? noun : `${noun}s`}`
}

function candidatesFor(bank: QuestionBank, part: PartNumber, topic: TopicChoice): readonly Question[] {
  if (topic === 'all') return bank.byPart[part]
  return (bank.byTopic.get(topic) ?? []).filter((question) => question.part === part)
}

export function StudyPage({ part, navigate, bank = getBank(), clock = Date.now, rng }: StudyPageProps): JSX.Element {
  const [ownRng] = useState(() => createRng(randomSeed()))
  const activeRng = rng ?? ownRng

  if (part === null) {
    return <StudyOverview bank={bank} navigate={navigate} />
  }
  return (
    <StudyPartPage
      key={part}
      part={part}
      navigate={navigate}
      bank={bank}
      clock={clock}
      rng={activeRng}
    />
  )
}

function StudyOverview({ bank, navigate }: { bank: QuestionBank; navigate: Navigate }): JSX.Element {
  const topics = topicStats(storage.loadStats(), bank)

  return (
    <div className="stack">
      <h1>Study by part</h1>
      <p>Untimed practice with instant feedback. Choose a part of the booklet.</p>
      {PART_NUMBERS.map((p) => {
        const forPart = topics.filter((topic) => topic.part === p)
        const answered = forPart.reduce((sum, topic) => sum + topic.answered, 0)
        const correct = forPart.reduce((sum, topic) => sum + topic.correct, 0)
        return (
          <div key={p} className="card study-page__card">
            <h2 className="study-page__card-title">{PARTS[p].label}</h2>
            <p className="muted">{countLabel(bank.byPart[p].length, 'question')}</p>
            <p>
              {answered === 0
                ? 'Not started yet'
                : `Your accuracy: ${floorPercent(correct, answered)}%`}
            </p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => navigate({ name: 'study', part: p })}
            >
              {`Study Part ${p}`}
            </button>
          </div>
        )
      })}
    </div>
  )
}

interface StudyRun {
  readonly id: number
  readonly topic: TopicChoice
  readonly count: CountChoice
  readonly questions: readonly Question[]
}

interface StudyPartPageProps {
  part: PartNumber
  navigate: Navigate
  bank: QuestionBank
  clock: Clock
  rng: Rng
}

function StudyPartPage({ part, navigate, bank, clock, rng }: StudyPartPageProps): JSX.Element {
  const info = PARTS[part]
  const [topic, setTopic] = useState<TopicChoice>('all')
  const [countChoice, setCountChoice] = useState<CountChoice>('10')
  const [run, setRun] = useState<StudyRun | null>(null)
  const runCounter = useRef(0)

  const topicIds = (Object.keys(TOPICS) as TopicId[]).filter(
    (id) => TOPICS[id].part === part && (bank.byTopic.get(id)?.length ?? 0) > 0,
  )
  const pool = candidatesFor(bank, part, topic)
  const allCount = pool.length

  const drawRun = (chosenTopic: TopicChoice, chosenCount: CountChoice): StudyRun => {
    const candidates = candidatesFor(bank, part, chosenTopic)
    const size = chosenCount === 'all' ? candidates.length : Number(chosenCount)
    runCounter.current += 1
    return {
      id: runCounter.current,
      topic: chosenTopic,
      count: chosenCount,
      questions: pickPracticeQuestions(candidates, size, rng, storage.loadStats()),
    }
  }

  const chooseAnotherPart = (
    <p>
      <a
        href={routeToHash({ name: 'study', part: null })}
        onClick={(event) => {
          event.preventDefault()
          navigate({ name: 'study', part: null })
        }}
      >
        Choose another part
      </a>
    </p>
  )

  if (run !== null) {
    return (
      <div className="stack">
        <h1>{info.label}</h1>
        {chooseAnotherPart}
        <PracticeSession
          key={run.id}
          questions={run.questions}
          source="study"
          rng={rng}
          clock={clock}
          exitLabel="Change settings"
          onRestart={() => setRun(drawRun(run.topic, run.count))}
          onExit={() => setRun(null)}
        />
      </div>
    )
  }

  return (
    <div className="stack">
      <h1>{info.label}</h1>
      {chooseAnotherPart}

      <div className="stack">
        <div>
          <label htmlFor={`study-topic-${part}`}>Topic</label>
          <select
            id={`study-topic-${part}`}
            value={topic}
            onChange={(event) => {
              const next = topicIds.find((id) => id === event.target.value)
              setTopic(next ?? 'all')
            }}
          >
            <option value="all">All topics</option>
            {topicIds.map((id) => (
              <option key={id} value={id}>
                {`${TOPICS[id].label} (${bank.byTopic.get(id)?.length ?? 0})`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`study-count-${part}`}>Number of questions</label>
          <select
            id={`study-count-${part}`}
            value={countChoice}
            onChange={(event) => {
              if (isCountChoice(event.target.value)) setCountChoice(event.target.value)
            }}
          >
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="all">{`All (${allCount})`}</option>
          </select>
        </div>

        {allCount === 0 && <p className="muted">There are no questions for this choice yet.</p>}

        <div className="row">
          <button
            type="button"
            className="btn btn--primary"
            disabled={allCount === 0}
            onClick={() => setRun(drawRun(topic, countChoice))}
          >
            Start
          </button>
        </div>
      </div>
    </div>
  )
}

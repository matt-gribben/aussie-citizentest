import { useState } from 'react'
import { Modal } from '../components/Modal'
import { formatHMS } from '../engine/timer'
import { mistakeQuestions, topicStats, weakTopics } from '../engine/stats'
import { getBank } from '../data/bank'
import { storage } from '../storage/storage'
import { PARTS, TOPICS } from '../types'
import type { AttemptRecord, Navigate, QuestionBank, QuestionStatsMap, TopicStat } from '../types'
import './history.css'

export interface HistoryPageProps {
  navigate: Navigate
  bank?: QuestionBank
}

interface HistorySnapshot {
  readonly attempts: readonly AttemptRecord[]
  readonly stats: QuestionStatsMap
}

function loadSnapshot(): HistorySnapshot {
  return { attempts: storage.listAttempts(), stats: storage.loadStats() }
}

function formatDate(endedAt: number): string {
  return new Date(endedAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })
}

function formatTest(attempt: AttemptRecord): string {
  const variant = attempt.config.variant === 'assisted' ? 'Assisted' : 'Standard'
  const source = attempt.config.source === 'official-sample' ? 'Official sample' : 'Random'
  return `${variant} · ${source}`
}

function resultLabel(attempt: AttemptRecord): 'PASS' | 'FAIL' {
  return attempt.grade.passed ? 'PASS' : 'FAIL'
}

function describeTopic(stat: TopicStat): string {
  return `${Math.floor(stat.accuracy * 100)}% correct (${stat.correct}/${stat.answered})`
}

export function HistoryPage({ navigate, bank: bankProp }: HistoryPageProps) {
  const bank = bankProp ?? getBank()
  const [snapshot, setSnapshot] = useState<HistorySnapshot>(loadSnapshot)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { attempts, stats } = snapshot

  const isEmpty = attempts.length === 0 && Object.keys(stats).length === 0

  if (isEmpty) {
    return (
      <section className="stack history-page">
        <h1>Your history</h1>
        <div className="card stack">
          <p>No tests yet. Your results and progress will appear here.</p>
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'exam-start' })}>
              Take a practice test
            </button>
          </div>
        </div>
      </section>
    )
  }

  const passedCount = attempts.filter((attempt) => attempt.grade.passed).length
  const best = attempts.reduce<AttemptRecord | null>(
    (top, attempt) => (top === null || attempt.grade.overallPercent > top.grade.overallPercent ? attempt : top),
    null,
  )
  const averagePercent =
    attempts.length === 0
      ? null
      : Math.floor(attempts.reduce((sum, attempt) => sum + attempt.grade.overallPercent, 0) / attempts.length)
  const lastFive = attempts
    .slice(0, 5)
    .map((attempt) => `${resultLabel(attempt)} ${attempt.grade.totalCorrect}/${attempt.grade.totalQuestions}`)
    .join(', ')

  const weak = weakTopics(stats, bank)
  const answeredTopics = topicStats(stats, bank).filter((stat) => stat.answered > 0)
  const mistakeCount = mistakeQuestions(stats, bank).length

  function handleClear(): void {
    storage.clearHistory()
    setConfirmOpen(false)
    setSnapshot(loadSnapshot())
  }

  return (
    <section className="stack history-page">
      <h1>Your history</h1>

      <section className="card" aria-label="Summary">
        <dl className="history-summary">
          <dt>Tests taken</dt>
          <dd>{attempts.length}</dd>
          <dt>Passed</dt>
          <dd>{passedCount}</dd>
          <dt>Best overall mark</dt>
          <dd>{best === null ? '-' : `${best.grade.totalCorrect}/${best.grade.totalQuestions}`}</dd>
          <dt>Average overall mark</dt>
          <dd>{averagePercent === null ? '-' : `${averagePercent}%`}</dd>
          <dt>Last 5 results</dt>
          <dd>{lastFive === '' ? '-' : lastFive}</dd>
        </dl>
      </section>

      <section className="stack">
        <h2>Topics to work on</h2>
        {weak.length === 0 ? (
          <p className="muted">Answer at least 3 questions on a topic to see your weak topics here.</p>
        ) : (
          <ul className="history-topics">
            {weak.map((stat) => (
              <li key={stat.topic} className="card history-topic">
                <p className="history-topic__label">{stat.label}</p>
                <p className="part-label">{PARTS[stat.part].label}</p>
                <p>{describeTopic(stat)}</p>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => navigate({ name: 'study', part: stat.part })}
                >
                  Study this part
                </button>
              </li>
            ))}
          </ul>
        )}

        <details>
          <summary>All topics</summary>
          {answeredTopics.length === 0 ? (
            <p className="muted">No topics answered yet.</p>
          ) : (
            <div className="history-table-wrap" tabIndex={0} role="region" aria-label="All topics">
              <table className="table">
                <caption>All topics</caption>
                <thead>
                  <tr>
                    <th scope="col">Topic</th>
                    <th scope="col">Part</th>
                    <th scope="col">Answered</th>
                    <th scope="col">Correct</th>
                    <th scope="col">Accuracy</th>
                  </tr>
                </thead>
                <tbody>
                  {answeredTopics.map((stat) => (
                    <tr key={stat.topic}>
                      <th scope="row">{TOPICS[stat.topic].label}</th>
                      <td>{PARTS[stat.part].label}</td>
                      <td>{stat.answered}</td>
                      <td>{stat.correct}</td>
                      <td>{`${Math.floor(stat.accuracy * 100)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      </section>

      <section className="stack">
        <h2>My mistakes</h2>
        <p>{mistakeCount} questions in My mistakes</p>
        {mistakeCount > 0 && (
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => navigate({ name: 'mistakes' })}>
              Practise my mistakes
            </button>
          </div>
        )}
      </section>

      {attempts.length > 0 && (
        <section className="stack">
          <div className="history-table-wrap" tabIndex={0} role="region" aria-label="Past tests">
            <table className="table">
              <caption>Past tests</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Test</th>
                  <th scope="col">Result</th>
                  <th scope="col">Values</th>
                  <th scope="col">Overall</th>
                  <th scope="col">Time taken</th>
                  <th scope="col">Reviewed</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => {
                  const wrong = attempt.items.filter((item) => !item.correct).length
                  const checked = Object.keys(attempt.review).length
                  const label = resultLabel(attempt)
                  return (
                    <tr key={attempt.id}>
                      <td>{formatDate(attempt.endedAt)}</td>
                      <td>{formatTest(attempt)}</td>
                      <td>
                        <span className={label === 'PASS' ? 'badge badge--pass' : 'badge badge--fail'}>{label}</span>
                      </td>
                      <td>{`${attempt.grade.valuesCorrect}/${attempt.grade.valuesTotal}`}</td>
                      <td>{`${attempt.grade.totalCorrect}/${attempt.grade.totalQuestions} (${attempt.grade.overallPercent}%)`}</td>
                      <td>{formatHMS(attempt.elapsedMs)}</td>
                      <td>{wrong === 0 ? '-' : `${checked}/${wrong}`}</td>
                      <td>
                        <div className="history-actions">
                          <button
                            type="button"
                            className="btn btn--secondary"
                            onClick={() => navigate({ name: 'results', attemptId: attempt.id })}
                          >
                            View result
                          </button>
                          {wrong > 0 && (
                            <button
                              type="button"
                              className="btn btn--secondary"
                              onClick={() => navigate({ name: 'review', attemptId: attempt.id })}
                            >
                              Review
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="row">
        <button type="button" className="btn btn--secondary" onClick={() => setConfirmOpen(true)}>
          Clear history
        </button>
      </div>

      <Modal
        open={confirmOpen}
        title="Clear history?"
        role="alertdialog"
        onClose={() => setConfirmOpen(false)}
        actions={[
          { label: 'Clear history', onClick: handleClear, variant: 'primary' },
          { label: 'Cancel', onClick: () => setConfirmOpen(false), variant: 'secondary', autoFocus: true },
        ]}
      >
        <p>This deletes all past test results and your learning progress. It cannot be undone.</p>
      </Modal>
    </section>
  )
}

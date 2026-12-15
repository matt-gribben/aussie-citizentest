import { questionStatus } from '../../engine/examSession'
import type { ExamSession, QuestionStatus } from '../../types'
import './exam.css'

export interface ExamSidebarProps {
  session: ExamSession
  onGoTo: (index: number) => void
}

const STATUS_ICON: Record<QuestionStatus, string> = {
  'not-started': '○',
  answered: '●',
  flagged: '⚑',
}

const STATUS_TEXT: Record<QuestionStatus, string> = {
  'not-started': 'Not started',
  answered: 'Answered',
  flagged: 'Marked for review',
}

export function ExamSidebar({ session, onGoTo }: ExamSidebarProps) {
  return (
    <nav aria-label="Question list" className="exam-sidebar">
      <ol className="exam-sidebar__list">
        {session.items.map((_, index) => {
          const status = questionStatus(session, index)
          const isCurrent = index === session.currentIndex
          const text = STATUS_TEXT[status]
          return (
            <li key={index} className="exam-sidebar__item">
              <button
                type="button"
                title={text}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onGoTo(index)}
              >
                <span className="exam-sidebar__icon" aria-hidden="true">
                  {STATUS_ICON[status]}
                </span>
                <span>Question {index + 1}</span>
                <span className="visually-hidden">: {text}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

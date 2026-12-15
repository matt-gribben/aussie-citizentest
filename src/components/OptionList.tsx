import type { OptionId, QuestionOption } from '../types'
import './components.css'

export interface OptionListProps {
  /** Unique radio-group name, e.g. `q-${question.id}`. */
  name: string
  /** Rendered as the fieldset legend (the question prompt). */
  legend: string
  /** Already in display order. */
  options: readonly QuestionOption[]
  selectedId: OptionId | null
  onSelect?: (id: OptionId) => void
  disabled?: boolean
  /** When given, mark the correct option and (if different) the selected wrong option. */
  reveal?: { correctOptionId: OptionId }
}

export function OptionList({ name, legend, options, selectedId, onSelect, disabled = false, reveal }: OptionListProps) {
  return (
    <fieldset className="option-list">
      <legend className="option-list__legend">{legend}</legend>
      {options.map((option) => {
        const isSelected = selectedId === option.id
        const isCorrect = reveal !== undefined && reveal.correctOptionId === option.id
        const isWrongSelected = reveal !== undefined && isSelected && !isCorrect

        const classes = ['option']
        if (isSelected) classes.push('option--selected')
        if (isCorrect) classes.push('option--correct')
        if (isWrongSelected) classes.push('option--incorrect')

        return (
          <label key={option.id} className={classes.join(' ')}>
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={isSelected}
              disabled={disabled}
              onChange={() => onSelect?.(option.id)}
            />
            <span className="option__text">{option.text}</span>
            {isCorrect && (
              <span className="option__tag option__tag--correct">
                <span aria-hidden="true">✓</span> <span>Correct answer</span>
              </span>
            )}
            {isCorrect && isSelected && (
              <span className="option__tag option__tag--correct">
                <span>Your answer - correct</span>
              </span>
            )}
            {isWrongSelected && (
              <span className="option__tag option__tag--incorrect">
                <span aria-hidden="true">✗</span> <span>Your answer</span>
              </span>
            )}
          </label>
        )
      })}
    </fieldset>
  )
}

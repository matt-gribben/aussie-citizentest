import type { DisplaySettings, FontStep } from '../types'

export interface AccessibilityBarProps {
  settings: DisplaySettings
  onChange: (settings: DisplaySettings) => void
}

const SIZE_LABEL: Record<FontStep, string> = {
  0: 'Normal',
  1: 'Large',
  2: 'Extra large',
}

/** Toggles and text-size controls. It calls onChange only; App writes storage and the DOM. */
export function AccessibilityBar({ settings, onChange }: AccessibilityBarProps) {
  const step = settings.fontStep
  const canDecrease = step > 0
  const canIncrease = step < 2

  function setFontStep(fontStep: FontStep) {
    onChange({ ...settings, fontStep })
  }

  return (
    <div role="group" aria-label="Accessibility" className="a11y-bar">
      <button
        type="button"
        className="btn btn--secondary"
        aria-pressed={settings.highContrast}
        onClick={() => onChange({ ...settings, highContrast: !settings.highContrast })}
      >
        High contrast
      </button>
      <button
        type="button"
        className="btn btn--secondary"
        disabled={!canDecrease}
        onClick={() => setFontStep(step === 2 ? 1 : 0)}
      >
        <span aria-hidden="true">A−</span>
        <span className="visually-hidden">Decrease text size</span>
      </button>
      <button
        type="button"
        className="btn btn--secondary"
        disabled={!canIncrease}
        onClick={() => setFontStep(step === 0 ? 1 : 2)}
      >
        <span aria-hidden="true">A+</span>
        <span className="visually-hidden">Increase text size</span>
      </button>
      <p className="visually-hidden" role="status">
        Text size: {SIZE_LABEL[step]}
      </p>
    </div>
  )
}

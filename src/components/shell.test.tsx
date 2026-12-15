import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { DisplaySettings, Route } from '../types'
import { parseHash, routeToHash } from '../lib/routes'
import { applyDisplaySettings } from '../lib/displaySettings'
import { AccessibilityBar } from './AccessibilityBar'
import { Layout } from './Layout'

const ALL_ROUTES: readonly Route[] = [
  { name: 'home' },
  { name: 'exam-start' },
  { name: 'exam' },
  { name: 'results', attemptId: 'a b' },
  { name: 'results', attemptId: 'x/y?z#w' },
  { name: 'review', attemptId: 'attempt-1' },
  { name: 'study', part: null },
  { name: 'study', part: 1 },
  { name: 'study', part: 2 },
  { name: 'study', part: 3 },
  { name: 'study', part: 4 },
  { name: 'mistakes' },
  { name: 'history' },
]

const BASE_SETTINGS: DisplaySettings = { highContrast: false, fontStep: 0, ttsRate: 1 }

describe('routes', () => {
  it('round-trips every route kind', () => {
    for (const route of ALL_ROUTES) {
      expect(routeToHash(parseHash(routeToHash(route)))).toBe(routeToHash(route))
      expect(parseHash(routeToHash(route))).toEqual(route)
    }
  })

  it('parses empty, "#" and "#/" as home', () => {
    expect(parseHash('')).toEqual({ name: 'home' })
    expect(parseHash('#')).toEqual({ name: 'home' })
    expect(parseHash('#/')).toEqual({ name: 'home' })
  })

  it('gives not-found for an out-of-range part and an unknown path', () => {
    expect(parseHash('#/study/5')).toEqual({ name: 'not-found' })
    expect(parseHash('#/nope')).toEqual({ name: 'not-found' })
  })

  it('decodes the attempt id segment', () => {
    expect(parseHash('#/results/a%20b')).toEqual({ name: 'results', attemptId: 'a b' })
  })

  it('gives not-found for a malformed URI sequence', () => {
    expect(parseHash('#/results/%E0%A4%A')).toEqual({ name: 'not-found' })
  })

  it('ignores one trailing slash', () => {
    expect(parseHash('#/study/2/')).toEqual({ name: 'study', part: 2 })
  })

  it('maps the exam route to #/test/run', () => {
    expect(routeToHash({ name: 'exam' })).toBe('#/test/run')
    expect(parseHash('#/test/run')).toEqual({ name: 'exam' })
  })
})

describe('applyDisplaySettings', () => {
  it('sets both data attributes on the given root', () => {
    const root = document.createElement('html')
    applyDisplaySettings({ highContrast: true, fontStep: 2, ttsRate: 1 }, root)
    expect(root.dataset.contrast).toBe('high')
    expect(root.dataset.fontStep).toBe('2')

    applyDisplaySettings(BASE_SETTINGS, root)
    expect(root.dataset.contrast).toBe('normal')
    expect(root.dataset.fontStep).toBe('0')
  })
})

describe('AccessibilityBar', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('calls onChange with highContrast true when "High contrast" is clicked', () => {
    const onChange = vi.fn()
    render(<AccessibilityBar settings={BASE_SETTINGS} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'High contrast' }))
    expect(onChange).toHaveBeenCalledWith({ ...BASE_SETTINGS, highContrast: true })
  })

  it('reflects the high-contrast state with aria-pressed', () => {
    render(
      <AccessibilityBar
        settings={{ ...BASE_SETTINGS, highContrast: true }}
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'High contrast' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('disables A+ at step 2', () => {
    render(
      <AccessibilityBar settings={{ ...BASE_SETTINGS, fontStep: 2 }} onChange={vi.fn()} />,
    )
    expect(screen.getByRole('button', { name: 'Increase text size' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Decrease text size' })).toBeEnabled()
  })

  it('disables A- at step 0', () => {
    render(<AccessibilityBar settings={BASE_SETTINGS} onChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Decrease text size' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Increase text size' })).toBeEnabled()
  })

  it('steps the font size up and down through onChange', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <AccessibilityBar settings={BASE_SETTINGS} onChange={onChange} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Increase text size' }))
    expect(onChange).toHaveBeenLastCalledWith({ ...BASE_SETTINGS, fontStep: 1 })

    rerender(<AccessibilityBar settings={{ ...BASE_SETTINGS, fontStep: 2 }} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Decrease text size' }))
    expect(onChange).toHaveBeenLastCalledWith({ ...BASE_SETTINGS, fontStep: 1 })
  })

  it('announces the text size in a status region', () => {
    render(<AccessibilityBar settings={{ ...BASE_SETTINGS, fontStep: 1 }} onChange={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('Text size: Large')
  })

  it('is a labelled group', () => {
    render(<AccessibilityBar settings={BASE_SETTINGS} onChange={vi.fn()} />)
    expect(screen.getByRole('group', { name: 'Accessibility' })).toBeInTheDocument()
  })
})

describe('Layout', () => {
  const noop = () => {}

  function renderLayout(route: Route, focusMode = false) {
    return render(
      <Layout
        route={route}
        settings={BASE_SETTINGS}
        onSettingsChange={noop}
        focusMode={focusMode}
      >
        <p>Page body</p>
      </Layout>,
    )
  }

  it('sets aria-current on the matching nav link only', () => {
    renderLayout({ name: 'study', part: 3 })
    expect(screen.getByRole('link', { name: 'Study' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('treats results and review as the Practice test section', () => {
    const { unmount } = renderLayout({ name: 'results', attemptId: 'abc' })
    expect(screen.getByRole('link', { name: 'Practice test' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    unmount()
    renderLayout({ name: 'review', attemptId: 'abc' })
    expect(screen.getByRole('link', { name: 'Practice test' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('hides the nav in focusMode', () => {
    renderLayout({ name: 'exam' }, true)
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull()
  })

  it('shows the nav outside focusMode', () => {
    renderLayout({ name: 'home' })
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('renders children inside main#main', () => {
    renderLayout({ name: 'home' })
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'main')
    expect(within(main).getByText('Page body')).toBeInTheDocument()
  })

  it('renders the footer line', () => {
    renderLayout({ name: 'home' })
    expect(
      screen.getByText(
        'Questions are based on the testable section of Australian Citizenship: Our Common Bond.',
      ),
    ).toBeInTheDocument()
  })
})

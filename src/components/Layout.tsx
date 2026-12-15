import type { MouseEvent, ReactNode } from 'react'
import type { DisplaySettings, Route } from '../types'
import { routeToHash } from '../lib/routes'
import { AccessibilityBar } from './AccessibilityBar'

export interface LayoutProps {
  route: Route
  settings: DisplaySettings
  onSettingsChange: (settings: DisplaySettings) => void
  /** true during a running exam: hide the nav and make the site title plain text. */
  focusMode?: boolean
  children: ReactNode
}

const SITE_TITLE = 'Australian Citizenship Practice Test'
const FOOTER_TEXT =
  'Questions are based on the testable section of Australian Citizenship: Our Common Bond.'

interface NavItem {
  readonly label: string
  readonly route: Route
  /** Route names that count as this nav item being the current page. */
  readonly matches: readonly Route['name'][]
}

const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', route: { name: 'home' }, matches: ['home'] },
  {
    label: 'Practice test',
    route: { name: 'exam-start' },
    matches: ['exam-start', 'exam', 'results', 'review'],
  },
  { label: 'Study', route: { name: 'study', part: null }, matches: ['study'] },
  { label: 'My mistakes', route: { name: 'mistakes' }, matches: ['mistakes'] },
  { label: 'History', route: { name: 'history' }, matches: ['history'] },
]

function skipToMain(event: MouseEvent<HTMLAnchorElement>) {
  // Keep the URL hash (the route) unchanged; just move focus.
  event.preventDefault()
  document.getElementById('main')?.focus()
}

export function Layout({
  route,
  settings,
  onSettingsChange,
  focusMode = false,
  children,
}: LayoutProps) {
  return (
    <>
      <a className="skip-link" href="#main" onClick={skipToMain}>
        Skip to main content
      </a>
      <header className="site-header">
        <div className="container site-header-inner">
          {focusMode ? (
            <div className="site-title">{SITE_TITLE}</div>
          ) : (
            <div className="site-title">
              <a href={routeToHash({ name: 'home' })}>{SITE_TITLE}</a>
            </div>
          )}
          {focusMode ? null : (
            <nav aria-label="Main" className="site-nav">
              <ul className="site-nav-list">
                {NAV_ITEMS.map((item) => {
                  const isCurrent = item.matches.includes(route.name)
                  return (
                    <li key={item.label}>
                      <a
                        href={routeToHash(item.route)}
                        aria-current={isCurrent ? 'page' : undefined}
                      >
                        {item.label}
                      </a>
                    </li>
                  )
                })}
              </ul>
            </nav>
          )}
          <AccessibilityBar settings={settings} onChange={onSettingsChange} />
        </div>
      </header>
      <main id="main" className="site-main container" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="container">
          <p>{FOOTER_TEXT}</p>
        </div>
      </footer>
    </>
  )
}

import { useEffect, useRef, useState } from 'react'
import type { JSX } from 'react'
import { Layout } from './components/Layout'
import { ExamPage } from './pages/ExamPage'
import { ExamStartPage } from './pages/ExamStartPage'
import { HistoryPage } from './pages/HistoryPage'
import { HomePage } from './pages/HomePage'
import { MistakesPage } from './pages/MistakesPage'
import { ResultsPage } from './pages/ResultsPage'
import { ReviewPage } from './pages/ReviewPage'
import { StudyPage } from './pages/StudyPage'
import { applyDisplaySettings } from './lib/displaySettings'
import { parseHash, routeToHash } from './lib/routes'
import { storage } from './storage/storage'
import type { DisplaySettings, Navigate, QuestionBank, Route } from './types'

const SITE_TITLE = 'Australian Citizenship Practice Test'

const PAGE_TITLES: Record<Route['name'], string> = {
  home: 'Home',
  'exam-start': 'Practice test',
  exam: 'Practice test in progress',
  results: 'Results',
  review: 'Review',
  study: 'Study',
  mistakes: 'My mistakes',
  history: 'History',
  'not-found': 'Page not found',
}

/**
 * Reads a hash into a route. Only '', '#' and '#/...' are routes; anything else
 * (for example '#main') keeps the previous route. An equivalent route returns
 * the previous object, so the route effects do not run again.
 */
function readRoute(hash: string, previous: Route): Route {
  const isRouteHash = hash === '' || hash === '#' || hash.startsWith('#/')
  if (!isRouteHash) return previous
  const next = parseHash(hash)
  if (next.name === previous.name && routeToHash(next) === routeToHash(previous)) {
    return previous
  }
  return next
}

function setLocationHash(hash: string): void {
  location.hash = hash
}

function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => readRoute(location.hash, { name: 'home' }))

  useEffect(() => {
    function onHashChange() {
      setRoute((previous) => readRoute(location.hash, previous))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  return route
}

export interface AppProps {
  /** Optional question bank for every page; the pages default to the real bank. */
  bank?: QuestionBank
}

export function App({ bank }: AppProps = {}): JSX.Element {
  const route = useHashRoute()
  const [settings, setSettings] = useState<DisplaySettings>(() => storage.loadSettings())
  const lastRoute = useRef<Route>(route)

  useEffect(() => {
    applyDisplaySettings(settings)
    storage.saveSettings(settings)
  }, [settings])

  // Runs on route changes only, not on the first render (StrictMode runs effects twice on mount).
  useEffect(() => {
    document.title = `${PAGE_TITLES[route.name]} - ${SITE_TITLE}`
    if (lastRoute.current === route) return
    lastRoute.current = route
    window.scrollTo(0, 0)
    document.getElementById('main')?.focus()
  }, [route])

  const navigate: Navigate = (next) => setLocationHash(routeToHash(next))

  const key = routeToHash(route)

  return (
    <Layout
      route={route}
      settings={settings}
      onSettingsChange={setSettings}
      focusMode={route.name === 'exam'}
    >
      {renderPage(route, key, navigate, bank)}
    </Layout>
  )
}

function renderPage(
  route: Route,
  key: string,
  navigate: Navigate,
  bank: QuestionBank | undefined,
): JSX.Element {
  switch (route.name) {
    case 'home':
      return <HomePage key={key} navigate={navigate} bank={bank} />
    case 'exam-start':
      return <ExamStartPage key={key} navigate={navigate} bank={bank} />
    case 'exam':
      return <ExamPage key={key} navigate={navigate} bank={bank} />
    case 'results':
      return <ResultsPage key={key} attemptId={route.attemptId} navigate={navigate} />
    case 'review':
      return <ReviewPage key={key} attemptId={route.attemptId} navigate={navigate} bank={bank} />
    case 'study':
      return <StudyPage key={key} part={route.part} navigate={navigate} bank={bank} />
    case 'mistakes':
      return <MistakesPage key={key} navigate={navigate} bank={bank} />
    case 'history':
      return <HistoryPage key={key} navigate={navigate} bank={bank} />
    case 'not-found':
      return (
        <div className="stack">
          <h1>Page not found</h1>
          <p>
            <a href={routeToHash({ name: 'home' })}>Go to the home page</a>
          </p>
        </div>
      )
  }
}

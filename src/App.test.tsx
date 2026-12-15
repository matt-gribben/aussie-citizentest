import { act, fireEvent, render, screen } from '@testing-library/react'
import { App } from './App'
import { buildBank } from './data/bankCore'
import { makeFixtureBank } from './test/fixtures'
import { storage } from './storage/storage'

function goToHash(hash: string) {
  act(() => {
    location.hash = hash
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    location.hash = ''
    delete document.documentElement.dataset.contrast
    window.scrollTo = vi.fn()
  })

  it('renders the home page for an empty hash', () => {
    render(<App bank={makeFixtureBank()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Australian citizenship practice test' })).toBeInTheDocument()
  })

  it('renders the history page after a hashchange to #/history', () => {
    render(<App bank={makeFixtureBank()} />)
    goToHash('#/history')
    expect(screen.getByRole('heading', { level: 1, name: 'Your history' })).toBeInTheDocument()
  })

  it('shows Page not found for an unknown route', () => {
    render(<App bank={makeFixtureBank()} />)
    goToHash('#/nope')
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })

  it('keeps the previous route for a hash that is not a route', () => {
    render(<App bank={makeFixtureBank()} />)
    goToHash('#/history')
    goToHash('#main')
    expect(screen.getByRole('heading', { level: 1, name: 'Your history' })).toBeInTheDocument()
  })

  it('the High contrast toggle sets the contrast attribute and persists it', () => {
    render(<App bank={makeFixtureBank()} />)
    fireEvent.click(screen.getByRole('button', { name: 'High contrast' }))
    expect(document.documentElement.dataset.contrast).toBe('high')
    expect(storage.loadSettings().highContrast).toBe(true)
  })

  it('shows a helpful message on the home page when the bank is empty', () => {
    render(<App bank={buildBank([])} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Australian citizenship practice test' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The question bank has no questions yet')
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled()
  })

  it('renders every route without throwing when the bank is empty', () => {
    render(<App bank={buildBank([])} />)
    for (const hash of ['#/test', '#/study', '#/study/1', '#/mistakes', '#/history']) {
      goToHash(hash)
      expect(document.querySelector('h1'), hash).not.toBeNull()
    }
  })
})

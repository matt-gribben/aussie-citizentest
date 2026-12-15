import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AttemptRecord, DisplaySettings, ExamSession, QuestionStat } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import {
  createMemoryStore,
  createStorage,
  getDefaultStore,
  STORAGE_KEYS,
  storage,
  type KeyValueStore,
} from './storage'

function makeAttempt(id: string, endedAt: number): AttemptRecord {
  return {
    schemaVersion: 1,
    id,
    config: { variant: 'standard', source: 'random' },
    startedAt: endedAt - 1000,
    endedAt,
    elapsedMs: 1000,
    durationMs: 2_700_000,
    endReason: 'submitted',
    bankVersion: 'abc123',
    items: [],
    grade: {
      parts: [
        { part: 1, correct: 0, total: 0 },
        { part: 2, correct: 0, total: 0 },
        { part: 3, correct: 0, total: 0 },
        { part: 4, correct: 0, total: 0 },
      ],
      valuesCorrect: 0,
      valuesTotal: 0,
      valuesPercent: 0,
      totalCorrect: 0,
      totalQuestions: 0,
      overallPercent: 0,
      valuesPassed: false,
      overallPassed: false,
      passed: false,
    },
    review: {},
  }
}

function makeSession(id: string): ExamSession {
  return {
    schemaVersion: 1,
    id,
    config: { variant: 'assisted', source: 'official-sample' },
    startedAt: 1_000,
    durationMs: 5_400_000,
    bankVersion: 'abc123',
    items: [{ questionId: 'off-01', optionOrder: ['c', 'a', 'b'] }],
    answers: { 'off-01': 'a' },
    flagged: ['off-01'],
    currentIndex: 0,
    warningShown: false,
    timeoutShownAt: null,
  }
}

function makeStat(questionId: string, answered: number): QuestionStat {
  return {
    questionId,
    answered,
    correct: answered,
    wrong: 0,
    streak: answered,
    lastAnsweredAt: 10,
    lastWrongAt: null,
  }
}

const SETTINGS: DisplaySettings = { highContrast: true, fontStep: 2, ttsRate: 1.5 }

function envelope(data: unknown): string {
  return JSON.stringify({ v: 1, data })
}

describe('createStorage', () => {
  let store: KeyValueStore
  let db: ReturnType<typeof createStorage>

  beforeEach(() => {
    store = createMemoryStore()
    db = createStorage(store)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('round-trips each key', () => {
    const attempt = makeAttempt('a1', 10)
    const session = makeSession('s1')
    const stats = { 'off-01': makeStat('off-01', 3) }

    db.saveAttempt(attempt)
    db.saveSession(session)
    db.saveStats(stats)
    db.saveSettings(SETTINGS)

    expect(db.listAttempts()).toEqual([attempt])
    expect(db.getAttempt('a1')).toEqual(attempt)
    expect(db.loadSession()).toEqual(session)
    expect(db.loadStats()).toEqual(stats)
    expect(db.loadSettings()).toEqual(SETTINGS)
  })

  it('stores the envelope exactly as {"v":1,"data":...}', () => {
    db.saveSettings(SETTINGS)
    expect(store.getItem(STORAGE_KEYS.settings)).toBe(envelope(SETTINGS))

    db.saveSession(makeSession('s1'))
    expect(store.getItem(STORAGE_KEYS.session)).toBe(envelope(makeSession('s1')))
  })

  it('returns the default and removes the key when the envelope version is wrong', () => {
    store.setItem(
      STORAGE_KEYS.settings,
      JSON.stringify({ v: 2, data: { highContrast: true, fontStep: 1, ttsRate: 1 } }),
    )

    expect(db.loadSettings()).toEqual(DEFAULT_SETTINGS)
    expect(store.getItem(STORAGE_KEYS.settings)).toBeNull()
  })

  it('returns the default for corrupt JSON', () => {
    store.setItem(STORAGE_KEYS.stats, '{not json')

    expect(db.loadStats()).toEqual({})
    expect(store.getItem(STORAGE_KEYS.stats)).toBeNull()
  })

  it('returns null for a missing session and for a corrupt one', () => {
    expect(db.loadSession()).toBeNull()
    store.setItem(STORAGE_KEYS.session, 'garbage')
    expect(db.loadSession()).toBeNull()
  })

  it('saveAttempt replaces a record with the same id', () => {
    db.saveAttempt(makeAttempt('same', 1))
    const replacement = { ...makeAttempt('same', 2), bankVersion: 'new' }
    db.saveAttempt(replacement)

    const list = db.listAttempts()
    expect(list).toHaveLength(1)
    expect(list[0]).toEqual(replacement)
  })

  it('keeps only the 100 newest attempts after 105 saves', () => {
    for (let i = 1; i <= 105; i += 1) {
      db.saveAttempt(makeAttempt(`a${i}`, i))
    }

    const list = db.listAttempts()
    expect(list).toHaveLength(100)
    expect(list[0]?.id).toBe('a105')
    expect(list[99]?.id).toBe('a6')
  })

  it('listAttempts is sorted newest first by endedAt', () => {
    db.saveAttempt(makeAttempt('m', 5))
    db.saveAttempt(makeAttempt('n', 9))
    db.saveAttempt(makeAttempt('o', 1))

    expect(db.listAttempts().map((attempt) => attempt.endedAt)).toEqual([9, 5, 1])
  })

  it('drops invalid history entries on read', () => {
    store.setItem(
      STORAGE_KEYS.history,
      envelope([makeAttempt('good', 2), { id: 'no-version' }, null, 'text']),
    )

    expect(db.listAttempts().map((attempt) => attempt.id)).toEqual(['good'])
  })

  it('updateAttempt returns and stores the new record, or null for an unknown id', () => {
    db.saveAttempt(makeAttempt('x', 1))

    const updated = db.updateAttempt('x', (attempt) => ({ ...attempt, elapsedMs: 42 }))
    expect(updated?.elapsedMs).toBe(42)
    expect(db.getAttempt('x')?.elapsedMs).toBe(42)

    expect(db.updateAttempt('missing', (attempt) => attempt)).toBeNull()
  })

  it('clearHistory keeps the settings and the session', () => {
    db.saveAttempt(makeAttempt('a1', 1))
    db.saveStats({ 'off-01': makeStat('off-01', 1) })
    db.saveSettings(SETTINGS)
    db.saveSession(makeSession('s1'))

    db.clearHistory()

    expect(db.listAttempts()).toEqual([])
    expect(db.loadStats()).toEqual({})
    expect(db.loadSettings()).toEqual(SETTINGS)
    expect(db.loadSession()).toEqual(makeSession('s1'))
  })

  it('clearSession removes only the session', () => {
    db.saveSession(makeSession('s1'))
    db.saveSettings(SETTINGS)

    db.clearSession()

    expect(db.loadSession()).toBeNull()
    expect(db.loadSettings()).toEqual(SETTINGS)
  })

  it('loadStats drops entries that are not objects with a numeric answered', () => {
    store.setItem(
      STORAGE_KEYS.stats,
      envelope({
        good: makeStat('good', 2),
        bad: { answered: 'two' },
        nothing: null,
        text: 'x',
      }),
    )

    expect(Object.keys(db.loadStats())).toEqual(['good'])
  })

  it('invalid settings fields fall back individually', () => {
    store.setItem(
      STORAGE_KEYS.settings,
      envelope({ highContrast: true, fontStep: 2, ttsRate: 'fast' }),
    )
    expect(db.loadSettings()).toEqual({ highContrast: true, fontStep: 2, ttsRate: DEFAULT_SETTINGS.ttsRate })

    store.setItem(
      STORAGE_KEYS.settings,
      envelope({ highContrast: 'yes', fontStep: 3, ttsRate: 9 }),
    )
    expect(db.loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('a store whose setItem always throws does not throw from save calls', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const failing: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {},
    }
    const broken = createStorage(failing)

    expect(() => broken.saveAttempt(makeAttempt('a1', 1))).not.toThrow()
    expect(() => broken.saveStats({})).not.toThrow()
    expect(() => broken.saveSettings(SETTINGS)).not.toThrow()
    expect(() => broken.saveSession(makeSession('s1'))).not.toThrow()
    expect(warn).toHaveBeenCalled()
  })

  it('keeps the newest half of the history when only large values fail', () => {
    let limit = Number.POSITIVE_INFINITY
    const sized: KeyValueStore = {
      getItem: (key) => store.getItem(key),
      setItem: (key, value) => {
        if (value.length > limit) throw new Error('quota')
        store.setItem(key, value)
      },
      removeItem: (key) => store.removeItem(key),
    }
    const sizedDb = createStorage(sized)

    for (let i = 1; i <= 100; i += 1) {
      sizedDb.saveAttempt(makeAttempt(`a${i}`, i))
    }
    const fullLength = store.getItem(STORAGE_KEYS.history)?.length ?? 0
    limit = Math.floor(fullLength * 0.75)

    sizedDb.saveAttempt(makeAttempt('a101', 101))

    const list = sizedDb.listAttempts()
    expect(list).toHaveLength(50)
    expect(list[0]?.id).toBe('a101')
    expect(list[49]?.id).toBe('a52')
  })
})

describe('storage singleton', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('persists settings to jsdom localStorage', () => {
    storage.saveSettings(SETTINGS)

    expect(localStorage.getItem(STORAGE_KEYS.settings)).toBe(envelope(SETTINGS))
    expect(storage.loadSettings()).toEqual(SETTINGS)
  })

  it('getDefaultStore falls back to memory when localStorage refuses writes', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })

    const fallback = getDefaultStore()
    fallback.setItem('k', 'v')

    expect(fallback.getItem('k')).toBe('v')
    expect(localStorage.getItem('k')).toBeNull()
  })
})

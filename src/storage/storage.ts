import type {
  AttemptRecord,
  DisplaySettings,
  ExamSession,
  FontStep,
  QuestionStat,
  QuestionStatsMap,
} from '../types'
import { DEFAULT_SETTINGS } from '../types'

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const STORAGE_VERSION = 1
export const STORAGE_KEYS = {
  history: 'aussie-ct:v1:history',
  session: 'aussie-ct:v1:session',
  stats: 'aussie-ct:v1:stats',
  settings: 'aussie-ct:v1:settings',
} as const
export const MAX_HISTORY = 100

export interface AppStorage {
  /** Newest first (endedAt desc). Entries that aren't objects with a string id and schemaVersion 1 are dropped. */
  listAttempts(): AttemptRecord[]
  getAttempt(id: string): AttemptRecord | null
  /** Insert, or replace by id; keep the newest MAX_HISTORY. */
  saveAttempt(attempt: AttemptRecord): void
  /** Applies update to the stored attempt and saves it; returns the new record, or null if not found. */
  updateAttempt(id: string, update: (attempt: AttemptRecord) => AttemptRecord): AttemptRecord | null
  /** Removes history AND stats (settings and the session stay). */
  clearHistory(): void
  /** Raw payload or null. Callers MUST validate it with validateSession (E2). */
  loadSession(): unknown
  saveSession(session: ExamSession): void
  clearSession(): void
  loadStats(): QuestionStatsMap
  saveStats(stats: QuestionStatsMap): void
  /** Merged over DEFAULT_SETTINGS; an invalid field falls back to its default. */
  loadSettings(): DisplaySettings
  saveSettings(settings: DisplaySettings): void
}

const PROBE_KEY = 'aussie-ct:probe'

/** Private: the only place a stored value is migrated. In v1 there is nothing to migrate. */
function migrate(_key: string, _raw: string): unknown {
  return null
}

function isRecord(data: unknown): data is Record<string, unknown> {
  return typeof data === 'object' && data !== null && !Array.isArray(data)
}

function isArray(data: unknown): data is unknown[] {
  return Array.isArray(data)
}

function isPresent(data: unknown): data is unknown {
  return data !== null && data !== undefined
}

function isAttemptLike(entry: unknown): entry is AttemptRecord {
  return isRecord(entry) && typeof entry.id === 'string' && entry.schemaVersion === 1
}

function isStatLike(entry: unknown): entry is QuestionStat {
  return isRecord(entry) && typeof entry.answered === 'number'
}

function isFontStep(value: unknown): value is FontStep {
  return value === 0 || value === 1 || value === 2
}

function isTtsRate(value: unknown): value is number {
  return typeof value === 'number' && value >= 0.5 && value <= 2
}

function byEndedAtDesc(a: AttemptRecord, b: AttemptRecord): number {
  return b.endedAt - a.endedAt
}

/** Returns the envelope payload, or null when the JSON is corrupt or the version is wrong. */
function parseEnvelope(raw: string): { readonly data: unknown } | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (isRecord(parsed) && parsed.v === STORAGE_VERSION && 'data' in parsed) {
      return { data: parsed.data }
    }
    return null
  } catch {
    return null
  }
}

export function createMemoryStore(): KeyValueStore {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    },
    removeItem: (key) => {
      values.delete(key)
    },
  }
}

/** window.localStorage if a probe write and remove succeeds; otherwise a memory store. */
export function getDefaultStore(): KeyValueStore {
  try {
    const local = window.localStorage
    local.setItem(PROBE_KEY, '1')
    local.removeItem(PROBE_KEY)
    return local
  } catch {
    return createMemoryStore()
  }
}

export function createStorage(store: KeyValueStore): AppStorage {
  let warned = false

  function warnOnce(message: string, error: unknown): void {
    if (warned) return
    warned = true
    console.warn(message, error)
  }

  /** Reads and validates an envelope. Corrupt, wrong-version or invalid data returns fallback and removes the key. */
  function read<T>(key: string, fallback: T, isValid: (data: unknown) => data is T): T {
    let raw: string | null
    try {
      raw = store.getItem(key)
    } catch {
      return fallback
    }
    if (raw === null) return fallback

    const envelope = parseEnvelope(raw)
    if (envelope !== null && isValid(envelope.data)) return envelope.data

    const migrated = migrate(key, raw)
    if (migrated !== null && isValid(migrated)) return migrated

    removeQuietly(key)
    return fallback
  }

  /** Writes an envelope. Returns false on failure instead of throwing. */
  function write(key: string, data: unknown): boolean {
    try {
      store.setItem(key, JSON.stringify({ v: STORAGE_VERSION, data }))
      return true
    } catch {
      return false
    }
  }

  function persist(key: string, data: unknown): void {
    if (!write(key, data)) {
      warnOnce(`aussie-ct: could not save ${key}`, undefined)
    }
  }

  /** On failure, retries once with the newest half of the history, then gives up with a single warning. */
  function persistHistory(list: readonly AttemptRecord[]): void {
    if (write(STORAGE_KEYS.history, list)) return
    const newestHalf = list.slice(0, Math.ceil(list.length / 2))
    if (write(STORAGE_KEYS.history, newestHalf)) return
    warnOnce(`aussie-ct: could not save ${STORAGE_KEYS.history}`, undefined)
  }

  function removeQuietly(key: string): void {
    try {
      store.removeItem(key)
    } catch {
      // Nothing more can be done if the store refuses removal.
    }
  }

  function readHistory(): AttemptRecord[] {
    const entries = read<unknown[]>(STORAGE_KEYS.history, [], isArray)
    return entries.filter(isAttemptLike).sort(byEndedAtDesc).slice(0, MAX_HISTORY)
  }

  function listAttempts(): AttemptRecord[] {
    return readHistory()
  }

  function getAttempt(id: string): AttemptRecord | null {
    return readHistory().find((attempt) => attempt.id === id) ?? null
  }

  function saveAttempt(attempt: AttemptRecord): void {
    const others = readHistory().filter((existing) => existing.id !== attempt.id)
    const next = [attempt, ...others].sort(byEndedAtDesc).slice(0, MAX_HISTORY)
    persistHistory(next)
  }

  function updateAttempt(
    id: string,
    update: (attempt: AttemptRecord) => AttemptRecord,
  ): AttemptRecord | null {
    const current = getAttempt(id)
    if (current === null) return null
    const next = update(current)
    saveAttempt(next)
    return next
  }

  function clearHistory(): void {
    removeQuietly(STORAGE_KEYS.history)
    removeQuietly(STORAGE_KEYS.stats)
  }

  function loadSession(): unknown {
    return read<unknown>(STORAGE_KEYS.session, null, isPresent)
  }

  function saveSession(session: ExamSession): void {
    persist(STORAGE_KEYS.session, session)
  }

  function clearSession(): void {
    removeQuietly(STORAGE_KEYS.session)
  }

  function loadStats(): QuestionStatsMap {
    const raw = read<Record<string, unknown>>(STORAGE_KEYS.stats, {}, isRecord)
    const stats: Record<string, QuestionStat> = {}
    for (const [questionId, entry] of Object.entries(raw)) {
      if (questionId !== '__proto__' && isStatLike(entry)) {
        stats[questionId] = entry
      }
    }
    return stats
  }

  function saveStats(stats: QuestionStatsMap): void {
    persist(STORAGE_KEYS.stats, stats)
  }

  function loadSettings(): DisplaySettings {
    const raw = read<Record<string, unknown>>(STORAGE_KEYS.settings, {}, isRecord)
    return {
      highContrast:
        typeof raw.highContrast === 'boolean' ? raw.highContrast : DEFAULT_SETTINGS.highContrast,
      fontStep: isFontStep(raw.fontStep) ? raw.fontStep : DEFAULT_SETTINGS.fontStep,
      ttsRate: isTtsRate(raw.ttsRate) ? raw.ttsRate : DEFAULT_SETTINGS.ttsRate,
    }
  }

  function saveSettings(settings: DisplaySettings): void {
    persist(STORAGE_KEYS.settings, settings)
  }

  return {
    listAttempts,
    getAttempt,
    saveAttempt,
    updateAttempt,
    clearHistory,
    loadSession,
    saveSession,
    clearSession,
    loadStats,
    saveStats,
    loadSettings,
    saveSettings,
  }
}

/** The app-wide instance: createStorage(getDefaultStore()). */
export const storage: AppStorage = createStorage(getDefaultStore())

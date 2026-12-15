# Build plan: Australian citizenship practice-test site

Status: ready for execution. Contract: `src/types.ts` (frozen). Research inputs: `docs/research/test-format.md` and `docs/research/booklet/`.

This plan is written for an orchestrator who dispatches **Claude Haiku** agents. Each agent gets one work-package brief from §6 or §8, plus the files that brief names. Section numbers (§) are stable, so briefs refer to them.

## Contents

- §0 Execution overview (waves, parallelism, orchestrator pre-step)
- §1 Architecture
- §2 Module interfaces (exact signatures)
- §3 File-ownership map
- §4 Dependency graph
- §5 Common rules for every code package
- §6 Code work packages (E1 E2 E3 S1 D1 V1 L1 L2 U1 U2 U3 U4 U5 I1)
- §7 Question-authoring rules (shared by every Q package)
- §8 Question-authoring work packages (Q-P1A ... Q-P4B, Q-OFF)
- §9 Verification plan, including the Opus fact-check
- §10 Decisions taken in this plan, and open questions

---

## §0 Execution overview

| Wave | Packages (all packages in a wave run in parallel) | Starts when |
|---|---|---|
| W0 | Orchestrator pre-step (below) | now |
| W1 | E1, E2, E3, S1, D1, V1, L1, L2 | W0 done |
| W1b | Q-P1A, Q-P1B, Q-P2A, Q-P2B, Q-P3A, Q-P3B, Q-P4A, Q-P4B, Q-OFF | V1 is green (they need the validator); can overlap with the rest of W1 and with W2 |
| W2 | U1, U2, U3, U4, U5 | all of W1 green |
| W3 | I1 | W2 and W1b green |
| W4 | Orchestrator verification (§9), Opus fact-check R1-R4, then fix-up runs of the Q packages | W3 green |

"Green" means the package's own acceptance commands pass, and the orchestrator has re-run `npx tsc -b` and `npx vitest run` on the whole repo.

**Assembling a brief to paste into a Haiku agent:**
- **Code package X:** the text of §6.X, then §5. The brief also tells the agent to read the other § sections it lists from `docs/plan.md`.
- **Question package X:** the text of §7.7, then §8.X. §7.7 tells the agent to read all of §7.
- **Fact-check R{n}:** the quoted brief in §9.3 with `{n}` filled in.

This file is long (about 2,100 lines), so one Read won't return it whole. Agents find a section with `grep -n '^##\{1,3\} §' docs/plan.md` and Read by offset and limit (§5 rule 10).

### W0: orchestrator pre-step (do this before W1)

jest-dom matchers are typed in `tsconfig.app.json`, but they are not registered at runtime, because `vite.config.ts` has no setup file. Do the following:

1. Create `src/test/setup.ts`, which the orchestrator owns:
   ```ts
   import '@testing-library/jest-dom/vitest'
   ```
2. In `vite.config.ts`, change `test` to:
   ```ts
   test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test/setup.ts'] },
   ```
3. Run `npx tsc -b && npx vitest run --passWithNoTests`.

The Vite template files (`src/App.tsx`, `src/App.css`, `src/index.css`, `src/main.tsx`, `src/assets/*`, `public/icons.svg`) compile today. **Leave them untouched until I1**, which replaces or deletes them. No other package touches them.

---

## §1 Architecture

### §1.1 Stack and constraints

- Vite 8, React 19 and TypeScript 7 (`tsc -b`; `verbatimModuleSyntax`, `erasableSyntaxOnly`, so there are no enums or namespaces), plus Vitest 5 with jsdom and @testing-library/react.
- A static site with no backend and **no new runtime dependencies**. Everything persistent lives in `localStorage`.
- The question bank is static JSON bundled at build time. The booklet markdown is bundled too, through Vite `?raw` imports, so the tutor can show the full paragraph around a quote.
- **Logic is pure and injectable.** Everything random takes an `Rng`, and everything time-based takes a `now: number` or a `Clock`. React components only wire state to the pure engine.

### §1.2 Module map

```
src/
  types.ts                      frozen contract (orchestrator)
  main.tsx  App.tsx  index.css  wiring (I1)
  engine/                       pure logic, no React, no storage
    rng.ts  draw.ts  grade.ts               (E1)
    timer.ts  examSession.ts                (E2)
    stats.ts  review.ts                     (E3)
  storage/storage.ts            localStorage wrapper (S1)
  data/
    bankCore.ts  bank.ts        question-bank loading (D1)
    booklet.ts                  booklet parsing and excerpts (D1)
    questions/*.json            question bank, one file per Q package
  lib/
    routes.ts                   hash <-> Route (L1)
    displaySettings.ts          applies contrast and font size to <html> (L1)
  styles/base.css               design tokens and utility classes (L1)
  components/                   shared UI
    Layout.tsx  AccessibilityBar.tsx        (L1)
    Modal.tsx  OptionList.tsx  AnswerFeedback.tsx
    BookletExcerptView.tsx  ListenButton.tsx  components.css   (L2)
  pages/
    HomePage.tsx                                  (I1)
    ExamStartPage.tsx  ExamPage.tsx  exam/*       (U1)
    ResultsPage.tsx  results.css                  (U2)
    ReviewPage.tsx  review/*                      (U3)
    StudyPage.tsx  MistakesPage.tsx  practice/*   (U4)
    HistoryPage.tsx  history.css                  (U5)
  test/
    setup.ts                    (orchestrator, W0)
    fixtures.ts                 synthetic bank for UI tests (D1)
scripts/
  validate-questions.mjs  validate-core.mjs  validate-core.test.mjs   (V1)
```

### §1.3 Routing: hash routing, no dependency

**Why hash routing.**
- It works on any static host (GitHub Pages, S3, Netlify, or `file://` after a build) with no server rewrite rules.
- It adds no dependency.
- The route set is small and flat, so about 40 lines of code (`src/lib/routes.ts` plus a hook in `App.tsx`) cover it.
- react-router would add a dependency and a large, version-sensitive API that parallel agents could use inconsistently.

| Route (`types.ts` `Route`) | Hash | Page |
|---|---|---|
| `{ name: 'home' }` | `#/` (also empty hash or `#`) | HomePage |
| `{ name: 'exam-start' }` | `#/test` | ExamStartPage |
| `{ name: 'exam' }` | `#/test/run` | ExamPage |
| `{ name: 'results', attemptId }` | `#/results/<encodeURIComponent(id)>` | ResultsPage |
| `{ name: 'review', attemptId }` | `#/review/<id>` | ReviewPage |
| `{ name: 'study', part: null }` | `#/study` | StudyPage (part chooser) |
| `{ name: 'study', part: 1..4 }` | `#/study/1` ... `#/study/4` | StudyPage (that part) |
| `{ name: 'mistakes' }` | `#/mistakes` | MistakesPage |
| `{ name: 'history' }` | `#/history` | HistoryPage |
| `{ name: 'not-found' }` | anything else (`routeToHash` returns `#/`) | inline in App |

Parsing ignores one trailing slash. `#/study/5` is `not-found`.

Pages never touch `location`. Every page receives `navigate: Navigate` (from `types.ts`) and calls `navigate({ name: 'results', attemptId })`. Links in the Layout nav are real `<a href={routeToHash(route)}>` elements.

### §1.4 State management

There is no global store and no context, apart from what App passes down as props.

- **Static data.** `getBank()` (`src/data/bank.ts`) and `getBookletUnits()` (`src/data/booklet.ts`) are memoised module singletons.
- **Persistent data.** The `storage` singleton (`src/storage/storage.ts`) is the only code that touches `localStorage`. Pages call it directly.
- **Page state.** Each page owns `useState`/`useReducer`.
  - The exam uses `useReducer(examReducer)` from `src/engine/examSession.ts`.
  - Every state change is written back with `storage.saveSession()`, so a refresh resumes the exam.
- **App state.** App owns the current `Route` (from the hash) and the `DisplaySettings` (loaded from and saved to storage, and applied to `<html>` with `applyDisplaySettings`).
- **Cross-page hand-off** is done only through storage plus route params. For example, ExamPage saves the attempt and then navigates to `results/<id>`. ResultsPage reads it back with `storage.getAttempt(id)`.

Pages accept optional injection props (`bank`, `clock`, `rng`) that default to the real ones. Tests pass fixtures through them.

### §1.5 Exam lifecycle

1. **ExamStartPage.**
   - The user picks a variant (`standard` 45 min or `assisted` 90 min) and a source (`random` or `official-sample`).
   - `createExamSession({ config, bank, rng, now, avoidIds })` returns an `ExamSession`. `avoidIds` holds the question ids of the 2 most recent attempts.
   - The page calls `storage.saveSession(session)`, then `navigate({ name: 'exam' })`.
2. **ExamPage** loads the session with `validateSession(storage.loadSession(), bank.byId)`. Every 250 ms it computes `timerEvent(session, clock())`:
   - `'warning'` dispatches `markWarningShown` and opens the 10-minute modal.
   - `'timeout'` dispatches `markTimeoutShown(now)`, closes the other modals, and opens the timeout modal. Answers are now frozen.
   - `'auto-submit'` finishes with reason `'timeout'`. Clicking OK on the timeout modal does the same immediately.
3. **Finishing** (from either Submit, then Yes, or the timeout):
   - `attempt = finishExam(session, bank.byId, clock(), reason)`
   - `storage.saveAttempt(attempt)`
   - `storage.saveStats(applyAnswerEvents(storage.loadStats(), eventsFromAttempt(attempt)))`
   - `storage.clearSession()`
   - `navigate({ name: 'results', attemptId: attempt.id })`
4. **ResultsPage** shows `attempt.grade` in the official layout, with a "Review & learn" button.
5. **ReviewPage** steps through `reviewItems(attempt, bank)`.
   - Each step explains the question, then runs "check yourself" with `pickCheckQuestion`.
   - Each check answer is recorded as an `AnswerEvent` with `source: 'check'` and as a `ReviewOutcome` through `storage.updateAttempt`.

The timer is wall-clock: `startedAt` is persisted, so time keeps running while the tab is closed, as in the official app. To test the 10-minute warning by hand, edit `startedAt` in the stored session to 36 minutes ago and reload.

### §1.6 localStorage keys and versioning

All keys are owned by S1. Every value is stored as a JSON envelope `{"v":1,"data":<payload>}`.

| Key | Payload | Notes |
|---|---|---|
| `aussie-ct:v1:history` | `AttemptRecord[]` | Newest first; capped at `MAX_HISTORY = 100` (the oldest are dropped). |
| `aussie-ct:v1:session` | `ExamSession` | The in-progress exam, or absent. |
| `aussie-ct:v1:stats` | `QuestionStatsMap` | Per-question learning stats; the basis for "my mistakes" and weak topics. |
| `aussie-ct:v1:settings` | `DisplaySettings` | Contrast, font step and TTS rate. |

Versioning rules:
- `STORAGE_VERSION = 1`. On read, if the JSON doesn't parse, or the envelope `v` is not `STORAGE_VERSION`, call `migrate(key, raw)`.
  - In v1, `migrate` returns `null`. The key is then removed and the default is returned.
  - A future v2 adds real migrations there, and also changes the `v1` in the key names only if the shape change is incompatible.
- Writes never throw to the UI.
  - On a quota error while writing history, drop the oldest half and retry once.
  - Otherwise `console.warn` and continue.
- `AttemptRecord.items` snapshots part, topic, `isValues`, the chosen and correct option ids, and correctness. History and weak-topic stats therefore survive edits to the bank. The review flow skips (and says so) any question id that is no longer in the bank.

### §1.7 Design system: CSS tokens and classes

**Ownership.**
- L1 writes `src/styles/base.css`, which holds all tokens, element defaults and the utility classes below.
- L2 writes `src/components/components.css` for its components.
- Each page package writes its own CSS file, using **only** these tokens. Its class names are prefixed with the page name (`exam-...`, `results-...`, `review-...`, `practice-...`, `history-...`, `home-...`).
- No package other than L1 styles bare elements.

**Look.** Plain, high-contrast and government-form-like. That means system fonts, a white background, navy primary, generous spacing and large type. There are no gradients, shadows beyond 1px borders, animations or marketing hero sections. The maximum content width is 72rem, and line length is about 70ch for prose.

**Custom properties** (on `:root`, overridden under `html[data-contrast="high"]`):

| Token | Normal | High contrast |
|---|---|---|
| `--c-bg` | `#ffffff` | `#000000` |
| `--c-surface` | `#f2f4f7` | `#000000` |
| `--c-text` | `#1b1b1b` | `#ffffff` |
| `--c-muted` | `#4b5563` | `#ffffff` |
| `--c-border` | `#6b7280` | `#ffffff` |
| `--c-primary` | `#00427a` | `#ffff00` |
| `--c-primary-text` | `#ffffff` | `#000000` |
| `--c-link` | `#00427a` | `#ffff00` |
| `--c-focus` | `#ffbf47` | `#00ffff` |
| `--c-success` | `#00703c` | `#00ff7f` |
| `--c-success-bg` | `#e6f4ea` | `#000000` |
| `--c-error` | `#b00020` | `#ff8080` |
| `--c-error-bg` | `#fdecee` | `#000000` |
| `--c-warning-bg` | `#fff7d6` | `#000000` |
| `--c-info-bg` | `#e8f1fb` | `#000000` |
| `--c-mark-bg` | `#fff3a0` | `#ffff00` (with `mark { color: #000 }`) |

The other tokens are:
- `--font-sans: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`
- `--space-1: .25rem` `--space-2: .5rem` `--space-3: .75rem` `--space-4: 1rem` `--space-5: 1.5rem` `--space-6: 2rem` `--space-7: 3rem`
- `--radius: 4px` `--border-w: 2px` `--maxw: 72rem`

**Font size.**
- `html { font-size: 18px }`, `html[data-font-step="1"] { font-size: 22px }`, `html[data-font-step="2"] { font-size: 26px }`.
- Everything else uses `rem`/`em`.
- `h1` is 2rem, `h2` 1.5rem and `h3` 1.25rem. Body line-height is 1.5.

**Focus.** Use `:focus-visible { outline: 3px solid var(--c-focus); outline-offset: 2px; }`. Never remove an outline without replacing it.

**Utility classes** (defined in base.css; every package may use them):

| Class | Purpose |
|---|---|
| `.container` | Centred, `max-width: var(--maxw)`, horizontal padding `--space-4` |
| `.stack` / `.stack--sm` / `.stack--lg` | Vertical rhythm: `> * + * { margin-top: var(--space-4 / -2 / -6) }` |
| `.row` | `display:flex; flex-wrap:wrap; gap: var(--space-3); align-items:center` |
| `.card` | Surface box: `--c-bg` background, `--border-w solid --c-border` border, radius, padding `--space-5` |
| `.btn` | Base button: min-height 44px, padding, 1rem text, `--border-w` border, radius, cursor |
| `.btn--primary` | `--c-primary` background, `--c-primary-text` text |
| `.btn--secondary` | `--c-bg` background, `--c-primary` border and text |
| `.btn--link` | Looks like a link (underlined, no border) |
| `.btn:disabled`, `.btn[aria-disabled="true"]` | Muted look, `cursor: not-allowed` |
| `.alert` + `.alert--info` / `--success` / `--warning` / `--error` | Bordered message box with a matching `*-bg` and a 6px left border |
| `.badge` + `.badge--pass` / `.badge--fail` | Bold inline label (text + icon, never colour alone) |
| `.progress` / `.progress__bar` | Track and fill; the fill width is set inline (`style={{ width: '60%' }}`) |
| `.table` | Full-width bordered table with cell padding |
| `.part-label` | Small (0.8em), muted part label shown above a question |
| `.muted` | `--c-muted` text |
| `.visually-hidden` | Screen-reader-only text |
| `.skip-link` | Hidden until focused |
| `.site-header` `.site-nav` `.site-main` `.site-footer` | Layout regions (used only by Layout) |

---

## §2 Module interfaces

These are exact public signatures. Implementations may add private helpers but no other exports. Types come from `src/types.ts`.

### §2.1 `src/engine/rng.ts` (E1)

```ts
import type { Rng } from '../types'
/** mulberry32. The same seed always gives the same sequence; values are in [0, 1). */
export function createRng(seed: number): Rng
/** A 32-bit unsigned seed from crypto.getRandomValues (falls back to Math.random). */
export function randomSeed(): number
/** Fisher-Yates on a COPY; never mutates the input. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[]
/** undefined for an empty array. */
export function pickOne<T>(items: readonly T[], rng: Rng): T | undefined
/** For example "lq2x8k3a-4f9d2c1b": now in base36, '-', then 8 base36 chars drawn from rng. */
export function makeId(rng: Rng, now: number): string
```

### §2.2 `src/engine/draw.ts` (E1)

```ts
import type { ExamConfig, ExamItem, ExamSession, ExamSource, OptionId, Question, QuestionBank, Rng } from '../types'
export class DrawError extends Error {}
export interface DrawOptions { readonly avoidIds?: ReadonlySet<string> }
/**
 * Returns 20 ExamItems: 5 per part, parts in order 1..4.
 * Pool for part p: source 'random' -> every question with part p (both origins);
 * 'official-sample' -> only origin 'official-practice' with part p.
 * Throws DrawError if a pool has fewer than EXAM_RULES.questionsPerPart questions.
 * The algorithm is in the E1 brief (§6.E1). It must consume rng in a fixed order so the
 * same seed gives the same draw.
 */
export function drawExam(bank: readonly Question[], source: ExamSource, rng: Rng, options?: DrawOptions): ExamItem[]
/** shuffle(question.options.map(o => o.id), rng) */
export function shuffledOptionOrder(question: Question, rng: Rng): OptionId[]
export function createExamSession(args: {
  readonly config: ExamConfig
  readonly bank: QuestionBank
  readonly rng: Rng
  readonly now: number
  readonly avoidIds?: ReadonlySet<string>
}): ExamSession
```

### §2.3 `src/engine/grade.ts` (E1)

```ts
import type { AttemptRecord, EndReason, ExamSession, GradeInput, GradeResult, Question } from '../types'
/** Math.floor(100 * correct / total); 0 when total is 0. */
export function floorPercent(correct: number, total: number): number
export function gradeItems(items: readonly GradeInput[]): GradeResult
/**
 * Builds the AttemptRecord. An item is correct iff answers[questionId] === question.correctOptionId;
 * unanswered gives chosenOptionId null and correct false. Throws if a questionId is missing from bankById.
 * endedAt = now; elapsedMs = clamp(now - startedAt, 0, durationMs); review = {}.
 */
export function finishExam(session: ExamSession, bankById: ReadonlyMap<string, Question>, now: number, endReason: EndReason): AttemptRecord
```

### §2.4 `src/engine/timer.ts` (E2)

```ts
import type { ExamSession } from '../types'
/** clamp(durationMs - (now - startedAt), 0, durationMs) */
export function remainingMs(session: Pick<ExamSession, 'startedAt' | 'durationMs'>, now: number): number
/** "HH:MM:SS". Rounds UP to whole seconds; negative values give "00:00:00". 2_700_000 -> "00:45:00", 599_001 -> "00:10:00". */
export function formatHMS(ms: number): string
export type TimerEvent = 'none' | 'warning' | 'timeout' | 'auto-submit'
/**
 * Checked in this order:
 * 1. timeoutShownAt !== null: 'auto-submit' if now - timeoutShownAt >= EXAM_RULES.autoSubmitGraceMs, else 'none'
 * 2. remainingMs <= 0: 'timeout'
 * 3. !warningShown && remainingMs <= EXAM_RULES.warningAtMs: 'warning'  (a crossing, not equality: ticks can skip)
 * 4. otherwise 'none'
 */
export function timerEvent(session: ExamSession, now: number): TimerEvent
```

### §2.5 `src/engine/examSession.ts` (E2)

```ts
import type { ExamAction, ExamSession, Question, QuestionStatus } from '../types'
/** Pure. Returns the SAME object when the action changes nothing. The rules are in §6.E2. */
export function examReducer(session: ExamSession, action: ExamAction): ExamSession
export function answeredCount(session: ExamSession): number
/** answeredCount === items.length and not locked */
export function canSubmit(session: ExamSession): boolean
/** 'flagged' if flagged, else 'answered' if answered, else 'not-started' */
export function questionStatus(session: ExamSession, index: number): QuestionStatus
/** timeoutShownAt !== null */
export function isLocked(session: ExamSession): boolean
/**
 * Validates an unknown value loaded from storage. It returns null unless all of these hold:
 * - schemaVersion === 1, and every field has the right type;
 * - items.length === EXAM_RULES.totalQuestions, and every questionId exists in bankById;
 * - every optionOrder is a permutation of that question's option ids;
 * - every answer key is an item questionId with a valid OptionId;
 * - currentIndex is in range.
 */
export function validateSession(value: unknown, bankById: ReadonlyMap<string, Question>): ExamSession | null
```

### §2.6 `src/engine/stats.ts` (E3)

```ts
import type { AnswerEvent, AttemptRecord, Question, QuestionBank, QuestionStat, QuestionStatsMap, TopicStat } from '../types'
/** One event per attempt item: correct = item.correct, at = attempt.endedAt, source 'exam'. */
export function eventsFromAttempt(attempt: AttemptRecord): AnswerEvent[]
/** Pure; returns a new map. answered += 1. Correct: correct += 1, streak += 1. Wrong: wrong += 1, streak = 0, lastWrongAt = at. lastAnsweredAt = at. */
export function applyAnswerEvents(stats: QuestionStatsMap, events: readonly AnswerEvent[]): QuestionStatsMap
/** stat !== undefined && stat.wrong > 0 && stat.streak < MISTAKE_CLEAR_STREAK */
export function isMistake(stat: QuestionStat | undefined): boolean
/** Bank questions that are mistakes, sorted by lastWrongAt descending (ties by id). Ids not in the bank are ignored. */
export function mistakeQuestions(stats: QuestionStatsMap, bank: QuestionBank): Question[]
/** One TopicStat per TOPICS key, in TOPICS declaration order, summing the stats of bank.byTopic questions. */
export function topicStats(stats: QuestionStatsMap, bank: QuestionBank): TopicStat[]
/** topicStats filtered to answered >= minAnswered (default 3) and accuracy < 1, sorted by accuracy asc, then answered desc; first `limit` (default 5). */
export function weakTopics(stats: QuestionStatsMap, bank: QuestionBank, opts?: { readonly minAnswered?: number; readonly limit?: number }): TopicStat[]
```

### §2.7 `src/engine/review.ts` (E3)

```ts
import type { AttemptRecord, CheckPick, Question, QuestionBank, QuestionStatsMap, ReviewItem, Rng } from '../types'
/** Items with correct === false (wrong or unanswered), in exam order; ids missing from the bank are skipped. */
export function reviewItems(attempt: AttemptRecord, bank: QuestionBank): ReviewItem[]
/**
 * Fallback tiers; the first non-empty tier wins, and one candidate is picked uniformly with rng:
 * 1. same topic, id !== target.id, id not in excludeIds        -> kind 'same-topic'
 * 2. same topic, id !== target.id (excludeIds ignored)          -> kind 'same-topic'
 * 3. same sourceFile AND section, id !== target.id              -> kind 'same-section'
 * 4. the target itself                                           -> kind 'retry'
 */
export function pickCheckQuestion(target: Question, bank: QuestionBank, rng: Rng, excludeIds?: ReadonlySet<string>): CheckPick
/**
 * Up to `count` questions, preferring the least answered: shuffle the candidates with rng,
 * then stable-sort by stats[id]?.answered ?? 0 ascending, then take the first `count`.
 */
export function pickPracticeQuestions(candidates: readonly Question[], count: number, rng: Rng, stats?: QuestionStatsMap): Question[]
```

### §2.8 `src/storage/storage.ts` (S1)

```ts
import type { AttemptRecord, DisplaySettings, ExamSession, QuestionStatsMap } from '../types'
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
export function createMemoryStore(): KeyValueStore
/** window.localStorage if a probe write and remove succeeds; otherwise a memory store. */
export function getDefaultStore(): KeyValueStore
export function createStorage(store: KeyValueStore): AppStorage
/** The app-wide instance: createStorage(getDefaultStore()). */
export const storage: AppStorage
```

### §2.9 `src/data/bankCore.ts` and `src/data/bank.ts` (D1)

```ts
// bankCore.ts (pure)
import type { Question, QuestionBank } from '../types'
/**
 * Accepts the values of an import.meta.glob result (each should be a QuestionFile).
 * Light runtime checks per question: string id, part 1..4, exactly 3 options, correctOptionId among the option ids.
 * Malformed files or questions are skipped with console.warn. Returns the questions sorted by id.
 */
export function parseQuestionModules(modules: Readonly<Record<string, unknown>>): Question[]
/** Throws on a duplicate id. byPart has all 4 keys; byTopic has only topics that have questions. */
export function buildBank(questions: readonly Question[]): QuestionBank
/** djb2 hash of the input, as unsigned base36. */
export function hashString(input: string): string
// version = hashString(sorted `${id}:${correctOptionId}` joined with '|')

// bank.ts
/** Memoised. Uses import.meta.glob('./questions/*.json', { eager: true, import: 'default' }). An empty folder gives an empty bank, without throwing. */
export function getBank(): QuestionBank
```

### §2.10 `src/data/booklet.ts` (D1) and the booklet parsing rules (shared with V1)

```ts
import type { BookletExcerpt, Question, SourceFile } from '../types'
export type BookletUnitKind = 'paragraph' | 'list' | 'numbered' | 'quote' | 'table-cell'
export interface BookletUnit {
  readonly file: SourceFile
  readonly lineNo: number          // 1-based
  readonly kind: BookletUnitKind
  readonly content: string         // markers removed
  readonly section: string
  readonly headingPath: readonly string[]
}
export function parseBooklet(file: SourceFile, markdown: string): BookletUnit[]
/** All 5 files, memoised. Imports '../../docs/research/booklet/<file>?raw'. */
export function getBookletUnits(): readonly BookletUnit[]
/** The title of the file's single '# ' heading. */
export function getFileTitle(file: SourceFile): string
/**
 * Finds the first unit with file === q.sourceFile, section === q.section and content.includes(q.sourceQuote).
 * If none, it falls back to the first unit in that file containing the quote; if there is still none, it returns null.
 * context: the content of the first unit in the same file and section that includes q.sourceContext.
 */
export function findExcerpt(q: Pick<Question, 'sourceFile' | 'section' | 'sourceQuote' | 'sourceContext'>, units?: readonly BookletUnit[]): BookletExcerpt | null
```

**Booklet parsing rules.** D1 (TypeScript) and V1 (Node `.mjs`) implement these identically.

For each line of the file (split on `/\r?\n/`, 1-based `lineNo`), with `t = line.trimEnd()`:

1. If `t === ''`, skip the line.
2. If `t` starts with `<!--`, skip it. Every comment in these files is on one line.
3. A heading matches `/^(#{1,4})\s+(.*)$/`.
   - Set `level = hashes.length` and `text = m[2].trim()`.
   - Set `stack[level-1] = text`, then `stack.length = level`, and `currentSection = text`.
   - Produce no unit.
4. A line that starts with `|` is a table row.
   - Skip separator rows, which match `/^\|[\s:|-]+\|?$/`.
   - Otherwise split on `|`, trim each cell and drop empty cells. Each cell becomes a unit with kind `table-cell`.
5. A line that starts with `- ` gives kind `list` and `content = t.slice(2)`.
6. A line matching `/^\d+\.\s/` gives kind `numbered` and `content = t.replace(/^\d+\.\s+/, '')`.
7. A line that starts with `> ` gives kind `quote` and `content = t.slice(2)`.
8. Anything else gives kind `paragraph` and `content = t`.
9. A unit's `section` is `currentSection`, and its `headingPath` is `stack` with empty slots removed.
   - **Exception:** for kind `quote` in any file except the glossary, `section = stack[1]` (the nearest `##` heading) and `headingPath = stack.slice(0, 2)`.
   - This exception applies only to the Part 4 bushfire call-out, so its section is "Our community", not "Loyalty to Australia".

Notes:
- Headings are unique within each file. The same heading text can appear in two files (Part 2 and Part 4 share "Parliamentary democracy", "Freedom of association", "Freedom of religion" and "Equality of opportunity and a 'fair go'"), so a section always means a file plus a heading.
- The text before the first `##` in a part file has the part title as its section (for example "Part 4: Australian values").

**Quote matching (V1).**
- A question's quote matches unit `u` iff `u.file === q.sourceFile && u.content.includes(q.sourceQuote)`.
- The section is correct iff some matching unit has `u.section === q.section`.

### §2.11 Shared components (L1, L2)

All components are named exports with props exactly as listed. They import their own CSS (L2 imports `./components.css`; L1 relies on base.css, which I1 imports globally).

```ts
// src/lib/routes.ts (L1)
import type { Route } from '../types'
export function routeToHash(route: Route): string
export function parseHash(hash: string): Route        // accepts '' | '#' | '#/...'

// src/lib/displaySettings.ts (L1)
import type { DisplaySettings } from '../types'
/** Sets root.dataset.contrast = 'high' | 'normal' and root.dataset.fontStep = '0' | '1' | '2'. */
export function applyDisplaySettings(settings: DisplaySettings, root?: HTMLElement): void

// src/components/Layout.tsx (L1)
export interface LayoutProps {
  route: Route
  settings: DisplaySettings
  onSettingsChange: (settings: DisplaySettings) => void
  /** true during a running exam: hide the nav and make the site title plain text. */
  focusMode?: boolean
  children: ReactNode
}
export function Layout(props: LayoutProps): JSX.Element

// src/components/AccessibilityBar.tsx (L1)
export interface AccessibilityBarProps { settings: DisplaySettings; onChange: (settings: DisplaySettings) => void }
export function AccessibilityBar(props: AccessibilityBarProps): JSX.Element

// src/components/Modal.tsx (L2)
export interface ModalAction { label: string; onClick: () => void; variant?: 'primary' | 'secondary'; autoFocus?: boolean }
export interface ModalProps {
  open: boolean
  title: string
  children: ReactNode
  actions: readonly ModalAction[]
  /** 'alertdialog' for warnings and timeouts. Default 'dialog'. */
  role?: 'dialog' | 'alertdialog'
  /** Called on Escape. If omitted, Escape does nothing (the modal can't be dismissed). */
  onClose?: () => void
}
export function Modal(props: ModalProps): JSX.Element | null

// src/components/OptionList.tsx (L2)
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
export function OptionList(props: OptionListProps): JSX.Element

// src/components/AnswerFeedback.tsx (L2)
export interface AnswerFeedbackProps {
  question: Question
  chosenOptionId: OptionId | null
  excerpt: BookletExcerpt | null
  /** Heading level for its sections. Default 3. */
  headingLevel?: 2 | 3 | 4
}
export function AnswerFeedback(props: AnswerFeedbackProps): JSX.Element

// src/components/BookletExcerptView.tsx (L2)
export interface BookletExcerptViewProps {
  excerpt: BookletExcerpt | null
  /** Used when excerpt is null. */
  fallbackQuote: string
  fallbackSection: string
}
export function BookletExcerptView(props: BookletExcerptViewProps): JSX.Element

// src/components/ListenButton.tsx (L2)
export interface ListenButtonProps { text: string; rate?: number; label?: string }
/** Renders null when window.speechSynthesis is unavailable. */
export function ListenButton(props: ListenButtonProps): JSX.Element | null
```

Import `ReactNode` and `JSX` with `import type { JSX, ReactNode } from 'react'`. `JSX.Element` then compiles; this was verified with tsc. Alternatively, leave component return types to inference.

### §2.12 Pages

All pages are named exports. Optional props default to the real implementations: `bank = getBank()`, `clock = Date.now`, and `rng = createRng(randomSeed())`, created once per mount with `useState(() => ...)`.

```ts
// src/pages/HomePage.tsx (I1)
export function HomePage(props: { navigate: Navigate; bank?: QuestionBank }): JSX.Element
// src/pages/ExamStartPage.tsx (U1)
export function ExamStartPage(props: { navigate: Navigate; bank?: QuestionBank; clock?: Clock; rng?: Rng }): JSX.Element
// src/pages/ExamPage.tsx (U1)
export function ExamPage(props: { navigate: Navigate; bank?: QuestionBank; clock?: Clock; tickMs?: number }): JSX.Element
// src/pages/ResultsPage.tsx (U2)
export function ResultsPage(props: { attemptId: string; navigate: Navigate }): JSX.Element
// src/pages/ReviewPage.tsx (U3)
export function ReviewPage(props: { attemptId: string; navigate: Navigate; bank?: QuestionBank; clock?: Clock; rng?: Rng }): JSX.Element
// src/pages/StudyPage.tsx (U4)
export function StudyPage(props: { part: PartNumber | null; navigate: Navigate; bank?: QuestionBank; clock?: Clock; rng?: Rng }): JSX.Element
// src/pages/MistakesPage.tsx (U4)
export function MistakesPage(props: { navigate: Navigate; bank?: QuestionBank; clock?: Clock; rng?: Rng }): JSX.Element
// src/pages/HistoryPage.tsx (U5)
export function HistoryPage(props: { navigate: Navigate; bank?: QuestionBank }): JSX.Element
```

Every page renders exactly one `<h1>`, and does not render Layout (App wraps pages in Layout).

### §2.13 Validator CLI (V1)

```
node scripts/validate-questions.mjs                 # full-bank mode: every src/data/questions/*.json, plus bank-level checks
node scripts/validate-questions.mjs --file <path>   # per-file mode (repeatable): per-question and per-file checks only
npm run validate:questions                          # = full-bank mode
```

- Exit code 1 if there is any `error`; warnings alone give exit code 0.
- Output: one line per issue, `ERROR|WARN <file> [<id>] <CODE>: <message>`, then a summary.
  - The summary gives counts per part (generated plus official), per topic, and per file.
  - Each issue message says what was expected. For example, `E_QUOTE_SECTION` lists the section(s) where the quote was actually found.

`scripts/validate-core.mjs` exports (plain JS, JSDoc types):
```js
export function parseBooklet(file, markdown)            // -> BookletUnit[] (rules in §2.10)
export function loadBooklet(bookletDir)                 // -> Map<SourceFile, BookletUnit[]>
export function parseOfficialPractice(markdown)         // -> [{ part, prompt, options: string[], correct: string }] x20
export function validateQuestion(q, ctx)                // -> Issue[]; ctx = { units, packageId, fileName }
export function validateFile(json, fileName, ctx)       // -> Issue[] (incl. per-question; ctx = { units, official })
export function validateBank(files, ctx)                // -> Issue[] cross-file and bank-level; files = [{ fileName, json }]
// Issue = { level: 'error' | 'warning', code: string, file?: string, id?: string, message: string }
```
It imports `TOPICS`, `PARTS`, `ALLOWED_SOURCE_FILES`, `BANK_RULES`, `QUESTION_PACKAGE_IDS`, `OPTION_IDS` and `GLOSSARY_FILE` from `../src/types.ts`. Node 24 strips types natively; this was verified with `node` 24.22.

---

## §3 File-ownership map

Every file to be created, modified or deleted has exactly one owner. **No package may write a file it does not own.**

| File | Owner | Action |
|---|---|---|
| `src/types.ts` | Orchestrator | done (frozen) |
| `docs/plan.md` | Orchestrator | done |
| `src/test/setup.ts` | Orchestrator (W0) | create |
| `vite.config.ts`, `package.json`, `tsconfig*.json`, `.oxlintrc.json` | Orchestrator | modify only if needed |
| `src/engine/rng.ts` | E1 | create |
| `src/engine/draw.ts` | E1 | create |
| `src/engine/grade.ts` | E1 | create |
| `src/engine/rng.test.ts` | E1 | create |
| `src/engine/draw.test.ts` | E1 | create |
| `src/engine/grade.test.ts` | E1 | create |
| `src/engine/timer.ts` | E2 | create |
| `src/engine/examSession.ts` | E2 | create |
| `src/engine/timer.test.ts` | E2 | create |
| `src/engine/examSession.test.ts` | E2 | create |
| `src/engine/stats.ts` | E3 | create |
| `src/engine/review.ts` | E3 | create |
| `src/engine/stats.test.ts` | E3 | create |
| `src/engine/review.test.ts` | E3 | create |
| `src/storage/storage.ts` | S1 | create |
| `src/storage/storage.test.ts` | S1 | create |
| `src/data/bankCore.ts` | D1 | create |
| `src/data/bank.ts` | D1 | create |
| `src/data/booklet.ts` | D1 | create |
| `src/data/bank.test.ts` | D1 | create |
| `src/data/booklet.test.ts` | D1 | create |
| `src/test/fixtures.ts` | D1 | create |
| `scripts/validate-questions.mjs` | V1 | create |
| `scripts/validate-core.mjs` | V1 | create |
| `scripts/validate-core.test.mjs` | V1 | create |
| `src/styles/base.css` | L1 | create |
| `src/components/Layout.tsx` | L1 | create |
| `src/components/AccessibilityBar.tsx` | L1 | create |
| `src/lib/routes.ts` | L1 | create |
| `src/lib/displaySettings.ts` | L1 | create |
| `src/components/shell.test.tsx` | L1 | create |
| `src/components/Modal.tsx` | L2 | create |
| `src/components/OptionList.tsx` | L2 | create |
| `src/components/AnswerFeedback.tsx` | L2 | create |
| `src/components/BookletExcerptView.tsx` | L2 | create |
| `src/components/ListenButton.tsx` | L2 | create |
| `src/components/components.css` | L2 | create |
| `src/components/components.test.tsx` | L2 | create |
| `src/pages/ExamStartPage.tsx` | U1 | create |
| `src/pages/ExamPage.tsx` | U1 | create |
| `src/pages/exam/ExamSidebar.tsx` | U1 | create |
| `src/pages/exam/ExamStatusBar.tsx` | U1 | create |
| `src/pages/exam/exam.css` | U1 | create |
| `src/pages/ExamPage.test.tsx` | U1 | create |
| `src/pages/ResultsPage.tsx` | U2 | create |
| `src/pages/results.css` | U2 | create |
| `src/pages/ResultsPage.test.tsx` | U2 | create |
| `src/pages/ReviewPage.tsx` | U3 | create |
| `src/pages/review/ReviewStep.tsx` | U3 | create |
| `src/pages/review/CheckYourself.tsx` | U3 | create |
| `src/pages/review/review.css` | U3 | create |
| `src/pages/ReviewPage.test.tsx` | U3 | create |
| `src/pages/practice/PracticeSession.tsx` | U4 | create |
| `src/pages/StudyPage.tsx` | U4 | create |
| `src/pages/MistakesPage.tsx` | U4 | create |
| `src/pages/practice/practice.css` | U4 | create |
| `src/pages/PracticePages.test.tsx` | U4 | create |
| `src/pages/HistoryPage.tsx` | U5 | create |
| `src/pages/history.css` | U5 | create |
| `src/pages/HistoryPage.test.tsx` | U5 | create |
| `src/main.tsx` | I1 | replace |
| `src/App.tsx` | I1 | replace |
| `src/index.css` | I1 | replace |
| `src/pages/HomePage.tsx` | I1 | create |
| `src/App.test.tsx` | I1 | create |
| `src/data/realBank.test.ts` | I1 | create |
| `index.html` | I1 | modify (title, `lang="en-AU"`) |
| `public/favicon.svg` | I1 | replace (simple plain icon) |
| `src/App.css`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`, `public/icons.svg` | I1 | delete |
| `src/data/questions/p1a.json` | Q-P1A | create |
| `src/data/questions/p1b.json` | Q-P1B | create |
| `src/data/questions/p2a.json` | Q-P2A | create |
| `src/data/questions/p2b.json` | Q-P2B | create |
| `src/data/questions/p3a.json` | Q-P3A | create |
| `src/data/questions/p3b.json` | Q-P3B | create |
| `src/data/questions/p4a.json` | Q-P4A | create |
| `src/data/questions/p4b.json` | Q-P4B | create |
| `src/data/questions/off.json` | Q-OFF | create |

Shared wiring (`main.tsx`, `App.tsx`, `index.css`, `index.html`) is owned by **I1**. The route table logic is split for parallelism:
- the pure `routes.ts` (L1, needed in W1 by Layout);
- the `useHashRoute` hook and the route-to-page switch (inside `App.tsx`, I1).

---

## §4 Dependency graph

```
W0 ──► E1 E2 E3 S1 D1 V1 L1 L2   (no dependencies between them; each depends only on types.ts)
V1 ──► Q-P1A Q-P1B Q-P2A Q-P2B Q-P3A Q-P3B Q-P4A Q-P4B Q-OFF   (parallel)
{E1,E2,E3,S1,D1,L1,L2} ──► U1 U2 U3 U4 U5   (parallel)
{U1..U5, L1, L2, all Q} ──► I1 ──► W4 verification + R1..R4 fact-check
```

Package-level consumption (what each W2 package imports):

| Package | Imports from |
|---|---|
| U1 | E1 (createExamSession, finishExam, createRng, randomSeed, DrawError), E2 (all), E3 (eventsFromAttempt, applyAnswerEvents), S1, D1 (getBank), L2 (Modal, OptionList, ListenButton) |
| U2 | S1, E2 (formatHMS), L2 not required |
| U3 | E1 (shuffle, createRng, randomSeed, shuffledOptionOrder), E3 (reviewItems, pickCheckQuestion, applyAnswerEvents), S1, D1 (getBank, findExcerpt), L2 (OptionList, AnswerFeedback, ListenButton) |
| U4 | E1 (shuffle, createRng, randomSeed), E3 (pickPracticeQuestions, mistakeQuestions, topicStats, applyAnswerEvents), S1, D1 (getBank, findExcerpt), L2 (OptionList, AnswerFeedback, ListenButton) |
| U5 | S1, E3 (topicStats, weakTopics, mistakeQuestions), E2 (formatHMS), D1 (getBank), L2 (Modal) |
| I1 | L1 (Layout, routes, displaySettings), S1, all pages, D1 (getBank, findExcerpt), E2 (validateSession, remainingMs), E3 (mistakeQuestions; pickCheckQuestion for realBank.test), E1 (drawExam, createRng for realBank.test) |

The W1 engine packages do **not** import each other. E3 uses its own private shuffle helper so it doesn't depend on E1.

---

## §5 Common rules for every code package

Paste this section into every code brief (E*, S1, D1, V1, L*, U*, I1).

1. **Write only the files you own** (listed in your brief).
   - Never edit `src/types.ts`. If the contract seems wrong or missing something, stop and report what you need; do not work around it with a local type that duplicates or contradicts it.
   - If `npx tsc -b` fails in a file you don't own, don't fix it. Report it and make sure your own files are clean.
2. **TypeScript.**
   - No `any`; use `unknown` and narrow. No enums and no namespaces (`erasableSyntaxOnly`); use unions and `as const`.
   - Import types with `import type { X } from '../types'`.
   - Relative imports have no extension (`'../engine/grade'`). The only exception is V1's `.mjs`, which imports `'../src/types.ts'`.
   - Named exports only, with no default exports, and only the exports listed in §2.
   - No new npm dependencies.
3. **Purity.** Engine and data-core code must not read `Date.now()`, `Math.random()`, `window` or `localStorage`. Take a `now`, `clock` or `rng` argument instead. The only exceptions are the documented defaults: `randomSeed`, `getDefaultStore`, `getBank` and `getBookletUnits`.
4. **Tests (Vitest 5, globals on, jsdom).**
   - Put tests next to the code (`*.test.ts` / `*.test.tsx`).
   - Use `@testing-library/react` (`render`, `screen`, `within`, `fireEvent`, `act`). `user-event` is NOT installed.
   - jest-dom matchers (`toBeInTheDocument`, `toBeDisabled`, `toHaveTextContent`, ...) are registered by `src/test/setup.ts`.
   - For timers, use `vi.useFakeTimers()` plus `act(() => { vi.advanceTimersByTime(ms) })`, and drive time through the injected `clock` (a mutable `let now`) rather than mocking `Date`.
   - Call `localStorage.clear()` in `beforeEach` in any test that touches storage.
   - Tests must not depend on the real question bank (`src/data/questions/*.json` may not exist yet). Use `src/test/fixtures.ts` (W2) or inline fixtures (W1).
5. **Accessibility.**
   - Use semantic elements (`button type="button"`, `fieldset`/`legend`, `label`, `table` with `th scope`), and give every input a label.
   - Meaning is never conveyed by colour alone (add a text or icon label).
   - Use visible focus and, as a minimum, 44px targets.
   - Dynamic feedback goes in `role="status"` (polite) or `role="alert"` (urgent).
6. **CSS.** Use only the tokens and utility classes in §1.7. Prefix your own classes with your page or component name, and import your CSS file from your component. Don't use inline styles except for progress-bar widths.
7. **Copy.** Write in Australian English ("colour", "practise" as a verb, "practice" as a noun). The tone is plain and calm, with no emojis.
8. **Commands you must run before reporting done:**
   - `npx tsc -b` (clean for your files);
   - `npx vitest run <your test paths>` (all passing);
   - `npx oxlint <your files>` (no errors).
9. **Report back:** the files you created, the test count, the command output summary, and any contract problems. Do not commit.
10. **Reading `docs/plan.md`.** The file is long, so read only the sections your brief lists. Find them with `grep -n '^##\{1,3\} §' docs/plan.md`, then Read with `offset` and `limit`.

---

## §6 Code work packages

Every brief below is self-contained apart from "Read". Paste §5 under it.

### §6.E1 Engine core: RNG, draw, grade (Wave 1)

**Goal.** Pure functions for randomness, drawing an exam, and grading.

**Files owned.** `src/engine/rng.ts`, `src/engine/draw.ts`, `src/engine/grade.ts`, `src/engine/rng.test.ts`, `src/engine/draw.test.ts`, `src/engine/grade.test.ts`.

**Read.** `src/types.ts`; `docs/plan.md` §2.1, §2.2, §2.3, §5; `docs/research/test-format.md` ("Scoring and pass rule" and "Question distribution").

**Consumes.** Only `src/types.ts`. **Provides.** §2.1–§2.3 exactly.

**Spec.**
1. **`rng.ts`.**
   - `createRng(seed)` is mulberry32: `let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }`.
   - `shuffle` is Fisher-Yates over a copy, looping `i` from `length - 1` down to `1`, with `j = Math.floor(rng() * (i + 1))`.
   - `pickOne` uses `items[Math.floor(rng() * items.length)]`.
   - `makeId(rng, now)` is `now.toString(36) + '-' + 8 chars`, each `'0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(rng() * 36)]`.
2. **`drawExam(bank, source, rng, options)`.** For part `p` in 1, 2, 3, 4, in this order:
   - Build `pool` as in §2.2 (the bank's array order).
   - If `pool.length < 5`, throw `new DrawError(\`Part ${p} has only ${pool.length} eligible questions (need 5)\`)`.
   - Set `shuffled = shuffle(pool, rng)`.
   - Select 5 questions by greedy passes over `shuffled`, stopping as soon as 5 are picked. Each pass adds the questions not yet picked that meet its condition, in shuffled order:
     - pass A: not in `avoidIds` AND its topic is not yet used among the picks for this part;
     - pass B: not in `avoidIds`;
     - pass C: topic not yet used;
     - pass D: anything.
   - Append the 5 picks in the order they were picked.

   After all four parts are picked, compute `optionOrder = shuffledOptionOrder(q, rng)` for each of the 20 questions, in final order. This fixed rng consumption order makes draws reproducible.
3. **`createExamSession`.**
   - `id = makeId(rng, now)`, `items = drawExam(bank.questions, config.source, rng, { avoidIds })`.
   - `durationMs = EXAM_RULES.durationMs[config.variant]`, `bankVersion = bank.version`.
   - `answers = {}`, `flagged = []`, `currentIndex = 0`, `warningShown = false`, `timeoutShownAt = null`, `schemaVersion = 1`, `startedAt = now`.
   - Draw the id BEFORE drawing the items.
4. **`gradeItems`.**
   - `parts` has always 4 entries for parts 1..4, each counting `total` and `correct`.
   - Values counts come from items with `isValues`. The totals are over all items.
   - Percentages use `floorPercent`.
   - `valuesPassed = valuesTotal > 0 && valuesCorrect === valuesTotal`.
   - `overallPassed = totalCorrect * 100 >= EXAM_RULES.passPercent * totalQuestions`. Integer maths, so 15/20 passes and 14/20 fails.
   - `passed = valuesPassed && overallPassed`.
5. **`finishExam`.** As in §2.3.
   - `items` follows `session.items` order.
   - `flagged` is true iff the id is in `session.flagged`.
   - `topic`, `part` and `isValues` are copied from the question.
   - `grade = gradeItems(items)`, and the other fields are copied from the session.

**Tests to add** (build small inline fixtures with a `q(id, part, topic, origin?)` helper; valid TopicIds such as `'p1-anzac-day'`, `'p1-australia-day'`, `'p1-national-flag'`, `'p1-territories'`, `'p1-languages'` for part 1, and similarly for other parts):
- **rng:**
  - the same seed gives the same first 5 values;
  - values are in [0, 1);
  - `shuffle` returns a permutation, doesn't mutate its input, and is deterministic for a seed;
  - `pickOne([])` is undefined;
  - `makeId` matches `/^[0-9a-z]+-[0-9a-z]{8}$/`.
- **draw:**
  - 20 items with parts `[1,1,1,1,1,2,...,4]` in order;
  - unique ids;
  - every `optionOrder` is a permutation of `['a','b','c']`;
  - the same seed gives deep-equal results;
  - 10 different seeds give at least 2 distinct draws;
  - `'official-sample'` picks only `official-practice` questions;
  - `DrawError` is thrown when a part has 4 questions;
  - when a part has at least 5 distinct topics, the 5 picks have distinct topics;
  - `avoidIds` is respected when there are at least 5 non-avoided questions;
  - with every question avoided, it still returns 20;
  - `createExamSession` fields are as specified.
- **grade:**
  - 20/20 passes (100%, 100%);
  - 19/20 with one values question wrong fails, with `valuesPassed` false and `overallPassed` true;
  - 15/20 with 5/5 values passes;
  - 14/20 with 5/5 values fails;
  - 13/20 gives 65 and 4/5 gives 80 (floored); `floorPercent(2, 3) === 66`; `floorPercent(0, 0) === 0`;
  - `parts` always has 4 entries in order;
  - `finishExam`: unanswered gives `chosenOptionId` null and incorrect; flagged is copied; `elapsedMs` is clamped to `durationMs` when `now` is late; `endReason` is kept; it throws on an unknown id.

**Acceptance.** `npx tsc -b`; `npx vitest run src/engine/rng.test.ts src/engine/draw.test.ts src/engine/grade.test.ts`; `npx oxlint src/engine`.

### §6.E2 Engine: timer and exam-session reducer (Wave 1)

**Goal.** Pure timer helpers and the exam state machine behind the official-style exam UI.

**Files owned.** `src/engine/timer.ts`, `src/engine/examSession.ts`, `src/engine/timer.test.ts`, `src/engine/examSession.test.ts`.

**Read.** `src/types.ts` (ExamSession, ExamAction, EXAM_RULES, QuestionStatus); `docs/plan.md` §2.4, §2.5, §1.5, §5; `docs/research/test-format.md` ("Exam UI").

**Consumes.** `src/types.ts` only. Do NOT import other engine files. **Provides.** §2.4 and §2.5 exactly.

**Spec.**
1. **Timer.** As in §2.4. `formatHMS`:
   - `s = Math.max(0, Math.ceil(ms / 1000))`;
   - pad each of hours, minutes and seconds to 2 digits.
2. **`examReducer` rules.** Return the same object reference when nothing changes.
   - `answer`:
     - ignore it if locked, if `questionId` isn't in `items`, if `optionId` isn't in that item's `optionOrder`, or if the answer is already that option;
     - otherwise return a new session with `answers` updated.
   - `toggleFlag`: ignore it if locked or the id is unknown; otherwise add or remove the id (a new array).
   - `goTo`: ignore a non-integer index; clamp to `[0, items.length - 1]`; no-op if unchanged.
   - `next` / `prev`: move ±1 within bounds, with no wrap.
   - `markWarningShown`: set `warningShown = true`.
   - `markTimeoutShown`: if `timeoutShownAt === null`, set it to `action.at` and also set `warningShown = true`; otherwise no-op.
   - Navigation (`goTo`, `next`, `prev`) is still allowed when locked.
3. **Selectors.** As in §2.5.
4. **`validateSession`.** Defensive narrowing of `unknown`, with no exceptions thrown. Check every rule listed in §2.5, and use `EXAM_RULES.totalQuestions` for the item count. It returns the value typed as `ExamSession` when it is valid.

**Tests to add.**
- **Timer:**
  - `formatHMS`: 2_700_000 gives "00:45:00", 5_400_000 gives "01:30:00", 599_001 gives "00:10:00", 1 gives "00:00:01", 0 and -5 give "00:00:00";
  - `remainingMs` clamps at both ends;
  - the `timerEvent` sequence for a 45-minute session:
    - `'none'` at start;
    - `'warning'` at exactly 600_000 remaining and at 590_000 remaining (a crossing);
    - `'none'` after `warningShown`;
    - `'timeout'` at 0 and when far past the end;
    - `'none'` at `timeoutShownAt + 29_999`, then `'auto-submit'` at `+30_000`;
    - `'timeout'` (not `'warning'`) when resuming with 0 remaining and the warning never shown;
  - an assisted session (90 minutes) warns at 80 minutes elapsed.
- **Reducer:**
  - answer, then overwrite;
  - an invalid option or unknown question returns the same reference;
  - a locked session ignores answer and flag;
  - toggleFlag on and off;
  - goTo clamps;
  - next at the end and prev at the start are no-ops;
  - markTimeoutShown is idempotent;
  - `answeredCount` / `canSubmit` (false at 19 and true at 20, false when locked);
  - `questionStatus` precedence (flagged plus answered gives `'flagged'`).
- **`validateSession`:**
  - a valid session round-trips through `JSON.parse(JSON.stringify(...))`;
  - it returns null for: `null`, a string, the wrong `schemaVersion`, 19 items, an unknown question id, a bad `optionOrder` (`['a','a','b']`), an answer for a non-item id, and an out-of-range `currentIndex`.
- Build a 20-question fixture inline (ids `q01`..`q20`, parts 5 each).

**Acceptance.** `npx tsc -b`; `npx vitest run src/engine/timer.test.ts src/engine/examSession.test.ts`; `npx oxlint src/engine`.

### §6.E3 Engine: stats, mistakes, review selection (Wave 1)

**Goal.** Pure learning-stats functions and the tutor's question-selection logic.

**Files owned.** `src/engine/stats.ts`, `src/engine/review.ts`, `src/engine/stats.test.ts`, `src/engine/review.test.ts`.

**Read.** `src/types.ts` (QuestionStat, AnswerEvent, TopicStat, ReviewItem, CheckPick, MISTAKE_CLEAR_STREAK, TOPICS); `docs/plan.md` §2.6, §2.7, §5.

**Consumes.** `src/types.ts` only. Do NOT import `rng.ts`; write a private `shuffleWith(items, rng)` Fisher-Yates helper (not exported) and pick with `Math.floor(rng() * n)`. **Provides.** §2.6 and §2.7 exactly.

**Spec.** As in §2.6 and §2.7.
- **The bank argument** is a `QuestionBank` (types.ts). Tests build one inline: `{ questions, byId: new Map(...), byPart: {1: [...], ...}, byTopic: new Map(...), version: 'test' }`.
- **`applyAnswerEvents`.**
  - It processes events in array order.
  - A new stat starts at `{ questionId, answered: 0, correct: 0, wrong: 0, streak: 0, lastAnsweredAt: 0, lastWrongAt: null }`.
  - Never mutate the input map or its stats.
- **`topicStats`.**
  - `label` comes from `TOPICS[topic].label` and `part` from `TOPICS[topic].part`.
  - `accuracy` is `correct / answered`, or 0 when `answered` is 0.
  - Iterate topics with `Object.keys(TOPICS) as TopicId[]`.
- **`pickCheckQuestion`.**
  - Filter each tier from `bank.byTopic.get(target.topic) ?? []` (tiers 1–2) and from `bank.questions` (tier 3).
  - Pick with one `rng()` call, and consume no rng when the tier has one candidate.

**Tests to add.**
- **Stats:**
  - `applyAnswerEvents` counts, streak reset, `lastWrongAt`, immutability (a frozen input doesn't throw);
  - `isMistake` is true after a wrong answer, still true after 1 correct, false after 2 correct, and true again after a new wrong answer;
  - `mistakeQuestions` ignores ids not in the bank and sorts by `lastWrongAt` desc;
  - `topicStats` returns one entry per TOPICS key and aggregates correctly;
  - `weakTopics` respects `minAnswered`, excludes 100% topics, sorts correctly and limits;
  - `eventsFromAttempt` gives one event per item with `source: 'exam'`.
- **Review:**
  - `reviewItems` returns only incorrect items, in exam order, and skips ids missing from the bank;
  - `pickCheckQuestion` covers every tier:
    - a sibling not excluded gives `'same-topic'`;
    - only an excluded sibling gives `'same-topic'`;
    - no topic sibling but a same file and section gives `'same-section'`;
    - nothing gives `'retry'` with the target;
    - it never returns the target when another candidate exists;
    - it is deterministic per rng seed (use a simple seeded rng in the test, e.g. a constant `() => 0.5`, or an inline mulberry32);
  - `pickPracticeQuestions` returns unanswered questions before answered ones, never more than `count` (or the candidate count), with no duplicates.

**Acceptance.** `npx tsc -b`; `npx vitest run src/engine/stats.test.ts src/engine/review.test.ts`; `npx oxlint src/engine`.

### §6.S1 Storage (Wave 1)

**Goal.** The only module that touches `localStorage`: versioned, defensive and never throwing to callers.

**Files owned.** `src/storage/storage.ts`, `src/storage/storage.test.ts`.

**Read.** `src/types.ts` (AttemptRecord, ExamSession, QuestionStatsMap, DisplaySettings, DEFAULT_SETTINGS); `docs/plan.md` §1.6, §2.8, §5.

**Consumes.** `src/types.ts` only. **Provides.** §2.8 exactly.

**Spec.**
1. **Private helpers** `read<T>(key, fallback: T, isValid: (data: unknown) => data is T): T` and `write(key, data)`, using the envelope `{ v: STORAGE_VERSION, data }` from §1.6.
   - On invalid JSON, a wrong `v`, or `isValid` failing: call the private `migrate(key, raw)`, which returns `null` in v1, then `removeItem(key)`, and return `fallback`.
2. **History.**
   - Stored as an array kept newest first.
   - `saveAttempt` removes any existing record with the same id, inserts the new one, sorts by `endedAt` desc, and slices to `MAX_HISTORY`.
   - Filter invalid entries on read.
3. **Writes** are wrapped in try/catch.
   - On a failed history write: retry once with the newest `Math.ceil(n / 2)` records.
   - Any other failure: `console.warn` once and continue.
4. **`loadSettings`** validates each field:
   - `highContrast` is a boolean;
   - `fontStep` is in {0, 1, 2};
   - `ttsRate` is a number in [0.5, 2].
   - Invalid fields take their `DEFAULT_SETTINGS` value.
5. **`loadStats`** accepts a plain object; drop entries that aren't objects with a numeric `answered`.
6. **`getDefaultStore`.** Inside try/catch: use `window.localStorage`, `setItem('aussie-ct:probe', '1')`, then `removeItem`. On any failure, return `createMemoryStore()`.
7. **`export const storage = createStorage(getDefaultStore())`.**

**Tests** (use `createStorage(createMemoryStore())` for most of them, plus one test for the real `storage` singleton against jsdom localStorage):
- round-trip each key;
- the envelope is exactly `{"v":1,"data":...}` in the raw store;
- a wrong `v` returns the default and removes the key;
- corrupt JSON returns the default;
- `saveAttempt` replaces by id;
- 105 saves keep the 100 newest;
- `listAttempts` is sorted;
- `updateAttempt` returns the new record, or null for an unknown id;
- `clearHistory` keeps the settings and the session;
- invalid settings fields fall back individually;
- a store whose `setItem` always throws doesn't throw from `saveAttempt`, `saveStats` or `saveSettings`;
- a store that throws only for large values keeps the newest half of the history.

**Acceptance.** `npx tsc -b`; `npx vitest run src/storage`; `npx oxlint src/storage`.

### §6.D1 Question bank loader, booklet excerpts, test fixtures (Wave 1)

**Goal.** Load the JSON bank, index it, and turn a question's `sourceQuote` into a booklet excerpt for the tutor. Provide a synthetic bank fixture for UI tests.

**Files owned.** `src/data/bankCore.ts`, `src/data/bank.ts`, `src/data/booklet.ts`, `src/data/bank.test.ts`, `src/data/booklet.test.ts`, `src/test/fixtures.ts`.

**Read.**
- `src/types.ts`;
- `docs/plan.md` §2.9, §2.10 (parsing rules: follow them exactly), §5;
- `docs/research/booklet/README.md` ("Normalisation rules" and "Notes for the validator");
- skim `docs/research/booklet/part4-australian-values.md` (the `> ` call-out line).

**Consumes.** `src/types.ts`. **Provides.** §2.9, §2.10, and the fixture API below.

**Spec.**
1. **`bank.ts`.** `const modules = import.meta.glob('./questions/*.json', { eager: true, import: 'default' })`. Then `getBank()` memoises `buildBank(parseQuestionModules(modules))`. The folder may not exist yet; glob then returns `{}`, which is fine.
2. **`booklet.ts`.**
   - Import the five files with `?raw`, e.g. `import part1 from '../../docs/research/booklet/part1-australia-and-its-people.md?raw'`. This works with `vite/client` types; it was verified with tsc and vitest.
   - `getBookletUnits()` parses all five once.
   - `getFileTitle` returns the text of the `# ` heading.
   - `findExcerpt` is as in §2.10:
     - `paragraph = unit.content`, `quoteStart = paragraph.indexOf(q.sourceQuote)`, `quoteEnd = quoteStart + quote.length`;
     - `fileTitle = getFileTitle(file)`, `section = unit.section`, `headingPath = unit.headingPath`.
3. **`src/test/fixtures.ts`** exports:
   ```ts
   export const FIXTURE_SOURCES: Record<PartNumber, { sourceFile: SourceFile; section: string; sourceQuote: string; topics: readonly [TopicId, TopicId] }>
   export function makeQuestion(overrides: Partial<Question> & Pick<Question, 'id' | 'part'>): Question
   export function makeFixtureBank(perPart?: number): QuestionBank   // default 8 per part
   ```
   `FIXTURE_SOURCES` must use these verified quotes:
   - 1: `part1-australia-and-its-people.md`, section `Anzac Day`, quote `Anzac Day is commemorated on 25 April each year.`, topics `['p1-anzac-day', 'p1-australia-day']`
   - 2: `part2-democratic-beliefs-rights-liberties.md`, `Gender equality`, `Men and women have equal rights in Australia.`, `['p2-equality', 'p2-rule-of-law']`
   - 3: `part3-government-and-the-law.md`, `The Senate`, `There is a total of 76 senators.`, `['p3-parliament-houses', 'p3-constitution']`
   - 4: `part4-australian-values.md`, `Mutual respect and tolerance for others`, `It is against the law to be violent towards another person.`, `['p4-mutual-respect', 'p4-english']`

   For `makeFixtureBank(n)`, question `k` (1-based) of part `p` has:
   - `id` `fx${p}-${String(k).padStart(2, '0')}` and `prompt` `Fixture question ${p}.${k}?`;
   - options:
     - a = `Correct answer ${p}.${k}.`
     - b = `Wrong answer one ${p}.${k}.`
     - c = `Wrong answer two ${p}.${k}.`

     Each option's explanation is `Explanation for option <id> of ${p}.${k}.`, and `correctOptionId` is 'a';
   - `topic = topics[k % 2]`, `isValues = p === 4`;
   - `origin = k <= 5 ? 'official-practice' : 'generated'`, `difficulty` 1, `keyFact` `Key fact ${p}.${k}.`;
   - the source fields from `FIXTURE_SOURCES[p]`.

   It returns `buildBank(...)`.

**Tests.**
- **`booklet.test.ts`:**
  - `parseBooklet` on an inline markdown sample covers headings at levels 1–4, comments skipped, `- ` list, `1. ` numbered, `> ` quote (section rule in a non-glossary file), table rows split into cells with the separator skipped, and `headingPath`;
  - the real files:
    - `findExcerpt` for `{ sourceFile: 'part3-government-and-the-law.md', section: 'The Senate', sourceQuote: 'Each state elects 12 senators, and the Australian Capital Territory and Northern Territory elect two senators each.' }` returns a paragraph starting `The Senate is the other House` with correct indices;
    - the Part 4 call-out line's unit has section `Our community`;
    - `{ sourceFile: 'part3-government-and-the-law.md', section: 'What do the three levels of government do?', sourceQuote: 'defence', sourceContext: 'The Australian Government is responsible for:' }` returns paragraph `defence` and context `The Australian Government is responsible for:`;
    - a glossary quote (`secular`, `In a secular society, there is no official religion.`) works;
    - an unknown quote returns null;
    - `getFileTitle('glossary-testable-section.md') === 'Glossary of testable section'`;
    - there are no duplicate section headings within a file.
- **`bank.test.ts`:**
  - `buildBank` indexes `byId`, `byPart` (all 4 keys) and `byTopic`;
  - a duplicate id throws;
  - `version` is the same for shuffled input order and changes when a `correctOptionId` changes;
  - `parseQuestionModules` skips malformed files and questions (with `console.warn` mocked) and sorts by id;
  - `makeFixtureBank()` has 32 questions, 8 per part, every topic with at least 2 questions, 20 official;
  - for every fixture question, `findExcerpt` is non-null;
  - `getBank()` doesn't throw.

**Acceptance.** `npx tsc -b`; `npx vitest run src/data`; `npx oxlint src/data src/test/fixtures.ts`.

### §6.V1 Question-bank validator (Wave 1; blocks the Q packages)

**Goal.** A Node script that enforces the bank rules, with per-file mode for authors and full-bank mode for the orchestrator.

**Files owned.** `scripts/validate-questions.mjs` (CLI), `scripts/validate-core.mjs` (pure logic), `scripts/validate-core.test.mjs` (Vitest).

**Read.**
- `src/types.ts` (TOPICS, PARTS, ALLOWED_SOURCE_FILES, BANK_RULES, QUESTION_PACKAGE_IDS, OPTION_IDS, GLOSSARY_FILE, the Question shape);
- `docs/plan.md` §2.10 (parsing rules), §2.13, §7 (authoring rules), §5;
- `docs/research/booklet/README.md`;
- `docs/research/booklet/official-practice-questions.md`.

**Consumes.** `import { TOPICS, ... } from '../src/types.ts'`. Node 24 strips types; this was verified. No npm dependencies; use `node:fs`, `node:path` and `node:url` only.

**Provides.** The CLI behaviour in §2.13 and the core exports in §2.13.

**Checks** (code, then level, then rule). Messages must say what was expected and what was found. In these tables, `\|` inside a regex is a literal `|` (it is escaped only for the markdown table).

Per question, in `validateQuestion`:

| Code | Level | Rule |
|---|---|---|
| E_FIELD | error | Required fields present with the right JS type: `id, part, isValues, topic, section, prompt, options, correctOptionId, sourceFile, sourceQuote, keyFact, origin, difficulty`; optional `sourceContext` (string) |
| W_UNKNOWN_FIELD | warn | A field not in the Question interface |
| E_ID_FORMAT | error | Generated: `/^p[1-4][ab]-\d{3}$/` with prefix === packageId. Official: `/^off-\d{2}$/` with packageId `off` |
| E_ORIGIN | error | `off-*` ⇔ origin `official-practice`; `p*` ⇔ `generated` |
| E_PART | error | part ∈ {1, 2, 3, 4}; generated: part === Number(id[1]) |
| E_IS_VALUES | error | isValues === (part === 4) |
| E_TOPIC | error | topic is a key of TOPICS, TOPICS[topic].part === part, and (generated) TOPICS[topic].pkg === packageId |
| E_OPTIONS | error | Array of exactly 3; ids exactly {a, b, c}; each text and explanation is a string |
| E_OPTION_TEXT_DUP | error | Option texts are distinct (case-insensitive, trimmed) |
| E_CORRECT_ID | error | correctOptionId ∈ {a, b, c} |
| E_BANNED_PHRASE | error | Any option or the prompt matches `/\b(all\|none) of (the above\|these)\b/i`, `/\b[Bb]oth [A-C] and [A-C]\b/` or `/\b([Oo]ption\|[Aa]nswer) [A-C]\b/`. The letters are uppercase-only so that prose like "answer a question" passes |
| W_NEGATIVE_STEM | warn | Prompt matches `/\b(not\|except\|never)\b/i` (allowed but discouraged) |
| E_NON_ASCII | error | Any string field contains a char outside `\x20-\x7E` other than `ü`, including curly quotes, en/em dashes, `…`, non-breaking spaces and newlines |
| E_LENGTH | error | Prompt `BANK_RULES.minPromptLength..maxPromptLength`; option text 1..maxOptionLength; each explanation minExplanationLength..maxExplanationLength; keyFact minKeyFactLength..maxKeyFactLength |
| E_DIFFICULTY | error | difficulty ∈ {1, 2, 3} |
| E_SOURCE_FILE | error | sourceFile is one of the 5 SourceFiles |
| E_SOURCE_FILE_PART | error | Generated: sourceFile ∈ ALLOWED_SOURCE_FILES[part]. Official: any |
| E_QUOTE_MARKERS | error | sourceQuote has leading or trailing whitespace, starts with `- `, `> `, `\|` or `#`, or contains `...` |
| E_QUOTE_NOT_FOUND | error | No unit of sourceFile contains sourceQuote. If another file contains it, name that file in the message |
| E_QUOTE_SECTION | error | Found, but no matching unit has section === question.section. List the sections where it was found |
| E_QUOTE_SHORT | error | sourceQuote.length < BANK_RULES.minQuoteLength and it is not the whole content of a matching unit in the section |
| E_CONTEXT_REQUIRED | error | There is no sourceContext, and either sourceQuote.length < minQuoteLength, OR the quote is the whole content of a matching `list` or `numbered` unit that starts with a lowercase letter (a list fragment such as `hospitals and health services`, which doesn't say whose responsibility it is) |
| E_CONTEXT_NOT_FOUND | error | sourceContext is given but isn't contained in a unit of the same file and section |

Per file, in `validateFile` (also run in full-bank mode):

| Code | Level | Rule |
|---|---|---|
| E_FILE_SHAPE | error | `{ schemaVersion: 1, packageId, questions: [] }` and packageId ∈ QUESTION_PACKAGE_IDS |
| E_PACKAGE_ID | error | packageId === the file name stem (`p1a.json` → `p1a`) |
| E_ID_DUPLICATE | error | A duplicate id within the file |
| E_PROMPT_DUPLICATE | error | A duplicate normalised prompt (lowercase, non-alphanumerics → space, collapse whitespace, trim) within the file |
| E_TOPIC_COUNT | error | Generated packages: every topic with `TOPICS[t].pkg === packageId` has at least `BANK_RULES.minPerTopic` questions in this file |
| W_TOPIC_THIN | warn | Same, but fewer than `targetPerTopic` |
| W_QUOTE_REUSE | warn | More than `maxQuestionsPerQuote` questions share one sourceQuote |
| W_OPTION_LENGTH | warn | Within a question, longest option > 2.5 × shortest AND the difference is > 25 chars |
| W_CORRECT_LONGEST | warn | The correct option is the strictly longest in more than 50% of the file's questions |
| E_OFFICIAL_PROMPT_REUSE | error | A generated question's normalised prompt equals the normalised prompt of an official practice question (from `parseOfficialPractice`). Generated questions must not copy official prompts; the official set is its own file |
| E_OFFICIAL_MISMATCH | error | File `off.json`: compare with `parseOfficialPractice(official-practice-questions.md)`: exactly 20 questions `off-01`..`off-20` in the md's order; for each, `prompt` === the md "Question:" text, the option texts in a, b, c order === the md bullet list, the text of the correct option === the md "Correct answer:", and `part` === the md `## Part N` heading |

Bank-level, in `validateBank` (full-bank mode only):

| Code | Level | Rule |
|---|---|---|
| E_NO_FILES | error | No question files found |
| E_ID_DUPLICATE / E_PROMPT_DUPLICATE | error | The same checks across files |
| E_PART_COUNT | error | For each part, total questions (generated + official) ≥ `BANK_RULES.minPerPart` |
| E_TOPIC_COUNT | error | Every TOPICS key has ≥ minPerTopic questions across the bank |
| E_OFFICIAL_SET | error | `off.json` exists and holds 20 official questions, 5 per part |
| W_NEAR_DUPLICATE | warn | Two questions, in any files, with the same normalised correct-option text AND prompt token-set Jaccard ≥ 0.8 |

Summary output:
- a table of questions per part (generated / official / total, with min 40);
- a table of questions per topic, flagging any below target;
- the counts of errors and warnings.

`parseOfficialPractice` parses `## Part N - ...` headings, the `Question: ` lines, the `- ` option lines that follow, and the `Correct answer: ` lines.

**Path resolution.** Resolve the repo root from the script's own location (`new URL('..', import.meta.url)`), not from `process.cwd()`. The booklet directory, `official-practice-questions.md` and `src/data/questions/` are all found relative to that root. `--file` paths are resolved against `cwd`. The packageId check uses the file's base name only.

**Tests** (`scripts/validate-core.test.mjs`; the first line is `// @vitest-environment node`). Load the real booklet with `loadBooklet('docs/research/booklet')`, resolved from the repo root via `import.meta.url`.
- `VALID` is the worked example in §7.6 (`p3b-001`), and it gives zero issues for packageId `p3b`.
- For each error code in the per-question table, write one test that mutates `VALID` and expects that code.
- `E_QUOTE_SECTION`: change the section to "The House of Representatives".
- The `defence` + `sourceContext` example passes, and without `sourceContext` it gives `E_CONTEXT_REQUIRED`.
- `hospitals and health services` (section "What do the three levels of government do?") without `sourceContext` gives `E_CONTEXT_REQUIRED`. With `sourceContext` `State and territory governments are primarily responsible for:` it passes.
- A generated question with prompt `What is Australia's capital city?` gives `E_OFFICIAL_PROMPT_REUSE`.
- `"Do you know the answer a question needs?"` as a prompt does NOT give `E_BANNED_PHRASE`.
- `parseOfficialPractice` returns 20 entries, 5 per part, and Q16's correct answer is `underpins Australia's democratic system.`.
- `validateBank`: `E_PART_COUNT` with a tiny bank; `E_ID_DUPLICATE` across two files.
- `parseBooklet` gives the same section results as §2.10 for the Part 4 call-out ("Our community").

**Acceptance.**
- `npx vitest run scripts`.
- `node scripts/validate-questions.mjs` with no question files: it exits 1 with E_NO_FILES.
- Write a temp file `p3b.json` holding only the §7.6 example to a temp directory OUTSIDE the repo (e.g. `$(mktemp -d)/p3b.json`). Run `node scripts/validate-questions.mjs --file <that path>`. Expect exit 1 with only E_TOPIC_COUNT errors (the other p3b topics have 0 questions). Do NOT create anything under `src/data/questions/`; those files belong to the Q packages.
- `npx oxlint scripts`.

### §6.L1 Layout and accessibility shell, base CSS, routes (Wave 1)

**Goal.** The visual system and the page frame: header, nav, accessibility controls, skip link and footer. Also the pure hash-route helpers.

**Files owned.** `src/styles/base.css`, `src/components/Layout.tsx`, `src/components/AccessibilityBar.tsx`, `src/lib/routes.ts`, `src/lib/displaySettings.ts`, `src/components/shell.test.tsx`.

**Read.** `src/types.ts` (Route, DisplaySettings, PartNumber); `docs/plan.md` §1.3, §1.7, §2.11, §5; `docs/research/test-format.md` (the "Accessibility tools" bullet).

**Consumes.** `src/types.ts`. **Provides.** §1.7 (all tokens and classes) and the §2.11 L1 entries.

**Spec.**
1. **`base.css`.** Everything in §1.7, plus:
   - a minimal reset (box-sizing, body margin 0, `img { max-width: 100% }`);
   - `body` background and text from the tokens;
   - links in `--c-link`, underlined;
   - `mark { background: var(--c-mark-bg); color: inherit }`, plus a high-contrast override to `#000`;
   - `table` defaults only inside `.table`;
   - `@media (prefers-reduced-motion: reduce)` turns off transitions.

   Ensure `.btn--primary` keeps at least 4.5:1 contrast in both modes.
2. **`routes.ts`.** The table in §1.3.
   - `parseHash` strips the leading `#`, then the leading `/`, splits on `/` and decodes segments with `decodeURIComponent` (on a malformed URI, return `not-found`).
   - `routeToHash(parseHash(routeToHash(r)))` must be identity for every valid route.
3. **`displaySettings.ts`.** As in §2.11. The default root is `document.documentElement`.
4. **`AccessibilityBar`.** A `<div role="group" aria-label="Accessibility">` with:
   - a toggle button "High contrast" (`aria-pressed`);
   - "Decrease text size" (A−) and "Increase text size" (A+) buttons, disabled at step 0 and 2, with a visually-hidden live text "Text size: Normal / Large / Extra large".

   Clicking calls `onChange({ ...settings, ...changed })`. It does NOT write storage or the DOM; App does that.
5. **`Layout`.**
   - A skip link `<a class="skip-link" href="#main">Skip to main content</a>`. Its `onClick` calls `preventDefault()` and then `document.getElementById('main')?.focus()`, so the URL hash (the route) never changes to `#main`.
   - `<header class="site-header">`:
     - the site title "Australian Citizenship Practice Test", a link to `#/` (plain text when `focusMode`);
     - a `<nav aria-label="Main" class="site-nav">` with links Home (`#/`), Practice test (`#/test`), Study (`#/study`), My mistakes (`#/mistakes`) and History (`#/history`), each with `aria-current="page"` when `route.name` matches (`exam-start`, `exam`, `results` and `review` count as "Practice test");
     - the AccessibilityBar.
   - When `focusMode` is set, hide the nav.
   - `<main id="main" class="site-main container" tabIndex={-1}>{children}</main>`.
   - `<footer class="site-footer">` with one line: "Questions are based on the testable section of Australian Citizenship: Our Common Bond."
   - Collapse the nav into a wrapping row below 768px; no hamburger menu.

**Tests** (`shell.test.tsx`):
- **routes:** round-trip for every route kind; `parseHash('')`, `'#'` and `'#/'` give home; `'#/study/5'` and `'#/nope'` give not-found; `'#/results/a%20b'` gives attemptId `'a b'`.
- **`applyDisplaySettings`** sets both data attributes.
- **AccessibilityBar:** clicking "High contrast" calls `onChange` with `highContrast: true`; A+ is disabled at step 2; A− is disabled at step 0.
- **Layout:** `aria-current` on the right link; nav hidden in `focusMode`; children rendered inside `main#main`.

**Acceptance.** `npx tsc -b`; `npx vitest run src/components/shell.test.tsx`; `npx oxlint src/components src/lib`.

### §6.L2 Shared question components and modal (Wave 1)

**Goal.** Reusable, accessible building blocks used by the exam, review, study and history pages.

**Files owned.** `src/components/Modal.tsx`, `src/components/OptionList.tsx`, `src/components/AnswerFeedback.tsx`, `src/components/BookletExcerptView.tsx`, `src/components/ListenButton.tsx`, `src/components/components.css`, `src/components/components.test.tsx`.

**Read.** `src/types.ts` (Question, QuestionOption, OptionId, BookletExcerpt, PARTS); `docs/plan.md` §1.7, §2.11, §5.

**Consumes.** `src/types.ts` only (do not import from `src/data`). **Provides.** The §2.11 L2 entries exactly.

**Spec.**
1. **`Modal`.**
   - Render nothing when `!open`. When open, render a fixed `.modal-backdrop` containing `<div role={role} aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} class="modal">`, where:
     - the title is an `<h2 id={titleId}>`;
     - the body is `<div id={bodyId}>{children}</div>`;
     - the actions are `.btn` buttons (`variant` maps to `--primary` or `--secondary`).
   - On open, focus the `autoFocus` action, or else the first one. Remember `document.activeElement` and restore focus on close.
   - Trap Tab and Shift+Tab within the modal.
   - Escape calls `onClose` if it is given.
   - Clicking the backdrop does nothing.
   - Use `useId` for the ids.
2. **`OptionList`.**
   - `<fieldset class="option-list"><legend>{legend}</legend>`, then one `<label class="option">` per option. Each label wraps `<input type="radio" name={name} value={id} checked={selectedId === id} disabled={disabled} onChange={() => onSelect?.(id)}>` and the option text.
   - **Reveal mode:**
     - the correct option gets `option--correct` and a visible suffix "Correct answer" with ✓;
     - a selected wrong option gets `option--incorrect` and "Your answer" with ✗;
     - a selected correct option shows "Your answer - correct".
   - Selected options get `option--selected`. Show a large click target, with the whole row clickable.
3. **`AnswerFeedback`.** Show these, in order:
   - a verdict, using heading level `headingLevel`:
     - "Correct" with a ✓ (`.feedback--correct`);
     - "Incorrect" (`.feedback--incorrect`);
     - "Not answered", when `chosenOptionId` is null.
   - "Your answer: {text}" or "You did not answer this question.", then "Correct answer: {text}".
   - A section "Why this is the right answer" holding the correct option's explanation.
   - When the answer was wrong: a section "Why your answer is wrong" holding the chosen option's explanation.
   - A section "From the booklet" holding `BookletExcerptView`, with fallback = `question.sourceQuote` and `question.section`.
   - A box `.key-fact` with the heading "Remember this" and `question.keyFact`.
4. **`BookletExcerptView`.**
   - `<figure class="excerpt">`.
   - If `excerpt.context`, show `<p class="excerpt__context">{context}</p>` and then `…` on its own line.
   - Then a `<blockquote>` holding the paragraph, with `<mark>` around `[quoteStart, quoteEnd)`.
   - `<figcaption>`: "Our Common Bond, {fileTitle} > {section}". If the excerpt is null, show the fallback quote and the caption "Our Common Bond > {fallbackSection}".
5. **`ListenButton`.**
   - If `!('speechSynthesis' in window)`, return null.
   - The button toggles between "Listen" and "Stop" (with `aria-pressed`). Speak with `new SpeechSynthesisUtterance(text)`, `lang = 'en-AU'`, `rate` (default 1).
   - Call `speechSynthesis.cancel()` before speaking, on Stop and on unmount. Reset the state from `onend`.
6. **`components.css`.**
   - Modal backdrop at `rgba(0,0,0,.6)`; the modal box uses `--c-bg`, a border and `max-width: 36rem`.
   - The option rows show a 2px border, padding `--space-3`, and a selected state with a thicker `--c-primary` border.
   - Correct and incorrect states use the success and error colours, plus the text labels.
   - Style `.feedback`, `.key-fact` (`--c-info-bg` background, left border) and `.excerpt` (quote style with a left border).

**Tests** (`components.test.tsx`):
- **Modal:**
  - nothing is rendered when closed;
  - when open, `role="alertdialog"` is labelled by the title;
  - the first action is focused;
  - Escape calls `onClose` only if it is given;
  - clicking an action calls its `onClick`.
- **OptionList:** 3 radios in the given order; clicking calls `onSelect('b')`; disabled; reveal shows "Correct answer" on the correct option and "Your answer" on the wrong selection.
- **AnswerFeedback:**
  - a wrong choice shows both explanations and the key fact;
  - a correct choice hides "Why your answer is wrong";
  - a null choice shows "You did not answer this question.";
  - a null excerpt shows the fallback quote.
- **BookletExcerptView:** the `<mark>` contains exactly the quoted text.
- **ListenButton:** returns null without `speechSynthesis`; with a stubbed `window.speechSynthesis` (`speak`/`cancel` as `vi.fn()`) and a stubbed global `SpeechSynthesisUtterance`, clicking calls `speak`.

**Acceptance.** `npx tsc -b`; `npx vitest run src/components/components.test.tsx`; `npx oxlint src/components`.

### §6.U1 Exam start and exam screens (Wave 2)

**Goal.** Replicate the official exam experience: the setup screen, the timed 20-question exam with a sidebar, flags, the status bar, the warning and timeout modals, and submit.

**Files owned.** `src/pages/ExamStartPage.tsx`, `src/pages/ExamPage.tsx`, `src/pages/exam/ExamSidebar.tsx`, `src/pages/exam/ExamStatusBar.tsx`, `src/pages/exam/exam.css`, `src/pages/ExamPage.test.tsx`.

**Read.**
- `src/types.ts`;
- `docs/plan.md` §1.4, §1.5, §1.7, §2.1–2.6, §2.8, §2.11, §2.12, §5;
- `docs/research/test-format.md` ("Exam UI", and the "Evidence §4" UI table);
- the source of `src/engine/draw.ts`, `grade.ts`, `timer.ts`, `examSession.ts`, `stats.ts`, `src/storage/storage.ts`, `src/components/Modal.tsx`, `OptionList.tsx`, `ListenButton.tsx` and `src/test/fixtures.ts` (signatures only).

**Consumes.** See §4. **Provides.** `ExamStartPage` and `ExamPage` as in §2.12.

**Spec: ExamStartPage.**
1. Show `<h1>Practice citizenship test</h1>`.
2. **Resume.** If `validateSession(storage.loadSession(), bank.byId)` returns a session, show an `.alert--info`:
   - "You have a test in progress (n of 20 answered, time remaining HH:MM:SS)."
   - Buttons: "Resume test" (navigate to `exam`) and "Discard test" (opens a Modal "Discard this test?" with Discard/Cancel; Discard calls `storage.clearSession()`).
3. **Instructions** (from the official landing page):
   - "You will have 45 minutes to answer 20 multiple choice questions." (90 for assisted; the text updates with the choice)
   - "During the test, you can: answer the questions in any order; skip questions and come back to them later."
   - "To pass the test, you must: answer 5/5 (100%) of the Australian values questions correctly; achieve an overall mark of at least 15/20 (75%)."
4. **Fieldset "Test type"** (radios):
   - "Standard test (45 minutes)" (default);
   - "Assisted test (90 minutes)", with the hint "The same questions and pass mark, with extra time."
5. **Fieldset "Questions"** (radios):
   - "Random questions from the full question bank" (default);
   - "The 20 official practice questions" (`official-sample`).
6. **"Start test" (primary).**
   - Call `createExamSession({ config, bank, rng, now: clock(), avoidIds })`, where `avoidIds` is the question ids of `storage.listAttempts().slice(0, 2)`.
   - Then `storage.saveSession(session)` and `navigate({ name: 'exam' })`.
   - On `DrawError`, show an `.alert--error`: "There are not enough questions in the bank to build a test."
   - If a session is in progress, starting a new one replaces it (after the same discard confirm Modal).

**Spec: ExamPage.**
1. **Load** with `useState(() => validateSession(storage.loadSession(), bank.byId))`.
   - If null: `<h1>No test in progress</h1>` and a "Start a practice test" button that navigates to `exam-start`.
   - Otherwise use `useReducer(examReducer, initial)`, and `useEffect` saves the session on every change.
2. **Tick.** `useEffect` with `setInterval(tickMs ?? 250)` sets `now = clock()`.
   - Compute `remaining = remainingMs(session, now)` and `event = timerEvent(session, now)`, and act on the event in an effect:
     - `'warning'`: dispatch `markWarningShown` and open the warning modal.
     - `'timeout'`: dispatch `{ type: 'markTimeoutShown', at: now }`, close the confirm and warning modals, and open the timeout modal.
     - `'auto-submit'`: `finish('timeout')`.
   - Evaluate once immediately on mount too, so a resumed expired session times out at once.
   - Guard `finish` with a ref so it runs at most once.
3. **Layout** (class `exam-layout`, a CSS grid: sidebar 16rem plus the main pane; below 768px a single column, with the sidebar rendered AFTER the question pane as a wrapping grid of buttons):
   - **`ExamStatusBar`** (`answered`, `total`, `remainingMs`) shows "{n} of 20 questions answered" and "Time remaining: HH:MM:SS".
     - Use `role="timer"` on the time with `aria-live="off"`.
     - Below 5 minutes, add the class `exam-status--low` (a bold, error-coloured border, plus the text).
   - **`ExamSidebar`** (`session`, `onGoTo`) is a `<nav aria-label="Question list">`. Its `<ol>` holds 20 `<button>`s "Question {n}", each with:
     - a status icon: ○ not started, ● answered, ⚑ marked for review;
     - a visually-hidden status text and a `title` (the tooltip): "Not started", "Answered" or "Marked for review";
     - `aria-current="step"` on the current question.
   - **Question pane:**
     - `<p class="part-label">{PARTS[q.part].label}</p>`, then `<h2 tabIndex={-1}>Question {i+1}</h2>`, focused whenever the index changes (not on first mount);
     - `ListenButton` reading the prompt and options;
     - `OptionList` with `name=q-{id}`, legend = prompt, options in `item.optionOrder`, `selectedId` = answer or null, `onSelect` dispatching `answer`, and `disabled` when locked;
     - a checkbox "Review later" with `title` "Mark this question" or "Remove the Mark from this question".
   - **Footer row:**
     - "Previous" (`title="Previous question"`, not rendered on Q1);
     - "Next" (`title="Next question"`, not rendered on Q20);
     - "Submit" (primary), disabled unless `canSubmit`, with `title` "You must answer all questions" or "Submit your answers". When disabled, show the visible hint "Answer all 20 questions to submit." next to it.
4. **Modals** (exact text; all titled "Warning"):
   - **Confirm:** "Are you ready to submit your test attempt?" with [Yes] (primary) and [No]. Yes calls `finish('submitted')`. `onClose` is No.
   - **10-minute warning:** "The time limit of this assessment will be reached in 10 minutes." with [OK]. Use `role="alertdialog"`.
   - **Timeout:** "The assessment time limit has expired. It will now continue automatically." plus "Continuing in {s} seconds.", where s is `ceil((30_000 - (now - timeoutShownAt)) / 1000)`, floored at 0. [OK] calls `finish('timeout')`. Use `role="alertdialog"` and no `onClose`.
5. **`finish(reason)`.** Exactly the steps in §1.5 step 3.

**Tests** (`ExamPage.test.tsx`; use `makeFixtureBank()` from `src/test/fixtures.ts`, `createRng(1)`, and a mutable `let now`):
- **ExamStartPage:**
  - start with the defaults saves a session (20 items) and navigates to `{ name: 'exam' }`;
  - assisted gives `durationMs` 5_400_000;
  - official-sample uses only official ids;
  - an in-progress session shows "Resume test".
- **ExamPage:**
  - renders Q1 with the part label and "0 of 20 questions answered" and "Time remaining: 00:45:00";
  - answering updates the counter and sidebar status;
  - "Review later" marks the sidebar item "Marked for review";
  - Previous is absent on Q1 and Next absent on Q20 (via the sidebar);
  - Submit is disabled at 19 answered and enabled at 20; confirm Yes saves an attempt, clears the session and navigates to results with its id;
  - advancing the clock past 35 minutes and ticking shows the warning modal exactly once;
  - advancing past 45 minutes shows the timeout modal and locks the answers;
  - 30 s later the page auto-finishes with `endReason` `'timeout'` and unanswered questions incorrect;
  - a missing session shows "No test in progress".

**Acceptance.** `npx tsc -b`; `npx vitest run src/pages/ExamPage.test.tsx`; `npx oxlint src/pages`.

### §6.U2 Results screen (Wave 2)

**Goal.** A results screen that mirrors the official one, plus the entry point to "Review & learn".

**Files owned.** `src/pages/ResultsPage.tsx`, `src/pages/results.css`, `src/pages/ResultsPage.test.tsx`.

**Read.** `src/types.ts` (AttemptRecord, GradeResult, PARTS, EXAM_RULES); `docs/plan.md` §1.5, §1.7, §2.4, §2.8, §2.12, §5; `docs/research/test-format.md` ("Results screen").

**Consumes.** `storage.getAttempt` (S1) and `formatHMS` (E2). For tests, `createExamSession`, `examReducer`, `finishExam` (E1/E2) and `makeFixtureBank`.

**Spec.**
1. `attempt = storage.getAttempt(attemptId)`. If null: `<h1>Result not found</h1>`, with a "Back to home" button.
2. `<h1>Test result</h1>`, then a `.badge` (large):
   - "TEST RESULT: PASS" with ✓ (`badge--pass`); or
   - "TEST RESULT: FAIL" with ✗ (`badge--fail`).
3. Lines, exactly:
   - "Correct Australian values questions: {valuesCorrect}/{valuesTotal} ({valuesPercent}%)"
   - "Overall mark: {totalCorrect}/{totalQuestions} ({overallPercent}%)"
4. A `<table class="table" aria-label="Result details">` with one row per part:
   - `<th scope="row">{PARTS[p].label}</th>`;
   - a `.progress` bar (width `correct / total * 100%`, `aria-hidden`);
   - "{correct}/{total}".
5. An `.alert--info` with the exact text: "To pass the test, you must get 5/5 (100%) in the Australian values questions and at least 15/20 (75%) correct in the overall mark."
6. **Our additions, below the official block:**
   - If failed, a list of the reasons:
     - "You did not answer all 5 Australian values questions correctly." when `!valuesPassed`;
     - "Your overall mark was below 15/20." when `!overallPassed`.
   - The details line: "{Standard|Assisted} test · {Random questions|Official practice questions} · Time taken {formatHMS(elapsedMs)}". If `endReason === 'timeout'`, append " · Time expired".
   - If there are any wrong or unanswered items: a primary button "Review & learn ({k} questions)" that navigates to `review`, with the text "Go through each question you missed, see why, and check yourself on a similar question." Otherwise: "You answered every question correctly."
   - Secondary buttons: "Take another test" (`exam-start`), "View history" (`history`) and "Back to home" (`home`).

**Tests:**
- a pass attempt (20/20) shows "TEST RESULT: PASS", "5/5 (100%)" and "20/20 (100%)", with no Review button;
- a fail attempt with 4/5 values and 17/20 overall shows "TEST RESULT: FAIL", "4/5 (80%)", "17/20 (85%)", the values reason, and "Review & learn (3 questions)", which navigates to `{ name: 'review', attemptId }`;
- 13/20 shows "(65%)";
- the table has 4 rows with the part labels;
- an unknown id shows "Result not found";
- timeout attempts show "Time expired".

**Acceptance.** `npx tsc -b`; `npx vitest run src/pages/ResultsPage.test.tsx`; `npx oxlint src/pages/ResultsPage.tsx`.

### §6.U3 Review & learn tutor flow (Wave 2)

**Goal.** After a test, walk through every wrong or unanswered question.
- Each step explains the question: the user's answer, the correct answer, why it is right, and why their option is wrong. It also shows the booklet excerpt and a key fact.
- Then a "check yourself" step asks a different question on the same topic, with immediate feedback.

**Files owned.** `src/pages/ReviewPage.tsx`, `src/pages/review/ReviewStep.tsx`, `src/pages/review/CheckYourself.tsx`, `src/pages/review/review.css`, `src/pages/ReviewPage.test.tsx`.

**Read.** `src/types.ts`; `docs/plan.md` §1.5, §1.7, §2.1, §2.6, §2.7, §2.8, §2.10, §2.11, §2.12, §5; the source of `src/engine/review.ts`, `stats.ts`, `rng.ts`, `src/data/booklet.ts`, `src/components/AnswerFeedback.tsx`, `OptionList.tsx` and `src/test/fixtures.ts`.

**Consumes.** See §4. **Provides.** `ReviewPage` (§2.12).

**Spec.**
1. `attempt = storage.getAttempt(attemptId)`; if null, show "Review not available" and a Home button. `items = reviewItems(attempt, bank)`.
   - Count `missing` = the incorrect attempt items whose question is no longer in the bank. If `missing > 0`, show a note: "{missing} question(s) from this test are no longer in the question bank and are skipped."
2. **Phase 'intro'.**
   - `<h1>Review & learn</h1>`, then "You got {k} questions wrong or left them unanswered. For each one, you'll see why, then check yourself on a similar question."
   - A Start button.
   - If k = 0: "Nothing to review: you answered every question correctly.", with Home and Take another test buttons.
3. **Phase 'explain'** (`ReviewStep` props: `{ item: ReviewItem; position: number; total: number; onContinue: () => void }`):
   - Header "Question {position} of {total} to review", then the meta "Q{index+1} in your test · {PARTS[part].label} · Topic: {TOPICS[topic].label}".
   - An `<h2>` with the prompt.
   - `OptionList`:
     - options in `item.item.optionOrder`, mapped to question options;
     - selected = `item.item.chosenOptionId`, disabled;
     - `reveal = { correctOptionId: question.correctOptionId }`.
   - `AnswerFeedback` with `chosenOptionId` and `excerpt = findExcerpt(question)`.
   - A primary button "Check yourself".
4. **Phase 'check'** (`CheckYourself` props: `{ target: Question; bank: QuestionBank; rng: Rng; excludeIds: ReadonlySet<string>; onAnswered: (pick: CheckPick, correct: boolean) => void; onNext: () => void; isLast: boolean }`):
   - **Pick once** per step (`useState` initialiser): `pickCheckQuestion(target, bank, rng, excludeIds)`.
     - `excludeIds` = all ids in the attempt plus the check questions already used in this review.
     - Shuffle the options once with `shuffledOptionOrder` (E1).
   - **Intro line by kind:**
     - same-topic: "Check yourself: here is another question on {topic label}."
     - same-section: "Check yourself: here is a related question from the same part of the booklet."
     - retry: "There isn't another question on this topic yet, so try this one again. The options are in a new order."
   - **Answering:** `OptionList`, and a "Check answer" button (disabled until something is selected).
     - On check: lock the list, `reveal`, and show `AnswerFeedback` for the check question.
     - Put the verdict in `role="status"`.
     - Call `onAnswered(pick, correct)`.
   - **Next:** a "Next question" button, or "Finish review" when `isLast`. "Skip this check" (`.btn--link`) is available before answering.
5. **`onAnswered`** in ReviewPage:
   - `storage.saveStats(applyAnswerEvents(storage.loadStats(), [{ questionId: pick.question.id, correct, at: clock(), source: 'check' }]))`;
   - `storage.updateAttempt(attemptId, a => ({ ...a, review: { ...a.review, [target.id]: { checkQuestionId, checkKind, checkCorrect, at } } }))`.
6. **Phase 'summary'.**
   - `<h1>Review complete</h1>`.
   - "Check-yourself score: {x}/{y}", where skipped checks are not counted.
   - A list "Remember these" with every reviewed question's `keyFact`, grouped by part label.
   - Buttons: "Practise my mistakes" (`mistakes`), "Take another test" (`exam-start`), "Back to results" (`results`).
7. **Focus.** On each phase or step change, move focus to the new `<h1>`/`<h2>` (`tabIndex={-1}`).

**Tests** (fixture bank; build an attempt with 3 wrong items, 1 unanswered and the rest correct, via `createExamSession`, `examReducer` and `finishExam`; save it with `storage.saveAttempt`):
- the intro shows "4 questions";
- the explain step shows "Your answer:", "Correct answer:", "Why your answer is wrong", the booklet `<mark>` and "Remember this";
- the unanswered step shows "You did not answer this question.";
- the check step shows a question whose id differs from the target and has the same topic (the fixture has siblings);
- answering correctly shows "Correct" and updates `storage.loadStats()` with `source 'check'`, and `attempt.review[targetId]` is set;
- "Skip this check" moves on without recording;
- the summary lists the key facts and the score;
- with a bank where the target's topic has no other question and its section has no other question, the retry text appears.

**Acceptance.** `npx tsc -b`; `npx vitest run src/pages/ReviewPage.test.tsx`; `npx oxlint src/pages/ReviewPage.tsx src/pages/review`.

### §6.U4 Study by part and Practise my mistakes (Wave 2)

**Goal.** Two untimed practice modes with immediate per-question feedback, sharing one `PracticeSession` component.

**Files owned.** `src/pages/practice/PracticeSession.tsx`, `src/pages/StudyPage.tsx`, `src/pages/MistakesPage.tsx`, `src/pages/practice/practice.css`, `src/pages/PracticePages.test.tsx`.

**Read.** `src/types.ts`; `docs/plan.md` §1.7, §2.1, §2.6, §2.7, §2.8, §2.10, §2.11, §2.12, §5; the source of `src/engine/review.ts`, `stats.ts`, `rng.ts`, `src/data/booklet.ts`, the L2 components and `src/test/fixtures.ts`.

**Consumes.** See §4. **Provides.** `StudyPage`, `MistakesPage` (§2.12), and the internal `PracticeSession`.

**Spec.**
1. **`PracticeSession`** props: `{ questions: readonly Question[]; source: 'study' | 'mistakes'; rng: Rng; clock: Clock; onRestart: () => void; onExit: () => void; exitLabel: string }`.
   - **Per question:**
     - progress "Question {i+1} of {n}", the `.part-label`, an `<h2 tabIndex={-1}>` with the prompt, and `ListenButton`;
     - `OptionList` with options shuffled once per question (memoise the orders for the whole list at mount);
     - a "Check answer" button, disabled until something is selected.
   - **On check:**
     - lock, reveal, show `AnswerFeedback` with `findExcerpt(q)`, and put the verdict in `role="status"`;
     - record `applyAnswerEvents(storage.loadStats(), [{ questionId, correct, at: clock(), source }])`, then `saveStats`.
   - **After checking:** "Next question", or "See summary" on the last question.
   - **Summary:**
     - `<h2>Practice complete</h2>` and "You got {c} of {n} right.";
     - the missed questions (prompt, correct answer and key fact);
     - buttons "Practise again" (`onRestart`) and `{exitLabel}` (`onExit`).
2. **StudyPage.**
   - **When `part === null`:**
     - `<h1>Study by part</h1>` and "Untimed practice with instant feedback. Choose a part of the booklet.";
     - 4 `.card`s. Each shows the part label, "{count} questions", "Your accuracy: {p}%" from summing `topicStats` for the part (or "Not started yet"), and a "Study Part {p}" button that navigates to `{ name: 'study', part: p }`.
   - **When `part` is set:**
     - `<h1>{PARTS[part].label}</h1>`;
     - a setup form: a "Topic" select ("All topics", plus each TOPICS entry of this part that has questions in the bank, with its count) and "Number of questions" (10, 20, or "All ({n})");
     - a "Start" button that runs `pickPracticeQuestions(candidates, count, rng, storage.loadStats())` and shows `PracticeSession` with `source 'study'`;
     - `onRestart` re-picks with the same settings; `onExit` returns to setup with `exitLabel` "Change settings";
     - a link "Choose another part" (study, null).
3. **MistakesPage.**
   - `<h1>Practise my mistakes</h1>`, with `mistakes = mistakeQuestions(storage.loadStats(), bank)`.
   - **If empty:** "You have no mistakes to practise. Questions you get wrong in tests, study or reviews appear here." with buttons "Take a practice test" and "Study by part".
   - **Otherwise:**
     - "You have {n} questions to practise. A question leaves this list after you answer it correctly twice in a row.";
     - grouped counts by part;
     - "Start (up to 10 questions)", which runs `shuffle(mistakes.slice(0, 10), rng)` and opens `PracticeSession` with `source 'mistakes'`;
     - `onRestart` and `onExit` recompute the mistakes from storage, with `exitLabel` "Back to my mistakes".

**Tests** (fixture bank):
- **StudyPage(null):** 4 cards; clicking "Study Part 2" navigates to `{ name: 'study', part: 2 }`.
- **StudyPage(1):**
  - topic options include the fixture topics;
  - Start with 10 renders "Question 1 of 8" (only 8 fixture questions in part 1);
  - choosing the correct answer and clicking "Check answer" shows "Correct" and records stats with `source 'study'`;
  - a wrong answer shows "Why your answer is wrong";
  - finishing shows "Practice complete".
- **MistakesPage:** the empty state; with seeded stats (one question wrong), it shows "You have 1 question to practise." (use the singular for 1 in all counts); practising it correctly twice removes it (re-render shows the empty state).

**Acceptance.** `npx tsc -b`; `npx vitest run src/pages/PracticePages.test.tsx`; `npx oxlint src/pages/StudyPage.tsx src/pages/MistakesPage.tsx src/pages/practice`.

### §6.U5 History page (Wave 2)

**Goal.** Past attempts, progress summary and weak-topic stats, with links into review and study.

**Files owned.** `src/pages/HistoryPage.tsx`, `src/pages/history.css`, `src/pages/HistoryPage.test.tsx`.

**Read.** `src/types.ts`; `docs/plan.md` §1.6, §1.7, §2.4, §2.6, §2.8, §2.11, §2.12, §5; the source of `src/engine/stats.ts`, `src/storage/storage.ts`, `src/components/Modal.tsx` and `src/test/fixtures.ts`.

**Consumes.** See §4. **Provides.** `HistoryPage` (§2.12).

**Spec.**
1. `<h1>Your history</h1>`. Use `attempts = storage.listAttempts()` and `stats = storage.loadStats()`.
2. **Empty state** (no attempts and no stats): "No tests yet. Your results and progress will appear here.", with a "Take a practice test" button.
3. **Summary** (`.card`, `<dl>`): tests taken, passed (n), best overall mark (n/20), average overall mark (floored %), and the last 5 results as text ("PASS 18/20, FAIL 14/20, ...", newest first).
4. **Weak topics** (`<h2>Topics to work on</h2>`), from `weakTopics(stats, bank)`.
   - A list of rows: topic label, part label, "{floor(accuracy*100)}% correct ({correct}/{answered})", and a "Study this part" button that navigates to `{ name: 'study', part }`.
   - If the list is empty: "Answer at least 3 questions on a topic to see your weak topics here."
   - A `<details><summary>All topics</summary>` holds a `.table` of every `topicStats` entry with answered > 0.
5. **Mistakes.** "{n} questions in My mistakes", with a button "Practise my mistakes" (shown when n > 0).
6. **Attempts table** (`.table`, caption "Past tests"). Columns:
   - Date (`new Date(endedAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })`);
   - Test (Standard/Assisted · Random/Official sample);
   - Result (PASS/FAIL, with text);
   - Values (n/5);
   - Overall (n/20 (p%));
   - Time taken (`formatHMS`);
   - Reviewed ("{checked}/{wrong}", where `checked = Object.keys(review).length`, or "-" when wrong = 0);
   - Actions: "View result" (`results`), and "Review" (`review`) when wrong > 0.

   On narrow screens, the table scrolls horizontally inside a wrapper with `tabIndex={0}` and `role="region"` `aria-label="Past tests"`.
7. **"Clear history"** (`.btn--secondary`, at the bottom) opens a Modal: title "Clear history?", body "This deletes all past test results and your learning progress. It cannot be undone." with [Clear history] and [Cancel]. Confirming calls `storage.clearHistory()` and re-renders.

**Tests:**
- the empty state;
- with 2 saved attempts (one pass, one fail; built with the engine and the fixture bank), the summary shows "2" tests taken and "1" passed, and the table has 2 rows, with the newest first;
- "Review" appears only for the attempt with wrong answers and navigates correctly;
- with seeded stats, a weak topic shows its percentage;
- Clear history, then confirm, empties the page.

**Acceptance.** `npx tsc -b`; `npx vitest run src/pages/HistoryPage.test.tsx`; `npx oxlint src/pages/HistoryPage.tsx`.

### §6.I1 Integration: app shell, router, home page, template cleanup (Wave 3)

**Goal.** Wire everything into the running app, replace the Vite template, and add a real-bank sanity test.

**Files owned.** `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/pages/HomePage.tsx`, `src/App.test.tsx`, `src/data/realBank.test.ts`, `index.html`, `public/favicon.svg`.
**Files to delete:** `src/App.css`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`, `public/icons.svg`.

**Read.** `docs/plan.md` (all of §1 and §2, plus §5); `src/types.ts`; the sources of `src/lib/routes.ts`, `src/lib/displaySettings.ts`, `src/components/Layout.tsx`, every `src/pages/*.tsx`, `src/storage/storage.ts` and `src/data/bank.ts`.

**Spec.**
1. **`index.css`** holds only `@import './styles/base.css';` plus any App-level rules (`#root` min-height). **`main.tsx`** renders `<StrictMode><App /></StrictMode>` and imports `./index.css`.
2. **`App.tsx`** (named export `App`; `main.tsx` imports `{ App }`):
   - A hook `useHashRoute(): Route`: state from `parseHash(location.hash)`, updated on `hashchange`.
     - Ignore hashes that are not routes and don't start with `#/` (e.g. `#main`): keep the previous route.
   - `navigate: Navigate = r => { location.hash = routeToHash(r) }`.
   - Settings: `useState(() => storage.loadSettings())`, then `useEffect` calls `applyDisplaySettings` and `storage.saveSettings`.
   - Render `<Layout route settings onSettingsChange focusMode={route.name === 'exam'}>`, plus a switch on `route.name` to the pages.
     - Use `key={hash}` on pages so their state resets when a param changes.
     - For `not-found`: `<h1>Page not found</h1>` and a Home link.
   - On route change (not on the first render): `window.scrollTo(0, 0)` and focus `#main`. Set `document.title` to `{page name} - Australian Citizenship Practice Test`.
3. **`HomePage`:**
   - `<h1>Australian citizenship practice test</h1>`.
   - An intro paragraph: "Practise for the Australian citizenship test with questions based on the testable section of Australian Citizenship: Our Common Bond. The practice test works like the real test: 20 questions in 45 minutes, and to pass you need all 5 Australian values questions right and at least 15 out of 20 overall."
   - If a valid in-progress session exists (`validateSession`): an `.alert--info` "You have a test in progress." with a "Resume test" button.
   - Cards:
     - "Practice test" ("Take a timed 20-question test, then review every question you got wrong.") with Start (`exam-start`);
     - "Study by part" with 4 part buttons;
     - "Practise my mistakes" (showing the count from `mistakeQuestions`);
     - "Your history".
   - A small note of the bank size: "{n} questions in the bank."
4. **`index.html`:** `<html lang="en-AU">`, `<title>Australian Citizenship Practice Test</title>`, and a meta description. **`public/favicon.svg`:** a simple, plain square icon (no Vite or React logos).
5. **`src/data/realBank.test.ts`** (runs against the real JSON bank):
   - `getBank()` has at least `BANK_RULES.minPerPart` per part and exactly 20 official questions;
   - every question gives a non-null `findExcerpt` whose section equals `q.section`. This cross-checks D1's parser against V1;
   - every TOPICS key has at least 2 questions;
   - `drawExam` succeeds for 200 seeds (`createRng(seed)`) with both sources;
   - `pickCheckQuestion` returns a `'same-topic'` kind for every question.
6. **`App.test.tsx`:**
   - with `location.hash = ''`, the home h1 renders;
   - setting `location.hash = '#/history'` and dispatching `hashchange` renders "Your history";
   - `#/nope` shows "Page not found";
   - the High contrast toggle sets `document.documentElement.dataset.contrast === 'high'` and persists to storage.

**Acceptance.**
- `npx tsc -b`, `npx vitest run`, `npx oxlint`, `npm run build` and `npm run validate:questions` (0 errors).
- `npm run dev` starts, and `/` shows the home page.
- `grep -r "icons.svg\|hero.png\|react.svg" src index.html` finds nothing.

---

## §7 Question-authoring rules (every Q package reads this)

### §7.1 Source discipline (hard rules)

1. **Only booklet facts.** Every fact in the prompt, the correct option, the explanations and the keyFact must be stated in the testable booklet text: the part file(s) and glossary terms assigned to your package.
   - Do not use general knowledge, even if it is true. For example: parliamentary term lengths, the number 151, current office-holders' names (other than King Charles III), dates or numbers the booklet doesn't give, Parliament House details, or sports.
   - Wrong options may be false statements, but they must be clearly wrong *according to the booklet*. Their explanations may only use booklet facts to say why.
2. **Never use non-testable content.** That excludes the front matter (Pledge wording, test format, "more than 200 countries", ceremony timing) and Parts 5–6. The glossary IS testable.
3. **`sourceQuote`** is copy-pasted exactly from ONE line of the booklet file.
   - That line can be a paragraph, a single list item (without the `- `), a numbered step (without `1. `), a call-out (without `> `) or one table cell. Never span two lines, and never add or remove words or use `...`.
   - It must be the sentence that proves the correct answer, not just a line on the same topic.
   - At least 20 characters, unless it is an entire short list item or table cell (e.g. `defence`).
   - Give `sourceContext` (the lead-in line from the same section, e.g. `The Australian Government is responsible for:`) whenever the quote is shorter than 20 characters, OR is a whole list item starting with a lowercase letter (e.g. `hospitals and health services`). Without its lead-in, such a fragment doesn't prove the answer.
4. **`section`** is the text of the nearest heading ABOVE that line in the file, at any level (`##`, `###` or `####`), copied exactly without the `#`s.
   - For lines before the first `##`, it is the part title (e.g. `Part 2: Australia's democratic beliefs, rights and liberties`).
   - For a glossary quote, it is the term heading (e.g. `secular`).
   - The Part 4 bushfire call-out (`> In Australia, we come together...`) is section `Our community`.
5. **`sourceFile`** is the file name only, e.g. `part3-government-and-the-law.md`.
   - Part 4 questions may also quote `part2-democratic-beliefs-rights-liberties.md` (its freedoms and equalities are values too).
   - Any part may quote `glossary-testable-section.md`, but only the glossary terms assigned to your package.
6. **ASCII only, in every string.**
   - Use straight quotes `'` and `"`, and a plain hyphen `-` for any dash. Use no `…`, curly quotes or non-breaking spaces.
   - The booklet files are already ASCII, so copy-paste is safe. The one exception is `Türkiye`, which keeps its `ü`. You may avoid the word.

### §7.2 Question style (modelled on the official practice questions)

Study `docs/research/booklet/official-practice-questions.md` first.

7. **Short stem**, ideally 15 words or fewer. It is either a direct question ending in `?`, or an incomplete sentence that each option completes (with no trailing colon). Examples: "On Anzac Day, we remember" and "In Australia, the parliament".
8. **Exactly 3 options and exactly one correct.**
   - The options are similar in length and grammatical form, each ends with a full stop, and each reads correctly after the stem.
   - Vary which option is longest: the correct one must NOT usually be the longest.
9. **Never use** "All of the above", "None of the above", "Both A and B", "Option A", any reference to option order (options are shuffled), negative stems ("Which is NOT..."), double negatives, trick wording or humour.
10. **Distractors** sound plausible to someone who hasn't read the booklet, but are clearly wrong to someone who has.
    - Prefer booklet-confusable alternatives: 76 vs 12 senators; Premier vs Chief Minister; 1788 vs 1901; Welcome vs Acknowledgement of Country; green and gold vs blue, white and red.
    - For dates and numbers, use other booklet dates and numbers where possible (1788, 1851, 1900, 1901, 1915, 1967, 26 January, 25 April).
11. **Never copy or lightly reword one of the 20 official practice questions.** They are already in the bank as their own set (`off.json`); the validator rejects an identical prompt (E_OFFICIAL_PROMPT_REUSE). You may test the same fact with a clearly different question.
12. **One fact per question.**
    - The same fact may be tested at most twice, from clearly different angles (e.g. "What colour is the top half of the Aboriginal flag?" and "On the Aboriginal flag, what does black represent?").
    - No two prompts in the bank may be the same.
13. **`difficulty`:**
    - 1 = recall of one stated fact;
    - 2 = understanding, or a close distractor;
    - 3 = applying a rule to a scenario.

    For Parts 1–3, aim for roughly 45% / 40% / 15%. For Part 4, see §7.4.

### §7.3 Explanations and key facts

14. **The correct option's `explanation`** (20–400 chars) says why it is right, tied to the booklet. Example: "Correct. The booklet says each state elects 12 senators, so every state has equal representation."
15. **Each wrong option's `explanation`** says specifically why THAT option is wrong and what is true instead, using booklet facts. Example: "76 is the total number of senators, not the number each state elects." Never write just "Incorrect." This text is shown to a learner who chose it.
16. **`keyFact`** is one standalone plain sentence, at most 200 chars, that the learner should remember. It must not say "this" or "the above", and must not just copy the prompt. Example: "Each state elects 12 senators; the ACT and the NT elect 2 each (76 in total)."

### §7.4 Part 4 (values) questions

17. All 5 values questions in a test must be right to pass, so the Part 4 bank needs variety and **zero ambiguity**.
    - At least 50% must be scenario or application questions (difficulty 3), like the official Q18–Q20. For example: "Mei's neighbour disagrees with her about politics. What should Mei do?"
    - The rest are principle questions, like "In Australia, freedom of speech" or "Why is it important to learn English?"
18. **The correct option is the behaviour the booklet endorses.** Distractors are clearly contrary to the booklet (violence, intimidation, discrimination, putting religious or cultural rules above Australian law, ignoring the law), phrased neutrally and not absurdly.
19. **Names.** Use ordinary, diverse first names. Never attach a negative behaviour to a named ethnicity, religion or nationality. Don't use stereotypes or real people.
20. **Sensitive topics** (sexual consent, child abuse, domestic violence, forced marriage, polygamy) stay factual and non-graphic, and follow the booklet's wording exactly. For ages:
    - consent is "16 or 17 depending on which state or territory";
    - the overseas rule is "a child under 16".
21. A Part 4 question must use a `p4-*` topic from your package, even when it quotes Part 2.

### §7.5 Booklet pitfalls: facts writers get wrong

- **House of Representatives size:** the booklet says only "over 150 members". "Over 150." may be an answer; 150 or 151 may not.
- **Not in the booklet:** term lengths and election dates, any office-holder's name except "His Majesty King Charles III", and the test format.
- **Constitution dates:** "passed as part of a British Act of Parliament in 1900"; federation and the Constitution taking effect, "1 January 1901". Don't mix them up.
- **Two different Aboriginal-arrival figures:** "between 65,000 and 40,000 years ago" (the archaeological record, Part 1 "Aboriginal and Torres Strait Islander peoples") and "approximately 65,000 years" (Part 1 "Australia Day"). Quote the one you use, and never combine them.
- **Population and peoples:** "approximately three per cent of the Australian population" (glossary only); "more than 100 distinct Aboriginal and Torres Strait Islander languages"; "In 1901, Australia's population was about four million."
- **NT is a territory.** The booklet's quirk "north of the state" must not appear in your own text. The NT **Administrator** is appointed by the Governor-General.
- **Head of State:** "the King of Australia, His Majesty King Charles III" (use the Part 3 wording, not the glossary's "King or Queen of the United Kingdom"). The Governor-General is appointed by the King "on advice from the Australian Prime Minister", "is not part of the government and must remain neutral", yet is listed under executive power. Avoid questions whose answer hinges on that tension.
- **Senate:** 76 senators in total, 12 per state, 2 each for the ACT and NT. Its other names are Upper House, House of Review and States' House. The House of Representatives is also the Lower House or People's House.
- **Government and Opposition:** government is formed in the House of Representatives; the Opposition is the party or coalition with the second-largest number of members there. The Cabinet is made up of the ministers with the most important portfolios.
- **Making and changing laws:** Royal Assent is the Governor-General signing a Bill. A referendum needs a double majority: a majority of voters in a majority of states AND a majority of voters nationally.
- **Voting** is compulsory in federal and state/territory elections, but may not be compulsory in local government elections in some states. A fine is possible for not voting without a good reason. The AEC is independent of the government. Voting is by secret ballot.
- **Responsibilities and privileges:** there are 4 responsibilities (obey the laws; vote; defend Australia should the need arise; serve on a jury if called) and 6 privileges. Voting is in both lists. Jury service and defence are responsibilities, not privileges. ADF service is voluntary. Dual citizens cannot seek election to parliament.
- **Flags and symbols:**
  - The national colours are green and gold (from the golden wattle), not the flag's colours.
  - The National Flag is blue, white and red. Its Commonwealth Star has 7 points: 6 states plus 1 for the territories.
  - Aboriginal flag: black is the Aboriginal peoples, red is the earth (not blood), and yellow is the sun.
  - Torres Strait Islander flag: green is the land, blue is the sea, black is the people, and white is peace. The dancer's headdress is a symbol for all Torres Strait Islanders.
- **Welcome and Acknowledgement:** only an Aboriginal or Torres Strait Islander custodian of the local region gives a Welcome to Country, but anyone can deliver an Acknowledgement of Country.
- **States:**
  - Western Australia is the largest; Queensland is second largest; Tasmania is the smallest; Victoria is the smallest mainland state.
  - NSW was the first colony, and Sydney is the largest city. The ACT lies between Sydney and Melbourne.
- **Days and dates:**
  - Australia Day is 26 January (First Fleet, 1788). Anzac Day is 25 April (Gallipoli, 1915).
  - The First Fleet was 11 convict ships. Captain Arthur Phillip was the first Governor of NSW.
  - The gold rush began in 1851, and the Chinese were "the first large group of migrants not from Europe".
- **Police:** the AFP does general police work in the ACT; the states and the NT have their own police. Even offering a bribe to a police officer is a crime. Not knowing the law is no excuse.
- **Which government does what:** road and traffic rules are state and territory matters. Defence, immigration, postal services and foreign affairs are federal. Rubbish collection and building permits are local. The ACT Government does local-government jobs.
- **Religion and law:** Australian law prevails over religious practice. Religious laws have no legal status. The government is secular. There is no official national religion.
- **Booklet typos:** keep "Houses of Representatives" and "are bound" verbatim inside a sourceQuote, but never reproduce these errors in your own prompt or option text.

### §7.6 JSON format and a complete valid example

Each package writes ONE file, `src/data/questions/<packageId>.json`:

```json
{
  "schemaVersion": 1,
  "packageId": "p3b",
  "questions": [
    {
      "id": "p3b-001",
      "part": 3,
      "isValues": false,
      "topic": "p3-parliament-houses",
      "section": "The Senate",
      "prompt": "How many senators does each state elect?",
      "options": [
        { "id": "a", "text": "12.", "explanation": "Correct. The booklet says each state elects 12 senators, so all states are equally represented in the Senate." },
        { "id": "b", "text": "2.", "explanation": "Two senators each are elected by the Australian Capital Territory and the Northern Territory, not by each state." },
        { "id": "c", "text": "76.", "explanation": "76 is the total number of senators in the Senate, not the number each state elects." }
      ],
      "correctOptionId": "a",
      "sourceFile": "part3-government-and-the-law.md",
      "sourceQuote": "Each state elects 12 senators, and the Australian Capital Territory and Northern Territory elect two senators each.",
      "keyFact": "Each state elects 12 senators; the ACT and the NT elect 2 each (76 senators in total).",
      "origin": "generated",
      "difficulty": 1
    }
  ]
}
```

A Part 4 scenario example (illustrative; the package owning `p4-mutual-respect` may adapt it):

```json
{
  "id": "p4b-001",
  "part": 4,
  "isValues": true,
  "topic": "p4-mutual-respect",
  "section": "Mutual respect and tolerance for others",
  "prompt": "Mei's neighbour has very different political views from hers. What should Mei do?",
  "options": [
    { "id": "a", "text": "Listen to his views and respect them, even if she disagrees.", "explanation": "Correct. Mutual respect means listening to others and respecting their views, even when they are different from your own." },
    { "id": "b", "text": "Tell him that people are not allowed to talk about politics in Australia.", "explanation": "People in Australia are free to say what they think about any topic. Mei should respect his views rather than try to silence him." },
    { "id": "c", "text": "Threaten him until he changes his views.", "explanation": "Intimidation is never acceptable. Australians believe in peaceful disagreement and the right to be free from intimidation." }
  ],
  "correctOptionId": "a",
  "sourceFile": "part4-australian-values.md",
  "sourceQuote": "This means listening to others and respecting their views and opinions, even when they are different from your own.",
  "keyFact": "Mutual respect means listening to others and respecting their views, even when they differ from your own.",
  "origin": "generated",
  "difficulty": 3
}
```

A short list-item quote, which needs `sourceContext`:

```json
"section": "What do the three levels of government do?",
"sourceQuote": "defence",
"sourceContext": "The Australian Government is responsible for:"
```

**Workflow.**
1. Read your assigned booklet lines in full.
2. Plan your questions per topic. Write a list of facts first, with the topic counts from your brief.
3. Write the questions in batches of about 8, appending to your JSON file.
4. After each batch, run `node scripts/validate-questions.mjs --file src/data/questions/<packageId>.json`. Fix every ERROR. E_TOPIC_COUNT errors for topics you haven't reached yet are expected until the last batch.
5. At the end there must be 0 errors. Read the warnings and fix W_OPTION_LENGTH, W_CORRECT_LONGEST and W_QUOTE_REUSE where you reasonably can.
6. Re-read every question against §7.1–§7.5. In particular, check that each correct answer is proven by its sourceQuote and that no wrong option could also be defended.

### §7.7 Common brief for every Q package

**Files owned:** exactly one JSON file. **Write nothing else.** No code, and no edits to the booklet or `src/types.ts`.

**Read, in this order:**
1. `docs/plan.md` §7 (all of it);
2. `docs/research/booklet/official-practice-questions.md`;
3. `docs/research/booklet/README.md` ("Key facts question writers are likely to get wrong");
4. your assigned booklet lines and glossary terms;
5. the `TOPICS` object in `src/types.ts`.

**Ids** run sequentially from `<pkg>-001` with no gaps; for example `p1a-001` to `p1a-026`.

**Acceptance:**
- `node scripts/validate-questions.mjs --file src/data/questions/<pkg>.json` exits 0;
- the question count is within ±2 of the target;
- every topic meets its per-topic count;
- report the final count per topic and any facts you deliberately skipped.

---

## §8 Question-authoring work packages (Wave 1b, all parallel, after V1)

Each brief = §7.7 plus the specifics below. Line ranges refer to the booklet files as they are now.

### §8.Q-P1A Part 1a: peoples, history, traditions, important days

- **File:** `src/data/questions/p1a.json`, packageId `p1a`, ids `p1a-001`... **Target: 26.**
- **Booklet:**
  - `part1-australia-and-its-people.md` lines 1–50 (intro, "Aboriginal and Torres Strait Islander peoples", "Early days of European settlement", "The nation of Australia");
  - lines 93–130 ("Traditions", "Welcome to Country and Acknowledgement of Country protocols", "Important days for Australians", "Australia Day", "Anzac Day").
- **Glossary terms:** "Aboriginal and Torres Strait Islander peoples", "First Fleet", "Indigenous", "set up".
- **Topics and counts:** `p1-first-peoples` 4, `p1-european-settlement` 5, `p1-nation-and-migration` 4, `p1-languages` 3, `p1-welcome-acknowledgement` 4, `p1-australia-day` 3, `p1-anzac-day` 3.
- **Watch:**
  - the two Aboriginal-arrival figures;
  - Welcome vs Acknowledgement;
  - 1788 / 1851 / 1901 / 1915;
  - "first 11 convict ships";
  - Arthur Phillip;
  - migration after World War II;
  - English as the national language (Part 1 wording; the Part 4 English topic belongs to p4b, so keep p1-languages to the facts in Part 1).
- **Do not use** the states, flags or symbols sections (they belong to p1b).

### §8.Q-P1B Part 1b: states and territories, flags, symbols, anthem

- **File:** `src/data/questions/p1b.json`, packageId `p1b`. **Target: 28.**
- **Booklet:** `part1-australia-and-its-people.md` lines 51–92 ("Australia's states and territories", the capitals tables, "The states", "The territories") and lines 131–216 (flags, symbols, anthem).
- **Glossary terms:** "floral emblem", "icon", "national anthem".
- **Topics and counts:** `p1-states-capitals` 3, `p1-states-features` 5, `p1-territories` 3, `p1-national-flag` 3, `p1-aboriginal-flag` 3, `p1-torres-strait-flag` 3, `p1-coat-of-arms` 3, `p1-national-symbols` 3, `p1-national-anthem` 2.
- **Watch:**
  - largest, second-largest and smallest states;
  - the state icons;
  - the NT "state" quirk (don't repeat it);
  - the 7-point star meaning;
  - flag colour meanings;
  - national colours vs flag colours;
  - the opal;
  - the anthem: only questions about what the booklet says (its name, and when it is sung, from the line "It is sung on occasions of national importance...").
- **Capitals:** prefer quotes from "The states" sentences ("Victoria's capital city is Melbourne.") over table cells.

### §8.Q-P2A Part 2a: democratic beliefs, freedoms, equalities

- **File:** `src/data/questions/p2a.json`, packageId `p2a`. **Target: 22.**
- **Booklet:** `part2-democratic-beliefs-rights-liberties.md` lines 1–68 (intro, "Our democratic beliefs" and its 4 subsections, "Our freedoms" and its 3 subsections, "Our equalities", "Gender equality", "Equality of opportunity and a 'fair go'").
- **Glossary terms:** "civil unrest", "democracy", "liberties (liberty)", "secular".
- **Topics and counts:** `p2-parliamentary-democracy` 3, `p2-rule-of-law` 3, `p2-living-peacefully` 3, `p2-freedom-of-speech` 4, `p2-freedom-of-association` 3, `p2-freedom-of-religion` 3, `p2-equality` 3.
- **Style:** Part 2 questions are knowledge questions ("What does the Rule of Law mean?"), not values scenarios. Scenario questions belong to Part 4.
- **Watch:** "Australian law prevails" over religious practice; the government is secular, with no official national religion; protests must be peaceful.

### §8.Q-P2B Part 2b: responsibilities, privileges, participation

- **File:** `src/data/questions/p2b.json`, packageId `p2b`. **Target: 22.**
- **Booklet:** `part2-democratic-beliefs-rights-liberties.md` lines 69–161 ("Responsibilities and privileges of Australian citizenship" through "Participating in Australian society").
- **Glossary terms:** "Australian Public Service", "Services Australia", "The Australian Taxation Office (ATO)", "social security".
- **Topics and counts:** `p2-responsibilities` 4, `p2-voting-duty` 4, `p2-defence-and-jury` 4, `p2-privileges-work-election` 4, `p2-privileges-travel-descent` 3, `p2-participation-and-tax` 3.
- **Watch:**
  - the 4 responsibilities vs the 6 privileges, and voting in both lists;
  - jury: on the electoral roll, aged 18 or over;
  - dual citizens cannot seek election;
  - passport: free to return without a visa;
  - consular help;
  - "When in another country, you must obey the laws of that country.";
  - tax is collected by the ATO.
- **List items** like `obey the laws of Australia` (short whole-item quotes) need `sourceContext` `As an Australian citizen you must:` or `As an Australian citizen you can:`. Prefer the longer paragraph quotes under the `####` subsections where they exist.

### §8.Q-P3A Part 3a: having a say, the Constitution, powers, Head of State, leaders

- **File:** `src/data/questions/p3a.json`, packageId `p3a`. **Target: 30.**
- **Booklet:** `part3-government-and-the-law.md` lines 1–146 ("How do I have my say?" through "Who are some of Australia's leaders?" and its 11 role headings).
- **Glossary terms:** "commission", "Constitution", "constitutional monarchy", "election", "electoral roll", "executive power", "federation", "judicial power", "legislative power", "referendum", "representative", "secret ballot".
- **Topics and counts:** `p3-voting-and-elections` 5, `p3-representatives` 2, `p3-federation` 3, `p3-constitution` 5, `p3-separation-of-powers` 5, `p3-head-of-state` 3, `p3-governor-general` 4, `p3-leaders` 3.
- **Watch:**
  - 1900 vs 1901;
  - the 1967 referendum ("more than 90 per cent");
  - the double majority;
  - the High Court's role;
  - the three powers (who holds each);
  - Head of State wording;
  - the Governor-General's role list (Commander-in-Chief, starting the election process, reserve powers);
  - leader titles: Premier for a state, Chief Minister for a territory, Mayor or Shire President for local government;
  - the AEC is independent; enrolment at 18 or over.
- **Leader roles:** each `### <role>` heading has a one-line description, so the section for such a quote is the role heading (e.g. `Premier`).

### §8.Q-P3B Part 3b: how Australia is governed, levels, parties, law-making, enforcement

- **File:** `src/data/questions/p3b.json`, packageId `p3b`. **Target: 32.** The §7.6 example may be used verbatim as `p3b-001`.
- **Booklet:** `part3-government-and-the-law.md` lines 147–317 ("How is Australia governed?" through "Traffic offences").
- **Glossary terms:** "coalition", "court", "criminal trial", "drug trafficking", "electorate", "enforce the law", "magistrate", "political party", "shire".
- **Topics and counts:** `p3-parliament-houses` 6, `p3-state-local-government` 4, `p3-levels-responsibilities` 5, `p3-parties-and-government` 4, `p3-law-making` 3, `p3-courts-and-juries` 4, `p3-police` 3, `p3-crime-and-traffic` 3.
- **Watch:**
  - "over 150" members;
  - 76/12/2 senators;
  - the NT Administrator;
  - "States have rights recognised by the Constitution while territories do not.";
  - which level does what (list items need `sourceContext`);
  - Opposition = second largest;
  - Cabinet;
  - Bill steps and Royal Assent;
  - courts and judges are independent; innocent until proven guilty;
  - the AFP and ACT policing; bribery;
  - domestic violence is illegal (Part 3 wording only; the glossary term belongs to p4a);
  - traffic laws are state/territory matters; seatbelts.

### §8.Q-P4A Part 4a: values: Rule of Law, democracy, freedoms, equality under the law

- **File:** `src/data/questions/p4a.json`, packageId `p4a`. **Target: 30.** At least 15 must be scenario questions with difficulty 3.
- **Booklet:**
  - `part4-australian-values.md` lines 1–68 (intro, "Our values", "Commitment to the Rule of Law", "Parliamentary democracy", "Freedom of speech", "Freedom of association", "Freedom of religion", "Equality of all people under the law");
  - you may also quote `part2-democratic-beliefs-rights-liberties.md` lines 11–56 (beliefs and freedoms).
- **Glossary terms:** "domestic and family violence", "equality", "forced marriage", "parliamentary democracy", "Rule of Law", "values".
- **Topics and counts:** `p4-values-overview` 2, `p4-rule-of-law` 4, `p4-parliamentary-democracy` 3, `p4-freedom-of-speech` 5, `p4-freedom-of-association` 3, `p4-freedom-of-religion` 5, `p4-equality-under-law` 4, `p4-gender-equality-family` 4.
- **Watch:**
  - follow the law "even if no one is watching";
  - peaceful protest is part of democracy;
  - promoting violence and making false allegations are illegal;
  - no one can be forced to join or leave a group;
  - religious laws have no legal status;
  - polygamy and forced marriage are illegal;
  - same-sex marriage is lawful;
  - either spouse may seek a divorce;
  - a woman may get a job ahead of a man if she has better qualifications and skills;
  - violence against a spouse or partner is a criminal offence.
- **Scenarios** must have one clearly booklet-endorsed answer (§7.4).

### §8.Q-P4B Part 4b: values: fair go, respect, community, safety, loyalty

- **File:** `src/data/questions/p4b.json`, packageId `p4b`. **Target: 30.** At least 15 must be scenario questions with difficulty 3. The §7.6 Part 4 example may be used as `p4b-001`.
- **Booklet:** `part4-australian-values.md` lines 69–137 ("Equality of opportunity and a 'fair go'", "Mutual respect and tolerance for others", "Our community" and its 5 subsections, the bushfire call-out, "In conclusion").
- **Glossary terms:** "Australian Human Rights Commission", "cyber abuse", "fair go", "from this time forward", "integration", "mateship", "racism", "respect", "self-sufficient", "volunteer".
- **Topics and counts:** `p4-fair-go` 4, `p4-mutual-respect` 6, `p4-racism` 3, `p4-contribution` 2, `p4-mateship-volunteering` 4, `p4-english` 3, `p4-community-safety` 4, `p4-loyalty` 4.
- **Watch:**
  - jobs are based on skills and experience, not gender, wealth or ethnicity;
  - peaceful disagreement;
  - the age of consent is 16 or 17 (wording exact; non-graphic);
  - obey a lawful request from the police;
  - racism includes online material and abuse at sporting events;
  - report a suspected serious crime to the authorities, and child abuse to the police;
  - cyber abuse examples;
  - dual citizenship, and the under-16 rule overseas;
  - sharing government secrets undermines Australia's interests;
  - English: education, a job, integration; "reasonable efforts to learn" for applicants.
- **The bushfire call-out:** cite section `Our community`.

### §8.Q-OFF The 20 official practice questions

- **File:** `src/data/questions/off.json`, packageId `off`. **Exactly 20 questions**, ids `off-01`..`off-20`, in the order of `official-practice-questions.md`.
- **Verbatim:**
  - `prompt` = the "Question:" text exactly, including no trailing punctuation where there is none (e.g. `On Anzac Day, we remember`);
  - options a, b and c = the three bullets in listed order, exactly (with their full stops);
  - `correctOptionId` = the id of the bullet equal to "Correct answer:".
- `part` = the `## Part N` heading the question is under (Q16 is part 4 even though its basis is in Part 2), `isValues` = part === 4, `origin` = `official-practice`.
- `sourceFile`, `section` and `sourceQuote` come from each "Booklet basis" line (already verified verbatim). Use the file and section named there.
- **Topics:**
  - Q1 `p1-anzac-day`, Q2 `p1-aboriginal-flag`, Q3 `p1-states-capitals`, Q4 `p1-nation-and-migration`, Q5 `p1-welcome-acknowledgement`;
  - Q6 `p2-equality`, Q7 `p2-freedom-of-speech`, Q8 `p2-freedom-of-religion`, Q9 `p2-voting-duty`, Q10 `p2-privileges-travel-descent`;
  - Q11 `p3-voting-and-elections`, Q12 `p3-constitution`, Q13 `p3-constitution`, Q14 `p3-separation-of-powers`, Q15 `p3-head-of-state`;
  - Q16 `p4-freedom-of-speech`, Q17 `p4-english`, Q18 `p4-mutual-respect`, Q19 `p4-mutual-respect`, Q20 `p4-mateship-volunteering`.
- **Author** every option explanation, the keyFact and the difficulty (Q1–15 difficulty 1 or 2; Q16–20 difficulty 2 or 3), following §7.3.
  - Explanations for wrong options must use booklet facts. For Q10, for example: "Permanent residents cannot get an Australian passport; the booklet lists applying for a passport as a privilege of citizenship."
  - Q10's distractor "Permanent residents can get an Australian passport." is not directly contradicted by a single booklet sentence. Explain it from the privilege wording, without adding outside facts.
- **The verbatim check** (E_OFFICIAL_MISMATCH) runs in per-file mode.

---

## §9 Verification plan

### §9.1 After each wave (orchestrator)

1. Run `npx tsc -b && npx vitest run && npx oxlint`, and confirm that each package wrote only the files it owns (`git status --porcelain` against §3).
2. **After W1b:** `npm run validate:questions` (full-bank mode) must report 0 errors. Read every warning. W_NEAR_DUPLICATE pairs go back to the owning packages (the id prefix tells you which).
3. **After W3:**
   - `npm run build`, `npm test`, `npm run lint` and `npm run validate:questions`.
   - `src/data/realBank.test.ts` proves that the runtime parser agrees with the validator for every question.

### §9.2 Manual smoke test (`npm run dev`, or the `/run` skill)

- **Home:** the bank size is shown; the high-contrast toggle and A+/A− work and persist across a reload.
- **Exam:**
  - the sidebar statuses and part label;
  - Review later;
  - Previous hidden on Q1 and Next hidden on Q20;
  - Submit disabled until 20 answered, then the confirm text;
  - Listen reads the question (Chrome/Safari).
- **Timer:** in DevTools, set `startedAt` in `aussie-ct:v1:session` to `Date.now() - 36*60e3` and reload. Expect the 10-minute warning. Set it to `- 46*60e3` and reload: expect the timeout modal, then auto-submit after 30 s.
- **Results:** compare with the official layout (PASS/FAIL, values n/5 (p%), overall n/20 (p%), the part table and the rule text).
- **Review & learn:** the explanation, the excerpt with highlight, the key fact, check-yourself on a different question, and the summary.
- **Study by part, My mistakes and History:** weak topics, and clearing history.
- **Refresh mid-exam:** the exam resumes with the clock still running. Assisted mode shows 01:30:00.
- **Keyboard only:** run one full exam. Check the 768px layout and the 26px font step for overflow.
- **Lighthouse accessibility audit** on home, exam and results (target 100, or explain any shortfall).

### §9.3 Opus fact-check of the bank (R1–R4, after the bank validates)

Run 4 Opus agents in parallel, one per part. Each also checks the official questions of its part.

> **Brief (R{n}, Part {n}):** You are fact-checking the practice-question bank for Part {n} of an Australian citizenship test site against the official booklet text.
>
> Read:
> - `docs/research/booklet/README.md`;
> - the Part {n} booklet file and `glossary-testable-section.md` (plus `part2-democratic-beliefs-rights-liberties.md` for Part 4);
> - `docs/plan.md` §7;
> - every question with `"part": {n}` in `src/data/questions/*.json` (`p{n}a.json`, `p{n}b.json` and the part-{n} entries of `off.json`).
>
> For EACH question, check:
> 1. The correct option is true and is proven by the `sourceQuote`, not merely on the same topic.
> 2. Each wrong option is clearly false according to the booklet, and no wrong option is defensible as also correct.
> 3. Every explanation and the keyFact contain only facts stated in the booklet, accurately.
> 4. No §7.5 pitfall is violated (e.g. "150 members", term lengths, the 1900/1901 mix-up, mixed Aboriginal-arrival figures, flag meanings).
> 5. The style follows §7.2–§7.4: a short stem, 3 parallel options, no giveaway (the correct option conspicuously longest or most qualified), no negative stems.
> 6. Part 4: the scenario has one unambiguous booklet-endorsed answer, and contains no stereotyping.
> 7. Official questions: the prompt and options are verbatim, and the explanations are accurate.
>
> Do not edit any file. Return a JSON array, one entry per problem: `{ "id", "severity": "blocker" | "fix" | "nit", "issue", "suggestedFix" }`.
> - "blocker" = a wrong answer, a second defensible answer, or an outside fact.
> - "fix" = an inaccurate explanation or keyFact, a misleading distractor, or a style rule broken.
>
> Finish with counts per severity, and the 3 weakest topics by question quality.

**Fix loop.**
- Group the findings by id prefix and send each group back to the owning Q package with: "Fix ONLY these ids as suggested (or better), keep the ids, re-run the validator."
- Blockers that can't be fixed get the question deleted. In that case, renumbering is NOT required, and the validator allows gaps; only uniqueness and format matter.
- Re-run `npm run validate:questions` and `npx vitest run src/data/realBank.test.ts`. A second, smaller Opus pass covers the changed ids only.

---

## §10 Decisions taken in this plan, and open questions

**Taken here (change them before dispatch if you disagree):**

1. **Exam part vs quote location are decoupled.**
   - `part` is the exam category, and `sourceFile`/`section` say where the quote really is.
   - Generated questions may quote their own part's file or the glossary. Part 4 may also quote Part 2. Official questions may quote any file.
   - This is looser than "part must match the file" in the original brief. It is needed because official Q16 is labelled Part 4 but grounded in Part 2, and because Part 4 needs variety.
2. **Closed topic taxonomy (61 topics, in `types.ts`).**
   - "Check yourself" siblings are matched within a topic, which means within a part. The fallback is the same file plus section, then a retry of the same question with reshuffled options.
3. **Official practice questions** are in the normal random draw. They are also available as a separate "The 20 official practice questions" test (`source: 'official-sample'`).
4. **In-progress exams persist and resume after a refresh, and the wall clock keeps running** while the tab is closed, as in the official app.
5. **Target counts.**

   | Part | Packages | Generated | + official | Total |
   |---|---|---|---|---|
   | Part 1 | p1a 26 + p1b 28 | 54 | 5 | 59 |
   | Part 2 | p2a 22 + p2b 22 | 44 | 5 | 49 |
   | Part 3 | p3a 30 + p3b 32 | 62 | 5 | 67 |
   | Part 4 | p4a 30 + p4b 30 | 60 | 5 | 65 |
   | **Total** | | **220** | **20** | **240** |

   The validator minimum is 40 per part, which leaves room for questions the fact-check deletes. Every package is 32 questions or fewer.
6. **Draw.** Prefer distinct topics within a part, and avoid the questions of the last 2 attempts where possible.
7. **"My mistakes."** A question stays in the list until it has been answered correctly twice in a row, from any mode.
8. **History** keeps the last 100 attempts. "Clear history" also clears the learning stats.

**For you to decide:**
- Whether exam draws should also prefer questions the user has never seen (stats-weighted). Currently they only avoid the last 2 attempts.
- Hosting target. Hash routing works anywhere. If it is GitHub Pages under a sub-path, set `base` in `vite.config.ts` (orchestrator-owned).

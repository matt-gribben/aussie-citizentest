/**
 * FROZEN CONTRACT: shared types and constants for the whole app.
 *
 * Owned by the orchestrator. Work packages must NOT edit this file. If a
 * package needs a change, it reports the change instead of making it.
 *
 * Rules imposed by tsconfig (verbatimModuleSyntax, erasableSyntaxOnly):
 *   - no enums and no namespaces: use string/number unions and `as const` objects;
 *   - import types with `import type { ... } from '../types'`.
 *
 * This file is also imported at runtime by scripts/validate-questions.mjs
 * (Node 24 strips the types), so it must stay dependency-free and erasable.
 */

// ---------------------------------------------------------------------------
// Booklet parts and source files
// ---------------------------------------------------------------------------

export type PartNumber = 1 | 2 | 3 | 4

export const PART_NUMBERS = [1, 2, 3, 4] as const satisfies readonly PartNumber[]

/** File names (no directory) of the booklet markdown in docs/research/booklet/. */
export type SourceFile =
  | 'part1-australia-and-its-people.md'
  | 'part2-democratic-beliefs-rights-liberties.md'
  | 'part3-government-and-the-law.md'
  | 'part4-australian-values.md'
  | 'glossary-testable-section.md'

export const GLOSSARY_FILE = 'glossary-testable-section.md' satisfies SourceFile

/** Repo-relative directory that holds the booklet markdown files. */
export const BOOKLET_DIR = 'docs/research/booklet'

export interface PartInfo {
  /** Label as shown by the official practice app, e.g. "Part 4 - Australian values". */
  readonly label: string
  /** Title as written in the booklet markdown `# ` heading, e.g. "Part 4: Australian values". */
  readonly title: string
  readonly file: SourceFile
}

export const PARTS = {
  1: {
    label: 'Part 1 - Australia and its people',
    title: 'Part 1: Australia and its people',
    file: 'part1-australia-and-its-people.md',
  },
  2: {
    label: "Part 2 - Australia's democratic beliefs, rights and liberties",
    title: "Part 2: Australia's democratic beliefs, rights and liberties",
    file: 'part2-democratic-beliefs-rights-liberties.md',
  },
  3: {
    label: 'Part 3 - Government and the law in Australia',
    title: 'Part 3: Government and the law in Australia',
    file: 'part3-government-and-the-law.md',
  },
  4: {
    label: 'Part 4 - Australian values',
    title: 'Part 4: Australian values',
    file: 'part4-australian-values.md',
  },
} as const satisfies Record<PartNumber, PartInfo>

/** Title of the glossary file (its `# ` heading). */
export const GLOSSARY_TITLE = 'Glossary of testable section'

/**
 * Which booklet files a GENERATED question of a given exam part may quote.
 * Official-practice questions may quote any SourceFile.
 * Part 4 may quote Part 2 because Part 2's freedoms and equalities are
 * restated as values (the official practice Q16 is labelled Part 4 but its
 * basis is in Part 2).
 */
export const ALLOWED_SOURCE_FILES = {
  1: ['part1-australia-and-its-people.md', 'glossary-testable-section.md'],
  2: ['part2-democratic-beliefs-rights-liberties.md', 'glossary-testable-section.md'],
  3: ['part3-government-and-the-law.md', 'glossary-testable-section.md'],
  4: [
    'part4-australian-values.md',
    'part2-democratic-beliefs-rights-liberties.md',
    'glossary-testable-section.md',
  ],
} as const satisfies Record<PartNumber, readonly SourceFile[]>

// ---------------------------------------------------------------------------
// Question-authoring packages and topics (closed taxonomy)
// ---------------------------------------------------------------------------

/** One JSON file per package: src/data/questions/<id>.json */
export type QuestionPackageId =
  | 'p1a'
  | 'p1b'
  | 'p2a'
  | 'p2b'
  | 'p3a'
  | 'p3b'
  | 'p4a'
  | 'p4b'
  | 'off'

export const QUESTION_PACKAGE_IDS = [
  'p1a',
  'p1b',
  'p2a',
  'p2b',
  'p3a',
  'p3b',
  'p4a',
  'p4b',
  'off',
] as const satisfies readonly QuestionPackageId[]

export interface TopicInfo {
  readonly part: PartNumber
  readonly label: string
  /** The generated-question package that must cover this topic (>= 2 questions). */
  readonly pkg: Exclude<QuestionPackageId, 'off'>
}

/**
 * Closed topic list. Every question's `topic` must be a key of this object
 * and its `part` must equal TOPICS[topic].part. The "check yourself" step
 * picks a sibling question with the same topic.
 */
export const TOPICS = {
  // Part 1, package p1a
  'p1-first-peoples': { part: 1, pkg: 'p1a', label: 'Aboriginal and Torres Strait Islander peoples' },
  'p1-european-settlement': { part: 1, pkg: 'p1a', label: 'Early European settlement' },
  'p1-nation-and-migration': { part: 1, pkg: 'p1a', label: 'Federation and migration' },
  'p1-languages': { part: 1, pkg: 'p1a', label: 'English and other languages' },
  'p1-welcome-acknowledgement': { part: 1, pkg: 'p1a', label: 'Welcome to and Acknowledgement of Country' },
  'p1-australia-day': { part: 1, pkg: 'p1a', label: 'Australia Day' },
  'p1-anzac-day': { part: 1, pkg: 'p1a', label: 'Anzac Day' },
  // Part 1, package p1b
  'p1-states-capitals': { part: 1, pkg: 'p1b', label: 'States, territories and capital cities' },
  'p1-states-features': { part: 1, pkg: 'p1b', label: 'Features of the states' },
  'p1-territories': { part: 1, pkg: 'p1b', label: 'The territories' },
  'p1-national-flag': { part: 1, pkg: 'p1b', label: 'The Australian National Flag' },
  'p1-aboriginal-flag': { part: 1, pkg: 'p1b', label: 'The Australian Aboriginal Flag' },
  'p1-torres-strait-flag': { part: 1, pkg: 'p1b', label: 'The Torres Strait Islander Flag' },
  'p1-coat-of-arms': { part: 1, pkg: 'p1b', label: 'Commonwealth Coat of Arms' },
  'p1-national-symbols': { part: 1, pkg: 'p1b', label: 'National flower, colours and gemstone' },
  'p1-national-anthem': { part: 1, pkg: 'p1b', label: 'The national anthem' },
  // Part 2, package p2a
  'p2-parliamentary-democracy': { part: 2, pkg: 'p2a', label: 'Parliamentary democracy' },
  'p2-rule-of-law': { part: 2, pkg: 'p2a', label: 'The Rule of Law' },
  'p2-living-peacefully': { part: 2, pkg: 'p2a', label: 'Living peacefully and respect for all' },
  'p2-freedom-of-speech': { part: 2, pkg: 'p2a', label: 'Freedom of speech and expression' },
  'p2-freedom-of-association': { part: 2, pkg: 'p2a', label: 'Freedom of association' },
  'p2-freedom-of-religion': { part: 2, pkg: 'p2a', label: 'Freedom of religion and a secular government' },
  'p2-equality': { part: 2, pkg: 'p2a', label: "Equality and a 'fair go'" },
  // Part 2, package p2b
  'p2-responsibilities': { part: 2, pkg: 'p2b', label: 'Responsibilities of citizens' },
  'p2-voting-duty': { part: 2, pkg: 'p2b', label: 'Voting as a responsibility' },
  'p2-defence-and-jury': { part: 2, pkg: 'p2b', label: 'Defending Australia and jury service' },
  'p2-privileges-work-election': { part: 2, pkg: 'p2b', label: 'Privileges: public jobs and seeking election' },
  'p2-privileges-travel-descent': { part: 2, pkg: 'p2b', label: 'Privileges: passport, consular help and citizenship by descent' },
  'p2-participation-and-tax': { part: 2, pkg: 'p2b', label: 'Participating in society and paying tax' },
  // Part 3, package p3a
  'p3-voting-and-elections': { part: 3, pkg: 'p3a', label: 'Voting and elections' },
  'p3-representatives': { part: 3, pkg: 'p3a', label: 'Raising matters with representatives' },
  'p3-federation': { part: 3, pkg: 'p3a', label: 'Federation' },
  'p3-constitution': { part: 3, pkg: 'p3a', label: 'The Constitution and referendums' },
  'p3-separation-of-powers': { part: 3, pkg: 'p3a', label: 'Legislative, executive and judicial power' },
  'p3-head-of-state': { part: 3, pkg: 'p3a', label: 'Head of State and constitutional monarchy' },
  'p3-governor-general': { part: 3, pkg: 'p3a', label: 'The role of the Governor-General' },
  'p3-leaders': { part: 3, pkg: 'p3a', label: "Australia's leaders" },
  // Part 3, package p3b
  'p3-parliament-houses': { part: 3, pkg: 'p3b', label: 'The Australian Parliament and its two Houses' },
  'p3-state-local-government': { part: 3, pkg: 'p3b', label: 'State, territory and local government' },
  'p3-levels-responsibilities': { part: 3, pkg: 'p3b', label: 'What each level of government does' },
  'p3-parties-and-government': { part: 3, pkg: 'p3b', label: 'Political parties and forming government' },
  'p3-law-making': { part: 3, pkg: 'p3b', label: 'How laws are made' },
  'p3-courts-and-juries': { part: 3, pkg: 'p3b', label: 'Courts, judges and juries' },
  'p3-police': { part: 3, pkg: 'p3b', label: 'The police' },
  'p3-crime-and-traffic': { part: 3, pkg: 'p3b', label: 'Criminal and traffic offences' },
  // Part 4, package p4a
  'p4-values-overview': { part: 4, pkg: 'p4a', label: 'What Australian values are' },
  'p4-rule-of-law': { part: 4, pkg: 'p4a', label: 'Commitment to the Rule of Law' },
  'p4-parliamentary-democracy': { part: 4, pkg: 'p4a', label: 'Parliamentary democracy (values)' },
  'p4-freedom-of-speech': { part: 4, pkg: 'p4a', label: 'Freedom of speech and peaceful protest' },
  'p4-freedom-of-association': { part: 4, pkg: 'p4a', label: 'Freedom of association (values)' },
  'p4-freedom-of-religion': { part: 4, pkg: 'p4a', label: 'Freedom of religion and the law' },
  'p4-equality-under-law': { part: 4, pkg: 'p4a', label: 'Equality of all people under the law' },
  'p4-gender-equality-family': { part: 4, pkg: 'p4a', label: 'Equality of men and women, marriage and family' },
  // Part 4, package p4b
  'p4-fair-go': { part: 4, pkg: 'p4b', label: "Equality of opportunity and a 'fair go'" },
  'p4-mutual-respect': { part: 4, pkg: 'p4b', label: 'Mutual respect, tolerance and non-violence' },
  'p4-racism': { part: 4, pkg: 'p4b', label: 'Racism has no place in Australia' },
  'p4-contribution': { part: 4, pkg: 'p4b', label: 'Making a contribution' },
  'p4-mateship-volunteering': { part: 4, pkg: 'p4b', label: 'Mateship, compassion and volunteering' },
  'p4-english': { part: 4, pkg: 'p4b', label: 'English as the national language' },
  'p4-community-safety': { part: 4, pkg: 'p4b', label: 'Helping to keep society safe' },
  'p4-loyalty': { part: 4, pkg: 'p4b', label: 'Loyalty to Australia' },
} as const satisfies Record<string, TopicInfo>

export type TopicId = keyof typeof TOPICS

// ---------------------------------------------------------------------------
// Questions (the bank: src/data/questions/*.json)
// ---------------------------------------------------------------------------

/** Stable option ids. Display order is shuffled separately; never derive ids from position. */
export type OptionId = 'a' | 'b' | 'c'

export const OPTION_IDS = ['a', 'b', 'c'] as const satisfies readonly OptionId[]

export type QuestionOrigin = 'generated' | 'official-practice'

/** 1 = recall of a single stated fact, 2 = needs understanding or a close distractor, 3 = applies a rule to a scenario. */
export type Difficulty = 1 | 2 | 3

export interface QuestionOption {
  readonly id: OptionId
  /** Short answer text, ends with a full stop, ASCII only. */
  readonly text: string
  /**
   * For the correct option: why it is right.
   * For a wrong option: why THIS option is wrong (shown when the user picked it).
   */
  readonly explanation: string
}

export interface Question {
  /** "p1a-001" ... "p4b-999" for generated, "off-01" ... "off-20" for official practice. */
  readonly id: string
  /** Exam category (which part of the exam the question is drawn for). */
  readonly part: PartNumber
  /** Must equal (part === 4). */
  readonly isValues: boolean
  /** Key of TOPICS; TOPICS[topic].part === part. */
  readonly topic: TopicId
  /**
   * Text of the booklet heading the quote sits under, in sourceFile: the
   * nearest preceding markdown heading of any level, without the #s.
   * Exception: the Part 4 "> " call-out line belongs to "Our community".
   */
  readonly section: string
  readonly prompt: string
  /** Exactly 3, ids exactly a, b, c (any order in the JSON). */
  readonly options: readonly [QuestionOption, QuestionOption, QuestionOption]
  readonly correctOptionId: OptionId
  readonly sourceFile: SourceFile
  /** Verbatim substring of ONE content unit (line, list item, table cell) of sourceFile, under `section`. */
  readonly sourceQuote: string
  /**
   * Optional lead-in from the same file and section (e.g. "The Australian
   * Government is responsible for:"). Required when sourceQuote is shorter
   * than BANK_RULES.minQuoteLength (whole-list-item quotes such as "defence"),
   * or when it is a whole list item starting with a lowercase letter.
   */
  readonly sourceContext?: string
  /** One-sentence "remember this" fact, stated plainly. */
  readonly keyFact: string
  readonly origin: QuestionOrigin
  readonly difficulty: Difficulty
}

/** Shape of every src/data/questions/<packageId>.json file. */
export interface QuestionFile {
  readonly schemaVersion: 1
  readonly packageId: QuestionPackageId
  readonly questions: readonly Question[]
}

export interface QuestionBank {
  readonly questions: readonly Question[]
  readonly byId: ReadonlyMap<string, Question>
  readonly byPart: Readonly<Record<PartNumber, readonly Question[]>>
  readonly byTopic: ReadonlyMap<TopicId, readonly Question[]>
  /** Short hash of sorted "id:correctOptionId" pairs; stored on attempts. */
  readonly version: string
}

/** Rules the validator enforces (and authors must follow). */
export const BANK_RULES = {
  minPerPart: 40,
  minPerTopic: 2,
  targetPerTopic: 3,
  minQuoteLength: 20,
  maxQuestionsPerQuote: 3,
  minPromptLength: 8,
  maxPromptLength: 200,
  maxOptionLength: 120,
  minExplanationLength: 20,
  maxExplanationLength: 400,
  minKeyFactLength: 10,
  maxKeyFactLength: 200,
  officialCount: 20,
} as const

// ---------------------------------------------------------------------------
// Booklet excerpt (for the tutor and study feedback)
// ---------------------------------------------------------------------------

export interface BookletExcerpt {
  readonly sourceFile: SourceFile
  /** "Part 3: Government and the law in Australia" or "Glossary of testable section". */
  readonly fileTitle: string
  readonly section: string
  /** Headings from the file title down to `section`, e.g. ["Part 3: ...", "How is Australia governed?", "The Senate"]. */
  readonly headingPath: readonly string[]
  /** The full content unit containing the quote, with list/quote markers removed. */
  readonly paragraph: string
  /** Character range of sourceQuote inside `paragraph` (end exclusive). */
  readonly quoteStart: number
  readonly quoteEnd: number
  /** Full content unit containing sourceContext, when the question has one. */
  readonly context?: string
}

// ---------------------------------------------------------------------------
// Randomness and time (injected everywhere for testability)
// ---------------------------------------------------------------------------

/** Returns a float in [0, 1), like Math.random. */
export type Rng = () => number

/** Returns epoch milliseconds, like Date.now. */
export type Clock = () => number

// ---------------------------------------------------------------------------
// Exam configuration, session and actions
// ---------------------------------------------------------------------------

export const EXAM_RULES = {
  questionsPerPart: 5,
  totalQuestions: 20,
  valuesQuestions: 5,
  /** Overall pass threshold in percent (15/20). */
  passPercent: 75,
  durationMs: { standard: 45 * 60_000, assisted: 90 * 60_000 },
  /** The 10-minute warning fires once, the first time remaining <= this. */
  warningAtMs: 10 * 60_000,
  /** After the timeout modal is shown, auto-submit after this long (or on OK). */
  autoSubmitGraceMs: 30_000,
} as const

export type ExamVariant = 'standard' | 'assisted'

/** 'random' = 5 random questions per part from the whole bank; 'official-sample' = the 20 official practice questions. */
export type ExamSource = 'random' | 'official-sample'

export interface ExamConfig {
  readonly variant: ExamVariant
  readonly source: ExamSource
}

/** One drawn exam question: which question, and the display order of its options. */
export interface ExamItem {
  readonly questionId: string
  readonly optionOrder: readonly OptionId[]
}

/** The in-progress exam. Persisted after every change so a refresh resumes it (the clock keeps running). */
export interface ExamSession {
  readonly schemaVersion: 1
  readonly id: string
  readonly config: ExamConfig
  /** Epoch ms when the exam started. Remaining time is computed from wall-clock time since this. */
  readonly startedAt: number
  readonly durationMs: number
  readonly bankVersion: string
  /** 20 items, ordered Part 1 -> Part 4. */
  readonly items: readonly ExamItem[]
  /** questionId -> chosen option. Absent = not answered. Answers can change but not be cleared. */
  readonly answers: Readonly<Partial<Record<string, OptionId>>>
  /** questionIds marked "Review later". */
  readonly flagged: readonly string[]
  /** 0-based index of the question on screen. */
  readonly currentIndex: number
  readonly warningShown: boolean
  /** Epoch ms when the timeout modal was first shown; null until then. Answers are frozen once set. */
  readonly timeoutShownAt: number | null
}

export type ExamAction =
  | { readonly type: 'answer'; readonly questionId: string; readonly optionId: OptionId }
  | { readonly type: 'toggleFlag'; readonly questionId: string }
  | { readonly type: 'goTo'; readonly index: number }
  | { readonly type: 'next' }
  | { readonly type: 'prev' }
  | { readonly type: 'markWarningShown' }
  | { readonly type: 'markTimeoutShown'; readonly at: number }

/** Sidebar status. 'flagged' takes precedence over 'answered'. */
export type QuestionStatus = 'not-started' | 'answered' | 'flagged'

export type EndReason = 'submitted' | 'timeout'

// ---------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------

/** Minimal input to grading: decoupled from Question so history can be re-graded. */
export interface GradeInput {
  readonly part: PartNumber
  readonly isValues: boolean
  readonly correct: boolean
}

export interface PartScore {
  readonly part: PartNumber
  readonly correct: number
  readonly total: number
}

export interface GradeResult {
  /** Always 4 entries, in part order 1..4 (total 0 for a part with no questions). */
  readonly parts: readonly PartScore[]
  readonly valuesCorrect: number
  readonly valuesTotal: number
  /** floor(100 * valuesCorrect / valuesTotal); 0 when valuesTotal is 0. */
  readonly valuesPercent: number
  readonly totalCorrect: number
  readonly totalQuestions: number
  /** floor(100 * totalCorrect / totalQuestions); 0 when totalQuestions is 0. */
  readonly overallPercent: number
  /** valuesTotal > 0 && valuesCorrect === valuesTotal */
  readonly valuesPassed: boolean
  /** totalCorrect * 100 >= EXAM_RULES.passPercent * totalQuestions (15/20) */
  readonly overallPassed: boolean
  readonly passed: boolean
}

// ---------------------------------------------------------------------------
// History (persisted)
// ---------------------------------------------------------------------------

/** Snapshot of one exam question at submit time, so history survives bank edits. */
export interface AttemptItem {
  readonly questionId: string
  readonly part: PartNumber
  readonly topic: TopicId
  readonly isValues: boolean
  readonly optionOrder: readonly OptionId[]
  /** null = unanswered (scored as wrong). */
  readonly chosenOptionId: OptionId | null
  readonly correctOptionId: OptionId
  readonly correct: boolean
  readonly flagged: boolean
}

export type CheckKind = 'same-topic' | 'same-section' | 'retry'

/** Result of the "check yourself" step for one reviewed question. */
export interface ReviewOutcome {
  readonly checkQuestionId: string
  readonly checkKind: CheckKind
  readonly checkCorrect: boolean
  readonly at: number
}

export interface AttemptRecord {
  readonly schemaVersion: 1
  /** Same id as the ExamSession it came from. */
  readonly id: string
  readonly config: ExamConfig
  readonly startedAt: number
  readonly endedAt: number
  /** min(endedAt - startedAt, durationMs) */
  readonly elapsedMs: number
  readonly durationMs: number
  readonly endReason: EndReason
  readonly bankVersion: string
  /** In exam order (Q1..Q20). */
  readonly items: readonly AttemptItem[]
  readonly grade: GradeResult
  /** questionId -> outcome of the tutor's "check yourself" step. */
  readonly review: Readonly<Partial<Record<string, ReviewOutcome>>>
}

// ---------------------------------------------------------------------------
// Per-question learning stats (persisted) and derived views
// ---------------------------------------------------------------------------

export type AnswerSource = 'exam' | 'study' | 'mistakes' | 'check'

export interface AnswerEvent {
  readonly questionId: string
  readonly correct: boolean
  readonly at: number
  readonly source: AnswerSource
}

export interface QuestionStat {
  readonly questionId: string
  readonly answered: number
  readonly correct: number
  readonly wrong: number
  /** Consecutive correct answers since the last wrong one. */
  readonly streak: number
  readonly lastAnsweredAt: number
  readonly lastWrongAt: number | null
}

export type QuestionStatsMap = Readonly<Partial<Record<string, QuestionStat>>>

/** A question stays in "my mistakes" until answered correctly this many times in a row. */
export const MISTAKE_CLEAR_STREAK = 2

export interface TopicStat {
  readonly topic: TopicId
  readonly part: PartNumber
  readonly label: string
  readonly answered: number
  readonly correct: number
  /** correct / answered, 0..1 (0 when answered is 0). */
  readonly accuracy: number
}

/** One step of the "Review & learn" flow. */
export interface ReviewItem {
  /** 0-based position in the exam (display as Q{index + 1}). */
  readonly index: number
  readonly item: AttemptItem
  readonly question: Question
}

export interface CheckPick {
  readonly question: Question
  readonly kind: CheckKind
}

// ---------------------------------------------------------------------------
// Settings (persisted)
// ---------------------------------------------------------------------------

export type FontStep = 0 | 1 | 2

export interface DisplaySettings {
  readonly highContrast: boolean
  /** 0 = 18px base, 1 = 22px, 2 = 26px. */
  readonly fontStep: FontStep
  /** Text-to-speech rate, 0.5..2. */
  readonly ttsRate: number
}

export const DEFAULT_SETTINGS: DisplaySettings = {
  highContrast: false,
  fontStep: 0,
  ttsRate: 1,
}

// ---------------------------------------------------------------------------
// Routing (hash based; see docs/plan.md)
// ---------------------------------------------------------------------------

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'exam-start' }
  | { readonly name: 'exam' }
  | { readonly name: 'results'; readonly attemptId: string }
  | { readonly name: 'review'; readonly attemptId: string }
  | { readonly name: 'study'; readonly part: PartNumber | null }
  | { readonly name: 'mistakes' }
  | { readonly name: 'history' }
  | { readonly name: 'not-found' }

/** Every page component receives this to change route. */
export type Navigate = (route: Route) => void

import part1Raw from '../../docs/research/booklet/part1-australia-and-its-people.md?raw'
import part2Raw from '../../docs/research/booklet/part2-democratic-beliefs-rights-liberties.md?raw'
import part3Raw from '../../docs/research/booklet/part3-government-and-the-law.md?raw'
import part4Raw from '../../docs/research/booklet/part4-australian-values.md?raw'
import glossaryRaw from '../../docs/research/booklet/glossary-testable-section.md?raw'
import type { BookletExcerpt, Question, SourceFile } from '../types'
import { GLOSSARY_FILE } from '../types'

export type BookletUnitKind = 'paragraph' | 'list' | 'numbered' | 'quote' | 'table-cell'

export interface BookletUnit {
  readonly file: SourceFile
  /** 1-based. */
  readonly lineNo: number
  readonly kind: BookletUnitKind
  /** Text with list, numbering and quote markers removed. */
  readonly content: string
  readonly section: string
  readonly headingPath: readonly string[]
}

const RAW_TEXT: Readonly<Record<SourceFile, string>> = {
  'part1-australia-and-its-people.md': part1Raw,
  'part2-democratic-beliefs-rights-liberties.md': part2Raw,
  'part3-government-and-the-law.md': part3Raw,
  'part4-australian-values.md': part4Raw,
  [GLOSSARY_FILE]: glossaryRaw,
}

const FILE_ORDER: readonly SourceFile[] = [
  'part1-australia-and-its-people.md',
  'part2-democratic-beliefs-rights-liberties.md',
  'part3-government-and-the-law.md',
  'part4-australian-values.md',
  GLOSSARY_FILE,
]

const HEADING_RE = /^(#{1,4})\s+(.*)$/
const SEPARATOR_RE = /^\|[\s:|-]+\|?$/
const NUMBERED_RE = /^\d+\.\s/
const NUMBERED_PREFIX_RE = /^\d+\.\s+/

/**
 * Parses one booklet file into content units, following the parsing rules in
 * docs/plan.md §2.10. The same rules are implemented in scripts/ (V1).
 */
export function parseBooklet(file: SourceFile, markdown: string): BookletUnit[] {
  const units: BookletUnit[] = []
  // stack[level - 1] holds the heading text at that level. Holes are possible.
  const stack: (string | undefined)[] = []
  let currentSection = ''

  const pushUnit = (lineNo: number, kind: BookletUnitKind, content: string): void => {
    if (kind === 'quote' && file !== GLOSSARY_FILE) {
      // The Part 4 bushfire call-out has no heading of its own: it belongs to "Our community" (## level).
      units.push({
        file,
        lineNo,
        kind,
        content,
        section: stack[1] ?? '',
        headingPath: stack.slice(0, 2).filter(isHeadingText),
      })
      return
    }
    units.push({
      file,
      lineNo,
      kind,
      content,
      section: currentSection,
      headingPath: stack.filter(isHeadingText),
    })
  }

  const lines = markdown.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1
    const t = (lines[index] ?? '').trimEnd()

    if (t === '') continue
    if (t.startsWith('<!--')) continue

    const heading = HEADING_RE.exec(t)
    if (heading !== null) {
      const level = heading[1].length
      const text = heading[2].trim()
      stack[level - 1] = text
      stack.length = level
      currentSection = text
      continue
    }

    if (t.startsWith('|')) {
      if (SEPARATOR_RE.test(t)) continue
      for (const cell of t.split('|')) {
        const value = cell.trim()
        if (value !== '') pushUnit(lineNo, 'table-cell', value)
      }
      continue
    }

    if (t.startsWith('- ')) {
      pushUnit(lineNo, 'list', t.slice(2))
      continue
    }

    if (NUMBERED_RE.test(t)) {
      pushUnit(lineNo, 'numbered', t.replace(NUMBERED_PREFIX_RE, ''))
      continue
    }

    if (t.startsWith('> ')) {
      pushUnit(lineNo, 'quote', t.slice(2))
      continue
    }

    pushUnit(lineNo, 'paragraph', t)
  }

  return units
}

function isHeadingText(value: string | undefined): value is string {
  return typeof value === 'string' && value !== ''
}

let cachedUnits: readonly BookletUnit[] | null = null

/** All five files, parsed once. */
export function getBookletUnits(): readonly BookletUnit[] {
  if (cachedUnits === null) {
    cachedUnits = FILE_ORDER.flatMap((file) => parseBooklet(file, RAW_TEXT[file]))
  }
  return cachedUnits
}

const fileTitles = new Map<SourceFile, string>()

/** The title of the file's single '# ' heading. */
export function getFileTitle(file: SourceFile): string {
  const known = fileTitles.get(file)
  if (known !== undefined) return known

  const match = /^# (.*)$/m.exec(RAW_TEXT[file])
  if (match === null) {
    throw new Error(`No '# ' title in booklet file ${file}`)
  }
  const title = match[1].trim()
  fileTitles.set(file, title)
  return title
}

/**
 * Finds the booklet paragraph that holds a question's source quote.
 * Prefers a unit in the same section; falls back to any unit in the file that contains the quote.
 */
export function findExcerpt(
  q: Pick<Question, 'sourceFile' | 'section' | 'sourceQuote' | 'sourceContext'>,
  units: readonly BookletUnit[] = getBookletUnits(),
): BookletExcerpt | null {
  const inFile = units.filter(
    (unit) => unit.file === q.sourceFile && unit.content.includes(q.sourceQuote),
  )
  const unit = inFile.find((candidate) => candidate.section === q.section) ?? inFile.at(0)
  if (unit === undefined) return null

  const quoteStart = unit.content.indexOf(q.sourceQuote)
  const excerpt: BookletExcerpt = {
    sourceFile: unit.file,
    fileTitle: getFileTitle(unit.file),
    section: unit.section,
    headingPath: unit.headingPath,
    paragraph: unit.content,
    quoteStart,
    quoteEnd: quoteStart + q.sourceQuote.length,
  }

  const contextQuote = q.sourceContext
  if (contextQuote === undefined) return excerpt

  const contextUnit = units.find(
    (candidate) =>
      candidate.file === unit.file &&
      candidate.section === unit.section &&
      candidate.content.includes(contextQuote),
  )
  return contextUnit === undefined ? excerpt : { ...excerpt, context: contextUnit.content }
}

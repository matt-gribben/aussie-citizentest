import { describe, expect, it } from 'vitest'
import { findExcerpt, getBookletUnits, getFileTitle, parseBooklet } from './booklet'
import type { BookletUnit } from './booklet'
import part1Raw from '../../docs/research/booklet/part1-australia-and-its-people.md?raw'
import part2Raw from '../../docs/research/booklet/part2-democratic-beliefs-rights-liberties.md?raw'
import part3Raw from '../../docs/research/booklet/part3-government-and-the-law.md?raw'
import part4Raw from '../../docs/research/booklet/part4-australian-values.md?raw'
import glossaryRaw from '../../docs/research/booklet/glossary-testable-section.md?raw'
import { GLOSSARY_FILE } from '../types'
import type { SourceFile } from '../types'

const SAMPLE = [
  '# Sample title',
  '<!-- page 1 -->',
  '',
  'Intro paragraph.',
  '## Level two',
  '### Level three',
  '#### Level four',
  '- list item one',
  '1. numbered step',
  '> quote line',
  '| Name | Value |',
  '| --- | --- |',
  '| alpha | beta |',
  '## Other',
  '- other item',
].join('\n')


function unitWith(units: readonly BookletUnit[], content: string): BookletUnit {
  const found = units.find((unit) => unit.content === content)
  if (found === undefined) throw new Error(`No unit with content: ${content}`)
  return found
}

describe('parseBooklet', () => {
  const units = parseBooklet('part1-australia-and-its-people.md', SAMPLE)

  it('skips headings, blank lines and comments, and produces no unit for headings', () => {
    expect(units.map((unit) => unit.content)).not.toContain('Level two')
    expect(units.some((unit) => unit.content.startsWith('<!--'))).toBe(false)
    expect(units).toHaveLength(9)
  })

  it('records 1-based line numbers', () => {
    expect(unitWith(units, 'Intro paragraph.').lineNo).toBe(4)
    expect(unitWith(units, 'other item').lineNo).toBe(15)
  })

  it('treats a plain line as a paragraph', () => {
    expect(unitWith(units, 'Intro paragraph.').kind).toBe('paragraph')
  })

  it('handles headings at levels 1 to 4 in headingPath and section', () => {
    const list = unitWith(units, 'list item one')
    expect(list.kind).toBe('list')
    expect(list.section).toBe('Level four')
    expect(list.headingPath).toEqual(['Sample title', 'Level two', 'Level three', 'Level four'])
    expect(unitWith(units, 'Intro paragraph.').headingPath).toEqual(['Sample title'])
  })

  it('parses numbered items and removes the number', () => {
    const numbered = unitWith(units, 'numbered step')
    expect(numbered.kind).toBe('numbered')
    expect(numbered.section).toBe('Level four')
  })

  it('uses the nearest ## heading as the section for a > quote outside the glossary', () => {
    const quote = unitWith(units, 'quote line')
    expect(quote.kind).toBe('quote')
    expect(quote.section).toBe('Level two')
    expect(quote.headingPath).toEqual(['Sample title', 'Level two'])
  })

  it('splits table rows into cells and skips separator rows', () => {
    const cells = units.filter((unit) => unit.kind === 'table-cell')
    expect(cells.map((unit) => unit.content)).toEqual(['Name', 'Value', 'alpha', 'beta'])
    expect(cells.every((unit) => unit.section === 'Level four')).toBe(true)
  })

  it('resets the heading stack when a higher-level heading appears', () => {
    const other = unitWith(units, 'other item')
    expect(other.section).toBe('Other')
    expect(other.headingPath).toEqual(['Sample title', 'Other'])
  })

  it('uses the same rules for CRLF line endings', () => {
    const crlf = parseBooklet('part1-australia-and-its-people.md', '# T\r\n## S\r\n- item\r\n')
    expect(crlf).toHaveLength(1)
    expect(crlf[0]?.content).toBe('item')
    expect(crlf[0]?.section).toBe('S')
  })
})

describe('booklet files', () => {
  it('findExcerpt returns the Senate paragraph with correct indices', () => {
    const quote = 'Each state elects 12 senators, and the Australian Capital Territory and Northern Territory elect two senators each.'
    const excerpt = findExcerpt({
      sourceFile: 'part3-government-and-the-law.md',
      section: 'The Senate',
      sourceQuote: quote,
    })
    expect(excerpt).not.toBeNull()
    expect(excerpt?.paragraph.startsWith('The Senate is the other House')).toBe(true)
    expect(excerpt?.quoteStart).toBe(excerpt?.paragraph.indexOf(quote))
    expect(excerpt?.quoteEnd).toBe((excerpt?.quoteStart ?? 0) + quote.length)
    expect(excerpt?.paragraph.slice(excerpt?.quoteStart, excerpt?.quoteEnd)).toBe(quote)
    expect(excerpt?.fileTitle).toBe('Part 3: Government and the law in Australia')
    expect(excerpt?.headingPath[0]).toBe('Part 3: Government and the law in Australia')
    expect(excerpt?.headingPath.at(-1)).toBe('The Senate')
  })

  it('places the Part 4 bushfire call-out under "Our community"', () => {
    const callout = getBookletUnits().find(
      (unit) => unit.file === 'part4-australian-values.md' && unit.kind === 'quote',
    )
    expect(callout?.section).toBe('Our community')
    expect(callout?.content.startsWith('In Australia, we come together')).toBe(true)
  })

  it('finds a list-item quote with its sourceContext', () => {
    const excerpt = findExcerpt({
      sourceFile: 'part3-government-and-the-law.md',
      section: 'What do the three levels of government do?',
      sourceQuote: 'defence',
      sourceContext: 'The Australian Government is responsible for:',
    })
    expect(excerpt?.paragraph).toBe('defence')
    expect(excerpt?.context).toBe('The Australian Government is responsible for:')
  })

  it('finds a glossary quote', () => {
    const excerpt = findExcerpt({
      sourceFile: GLOSSARY_FILE,
      section: 'secular',
      sourceQuote: 'In a secular society, there is no official religion.',
    })
    expect(excerpt).not.toBeNull()
    expect(excerpt?.section).toBe('secular')
    expect(excerpt?.fileTitle).toBe('Glossary of testable section')
  })

  it('returns null for a quote that is not in the file', () => {
    expect(
      findExcerpt({
        sourceFile: 'part1-australia-and-its-people.md',
        section: 'Anzac Day',
        sourceQuote: 'This sentence does not appear anywhere in the booklet.',
      }),
    ).toBeNull()
  })

  it('returns the glossary title from its # heading', () => {
    expect(getFileTitle('glossary-testable-section.md')).toBe('Glossary of testable section')
  })

  it('has no duplicate section headings within a file', () => {
    const files: Readonly<Record<SourceFile, string>> = {
      'part1-australia-and-its-people.md': part1Raw,
      'part2-democratic-beliefs-rights-liberties.md': part2Raw,
      'part3-government-and-the-law.md': part3Raw,
      'part4-australian-values.md': part4Raw,
      [GLOSSARY_FILE]: glossaryRaw,
    }
    for (const [file, markdown] of Object.entries(files)) {
      const headings = [...markdown.matchAll(/^#{1,4}\s+(.*)$/gm)].map((match) => (match[1] ?? '').trim())
      expect(new Set(headings).size, file).toBe(headings.length)
    }
  })
})

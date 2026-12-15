import type { BookletExcerpt } from '../types'
import './components.css'

export interface BookletExcerptViewProps {
  excerpt: BookletExcerpt | null
  /** Used when excerpt is null. */
  fallbackQuote: string
  fallbackSection: string
}

export function BookletExcerptView({ excerpt, fallbackQuote, fallbackSection }: BookletExcerptViewProps) {
  if (excerpt === null) {
    return (
      <figure className="excerpt">
        <blockquote>
          <p>{fallbackQuote}</p>
        </blockquote>
        <figcaption>{`Our Common Bond > ${fallbackSection}`}</figcaption>
      </figure>
    )
  }

  const paragraph = excerpt.paragraph
  const start = Math.min(Math.max(excerpt.quoteStart, 0), paragraph.length)
  const end = Math.min(Math.max(excerpt.quoteEnd, start), paragraph.length)

  return (
    <figure className="excerpt">
      {excerpt.context ? (
        <>
          <p className="excerpt__context">{excerpt.context}</p>
          <p className="excerpt__ellipsis">…</p>
        </>
      ) : null}
      <blockquote>
        <p>
          {paragraph.slice(0, start)}
          <mark>{paragraph.slice(start, end)}</mark>
          {paragraph.slice(end)}
        </p>
      </blockquote>
      <figcaption>{`Our Common Bond, ${excerpt.fileTitle} > ${excerpt.section}`}</figcaption>
    </figure>
  )
}

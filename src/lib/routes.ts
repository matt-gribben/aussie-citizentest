import type { PartNumber, Route } from '../types'

/** Route -> hash string. Unknown routes map to the home hash. */
export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/'
    case 'exam-start':
      return '#/test'
    case 'exam':
      return '#/test/run'
    case 'results':
      return `#/results/${encodeURIComponent(route.attemptId)}`
    case 'review':
      return `#/review/${encodeURIComponent(route.attemptId)}`
    case 'study':
      return route.part === null ? '#/study' : `#/study/${route.part}`
    case 'mistakes':
      return '#/mistakes'
    case 'history':
      return '#/history'
    case 'not-found':
      return '#/'
  }
}

function toPart(segment: string): PartNumber | null {
  switch (segment) {
    case '1':
      return 1
    case '2':
      return 2
    case '3':
      return 3
    case '4':
      return 4
    default:
      return null
  }
}

/**
 * Hash -> route. Accepts '', '#', '#/' and '#/...'. Ignores one trailing slash.
 * Splits on '/' before decoding, so an encoded slash (%2F) stays inside one segment.
 * A malformed URI sequence gives not-found.
 */
export function parseHash(hash: string): Route {
  let body = hash.startsWith('#') ? hash.slice(1) : hash
  if (body.startsWith('/')) body = body.slice(1)
  if (body.endsWith('/')) body = body.slice(0, -1)
  if (body === '') return { name: 'home' }

  let segments: string[]
  try {
    segments = body.split('/').map((segment) => decodeURIComponent(segment))
  } catch {
    return { name: 'not-found' }
  }

  const [head, arg, ...rest] = segments

  if (rest.length > 0) return { name: 'not-found' }

  if (arg === undefined) {
    switch (head) {
      case 'test':
        return { name: 'exam-start' }
      case 'study':
        return { name: 'study', part: null }
      case 'mistakes':
        return { name: 'mistakes' }
      case 'history':
        return { name: 'history' }
      default:
        return { name: 'not-found' }
    }
  }

  if (head === 'test' && arg === 'run') return { name: 'exam' }

  if (head === 'study') {
    const part = toPart(arg)
    return part === null ? { name: 'not-found' } : { name: 'study', part }
  }

  if (arg === '') return { name: 'not-found' }

  if (head === 'results') return { name: 'results', attemptId: arg }
  if (head === 'review') return { name: 'review', attemptId: arg }

  return { name: 'not-found' }
}

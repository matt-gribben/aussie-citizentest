import type { Rng } from '../types'

const ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz'

/** mulberry32. The same seed always gives the same sequence; values are in [0, 1). */
export function createRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A 32-bit unsigned seed from crypto.getRandomValues (falls back to Math.random). */
export function randomSeed(): number {
  const c = globalThis.crypto
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint32Array(1)
    c.getRandomValues(buf)
    return buf[0]
  }
  return Math.floor(Math.random() * 0x100000000) >>> 0
}

/** Fisher-Yates on a COPY; never mutates the input. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i >= 1; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

/** undefined for an empty array. */
export function pickOne<T>(items: readonly T[], rng: Rng): T | undefined {
  if (items.length === 0) return undefined
  return items[Math.floor(rng() * items.length)]
}

/** For example "lq2x8k3a-4f9d2c1b": now in base36, '-', then 8 base36 chars drawn from rng. */
export function makeId(rng: Rng, now: number): string {
  let suffix = ''
  for (let i = 0; i < 8; i++) {
    suffix += ID_CHARS[Math.floor(rng() * 36)]
  }
  return now.toString(36) + '-' + suffix
}

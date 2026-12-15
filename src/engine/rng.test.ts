import { createRng, makeId, pickOne, randomSeed, shuffle } from './rng'

describe('createRng', () => {
  it('gives the same first 5 values for the same seed', () => {
    const a = createRng(12345)
    const b = createRng(12345)
    const va = [a(), a(), a(), a(), a()]
    const vb = [b(), b(), b(), b(), b()]
    expect(va).toEqual(vb)
  })

  it('returns values in [0, 1)', () => {
    const rng = createRng(777)
    for (let i = 0; i < 1000; i++) {
      const v = rng()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

describe('randomSeed', () => {
  it('returns a 32-bit unsigned integer', () => {
    const seed = randomSeed()
    expect(Number.isInteger(seed)).toBe(true)
    expect(seed).toBeGreaterThanOrEqual(0)
    expect(seed).toBeLessThanOrEqual(0xffffffff)
  })
})

describe('shuffle', () => {
  it('returns a permutation without mutating its input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const snapshot = [...input]
    const out = shuffle(input, createRng(9))
    expect(input).toEqual(snapshot)
    expect([...out].sort((x, y) => x - y)).toEqual(snapshot)
    expect(out).not.toBe(input)
  })

  it('is deterministic for a seed', () => {
    const input = ['a', 'b', 'c', 'd', 'e']
    expect(shuffle(input, createRng(42))).toEqual(shuffle(input, createRng(42)))
  })
})

describe('pickOne', () => {
  it('returns undefined for an empty array', () => {
    expect(pickOne([], createRng(1))).toBeUndefined()
  })

  it('returns an element of the array', () => {
    const items = ['x', 'y', 'z']
    expect(items).toContain(pickOne(items, createRng(5)))
  })
})

describe('makeId', () => {
  it('matches the id format', () => {
    expect(makeId(createRng(7), 1_700_000_000_000)).toMatch(/^[0-9a-z]+-[0-9a-z]{8}$/)
  })

  it('starts with now in base36', () => {
    const now = 1_700_000_000_000
    expect(makeId(createRng(7), now).startsWith(now.toString(36) + '-')).toBe(true)
  })
})

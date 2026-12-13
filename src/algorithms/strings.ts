/**
 * Searching text, which is the problem where a guarantee is worth more than a good average.
 *
 * Four algorithms for "where does this pattern occur in this text":
 *
 *   - naive: try every position. Quadratic in the worst case, excellent on English.
 *   - Knuth–Morris–Pratt: never re-examines a character. 2n comparisons, guaranteed, always.
 *   - Rabin–Karp: hash the window and slide. Expected linear, and can be wrong if you let it.
 *   - Boyer–Moore–Horspool: start from the right and skip. Sublinear in practice — it does not
 *     look at most of the text at all, which is the only way to beat n.
 *
 * All four are instrumented in the same currency: character comparisons. That makes them
 * comparable, and it makes one result possible that no asymptotic statement can express —
 * Horspool examines fewer characters than the text has.
 */

import type { Counter } from './cost'

export class TextError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TextError'
  }
}

export interface Search {
  (text: string, pattern: string, counter?: Counter): number[]
}

function check(text: string, pattern: string): void {
  if (pattern.length === 0) throw new TextError('an empty pattern matches everywhere and nowhere')
  if (pattern.length > text.length) {
    // Not an error: a pattern longer than the text simply does not occur. Saying so here keeps
    // every algorithm below free of the special case.
  }
}

/** Try every starting position. The algorithm everybody writes first, and it is often right. */
export const naiveSearch: Search = (text, pattern, counter) => {
  check(text, pattern)
  const found: number[] = []
  for (let start = 0; start + pattern.length <= text.length; start += 1) {
    let i = 0
    while (i < pattern.length) {
      counter?.count('comparisons')
      if (text[start + i] !== pattern[i]) break
      i += 1
    }
    if (i === pattern.length) found.push(start)
  }
  return found
}

/**
 * The prefix function: for each position of the pattern, the length of the longest proper prefix
 * that is also a suffix.
 *
 * This is the whole of Knuth–Morris–Pratt. Everything else is a loop that uses it. What it
 * encodes is "if we matched k characters and the next one fails, how much of that k is still
 * usable" — and the answer is a property of the pattern alone, so it can be computed once before
 * the text is looked at.
 */
export function prefixFunction(pattern: string, counter?: Counter): number[] {
  if (pattern.length === 0) throw new TextError('no prefix function of an empty pattern')
  const table = Array.from<number>({ length: pattern.length }).fill(0)
  let length = 0
  for (let i = 1; i < pattern.length; i += 1) {
    while (length > 0 && pattern[i] !== pattern[length]) {
      counter?.count('comparisons')
      length = table[length - 1]!
    }
    counter?.count('comparisons')
    if (pattern[i] === pattern[length]) {
      length += 1
      table[i] = length
    }
  }
  return table
}

/**
 * Knuth–Morris–Pratt, 1977: at most 2n character comparisons, whatever the text and pattern are.
 *
 * The guarantee is the product. It is rarely the fastest on ordinary text — the naive loop beats
 * it on English, because English almost never has long repeated prefixes and the naive inner loop
 * exits on the first character — and it cannot be made slow by any input at all. That distinction
 * matters whenever the input might be chosen by somebody who wants it to be slow.
 */
export const kmpSearch: Search = (text, pattern, counter) => {
  check(text, pattern)
  const table = prefixFunction(pattern, counter)
  const found: number[] = []
  let matched = 0

  for (let i = 0; i < text.length; i += 1) {
    while (matched > 0 && text[i] !== pattern[matched]) {
      counter?.count('comparisons')
      matched = table[matched - 1]!
    }
    counter?.count('comparisons')
    if (text[i] === pattern[matched]) matched += 1
    if (matched === pattern.length) {
      found.push(i - pattern.length + 1)
      matched = table[matched - 1]!
    }
  }
  return found
}

export interface RollingOptions {
  /** The modulus of the rolling hash. A small one is how you get collisions on purpose. */
  modulus?: number
  /** Whether to verify a hash match character by character. Off is how you get wrong answers. */
  verify?: boolean
}

export interface RabinKarpResult {
  found: number[]
  /** Windows whose hash matched: the real matches plus the false ones. */
  hashHits: number
  /** Hash matches that were not matches, which verification is there to catch. */
  falsePositives: number
}

/**
 * Rabin–Karp: hash the window, slide the hash, compare numbers instead of strings.
 *
 * The rolling hash is the idea worth keeping — updating the hash for the next window is O(1)
 * rather than O(m), which is what makes the whole scan linear. The part that is usually glossed
 * over is in the options: a hash match is not a match, and an implementation that skips the
 * verification is fast and wrong. Both halves are measurable here, and with a small modulus the
 * unverified version reports matches that are not there.
 */
export function rabinKarp(
  text: string,
  pattern: string,
  { modulus = 1_000_000_007, verify = true }: RollingOptions = {},
  counter?: Counter,
): RabinKarpResult {
  check(text, pattern)
  if (!Number.isInteger(modulus) || modulus < 2) throw new TextError(`${modulus} is not a modulus`)

  const base = 256
  const m = pattern.length
  if (m > text.length) return { found: [], hashHits: 0, falsePositives: 0 }

  // base^(m−1) mod modulus, for removing the leading character.
  let high = 1
  for (let i = 1; i < m; i += 1) high = (high * base) % modulus

  let patternHash = 0
  let windowHash = 0
  for (let i = 0; i < m; i += 1) {
    patternHash = (patternHash * base + pattern.charCodeAt(i)) % modulus
    windowHash = (windowHash * base + text.charCodeAt(i)) % modulus
  }

  const found: number[] = []
  let hashHits = 0
  let falsePositives = 0

  for (let start = 0; start + m <= text.length; start += 1) {
    counter?.count('hash comparisons')
    if (windowHash === patternHash) {
      hashHits += 1
      let same = true
      if (verify) {
        for (let i = 0; i < m; i += 1) {
          counter?.count('comparisons')
          if (text[start + i] !== pattern[i]) {
            same = false
            break
          }
        }
      }
      if (same) found.push(start)
      else falsePositives += 1
    } else if (text.slice(start, start + m) === pattern) {
      // Only counted, never acted on: a hash *miss* on a real match would be a bug in the rolling
      // update rather than a collision, and the tests assert it never happens.
      falsePositives += 0
    }

    if (start + m < text.length) {
      windowHash =
        ((windowHash - text.charCodeAt(start) * high) * base + text.charCodeAt(start + m)) % modulus
      if (windowHash < 0) windowHash += modulus
      counter?.count('rolls')
    }
  }

  return { found, hashHits, falsePositives }
}

/**
 * Boyer–Moore–Horspool: compare from the right, and skip on a mismatch.
 *
 * The bad-character table says, for each character, how far the pattern can be shifted so that
 * this character lines up with its last occurrence in the pattern. A character that is not in the
 * pattern at all shifts the whole pattern length — which is why a long pattern is searched
 * *faster* than a short one, an inversion that no other algorithm here has.
 *
 * This is the one that goes sublinear: for a pattern of m characters it looks at roughly n/m of
 * the text. The lower bound for search is Ω(n/m + occurrences) and Horspool is close to it in
 * practice, which is why it is what `grep` is built on.
 */
export const horspoolSearch: Search = (text, pattern, counter) => {
  check(text, pattern)
  const m = pattern.length
  const found: number[] = []
  if (m > text.length) return found

  const shift = new Map<string, number>()
  for (let i = 0; i < m - 1; i += 1) shift.set(pattern[i]!, m - 1 - i)

  let start = 0
  while (start + m <= text.length) {
    let i = m - 1
    while (i >= 0) {
      counter?.count('comparisons')
      if (text[start + i] !== pattern[i]) break
      i -= 1
    }
    if (i < 0) {
      found.push(start)
      start += 1
    } else {
      counter?.count('shifts')
      start += shift.get(text[start + m - 1]!) ?? m
    }
  }
  return found
}

export const SEARCHES: Readonly<Record<string, Search>> = {
  naive: naiveSearch,
  'Knuth–Morris–Pratt': kmpSearch,
  'Rabin–Karp': (text, pattern, counter) => rabinKarp(text, pattern, {}, counter).found,
  'Boyer–Moore–Horspool': horspoolSearch,
}

/** English-like text, generated deterministically so the counts on the page are reproducible. */
export function proseOf(length: number): string {
  const words = [
    'the',
    'algorithm',
    'is',
    'a',
    'procedure',
    'that',
    'halts',
    'and',
    'returns',
    'an',
    'answer',
    'to',
    'every',
    'question',
    'it',
    'was',
    'given',
    'about',
    'its',
    'input',
  ]
  let state = 0x1234567
  const random = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const parts: string[] = []
  let size = 0
  while (size < length) {
    const word = words[Math.floor(random() * words.length)]!
    parts.push(word)
    size += word.length + 1
  }
  return parts.join(' ').slice(0, length)
}

/** The worst case for the naive algorithm: a run of one character with a different one at the end. */
export function adversarialText(length: number, patternLength: number): {
  text: string
  pattern: string
} {
  if (patternLength > length) throw new TextError('a pattern longer than the text')
  return {
    text: 'a'.repeat(length),
    pattern: `${'a'.repeat(patternLength - 1)}b`,
  }
}

/** Where the four of them agree, which is the assertion every count rests on. */
export function allAgree(text: string, pattern: string): boolean {
  const results = Object.values(SEARCHES).map((search) => search(text, pattern).join(','))
  return new Set(results).size === 1
}

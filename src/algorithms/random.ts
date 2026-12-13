/**
 * Algorithms that use chance, and algorithms that have to answer before they have seen the data.
 *
 * Randomness buys two different things, and they are easy to confuse. A Las Vegas algorithm is
 * always right and sometimes slow — randomised quicksort cannot be given a worst case by an
 * adversary who knows the code, because the adversary does not know the coin flips. A Monte Carlo
 * algorithm is always fast and sometimes wrong, and the useful ones are wrong in a controlled
 * direction: a Bloom filter never says "absent" about something present.
 *
 * Streaming is the other half. When the data is too large to keep, an exact answer is not merely
 * expensive but impossible, and the question changes from "how fast" to "how little can be
 * remembered and still be useful". The measurements here are mostly about the gap between the
 * error a formula promises and the error that actually occurs.
 */

import { Counter, mulberry32 } from './cost'

export class RandomError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RandomError'
  }
}

// ---------------------------------------------------------------------------
// Las Vegas: always right, sometimes slow
// ---------------------------------------------------------------------------

/** Quicksort taking the first element as pivot: fast on shuffled input, quadratic on sorted. */
export function quicksortFixed(values: readonly number[], counter?: Counter): number[] {
  const array = [...values]
  const sort = (low: number, high: number): void => {
    if (low >= high) return
    const pivot = array[low]!
    let i = low
    for (let j = low + 1; j <= high; j += 1) {
      counter?.count('comparisons')
      if (array[j]! < pivot) {
        i += 1
        ;[array[i], array[j]] = [array[j]!, array[i]!]
      }
    }
    ;[array[low], array[i]] = [array[i]!, array[low]!]
    sort(low, i - 1)
    sort(i + 1, high)
  }
  sort(0, array.length - 1)
  return array
}

/**
 * The same sort, choosing the pivot at random.
 *
 * The important part is not that it is faster on average — it is not, by much — but that the
 * input no longer decides. The worst case still exists and is still quadratic; what changed is
 * that nobody can hand it to you on purpose, because reaching it requires knowing the generator's
 * output rather than the program's source.
 */
export function quicksortRandom(
  values: readonly number[],
  seed = 1,
  counter?: Counter,
): number[] {
  const array = [...values]
  const random = mulberry32(seed)
  const sort = (low: number, high: number): void => {
    if (low >= high) return
    const chosen = low + Math.floor(random() * (high - low + 1))
    ;[array[low], array[chosen]] = [array[chosen]!, array[low]!]
    const pivot = array[low]!
    let i = low
    for (let j = low + 1; j <= high; j += 1) {
      counter?.count('comparisons')
      if (array[j]! < pivot) {
        i += 1
        ;[array[i], array[j]] = [array[j]!, array[i]!]
      }
    }
    ;[array[low], array[i]] = [array[i]!, array[low]!]
    sort(low, i - 1)
    sort(i + 1, high)
  }
  sort(0, array.length - 1)
  return array
}

// ---------------------------------------------------------------------------
// Reservoir sampling: a fair sample of a stream of unknown length
// ---------------------------------------------------------------------------

/**
 * Keep k items from a stream whose length is not known in advance, each equally likely.
 *
 * The i-th item replaces a held one with probability k/i, and the result is a uniform sample
 * without ever storing more than k items or being told how many there are. The proof is a
 * one-line induction and the claim is exactly the kind that should be tested empirically rather
 * than trusted: the tests here count how often each item is kept over many runs.
 */
export function reservoirSample(
  stream: readonly number[],
  k: number,
  seed = 1,
  counter?: Counter,
): number[] {
  if (!Number.isInteger(k) || k < 1) throw new RandomError('a sample keeps at least one item')
  const random = mulberry32(seed)
  const kept: number[] = []
  for (let i = 0; i < stream.length; i += 1) {
    counter?.count('items seen')
    if (i < k) {
      kept.push(stream[i]!)
      continue
    }
    const index = Math.floor(random() * (i + 1))
    if (index < k) {
      counter?.count('replacements')
      kept[index] = stream[i]!
    }
  }
  return kept
}

// ---------------------------------------------------------------------------
// Monte Carlo: always fast, wrong in one direction only
// ---------------------------------------------------------------------------

export interface BloomFilter {
  bits: Uint8Array
  hashes: number
  size: number
  add(value: string): void
  mayContain(value: string): boolean
  load(): number
}

/**
 * A Bloom filter: k hashes into m bits, and "absent" is the only answer it is sure of.
 *
 * What makes it worth the trouble is the shape of the error rather than its size. It never
 * reports absent for something present, so a cache that uses it never misses a stored entry, and
 * the only cost of a false "maybe" is a wasted lookup. An error that can only waste time is a
 * different kind of object from an error that can produce a wrong answer, and the distinction
 * does not survive being summarised as "1% error rate".
 */
export function bloomFilter(size: number, hashes: number): BloomFilter {
  if (size < 1 || hashes < 1) throw new RandomError('a filter needs bits and hash functions')
  const bits = new Uint8Array(size)
  const positions = (value: string): number[] => {
    // Two independent hashes combined into k, which is the standard Kirsch–Mitzenmacher trick:
    // h(i) = h1 + i·h2 behaves well enough and costs two hashes instead of k.
    let h1 = 0x811c9dc5
    let h2 = 0x01000193
    for (let i = 0; i < value.length; i += 1) {
      h1 = Math.imul(h1 ^ value.charCodeAt(i), 0x01000193) >>> 0
      h2 = Math.imul(h2 + value.charCodeAt(i), 0x85ebca6b) >>> 0
    }
    return Array.from({ length: hashes }, (_, i) => (h1 + i * h2 + i * i) % size)
  }
  return {
    bits,
    hashes,
    size,
    add(value) {
      for (const position of positions(value)) bits[position] = 1
    },
    mayContain(value) {
      return positions(value).every((position) => bits[position] === 1)
    },
    load() {
      let set = 0
      for (const bit of bits) if (bit === 1) set += 1
      return set / size
    },
  }
}

/** The textbook false-positive rate for n items in m bits with k hashes. */
export function bloomFalseRate(bits: number, hashes: number, items: number): number {
  return (1 - Math.exp((-hashes * items) / bits)) ** hashes
}

/** The k that minimises that rate, which is (m/n)·ln2 rounded. */
export function bloomBestHashes(bits: number, items: number): number {
  return Math.max(1, Math.round((bits / items) * Math.LN2))
}

// ---------------------------------------------------------------------------
// Counting distinct things in one pass, in almost no memory
// ---------------------------------------------------------------------------

/**
 * Count distinct values by remembering only the largest number of leading zeros seen.
 *
 * The idea behind HyperLogLog, in its simplest form: if hashes are uniform, seeing a hash with
 * r leading zeros suggests about 2^r distinct values have gone past. One register is a terrible
 * estimator — the tests measure how terrible — and the fix is to average many of them, which is
 * what the bucketed version below does.
 */
export function countDistinctSingle(values: Iterable<string>, counter?: Counter): number {
  let maxZeros = 0
  for (const value of values) {
    counter?.count('values')
    maxZeros = Math.max(maxZeros, Math.clz32(hash32(value)))
  }
  return 2 ** maxZeros
}

/** The same estimate over 2^bits buckets, combined by harmonic mean: HyperLogLog proper. */
export function countDistinct(
  values: Iterable<string>,
  bits = 10,
  counter?: Counter,
): number {
  if (bits < 4 || bits > 16) throw new RandomError('between 4 and 16 bits of bucket index')
  const buckets = 1 << bits
  const registers = new Uint8Array(buckets)
  for (const value of values) {
    counter?.count('values')
    const hash = hash32(value)
    const index = hash >>> (32 - bits)
    const remaining = (hash << bits) >>> 0
    registers[index] = Math.max(registers[index]!, Math.clz32(remaining) + 1)
  }

  let sum = 0
  let empty = 0
  for (const register of registers) {
    sum += 2 ** -register
    if (register === 0) empty += 1
  }
  const alpha = buckets === 16 ? 0.673 : buckets === 32 ? 0.697 : buckets === 64 ? 0.709 : 0.7213 / (1 + 1.079 / buckets)
  const estimate = (alpha * buckets * buckets) / sum

  // The small-range correction. Without it the estimate is badly wrong for small sets, which the
  // tests measure rather than take on trust.
  if (estimate <= 2.5 * buckets && empty > 0) return buckets * Math.log(buckets / empty)
  return estimate
}

function hash32(value: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 0x01000193) >>> 0
  }
  hash ^= hash >>> 16
  hash = Math.imul(hash, 0x85ebca6b) >>> 0
  hash ^= hash >>> 13
  return hash >>> 0
}

/** `count` distinct strings, deterministically, for feeding the estimators. */
export function distinctStrings(count: number, prefix = 'item'): string[] {
  return Array.from({ length: count }, (_, i) => `${prefix}-${i}`)
}

// ---------------------------------------------------------------------------
// The majority element, found in one pass and one counter
// ---------------------------------------------------------------------------

export interface MajorityResult {
  /** The only possible majority element — which may not be a majority at all. */
  candidate: number | undefined
  /** Whether a second pass confirmed it. */
  confirmed: boolean
  count: number
}

/**
 * Boyer–Moore majority vote: one candidate, one counter, one pass.
 *
 * The algorithm is four lines and its correctness is genuinely surprising. The part usually left
 * out is that it does *not* decide whether a majority exists — it finds the only value that could
 * be one, and a second pass is needed to find out. Without that second pass it returns a
 * confident wrong answer on input with no majority, which the tests demonstrate.
 */
export function majorityVote(values: readonly number[], counter?: Counter): MajorityResult {
  let candidate: number | undefined
  let count = 0
  for (const value of values) {
    counter?.count('votes')
    if (count === 0) {
      candidate = value
      count = 1
    } else if (value === candidate) count += 1
    else count -= 1
  }
  if (candidate === undefined) return { candidate, confirmed: false, count: 0 }

  let occurrences = 0
  for (const value of values) {
    counter?.count('verification')
    if (value === candidate) occurrences += 1
  }
  return { candidate, confirmed: occurrences * 2 > values.length, count: occurrences }
}

// ---------------------------------------------------------------------------
// Primality: a test that is wrong with a probability you choose
// ---------------------------------------------------------------------------

/**
 * Miller–Rabin: composite with certainty, prime with a probability you set.
 *
 * Each round that passes leaves at most a 1/4 chance that a composite slipped through, so k
 * rounds leave at most 4^-k. The number used in practice — "prime" after forty rounds — is a
 * number small enough to ignore and not zero, and the distinction matters to exactly nobody
 * except when it does. The tests here find the composites that fool a small number of rounds.
 */
export function isProbablyPrime(n: number, rounds = 8, seed = 1): boolean {
  if (!Number.isInteger(n) || n < 0) throw new RandomError('primality is for whole numbers')
  if (n < 2) return false
  for (const small of [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]) {
    if (n === small) return true
    if (n % small === 0) return false
  }

  let d = n - 1
  let r = 0
  while (d % 2 === 0) {
    d /= 2
    r += 1
  }

  const random = mulberry32(seed)
  for (let round = 0; round < rounds; round += 1) {
    const a = 2 + Math.floor(random() * (n - 3))
    let x = modPow(a, d, n)
    if (x === 1 || x === n - 1) continue
    let composite = true
    for (let i = 1; i < r; i += 1) {
      x = modMul(x, x, n)
      if (x === n - 1) {
        composite = false
        break
      }
    }
    if (composite) return false
  }
  return true
}

/** One round against one chosen base, which is how a liar is found. */
export function passesBase(n: number, base: number): boolean {
  if (n < 3 || n % 2 === 0) return n === 2
  let d = n - 1
  let r = 0
  while (d % 2 === 0) {
    d /= 2
    r += 1
  }
  let x = modPow(base, d, n)
  if (x === 1 || x === n - 1) return true
  for (let i = 1; i < r; i += 1) {
    x = modMul(x, x, n)
    if (x === n - 1) return true
  }
  return false
}

/** Trial division: the certain answer, for checking the probabilistic one against. */
export function isPrime(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) return false
  if (n % 2 === 0) return n === 2
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false
  return true
}

function modMul(a: number, b: number, m: number): number {
  // Products here can exceed 2^53, so multiply through BigInt rather than quietly losing bits.
  return Number((BigInt(a) * BigInt(b)) % BigInt(m))
}

function modPow(base: number, exponent: number, modulus: number): number {
  let result = 1
  let b = base % modulus
  let e = exponent
  while (e > 0) {
    if (e % 2 === 1) result = modMul(result, b, modulus)
    b = modMul(b, b, modulus)
    e = Math.floor(e / 2)
  }
  return result
}

// ---------------------------------------------------------------------------
// Shuffling, and the one-line mistake that ruins it
// ---------------------------------------------------------------------------

/** Fisher–Yates: swap each position with a uniformly chosen one at or before it. */
export function shuffle(values: readonly number[], seed = 1): number[] {
  const array = [...values]
  const random = mulberry32(seed)
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[array[i], array[j]] = [array[j]!, array[i]!]
  }
  return array
}

/**
 * The same loop choosing from the whole array instead of the prefix. Not a uniform shuffle.
 *
 * This is the single most common shuffling bug there is, it looks identical to the correct
 * version, and no test of the form "is it a permutation" can detect it. The only way to see it
 * is to run it many times and count how often each item lands in each position, which is what the
 * tests do: the bias is large and perfectly visible once you look for it.
 */
export function shuffleBiased(values: readonly number[], seed = 1): number[] {
  const array = [...values]
  const random = mulberry32(seed)
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * array.length)
    ;[array[i], array[j]] = [array[j]!, array[i]!]
  }
  return array
}

/** How often each value lands in each position, over many seeds: a shuffle's actual behaviour. */
export function positionCounts(
  shuffleWith: (values: readonly number[], seed: number) => number[],
  n: number,
  trials: number,
): number[][] {
  const values = Array.from({ length: n }, (_, i) => i)
  const counts = Array.from({ length: n }, () => Array.from<number>({ length: n }).fill(0))
  for (let seed = 1; seed <= trials; seed += 1) {
    const result = shuffleWith(values, seed)
    for (let position = 0; position < n; position += 1) counts[result[position]!]![position] += 1
  }
  return counts
}

/** The chi-squared statistic of a position table against perfect uniformity. */
export function chiSquared(counts: readonly (readonly number[])[], trials: number): number {
  const n = counts.length
  const expected = trials / n
  let total = 0
  for (const row of counts)
    for (const observed of row) total += (observed - expected) ** 2 / expected
  return total
}

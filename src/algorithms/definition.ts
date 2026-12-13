/**
 * What an algorithm is, using the oldest one that is still in use.
 *
 * Euclid's method for the greatest common divisor is about 2,300 years old, appears in Book VII
 * of the *Elements* as a geometric procedure on lengths, and is still the algorithm your
 * language's rational-number library uses. It is a good specimen for the definition because it
 * has all five of the properties Knuth lists — finiteness, definiteness, input, output,
 * effectiveness — and because each of those properties can be *made to fail* by a small change
 * to it, which is a better way to understand a definition than reading it.
 *
 * The module also carries the two cases where the definition bites:
 *
 *   - Collatz: a procedure that is definite, effective, and has never been proved finite. Nobody
 *     knows whether it is an algorithm. It is still in every textbook, which tells you something
 *     about how the word is used in practice.
 *   - Fibonacci: one function and four algorithms for it, whose costs differ by factors that no
 *     amount of faster hardware closes. "Same problem, different algorithm" is the whole subject,
 *     and this is the smallest example where the gap is absurd.
 */

import type { Counter } from './cost'

export class AlgorithmError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AlgorithmError'
  }
}

/**
 * Euclid's algorithm, in the form he wrote it: repeated subtraction.
 *
 * This is the original and it is not the one in your library, for a reason the counts show. The
 * remainder form below replaces a run of subtractions with one division, and a run of
 * subtractions can be a million long.
 */
export function subtractiveGcd(a: number, b: number, counter?: Counter): number {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a <= 0 || b <= 0) {
    throw new AlgorithmError(`the gcd here is of positive integers, not ${a} and ${b}`)
  }
  let x = a
  let y = b
  while (x !== y) {
    counter?.count('subtractions')
    if (x > y) x -= y
    else y -= x
  }
  return x
}

/** The same with division: the form every library uses. */
export function euclidGcd(a: number, b: number, counter?: Counter): number {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a <= 0 || b <= 0) {
    throw new AlgorithmError(`the gcd here is of positive integers, not ${a} and ${b}`)
  }
  let x = a
  let y = b
  while (y !== 0) {
    counter?.count('divisions')
    const remainder = x % y
    x = y
    y = remainder
  }
  return x
}

/**
 * Lamé's bound, 1844: the number of division steps is at most five times the digits of the
 * smaller number.
 *
 * This is the first running-time analysis of an algorithm in the history of mathematics, and it
 * is sharp in the sense that there are inputs that come close to it — consecutive Fibonacci
 * numbers, which is why they appear in the tests. It is also the first appearance of the idea
 * that an algorithm's cost is a function of the *size* of its input rather than of the input.
 */
export function lameBound(smaller: number): number {
  if (smaller < 1) throw new AlgorithmError('the bound is for a positive number')
  return 5 * String(smaller).length
}

/** The worst inputs for Euclid at a given size: two consecutive Fibonacci numbers. */
export function fibonacciPair(k: number): { a: number; b: number } {
  if (!Number.isInteger(k) || k < 2) throw new AlgorithmError('the pair starts at k = 2')
  let previous = 1
  let current = 1
  for (let i = 2; i <= k; i += 1) {
    const next = previous + current
    previous = current
    current = next
  }
  return { a: current, b: previous }
}

/** Where a greatest common divisor is actually used: putting a fraction in lowest terms. */
export function reduceFraction(
  numerator: number,
  denominator: number,
): { numerator: number; denominator: number } {
  if (denominator === 0) throw new AlgorithmError('a fraction with a zero denominator')
  const sign = denominator < 0 ? -1 : 1
  const top = Math.abs(numerator)
  const bottom = Math.abs(denominator)
  if (top === 0) return { numerator: 0, denominator: 1 }
  const divisor = euclidGcd(top, bottom)
  return {
    numerator: (sign * Math.sign(numerator) * top) / divisor,
    denominator: (bottom / divisor) * 1,
  }
}

export interface CollatzRun {
  start: number
  /** How many steps to reach 1. */
  steps: number
  /** The largest value the sequence passed through, which is not bounded by the start. */
  peak: number
  /** False if the cap was hit first: the procedure was stopped rather than finished. */
  reachedOne: boolean
}

/**
 * The Collatz procedure: halve an even number, triple an odd one and add one, repeat.
 *
 * Every start ever tried reaches 1. Nobody has proved that every start does, and the problem is
 * open after ninety years — Erdős said mathematics is not yet ready for it. The verification has
 * been pushed past 2.95 × 10²⁰ by distributed computation, which is evidence and is not a proof.
 *
 * It is in this module because of what it does to the definition of an algorithm. Finiteness is
 * one of the five requirements, and for this procedure finiteness is an open conjecture. So
 * either it is not an algorithm, or "algorithm" in ordinary use does not require a *proof* of
 * finiteness, only the absence of a known counterexample. The second is how the word is really
 * used, and it is worth knowing that about a word used this confidently.
 *
 * The cap is the honest part of the signature. A procedure that might not terminate cannot be
 * called from a web page without one, and a function that returns `reachedOne: false` is
 * reporting what it knows rather than hanging.
 */
export function collatz(start: number, cap = 10_000): CollatzRun {
  if (!Number.isInteger(start) || start < 1) {
    throw new AlgorithmError(`Collatz starts from a positive integer, not ${start}`)
  }
  let value = start
  let peak = start
  let steps = 0
  while (value !== 1 && steps < cap) {
    value = value % 2 === 0 ? value / 2 : 3 * value + 1
    if (value > peak) peak = value
    if (!Number.isSafeInteger(value)) {
      throw new AlgorithmError(`the sequence from ${start} left the exact integers at ${value}`)
    }
    steps += 1
  }
  return { start, steps, peak, reachedOne: value === 1 }
}

/** The start below a limit that takes the most steps, and the one that climbs highest. */
export function collatzRecords(limit: number): { longest: CollatzRun; highest: CollatzRun } {
  if (!Number.isInteger(limit) || limit < 1) throw new AlgorithmError('the limit is a positive integer')
  let longest = collatz(1)
  let highest = longest
  for (let start = 2; start <= limit; start += 1) {
    const run = collatz(start)
    if (run.steps > longest.steps) longest = run
    if (run.peak > highest.peak) highest = run
  }
  return { longest, highest }
}

/**
 * Fibonacci by the definition, which is the most expensive correct program in this repository.
 *
 * Exponential, and not in a way that waiting fixes: each call makes two more, so the number of
 * calls is itself about a Fibonacci number. The ratio to the iterative version is the clearest
 * demonstration there is that the algorithm matters more than the machine — no processor you can
 * buy closes a gap that multiplies by 1.6 for every step of n.
 */
export function fibonacciNaive(n: number, counter?: Counter): number {
  if (!Number.isInteger(n) || n < 0) throw new AlgorithmError('Fibonacci of a non-negative integer')
  counter?.count('calls')
  if (n < 2) return n
  return fibonacciNaive(n - 1, counter) + fibonacciNaive(n - 2, counter)
}

/** The same recursion with the answers remembered: exponential becomes linear by adding a map. */
export function fibonacciMemo(n: number, counter?: Counter): number {
  if (!Number.isInteger(n) || n < 0) throw new AlgorithmError('Fibonacci of a non-negative integer')
  const known = new Map<number, number>()
  const go = (k: number): number => {
    counter?.count('calls')
    if (k < 2) return k
    const cached = known.get(k)
    if (cached !== undefined) {
      counter?.count('hits')
      return cached
    }
    const value = go(k - 1) + go(k - 2)
    known.set(k, value)
    return value
  }
  return go(n)
}

/** The same again with no recursion and no map: two variables and a loop. */
export function fibonacciIterative(n: number, counter?: Counter): number {
  if (!Number.isInteger(n) || n < 0) throw new AlgorithmError('Fibonacci of a non-negative integer')
  let previous = 0
  let current = 1
  if (n === 0) return 0
  for (let i = 1; i < n; i += 1) {
    counter?.count('additions')
    const next = previous + current
    previous = current
    current = next
  }
  return current
}

/**
 * Fast doubling: Fibonacci in O(log n) arithmetic operations, exactly, with BigInt.
 *
 * From the identities F(2k) = F(k)·(2F(k+1) − F(k)) and F(2k+1) = F(k+1)² + F(k)². Included
 * because it breaks the assumption the first three invite — that the iterative version is the
 * end of the story. There is a fourth algorithm for the same function, it is logarithmic rather
 * than linear, and it computes F(1000) exactly, which none of the others can.
 */
export function fibonacciFast(n: number, counter?: Counter): bigint {
  if (!Number.isInteger(n) || n < 0) throw new AlgorithmError('Fibonacci of a non-negative integer')
  const go = (k: number): [bigint, bigint] => {
    counter?.count('calls')
    if (k === 0) return [0n, 1n]
    const [a, b] = go(Math.floor(k / 2))
    counter?.count('multiplications', 3)
    const c = a * (2n * b - a)
    const d = a * a + b * b
    return k % 2 === 0 ? [c, d] : [d, c + d]
  }
  return go(n)[0]
}

/**
 * The largest Fibonacci number a double holds exactly, found rather than quoted.
 *
 * The iterative version adds two doubles, so it is exact only while the result fits in 53 bits of
 * mantissa. Past that it keeps returning numbers — plausible, even-looking numbers — that are not
 * Fibonacci numbers. The check compares against the BigInt computation, which is exact, and the
 * comparison has to be done in BigInt: converting the exact value to a double and comparing
 * doubles compares two roundings of the same number and reports agreement that is not there.
 */
export function largestExactFibonacci(): { index: number; value: bigint } {
  for (let n = 1; n < 400; n += 1) {
    const exact = fibonacciFast(n)
    const asDouble = fibonacciIterative(n)
    if (!Number.isSafeInteger(asDouble) || BigInt(asDouble) !== exact) {
      const index = n - 1
      return { index, value: fibonacciFast(index) }
    }
  }
  throw new AlgorithmError('every Fibonacci number up to 400 was exact, which cannot be')
}

/**
 * The four Fibonacci algorithms at one n, side by side.
 *
 * `naive` is left out above n = 30 deliberately: the page runs this in the reader's browser, and
 * at n = 40 the naive version is about 300 million calls. Refusing is better behaviour than a
 * frozen tab, and the refusal is itself the measurement.
 */
export interface FibonacciRow {
  algorithm: 'naive' | 'memo' | 'iterative' | 'fast doubling'
  operations: number
  value: string
  skipped: boolean
}

export function compareFibonacci(n: number, naiveLimit = 30): FibonacciRow[] {
  const rows: FibonacciRow[] = []
  const run = (
    algorithm: FibonacciRow['algorithm'],
    go: (counter: Counter) => number | bigint,
  ): void => {
    const counter = new CounterLike()
    const value = go(counter as unknown as Counter)
    rows.push({ algorithm, operations: counter.total(), value: String(value), skipped: false })
  }

  if (n <= naiveLimit) run('naive', (counter) => fibonacciNaive(n, counter))
  else rows.push({ algorithm: 'naive', operations: NaN, value: '—', skipped: true })

  run('memo', (counter) => fibonacciMemo(n, counter))
  run('iterative', (counter) => fibonacciIterative(n, counter))
  run('fast doubling', (counter) => fibonacciFast(n, counter))
  return rows
}

/**
 * A local counter, so this module does not import the class it only needs the shape of.
 *
 * Kept private and deliberately minimal: `compareFibonacci` wants one number out of a run, and
 * importing the real `Counter` for that would make `cost.ts` and this module mutually dependent
 * through their types for no gain. The cast above is the price, and it is confined to one place.
 */
class CounterLike {
  private sum = 0
  count(_kind: string, amount = 1): void {
    this.sum += amount
  }
  total(): number {
    return this.sum
  }
}

/**
 * A procedure that is definite, finite and useless: it computes nothing you asked for.
 *
 * Here to complete the definition from the other side. Knuth's five properties are necessary and
 * nowhere near sufficient — this satisfies all five and is not an algorithm *for* anything,
 * because no output of it answers a question. "Algorithm" is a word about a problem and a
 * procedure together, which is why the lessons on this site are organised by problem.
 */
export function pointlessButValid(input: readonly number[]): number {
  let total = 0
  // The linter's erasing-op rule fires here and it is right: this expression is always zero.
  // Silenced rather than rewritten because the uselessness is the subject — a procedure can meet
  // every clause of the definition and still answer nothing — and a linter catching it is a
  // nice demonstration that uselessness is detectable where non-termination is not.
  // oxlint-disable-next-line erasing-op
  for (const value of input) total += value * 0
  return total
}

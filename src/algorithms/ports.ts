/**
 * The same algorithm twice, and what the second writing finds.
 *
 * Every other module here measures an algorithm. This one measures the act of moving one between
 * two languages, which is a different kind of experiment and answers a different question. The
 * question is whether the numbers the other ten lessons quote are facts about the algorithms or
 * facts about JavaScript — and the only way to find out is to write all of them again somewhere
 * else and diff the output.
 *
 * That is what the C# port in `csharp/` is for. Eleven modules, written a second time against the
 * same seeded generator, each one probed before it was trusted: a throwaway test in both
 * languages printing the same lines, diffed character by character.
 *
 * The answer is that every count, every ratio and every fitted exponent in this site is a fact
 * about the algorithm. Not one of them came out differently. Of the eleven probes, nine printed
 * byte-identical lines; the other two differed in one printed digit and in two, and both of those
 * are the same rounding rule rather than any measurement. Seven modules nonetheless turned
 * something up, because a divergence need not be a disagreement about a number: it can be a
 * library that behaves differently, a type that reaches further, a stack that is a different
 * size, or an ordering one language guarantees and the other does not.
 *
 * All six are collected here. Two can be reproduced in JavaScript, because what C# does
 * differently can be written out: half-to-even rounding is a short function and a 32-bit
 * wraparound is one `>>> 0`. Those two are computed below rather than quoted, and the lesson
 * shows both columns. The other four have no form in JavaScript at all, and are recorded with the
 * name of the C# test that measured them — the principle the frontier module follows for results
 * nobody can run: a checkable citation beats an imitation.
 *
 * One thing this module deliberately does not do is claim the port proves the implementations
 * correct. Two implementations of the same mistake agree perfectly. What a clean diff rules out
 * is narrower and still worth having: that a number got its value from the language it was
 * computed in.
 */

import { bloomFalseRate } from './random'

export class PortsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PortsError'
  }
}

// ---------------------------------------------------------------------------
// The library sort, where one language has one answer and the other has three
// ---------------------------------------------------------------------------

/** A key to sort on and a tag to notice reordering by. */
export interface Tagged {
  key: number
  tag: number
}

/**
 * Eight items over three distinct keys, tagged with the order they arrived in.
 *
 * The tag is kept outside the compared value on purpose. The first stability test written for
 * the sorting module folded the tag into the key, which made every element distinct and reported
 * that all seven algorithms were stable — heapsort included. A stability test that cannot fail
 * is the easiest test in this subject to write by accident.
 */
export function taggedInput(): Tagged[] {
  return [
    { key: 2, tag: 0 },
    { key: 1, tag: 1 },
    { key: 2, tag: 2 },
    { key: 3, tag: 3 },
    { key: 1, tag: 4 },
    { key: 2, tag: 5 },
    { key: 3, tag: 6 },
    { key: 1, tag: 7 },
  ]
}

/** Whether a sort left equal keys in the order it was given them. */
export function keepsOrderOfEquals(sort: (values: Tagged[]) => Tagged[]): boolean {
  const sorted = sort(taggedInput())
  for (let i = 1; i < sorted.length; i += 1) {
    const previous = sorted[i - 1]!
    const current = sorted[i]!
    if (previous.key > current.key) throw new PortsError('that sort does not sort')
    if (previous.key === current.key && previous.tag > current.tag) return false
  }
  return true
}

/**
 * The built-in sort, which ES2019 requires to be stable.
 *
 * Before ES2019 it was implementation-defined and V8 used an unstable quicksort above sixteen
 * elements, so this answer is younger than a lot of the code relying on it.
 */
export function builtInSort(values: Tagged[]): Tagged[] {
  return [...values].sort((a, b) => a.key - b.key)
}

/**
 * The three sorts C# offers, as this project measured them.
 *
 * `run` is the C# expression; `stable` is what `BuiltInKeepsOrderOfEquals` found. The two
 * unstable ones are the two that look like the obvious default, and the reordering they do is
 * invisible in the sorted keys: the sequence 1,1,1,2,2,2,3,3 comes back from all three.
 */
export const CSHARP_SORTS: readonly { run: string; stable: boolean }[] = [
  { run: 'Array.Sort(keys)', stable: false },
  { run: 'list.Sort(byKey)', stable: false },
  { run: 'items.OrderBy(byKey)', stable: true },
]

// ---------------------------------------------------------------------------
// Rounding, which appeared four times in one port
// ---------------------------------------------------------------------------

/** Round half away from zero, which is what `Math.round` and `toFixed` do. */
export function roundHalfUp(value: number, digits = 0): number {
  const scale = 10 ** digits
  const scaled = value * scale
  return (scaled < 0 ? -Math.floor(-scaled + 0.5) : Math.floor(scaled + 0.5)) / scale
}

/**
 * Round half to even, which is what `Math.Round` and `F2` do.
 *
 * Written out rather than cited, so the C# column of the table below is computed here and can be
 * checked against the C# tests instead of copied from them. It is also the reason this divergence
 * is fixable at all: where a count must match across the port, the rule gets written as
 * `floor(x + 0.5)` and neither language's default is used.
 */
export function roundHalfEven(value: number, digits = 0): number {
  const scale = 10 ** digits
  const scaled = value * scale
  const floor = Math.floor(scaled)
  const remainder = scaled - floor
  if (remainder > 0.5) return (floor + 1) / scale
  if (remainder < 0.5) return floor / scale
  return (floor % 2 === 0 ? floor : floor + 1) / scale
}

export interface RoundingCase {
  /** The exact value, as a fraction, so the reader can see it is a midpoint. */
  fraction: string
  value: number
  digits: number
  /** Where in the port this one turned up. */
  where: string
}

/**
 * The four places a midpoint reached a rounding rule during the port.
 *
 * Every value here is exactly representable in binary and lands exactly halfway at the number of
 * digits asked for, which is the only condition under which the two rules differ at all. That is
 * why this difference survives a test suite: the inputs that expose it are a measure-zero set,
 * and three of these four were found by a diff rather than by a failure.
 */
export const ROUNDING_CASES: readonly RoundingCase[] = [
  { fraction: '5/2', value: 2.5, digits: 0, where: 'the graph generator’s edge count' },
  { fraction: '17/8', value: 2.125, digits: 2, where: 'the greedy cover’s ratio at k = 16' },
  { fraction: '9/16', value: 0.5625, digits: 3, where: 'the best compression ratio at 16 bits' },
  { fraction: '65/16', value: 4.0625, digits: 3, where: 'the worst compression ratio at 16 bits' },
]

// ---------------------------------------------------------------------------
// The integer ceiling, which is the one divergence with no JavaScript side
// ---------------------------------------------------------------------------

/** The iterative Fibonacci in doubles, which is what every number type JavaScript has gives. */
export function fibonacciDouble(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new PortsError('Fibonacci starts at zero')
  let previous = 0
  let current = 1
  for (let i = 0; i < n; i += 1) [previous, current] = [current, previous + current]
  return previous
}

/** The same loop in exact integers, for deciding where the first one stops being right. */
export function fibonacciExact(n: number): bigint {
  if (!Number.isInteger(n) || n < 0) throw new PortsError('Fibonacci starts at zero')
  let previous = 0n
  let current = 1n
  for (let i = 0; i < n; i += 1) [previous, current] = [current, previous + current]
  return previous
}

export interface Ceiling {
  /** The last index the double gets exactly right. */
  lastExact: number
  lastExactValue: number
  /** What the double says at the next index, and what the answer is. */
  firstWrong: number
  said: number
  shouldHaveSaid: bigint
  shortBy: bigint
}

/**
 * Where the double stops being exact, found by comparing against the exact loop.
 *
 * Comparing two doubles cannot find this, which is how the sorting module's first version of this
 * test was wrong: `fibonacciIterative(n) === fibonacciIterative(n - 1) + fibonacciIterative(n - 2)`
 * compares two roundings of the same number and holds long after both are wrong.
 */
export function doubleCeiling(): Ceiling {
  for (let n = 1; n < 200; n += 1) {
    const exact = fibonacciExact(n)
    if (BigInt(fibonacciDouble(n)) !== exact) {
      return {
        lastExact: n - 1,
        lastExactValue: fibonacciDouble(n - 1),
        firstWrong: n,
        said: fibonacciDouble(n),
        shouldHaveSaid: exact,
        shortBy: exact - BigInt(fibonacciDouble(n)),
      }
    }
  }
  throw new PortsError('a double cannot be exact that far')
}

// ---------------------------------------------------------------------------
// The stack, which is a property of the machine and not of the program
// ---------------------------------------------------------------------------

/**
 * How deep plain recursion goes in this engine before it is stopped.
 *
 * Measured rather than assumed, and reported rather than asserted to a number: it depends on the
 * engine, on the size of a frame and on what is already on the stack when the count starts. This
 * bare function reached 12,501 under Node while the tree-height recursion in the structures
 * lesson dies below 10,000 on the same machine, which is the same fact seen twice — a frame with
 * more in it fits less often. So the number a reader sees below is their engine's, not a constant,
 * and the two sides of the comparison are frames of different sizes.
 *
 * What does not depend on any of that is the part worth the lesson: in V8 the limit arrives as a
 * `RangeError`, which is an exception like any other and can be caught, counted and recovered
 * from — this function does exactly that and returns a number. .NET's `StackOverflowException`
 * cannot be caught at all. There is no `try` that survives it; the process ends. Which is why the
 * ported tree height asks `EnsureSufficientExecutionStack` before descending instead of handling
 * a failure after it.
 */
export function recursionDepth(): number {
  let depth = 0
  const descend = (): void => {
    depth += 1
    descend()
  }
  try {
    descend()
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
  return depth
}

// ---------------------------------------------------------------------------
// The Bloom sum that left 32 bits
// ---------------------------------------------------------------------------

export interface BloomRun {
  load: number
  falsePositives: number
  rate: number
  /** The largest value the position sum reached, against the 32-bit ceiling. */
  largestSum: number
}

/**
 * The filter from the randomness lesson, with the position sum either widened or wrapped.
 *
 * `h1 + i·h2 + i²` is the standard Kirsch–Mitzenmacher combination. Each hash is forced back to
 * 32 bits with `>>> 0`; the combination is not, and in JavaScript it does not need to be, because
 * a double holds it exactly. In C# the same line written over `uint` wraps at 2³² and builds a
 * different filter — not a broken one, a different one, which is worse, because every test of a
 * Bloom filter's guarantee still passes.
 */
export function bloomRun(wrap: boolean, size = 10_000, hashes = 7, items = 1000): BloomRun {
  const bits = new Uint8Array(size)
  let largestSum = 0

  const positions = (value: string): number[] => {
    let h1 = 0x811c9dc5
    let h2 = 0x01000193
    for (let i = 0; i < value.length; i += 1) {
      h1 = Math.imul(h1 ^ value.charCodeAt(i), 0x01000193) >>> 0
      h2 = Math.imul(h2 + value.charCodeAt(i), 0x85ebca6b) >>> 0
    }
    return Array.from({ length: hashes }, (_, i) => {
      const sum = h1 + i * h2 + i * i
      if (sum > largestSum) largestSum = sum
      return (wrap ? sum >>> 0 : sum) % size
    })
  }

  for (let i = 0; i < items; i += 1) for (const at of positions(`item-${i}`)) bits[at] = 1
  let set = 0
  for (const bit of bits) if (bit === 1) set += 1

  let falsePositives = 0
  for (let i = 0; i < 10_000; i += 1)
    if (positions(`absent-${i}`).every((at) => bits[at] === 1)) falsePositives += 1

  return { load: set / size, falsePositives, rate: falsePositives / 10_000, largestSum }
}

/** The textbook rate the randomness lesson compares against, re-exported so the table can quote it. */
export const textbookRate = bloomFalseRate

// ---------------------------------------------------------------------------
// The port itself, as a table
// ---------------------------------------------------------------------------

/** What kind of thing differed, which is never the algorithm. */
export type Cause = 'none' | 'library' | 'rounding' | 'type' | 'machine' | 'arithmetic'

export interface PortModule {
  id: string
  cause: Cause
  /** Whether the two probes printed different lines, as opposed to differing in some other way. */
  printedDifferently: boolean
  /** What differed, or what the agreement was strongest about. */
  note: string
}

/**
 * The eleven modules, in the order they were ported.
 *
 * `cause: 'none'` does not mean nothing had to be decided. The dynamic module is the clean case
 * that most depended on a decision: every one of its sorts had to be `OrderBy`, because the
 * scheduling counterexamples turn on how ties are broken, and reaching for the obvious
 * `List<T>.Sort` would have changed the failure rates rather than failed a test.
 */
export const PORT_MODULES: readonly PortModule[] = [
  { id: 'cost', cause: 'none', printedDifferently: false, note: 'the generator’s stream, asserted by its IEEE-754 bits' },
  { id: 'sorting', cause: 'library', printedDifferently: false, note: 'one stable library sort against three that disagree' },
  { id: 'definition', cause: 'type', printedDifferently: false, note: 'F(78) in a double against F(92) in a checked long' },
  { id: 'structures', cause: 'machine', printedDifferently: false, note: 'the same recursion dies below 10,000 frames and survives 14,834' },
  { id: 'graphs', cause: 'rounding', printedDifferently: false, note: 'Math.round against Math.Round, in the edge-count rule' },
  { id: 'strings', cause: 'none', printedDifferently: false, note: 'the same 19,999 characters and the same 172 occurrences of “the”' },
  { id: 'dynamic', cause: 'none', printedDifferently: false, note: 'all 24 lines, and only because every sort is OrderBy' },
  { id: 'hard', cause: 'rounding', printedDifferently: true, note: '2.125 printed as 2.13 and as 2.12; three orderings kept by hand' },
  { id: 'random', cause: 'arithmetic', printedDifferently: false, note: 'a position sum that wraps at 2³² where a double held it exactly' },
  { id: 'limits', cause: 'rounding', printedDifferently: true, note: '9/16 and 65/16 printed two ways; 45 of 47 lines identical' },
  { id: 'frontier', cause: 'none', printedDifferently: false, note: 'forty-three lines, forty-three matches' },
]

export interface Divergence {
  id: string
  /**
   * Whether what C# does can be computed here, so the page shows both columns rather than one.
   *
   * Two of the six can: half-to-even rounding is a short function, and a 32-bit wraparound is one
   * `>>> 0`. The other four cannot be reproduced in JavaScript on any terms — an unstable
   * introsort, a checked overflow, an unordered dictionary and a different thread's stack — and
   * are cited instead.
   */
  reproduced: boolean
  /** The C# test that measured it. Each name is a `[Fact]` in `csharp/Algorithm.Core.Tests`. */
  test: string
}

/**
 * The six divergences, and whether this page can show each one or only cite it.
 *
 * Citing is not a weaker claim than showing, as long as the citation is checkable: every name
 * below is a test in this repository, each asserts the number this lesson quotes for it, and the
 * suite is run before every publish. What a citation cannot do is let a reader move a slider.
 */
export const DIVERGENCES: readonly Divergence[] = [
  { id: 'sort', reproduced: false, test: 'ButTheStandardLibraryIsWhereTheTwoLanguagesActuallyDiffer' },
  { id: 'rounding', reproduced: true, test: 'AndTheWorstCaseIsFourTimesLongerWhichIsThePriceOfTheBestBeingHalf' },
  { id: 'bloom', reproduced: true, test: 'AndItsRealFalsePositiveRateIsNearlyThreeTimesWhatTheFormulaPromises' },
  { id: 'order', reproduced: false, test: 'TheTwoApproximationIsWorseThanTheRuleWithNoGuaranteeAtAll' },
  { id: 'integer', reproduced: false, test: 'ButTheCheckedLongGetsFourteenMoreTermsAndThenSaysSo' },
  { id: 'stack', reproduced: false, test: 'AndTheRecursiveHeightSurvivesInCSharpTheTreeThatBreaksItInTypeScript' },
]

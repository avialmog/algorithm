/**
 * Sorting, which is where asymptotics were invented and where they mislead most often.
 *
 * Seven algorithms for one problem, all instrumented, because sorting is the only place in this
 * subject where every interesting question has a measurable answer:
 *
 *   - How much work does it do? Count the comparisons.
 *   - How little *could* any algorithm do? log₂(n!), which is a theorem, not an estimate.
 *   - Does the input matter? Sort the same data sorted, reversed and shuffled.
 *   - Do comparisons predict time? They do not, and the gap is measurable here too.
 *   - Can the lower bound be beaten? Yes, by not comparing — and the price is visible.
 *
 * Comparisons and moves are counted separately and never added together. They are the two
 * resources sorting spends, they trade off against each other, and an algorithm is chosen by
 * which of the two is expensive in your case: selection sort is the worst algorithm here by
 * comparisons and the best by moves, and if a move means writing a row to disk it wins.
 */

import type { Counter } from './cost'

export class SortError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SortError'
  }
}

/**
 * A sorter, with an optional key.
 *
 * The key exists for one reason: stability cannot be tested without it. A stability test needs
 * elements that are *equal to the sort* and *distinguishable to the test*, and if the sorter
 * compares the whole number then encoding a tag into it makes the elements unequal and every
 * algorithm passes — which is exactly what happened here the first time, with heapsort and
 * selection sort both reported as stable. With a key, the comparison sees `key(x)` and the test
 * sees the whole number, which is the distinction the property is about.
 *
 * For every other use the key is the identity and the counts are unchanged.
 */
export type Sorter = (
  values: readonly number[],
  counter?: Counter,
  keyOf?: (value: number) => number,
) => number[]

const identity = (value: number): number => value

/** A comparison that reports itself. Everything here goes through it, so the counts are honest. */
function less(a: number, b: number, counter?: Counter, keyOf: (value: number) => number = identity): boolean {
  counter?.count('comparisons')
  return keyOf(a) < keyOf(b)
}

/**
 * Insertion sort: quadratic, and the one every library falls back to for small inputs.
 *
 * Adaptive — on nearly sorted input the inner loop does not run, so it costs n−1 comparisons and
 * no moves at all. That is the property that keeps it in production libraries half a century
 * after it was superseded asymptotically, and it is invisible in the O(n²).
 */
export const insertionSort: Sorter = (values, counter, keyOf) => {
  const items = [...values]
  for (let i = 1; i < items.length; i += 1) {
    const current = items[i]!
    let j = i - 1
    while (j >= 0 && less(current, items[j]!, counter, keyOf)) {
      items[j + 1] = items[j]!
      counter?.count('moves')
      j -= 1
    }
    if (j + 1 !== i) counter?.count('moves')
    items[j + 1] = current
  }
  return items
}

/**
 * Selection sort: always exactly n(n−1)/2 comparisons, and never more than n−1 swaps.
 *
 * The comparison count does not depend on the input at all — sorted, reversed or shuffled, it is
 * the same number, which makes it the one algorithm here with no best case. In exchange it makes
 * the fewest moves of anything in this module, and that is a real reason to choose it: moves are
 * what cost when the elements are large.
 */
export const selectionSort: Sorter = (values, counter, keyOf) => {
  const items = [...values]
  for (let i = 0; i < items.length; i += 1) {
    let smallest = i
    for (let j = i + 1; j < items.length; j += 1) {
      if (less(items[j]!, items[smallest]!, counter, keyOf)) smallest = j
    }
    if (smallest !== i) {
      ;[items[i], items[smallest]] = [items[smallest]!, items[i]!]
      counter?.count('moves', 2)
    }
  }
  return items
}

/** Bubble sort with the early exit, which makes it adaptive and does not make it good. */
export const bubbleSort: Sorter = (values, counter, keyOf) => {
  const items = [...values]
  for (let pass = 0; pass < items.length; pass += 1) {
    let swapped = false
    for (let j = 0; j + 1 < items.length - pass; j += 1) {
      if (less(items[j + 1]!, items[j]!, counter, keyOf)) {
        ;[items[j], items[j + 1]] = [items[j + 1]!, items[j]!]
        counter?.count('moves', 2)
        swapped = true
      }
    }
    if (!swapped) break
  }
  return items
}

/** Merge sort: n log n always, stable always, and it allocates a second array. */
export const mergeSort: Sorter = (values, counter, keyOf) => {
  const items = [...values]
  if (items.length < 2) return items
  const buffer = Array.from<number>({ length: items.length })

  const merge = (low: number, middle: number, high: number): void => {
    for (let i = low; i <= high; i += 1) buffer[i] = items[i]!
    let left = low
    let right = middle + 1
    for (let i = low; i <= high; i += 1) {
      if (left > middle) items[i] = buffer[right++]!
      else if (right > high) items[i] = buffer[left++]!
      else if (less(buffer[right]!, buffer[left]!, counter, keyOf)) items[i] = buffer[right++]!
      else items[i] = buffer[left++]!
      counter?.count('moves')
    }
  }

  const sort = (low: number, high: number): void => {
    if (low >= high) return
    const middle = low + ((high - low) >> 1)
    sort(low, middle)
    sort(middle + 1, high)
    // The check that makes merge sort adaptive to a sorted input: if the last of the left run is
    // already below the first of the right, the merge is a copy. One comparison, and it turns
    // n log n into n on data that was already in order.
    if (less(items[middle + 1]!, items[middle]!, counter, keyOf)) merge(low, middle, high)
  }

  sort(0, items.length - 1)
  return items
}

/** Heap sort: n log n, in place, and it makes a mess of the cache. */
export const heapSort: Sorter = (values, counter, keyOf) => {
  const items = [...values]
  const n = items.length

  const sift = (start: number, end: number): void => {
    let root = start
    for (;;) {
      const child = 2 * root + 1
      if (child > end) return
      let swap = root
      if (less(items[swap]!, items[child]!, counter, keyOf)) swap = child
      if (child + 1 <= end && less(items[swap]!, items[child + 1]!, counter, keyOf)) swap = child + 1
      if (swap === root) return
      ;[items[root], items[swap]] = [items[swap]!, items[root]!]
      counter?.count('moves', 2)
      root = swap
    }
  }

  for (let start = (n - 2) >> 1; start >= 0; start -= 1) sift(start, n - 1)
  for (let end = n - 1; end > 0; end -= 1) {
    ;[items[0], items[end]] = [items[end]!, items[0]!]
    counter?.count('moves', 2)
    sift(0, end - 1)
  }
  return items
}

/** Quicksort with the median of three as the pivot: the usual choice, and the reason why. */
export const quickSort: Sorter = (values, counter, keyOf) =>
  quicksortWith(values, 'median of three', counter, keyOf)

/** Quicksort with the last element as the pivot: the textbook version, and a trap. */
export const quickSortLastPivot: Sorter = (values, counter, keyOf) =>
  quicksortWith(values, 'last', counter, keyOf)

function quicksortWith(
  values: readonly number[],
  pivot: 'last' | 'median of three',
  counter?: Counter,
  keyOf?: (value: number) => number,
): number[] {
  const items = [...values]

  const swap = (i: number, j: number): void => {
    if (i === j) return
    ;[items[i], items[j]] = [items[j]!, items[i]!]
    counter?.count('moves', 2)
  }

  const choose = (low: number, high: number): void => {
    if (pivot === 'last') return
    // Median of three, moved to the end: the cheapest defence there is against sorted input,
    // and it turns the quadratic case from "the commonest input" into "an input somebody built
    // on purpose".
    const middle = low + ((high - low) >> 1)
    if (less(items[middle]!, items[low]!, counter, keyOf)) swap(low, middle)
    if (less(items[high]!, items[low]!, counter, keyOf)) swap(low, high)
    if (less(items[high]!, items[middle]!, counter, keyOf)) swap(middle, high)
    swap(middle, high)
  }

  const sort = (low: number, high: number): void => {
    if (low >= high) return
    choose(low, high)
    const value = items[high]!
    let store = low
    for (let i = low; i < high; i += 1) {
      if (less(items[i]!, value, counter, keyOf)) {
        swap(i, store)
        store += 1
      }
    }
    swap(store, high)
    sort(low, store - 1)
    sort(store + 1, high)
  }

  // Recursion depth is the one thing a counter does not catch and a stack overflow does: the
  // last-pivot form on sorted input recurses n deep. The guard is a real limit of the
  // implementation and is reported as one rather than left to crash the page.
  if (items.length > 20_000 && pivot === 'last') {
    throw new SortError('the last-pivot form recurses once per element and will overflow here')
  }
  sort(0, items.length - 1)
  return items
}

/**
 * Counting sort: linear, and it never compares two elements.
 *
 * Here because of what it does to the lower bound. log₂(n!) is a proof about *comparison* sorts,
 * so an algorithm that looks at the values themselves is not bound by it — and this one sorts a
 * million small integers in one pass over the data and one over the range. The price is in the
 * signature: it needs to know the range in advance, and it allocates proportionally to it. Sort
 * a thousand numbers spread over a billion and it allocates a billion slots.
 */
export function countingSort(
  values: readonly number[],
  range: { low: number; high: number },
  counter?: Counter,
): number[] {
  if (!Number.isInteger(range.low) || !Number.isInteger(range.high) || range.high < range.low) {
    throw new SortError(`a counting sort needs an integer range, not ${range.low}..${range.high}`)
  }
  const width = range.high - range.low + 1
  if (width > 5_000_000) throw new SortError(`a range of ${width} would allocate more than it sorts`)

  const tally = Array.from<number>({ length: width }).fill(0)
  for (const value of values) {
    if (!Number.isInteger(value) || value < range.low || value > range.high) {
      throw new SortError(`${value} is outside the declared range`)
    }
    tally[value - range.low] += 1
    counter?.count('tallies')
  }

  const out: number[] = []
  for (let i = 0; i < width; i += 1) {
    for (let k = 0; k < tally[i]!; k += 1) {
      out.push(i + range.low)
      counter?.count('moves')
    }
  }
  return out
}

/**
 * The information-theoretic lower bound: log₂(n!) comparisons, exactly.
 *
 * A comparison sort is a decision tree whose leaves are the n! possible orderings, and a binary
 * tree with n! leaves has depth at least log₂(n!). That is the whole proof, and it is the reason
 * this is a *bound* rather than a conjecture: no cleverness can get under it, because the
 * algorithm has to be able to distinguish n! cases and each comparison distinguishes two.
 *
 * Computed through a log-gamma so it stays finite past n = 170, where n! itself overflows a
 * double — the bound for a million elements is a perfectly ordinary number (about 18.5 million)
 * even though the factorial it comes from has five and a half million digits.
 */
export function lowerBound(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new SortError(`the bound is for a count, not ${n}`)
  if (n < 2) return 0
  let total = 0
  for (let k = 2; k <= Math.min(n, 1000); k += 1) total += Math.log2(k)
  if (n <= 1000) return total
  // Stirling for the rest, in bits: ln n! ≈ n ln n − n + ½ln(2πn).
  const ln = n * Math.log(n) - n + 0.5 * Math.log(2 * Math.PI * n) + 1 / (12 * n)
  return ln / Math.LN2
}

export interface SortRun {
  algorithm: string
  comparisons: number
  moves: number
  /** Comparisons as a multiple of the information-theoretic minimum. */
  ofOptimal: number
  sorted: boolean
  stable?: boolean
}

export const SORTERS: Readonly<Record<string, Sorter>> = {
  insertion: insertionSort,
  selection: selectionSort,
  bubble: bubbleSort,
  merge: mergeSort,
  heap: heapSort,
  quick: quickSort,
  'quick (last pivot)': quickSortLastPivot,
}

/** Check a result rather than trust it: every sorter here is verified on every run. */
export function isSorted(values: readonly number[]): boolean {
  for (let i = 1; i < values.length; i += 1) {
    if (values[i]! < values[i - 1]!) return false
  }
  return true
}

/**
 * Run every sorter on one input and report what each spent.
 *
 * `only` narrows the table, and it exists because of a measurement: the last-pivot quicksort
 * refuses above 20,000 elements, and showing that refusal through the full table means running
 * selection sort on 30,000 elements first — 450 million comparisons, 25 seconds, and a page that
 * appears to have hung. The quadratic three and the n log n three cannot be exercised at the
 * same sizes, which is itself the thing this module is about.
 */
export function compareSorters(
  input: readonly number[],
  CounterClass: new () => Counter,
  only?: readonly string[],
): SortRun[] {
  const bound = lowerBound(input.length)
  const chosen = Object.entries(SORTERS).filter(([name]) => !only || only.includes(name))
  if (chosen.length === 0) throw new SortError(`no sorter matches ${only?.join(', ')}`)
  return chosen.map(([algorithm, sort]) => {
    const counter = new CounterClass()
    let sorted: number[]
    try {
      sorted = sort(input, counter)
    } catch {
      return { algorithm, comparisons: NaN, moves: NaN, ofOptimal: NaN, sorted: false }
    }
    const comparisons = counter.get('comparisons')
    return {
      algorithm,
      comparisons,
      moves: counter.get('moves'),
      ofOptimal: bound === 0 ? 1 : comparisons / bound,
      sorted: isSorted(sorted),
    }
  })
}

/** The three shapes of input that make the best, worst and average case visible. */
export function inputOf(kind: 'sorted' | 'reversed' | 'shuffled' | 'few unique', n: number): number[] {
  if (!Number.isInteger(n) || n < 0) throw new SortError('an input needs a whole size')
  const sorted = Array.from({ length: n }, (_, i) => i)
  if (kind === 'sorted') return sorted
  if (kind === 'reversed') return sorted.reverse()
  if (kind === 'few unique') return sorted.map((i) => i % 5)

  // A fixed shuffle rather than Math.random, so a count quoted in the prose is the count a reader
  // sees. The generator is the same mulberry32 used across these projects: 32-bit integer
  // arithmetic, identical in every language and in every run.
  let state = 0x9e3779b9
  const random = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = sorted.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[sorted[i], sorted[j]] = [sorted[j]!, sorted[i]!]
  }
  return sorted
}

/**
 * Whether a sort kept equal keys in their original order.
 *
 * Checked by sorting pairs and looking at the second component, which is the only way to check
 * it: stability is not a property of the output values, it is a property of which equal element
 * ended up where, and a sorted array of numbers has thrown that information away.
 */
export function keepsOrderOfEquals(sort: Sorter, n = 40): boolean {
  // (key, tag) encoded in one number: the key is the thousands and the tag is the remainder. The
  // sorter is told to compare the key only, so the tags are genuinely equal as far as it is
  // concerned, and a tag out of order within one key is a reordering of equal elements.
  //
  // Encoding the tag into the compared value instead — which is how this was written first —
  // makes every element distinct, so there are no equal elements to reorder and every algorithm
  // passes. Selection sort and heapsort both came back "stable", which is how the fault was
  // found: a test that cannot fail is not evidence.
  const encoded = Array.from({ length: n }, (_, i) => (i % 3) * 1000 + i)
  const sorted = sort(encoded, undefined, (value) => Math.floor(value / 1000))
  for (let i = 1; i < sorted.length; i += 1) {
    const previous = sorted[i - 1]!
    const current = sorted[i]!
    if (Math.floor(previous / 1000) === Math.floor(current / 1000) && current < previous) {
      return false
    }
  }
  return true
}

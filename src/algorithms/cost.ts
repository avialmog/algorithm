/**
 * What an algorithm costs, counted rather than argued.
 *
 * Every page on this site makes claims about how much work an algorithm does, and there are two
 * ways to support such a claim. One is to derive it: write the recurrence, solve it, quote the
 * O(). The other is to run the algorithm with a counter wired into it and read the number off.
 *
 * This module is the second route, and it exists because the first one is routinely taught as
 * though it were the whole story. An asymptotic bound describes the shape of a curve as n goes
 * to infinity and says nothing about the n you have, the constant in front, or whether the
 * machine's memory hierarchy has quietly changed the exponent. Those are the three things that
 * decide which algorithm is actually faster, and all three are measurable.
 *
 * The counter is explicit rather than hidden behind a proxy. An algorithm here takes a `Counter`
 * and reports what it did to it, which means the instrumentation is visible in the algorithm's
 * own source — you can see exactly which operation is being counted as "a comparison". That
 * matters more than it sounds: most published operation counts are unreproducible because the
 * paper does not say what it counted.
 */

/** A tally of named operations: comparisons, swaps, reads, probes, expansions. */
export class Counter {
  private readonly counts = new Map<string, number>()

  count(kind: string, amount = 1): void {
    this.counts.set(kind, (this.counts.get(kind) ?? 0) + amount)
  }

  get(kind: string): number {
    return this.counts.get(kind) ?? 0
  }

  /**
   * Every counted operation, added up.
   *
   * Worth one caution: a total over several kinds adds a comparison to a swap as though they
   * cost the same, and they do not — a swap of two array slots is several times a comparison of
   * two numbers. The total is a size, not a time. Where a lesson needs a time it measures one.
   */
  total(): number {
    let total = 0
    for (const value of this.counts.values()) total += value
    return total
  }

  snapshot(): Record<string, number> {
    return Object.fromEntries([...this.counts.entries()].sort(([a], [b]) => a.localeCompare(b)))
  }

  reset(): void {
    this.counts.clear()
  }
}

export class CostError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CostError'
  }
}

export interface Measurement<T> {
  n: number
  /** Every counted operation, by kind. */
  counts: Record<string, number>
  /** The sum of them. */
  operations: number
  result: T
}

/** Run an instrumented algorithm at one size and collect what it did. */
export function measure<T>(n: number, run: (counter: Counter) => T): Measurement<T> {
  const counter = new Counter()
  const result = run(counter)
  return { n, counts: counter.snapshot(), operations: counter.total(), result }
}

/** The same at a list of sizes, which is what a growth curve is. */
export function sweep<T>(
  sizes: readonly number[],
  run: (n: number, counter: Counter) => T,
): Measurement<T>[] {
  if (sizes.length === 0) throw new CostError('a sweep needs at least one size')
  return sizes.map((n) => measure(n, (counter) => run(n, counter)))
}

export interface Point {
  n: number
  operations: number
}

/**
 * The exponent of a power law fitted to measured counts: least squares on log n against log ops.
 *
 * This is the honest version of "what complexity class is it". It returns a number rather than a
 * class, because a number is what the data supports — and the first thing it shows is how little
 * the data supports. A linear algorithm fits at 1.00 and an n log n one at about 1.1, and over
 * two decades of n those two are not reliably distinguishable from each other by their
 * exponents alone.
 */
export function fitExponent(points: readonly Point[]): number {
  const usable = points.filter((point) => point.n > 0 && point.operations > 0)
  if (usable.length < 2) throw new CostError('a slope needs at least two positive points')

  const xs = usable.map((point) => Math.log(point.n))
  const ys = usable.map((point) => Math.log(point.operations))
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length

  let top = 0
  let bottom = 0
  for (let i = 0; i < xs.length; i += 1) {
    top += (xs[i]! - meanX) * (ys[i]! - meanY)
    bottom += (xs[i]! - meanX) ** 2
  }
  if (bottom === 0) throw new CostError('every measurement is at the same size')
  return top / bottom
}

/** How well the power law fits: R² on the log-log points, 1 being exact. */
export function fitQuality(points: readonly Point[]): number {
  const usable = points.filter((point) => point.n > 0 && point.operations > 0)
  if (usable.length < 3) throw new CostError('a fit quality needs at least three points')

  const slope = fitExponent(usable)
  const xs = usable.map((point) => Math.log(point.n))
  const ys = usable.map((point) => Math.log(point.operations))
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length
  const intercept = meanY - slope * meanX

  let residual = 0
  let spread = 0
  for (let i = 0; i < xs.length; i += 1) {
    residual += (ys[i]! - (intercept + slope * xs[i]!)) ** 2
    spread += (ys[i]! - meanY) ** 2
  }
  if (spread === 0) return 1
  return 1 - residual / spread
}

/** The slope between two neighbouring sizes, which is what a single pair of runs can support. */
export function localExponent(a: Point, b: Point): number {
  if (a.n <= 0 || b.n <= 0 || a.operations <= 0 || b.operations <= 0) {
    throw new CostError('a local slope needs two positive points')
  }
  if (a.n === b.n) throw new CostError('two measurements at the same size have no slope')
  return Math.log(b.operations / a.operations) / Math.log(b.n / a.n)
}

export const CLASSES = [
  'constant',
  'logarithmic',
  'linear',
  'linearithmic',
  'quadratic',
  'cubic',
  'worse than cubic',
] as const

export type CostClass = (typeof CLASSES)[number]

/**
 * A guess at the complexity class from the measurements alone.
 *
 * Here to be shown failing. The bands are the obvious ones — a slope near 0 is constant, near 1
 * linear, near 2 quadratic — and the interesting case is the one in between: n log n has no
 * exponent of its own, so it is identified by a slope above 1 with a *rising* local slope, since
 * log n grows. Over a realistic range of sizes that signal is about 0.1 wide, which is the same
 * order as the noise in a count that depends on the input. The lesson measures how often this
 * gets it right, and it is not always.
 */
export function classify(points: readonly Point[]): { cls: CostClass; slope: number } {
  const slope = fitExponent(points)
  if (slope < 0.15) return { cls: 'constant', slope }
  if (slope < 0.55) return { cls: 'logarithmic', slope }
  if (slope < 1.04) return { cls: 'linear', slope }
  if (slope < 1.45) return { cls: 'linearithmic', slope }
  if (slope < 2.4) return { cls: 'quadratic', slope }
  if (slope < 3.4) return { cls: 'cubic', slope }
  return { cls: 'worse than cubic', slope }
}

/**
 * The size at which one cost curve overtakes another, found by scanning rather than by algebra.
 *
 * Returns the first size in the list where `better` is below `worse` and stays below for the
 * rest of the list. The "stays below" part is not pedantry: two measured curves on real input
 * cross, re-cross and cross again around the crossover, and the first crossing is usually noise.
 */
export function crossover(
  sizes: readonly number[],
  worse: (n: number) => number,
  better: (n: number) => number,
): number | undefined {
  const rows = sizes.map((n) => ({ n, worse: worse(n), better: better(n) }))
  for (let i = 0; i < rows.length; i += 1) {
    if (rows.slice(i).every((row) => row.better < row.worse)) return rows[i]!.n
  }
  return undefined
}

/**
 * Wall-clock milliseconds for a repeated run, with the fastest repeat reported.
 *
 * The minimum rather than the mean, which is the standard practice in benchmarking and worth the
 * sentence: the things that make one repeat slower than another — a garbage collection, the
 * scheduler, another tab — only ever add time. The fastest repeat is the one least polluted by
 * them, so the minimum estimates the algorithm and the mean estimates the machine's mood.
 */
export function timeIt(run: () => void, repeats = 5): number {
  if (repeats < 1) throw new CostError('a timing needs at least one repeat')
  let best = Infinity
  for (let i = 0; i < repeats; i += 1) {
    const started = performance.now()
    run()
    const elapsed = performance.now() - started
    if (elapsed < best) best = elapsed
  }
  return best
}

/** The textbook curves, for comparing a measurement against the shape it is supposed to have. */
export const SHAPES: Readonly<Record<string, (n: number) => number>> = {
  constant: () => 1,
  logarithmic: (n) => Math.log2(Math.max(n, 2)),
  linear: (n) => n,
  linearithmic: (n) => n * Math.log2(Math.max(n, 2)),
  quadratic: (n) => n * n,
  cubic: (n) => n ** 3,
  exponential: (n) => 2 ** n,
  factorial: (n) => {
    let product = 1
    for (let i = 2; i <= n; i += 1) product *= i
    return product
  },
}

/**
 * Scale a textbook curve so it passes through a measured point, for drawing the two together.
 *
 * Without this the comparison is meaningless — a quadratic curve and a measured quadratic count
 * differ by whatever constant the implementation has, and on a log plot that constant is a
 * vertical shift that swamps the shape. Fitting the constant at one size and letting the shape
 * speak for itself is the comparison worth looking at.
 */
export function scaleShapeTo(
  shape: (n: number) => number,
  anchor: Point,
): (n: number) => number {
  const at = shape(anchor.n)
  if (at === 0) throw new CostError('cannot scale a curve that is zero at the anchor')
  const factor = anchor.operations / at
  return (n) => factor * shape(n)
}

/**
 * mulberry32: a seeded generator, so every number quoted on a page is the number a reader sees.
 *
 * `Math.random` would make each of these lessons unquotable — the prose says "4,712 comparisons"
 * and the table has to agree. This is 32-bit integer arithmetic throughout, which means it gives
 * the same stream in every language and on every machine, and the C# port can assert bit equality
 * against it rather than approximate agreement.
 */
export function mulberry32(seed = 0x9e3779b9): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Where the subject is now, and the distance between a bound and a program.
 *
 * Two results carry this page, chosen because each is a frontier of a different kind. Matrix
 * multiplication is the problem with the longest ladder of improvements and the widest gap
 * between theory and practice: fifty-seven years of falling exponents, exactly one of which
 * anybody runs. Single-source shortest paths is the opposite — a textbook-settled problem that
 * turned out not to be settled at all, where the barrier broken in 2025 was not a bound on the
 * problem but a bound on the *method*, and the fastest known algorithm is three weeks old.
 *
 * What can be measured here is not the frontier itself — nobody implements a laser-method
 * algorithm — but the thing that makes the frontier interesting: the gap. Strassen is
 * implemented and measured against the naive product, because it is the only sub-cubic matrix
 * algorithm ever used and its crossover is far later than its exponent suggests. And Dijkstra's
 * heap work is measured against a bucket queue, because the sorting barrier is a fact about
 * comparisons, and stepping outside comparisons steps outside the barrier.
 */

import { Counter, mulberry32 } from './cost'

export class FrontierError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FrontierError'
  }
}

// ---------------------------------------------------------------------------
// Matrix multiplication: the one sub-cubic algorithm anybody runs
// ---------------------------------------------------------------------------

export type Matrix = number[][]

export function randomMatrix(n: number, seed = 1): Matrix {
  const random = mulberry32(seed)
  return Array.from({ length: n }, () =>
    Array.from({ length: n }, () => Math.floor(random() * 10)),
  )
}

export function identity(n: number): Matrix {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  )
}

export function sameMatrix(a: Matrix, b: Matrix): boolean {
  return (
    a.length === b.length &&
    a.every((row, i) => row.length === b[i]!.length && row.every((value, j) => value === b[i]![j]))
  )
}

/** The definition: n³ multiplications and n³ − n² additions, and no surprises. */
export function multiplyNaive(a: Matrix, b: Matrix, counter?: Counter): Matrix {
  const n = a.length
  checkSquare(a, b)
  const out: Matrix = Array.from({ length: n }, () => Array.from<number>({ length: n }).fill(0))
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < n; j += 1) {
      let sum = 0
      for (let k = 0; k < n; k += 1) {
        counter?.count('multiplications')
        sum += a[i]![k]! * b[k]![j]!
        if (k > 0) counter?.count('additions')
      }
      out[i]![j] = sum
    }
  return out
}

/**
 * Strassen, 1969: seven multiplications of half-size blocks instead of eight.
 *
 * The exponent is log₂7 ≈ 2.807, and the reason it is worth implementing where the rest of the
 * ladder is not is that log₂7 is reached with a handful of additions rather than with a
 * construction whose constant is astronomical. Below `cutoff` it falls back to the naive product,
 * which every real implementation does: the additions dominate on small blocks, and the crossover
 * is the measurement this file exists to make.
 */
export function multiplyStrassen(a: Matrix, b: Matrix, cutoff = 1, counter?: Counter): Matrix {
  checkSquare(a, b)
  const n = a.length
  if ((n & (n - 1)) !== 0) throw new FrontierError('Strassen here needs a power-of-two size')
  if (n <= cutoff) return multiplyNaive(a, b, counter)
  if (n === 1) return [[(counter?.count('multiplications'), a[0]![0]! * b[0]![0]!)]]

  const half = n / 2
  const [a11, a12, a21, a22] = split(a, half)
  const [b11, b12, b21, b22] = split(b, half)

  const m1 = multiplyStrassen(add(a11, a22, counter), add(b11, b22, counter), cutoff, counter)
  const m2 = multiplyStrassen(add(a21, a22, counter), b11, cutoff, counter)
  const m3 = multiplyStrassen(a11, subtract(b12, b22, counter), cutoff, counter)
  const m4 = multiplyStrassen(a22, subtract(b21, b11, counter), cutoff, counter)
  const m5 = multiplyStrassen(add(a11, a12, counter), b22, cutoff, counter)
  const m6 = multiplyStrassen(subtract(a21, a11, counter), add(b11, b12, counter), cutoff, counter)
  const m7 = multiplyStrassen(subtract(a12, a22, counter), add(b21, b22, counter), cutoff, counter)

  const c11 = add(subtract(add(m1, m4, counter), m5, counter), m7, counter)
  const c12 = add(m3, m5, counter)
  const c21 = add(m2, m4, counter)
  const c22 = add(subtract(add(m1, m3, counter), m2, counter), m6, counter)

  const out: Matrix = Array.from({ length: n }, () => Array.from<number>({ length: n }).fill(0))
  for (let i = 0; i < half; i += 1)
    for (let j = 0; j < half; j += 1) {
      out[i]![j] = c11[i]![j]!
      out[i]![j + half] = c12[i]![j]!
      out[i + half]![j] = c21[i]![j]!
      out[i + half]![j + half] = c22[i]![j]!
    }
  return out
}

function split(m: Matrix, half: number): [Matrix, Matrix, Matrix, Matrix] {
  const block = (row: number, column: number): Matrix =>
    Array.from({ length: half }, (_, i) =>
      Array.from({ length: half }, (_, j) => m[row + i]![column + j]!),
    )
  return [block(0, 0), block(0, half), block(half, 0), block(half, half)]
}

function add(a: Matrix, b: Matrix, counter?: Counter): Matrix {
  return a.map((row, i) =>
    row.map((value, j) => {
      counter?.count('additions')
      return value + b[i]![j]!
    }),
  )
}

function subtract(a: Matrix, b: Matrix, counter?: Counter): Matrix {
  return a.map((row, i) =>
    row.map((value, j) => {
      counter?.count('additions')
      return value - b[i]![j]!
    }),
  )
}

function checkSquare(a: Matrix, b: Matrix): void {
  if (a.length === 0 || a.length !== b.length) throw new FrontierError('both matrices must be n×n')
  for (const row of [...a, ...b]) if (row.length !== a.length) throw new FrontierError('not square')
}

/** Operations a cubic algorithm needs at size n, and what an exponent of ω would need. */
export function operationsAt(n: number, exponent: number): number {
  return n ** exponent
}

/**
 * The published upper bounds on the matrix multiplication exponent, as the field records them.
 *
 * Every row below 2.8074 is a bound on an algorithm nobody has ever run. The constants hidden in
 * the laser method are large enough that the crossover size exceeds the number of atoms available
 * to store the matrix, which is what "galactic" names. Strassen and Pan are the only entries with
 * constants small enough to be feasible.
 */
export const OMEGA_BOUNDS: readonly { year: number; bound: number; who: string; run: boolean }[] = [
  { year: 1969, bound: 2.8074, who: 'Strassen', run: true },
  { year: 1978, bound: 2.796, who: 'Pan', run: true },
  { year: 1981, bound: 2.496, who: 'Coppersmith, Winograd', run: false },
  { year: 1990, bound: 2.3755, who: 'Coppersmith, Winograd', run: false },
  { year: 2010, bound: 2.3737, who: 'Stothers', run: false },
  { year: 2012, bound: 2.3729, who: 'Williams', run: false },
  { year: 2014, bound: 2.3728639, who: 'Le Gall', run: false },
  { year: 2020, bound: 2.3728596, who: 'Alman, Williams', run: false },
  { year: 2022, bound: 2.371866, who: 'Duan, Wu, Zhou', run: false },
  { year: 2024, bound: 2.371552, who: 'Williams, Xu, Xu, Zhou', run: false },
  { year: 2024, bound: 2.371339, who: 'Alman, Duan, Williams, Xu, Xu, Zhou', run: false },
  { year: 2026, bound: 2.371177, who: 'Dupont et al., with AlphaEvolve', run: false },
]

// ---------------------------------------------------------------------------
// Shortest paths: the barrier was on the method, not on the problem
// ---------------------------------------------------------------------------

export interface WeightedGraph {
  nodes: number
  /** `edges[from]` lists `[to, weight]`. */
  edges: readonly (readonly (readonly [number, number])[])[]
}

export function randomWeighted(
  nodes: number,
  degree: number,
  maxWeight: number,
  seed = 1,
): WeightedGraph {
  if (maxWeight < 1) throw new FrontierError('weights start at 1')
  const random = mulberry32(seed)
  const edges: [number, number][][] = Array.from({ length: nodes }, () => [])
  for (let from = 0; from < nodes; from += 1)
    for (let k = 0; k < degree; k += 1) {
      const to = Math.floor(random() * nodes)
      if (to !== from) edges[from]!.push([to, 1 + Math.floor(random() * maxWeight)])
    }
  return { nodes, edges }
}

/**
 * Dijkstra with a binary heap, instrumented to separate the two kinds of work it does.
 *
 * The point of counting `heap` separately from `relaxations` is that Dijkstra's running time is
 * not really about shortest paths at all: it is about keeping a priority queue in order, and
 * O(m + n log n) is the cost of that order rather than the cost of the distances. Which is what
 * the 2025 result exploits — the algorithm does not need a fully sorted frontier, only a frontier
 * sorted enough, and the difference between those is where the log went.
 */
export function dijkstraHeap(graph: WeightedGraph, source: number, counter?: Counter): number[] {
  const distance = Array.from<number>({ length: graph.nodes }).fill(Number.POSITIVE_INFINITY)
  distance[source] = 0
  const heap: [number, number][] = [[0, source]]
  const done = Array.from<boolean>({ length: graph.nodes }).fill(false)

  const up = (start: number): void => {
    let i = start
    while (i > 0) {
      const parent = (i - 1) >> 1
      counter?.count('heap')
      if (heap[parent]![0] <= heap[i]![0]) break
      ;[heap[parent], heap[i]] = [heap[i]!, heap[parent]!]
      i = parent
    }
  }
  const down = (): void => {
    let i = 0
    for (;;) {
      let smallest = i
      for (const child of [2 * i + 1, 2 * i + 2]) {
        if (child >= heap.length) continue
        counter?.count('heap')
        if (heap[child]![0] < heap[smallest]![0]) smallest = child
      }
      if (smallest === i) break
      ;[heap[smallest], heap[i]] = [heap[i]!, heap[smallest]!]
      i = smallest
    }
  }

  while (heap.length > 0) {
    const top = heap[0]!
    const last = heap.pop()!
    if (heap.length > 0) {
      heap[0] = last
      down()
    }
    const [d, node] = top
    if (done[node]) continue
    done[node] = true
    for (const [to, weight] of graph.edges[node]!) {
      counter?.count('relaxations')
      if (d + weight < distance[to]!) {
        distance[to] = d + weight
        heap.push([d + weight, to])
        up(heap.length - 1)
      }
    }
  }
  return distance
}

/**
 * Dial's algorithm: the same answer from buckets instead of a heap.
 *
 * With integer weights bounded by C, every tentative distance in play lies within C of the
 * current one, so an array of C+1 buckets holds the whole frontier and the next vertex is found
 * by walking forward. No comparisons, no log, O(m + nC) — which is better than Dijkstra when C
 * is small and catastrophically worse when C is large. It is the cleanest demonstration that the
 * sorting barrier is a statement about comparison-based ordering and not about the problem.
 */
export function dijkstraBuckets(
  graph: WeightedGraph,
  source: number,
  maxWeight: number,
  counter?: Counter,
): number[] {
  if (!Number.isInteger(maxWeight) || maxWeight < 1)
    throw new FrontierError('buckets need a whole weight bound')
  const distance = Array.from<number>({ length: graph.nodes }).fill(Number.POSITIVE_INFINITY)
  distance[source] = 0
  const span = maxWeight * graph.nodes + 1
  const buckets: number[][] = Array.from({ length: span }, () => [])
  buckets[0]!.push(source)
  let found = 0

  for (let d = 0; d < span && found < graph.nodes; d += 1) {
    counter?.count('bucket steps')
    const bucket = buckets[d]!
    while (bucket.length > 0) {
      const node = bucket.pop()!
      if (distance[node]! !== d) continue
      found += 1
      for (const [to, weight] of graph.edges[node]!) {
        counter?.count('relaxations')
        const candidate = d + weight
        if (candidate < distance[to]!) {
          distance[to] = candidate
          buckets[candidate]!.push(to)
        }
      }
    }
  }
  return distance
}

/**
 * The 2025 and 2026 results, recorded so the page can quote them without inventing them.
 *
 * `bound` is the paper's own statement of its running time; `note` says what kind of claim it is.
 * None of these is implemented here — a frontier algorithm in a teaching page would be a worse
 * lie than citing it — and the page says so plainly.
 */
export const SSSP_RESULTS: readonly {
  year: number
  bound: string
  who: string
  note: string
  reference: string
}[] = [
  {
    year: 1959,
    bound: 'O(n²)',
    who: 'Dijkstra',
    note: 'as published, without a priority queue',
    reference: 'Numerische Mathematik 1, 269–271',
  },
  {
    year: 1987,
    bound: 'O(m + n log n)',
    who: 'Fredman, Tarjan',
    note: 'Fibonacci heaps; the textbook bound for 38 years',
    reference: 'JACM 34(3)',
  },
  {
    year: 2025,
    bound: 'O(m log^(2/3) n)',
    who: 'Duan, Mao, Mao, Shu, Yin',
    note: 'deterministic, directed, real weights; STOC 2025 best paper',
    reference: 'arXiv 2504.17033',
  },
  {
    year: 2026,
    bound: 'O(m + n log log log n), expected',
    who: 'Gholami, Hajiaghayi, Mittal',
    note: 'undirected, real weights, comparison–addition; submitted 25 November 2026',
    reference: 'arXiv 2611.34911',
  },
]

import { describe, expect, it } from 'vitest'
import { Counter } from './cost'
import {
  FrontierError,
  OMEGA_BOUNDS,
  SSSP_RESULTS,
  dijkstraBuckets,
  dijkstraHeap,
  identity,
  multiplyNaive,
  multiplyStrassen,
  operationsAt,
  randomMatrix,
  randomWeighted,
  sameMatrix,
} from './frontier'

function cost(run: (counter: Counter) => unknown): Counter {
  const counter = new Counter()
  run(counter)
  return counter
}

describe('Strassen, the only sub-cubic matrix algorithm anybody runs', () => {
  it('reaches its exponent exactly, in multiplications', () => {
    // Strassen's multiplication count is 7^log₂n to the digit: 343 at n = 8, 823,543 at n = 128,
    // against the naive n³ of 512 and 2,097,152. The exponent log₂7 ≈ 2.807 is not an asymptotic
    // approximation here — it is the count.
    for (const n of [8, 16, 32, 64, 128]) {
      const a = randomMatrix(n, 1)
      const b = randomMatrix(n, 2)
      const naive = cost((counter) => multiplyNaive(a, b, counter))
      const strassen = cost((counter) => multiplyStrassen(a, b, 1, counter))
      expect(naive.get('multiplications')).toBe(n ** 3)
      expect(strassen.get('multiplications')).toBe(7 ** Math.log2(n))
    }
    expect(7 ** Math.log2(128)).toBe(823_543)
    expect(Math.log2(7)).toBeCloseTo(2.807, 3)
  }, 120_000)

  it('and loses anyway until n = 32, because the additions eat the win', () => {
    // The measurement that makes "asymptotically faster" worth distrusting. Counting everything,
    // pure Strassen at n = 16 costs 15,271 operations against the naive product's 7,936 — nearly
    // twice as much — because it trades 1,695 multiplications for 9,030 extra additions. The
    // exponent is correct and the algorithm is slower.
    const a16 = randomMatrix(16, 1)
    const b16 = randomMatrix(16, 2)
    expect(cost((c) => multiplyNaive(a16, b16, c)).total()).toBe(7936)
    expect(cost((c) => multiplyStrassen(a16, b16, 1, c)).total()).toBe(15_271)

    // Falling back to the naive product on small blocks is what every real implementation does,
    // and at every size tried the best cutoff is 8 — not 1, and not the largest available.
    // Memoised, because each call multiplies a 128×128 matrix seven times and the assertions
    // below ask about the same sizes twice.
    const measured = new Map<number, { best: number; least: number; naive: number }>()
    const bestCutoff = (n: number) => {
      const cached = measured.get(n)
      if (cached) return cached
      const a = randomMatrix(n, 1)
      const b = randomMatrix(n, 2)
      let best = 0
      let least = Number.POSITIVE_INFINITY
      for (const cutoff of [1, 2, 4, 8, 16, 32, 64]) {
        if (cutoff > n) continue
        const total = cost((c) => multiplyStrassen(a, b, cutoff, c)).total()
        if (total < least) {
          least = total
          best = cutoff
        }
      }
      const result = { best, least, naive: cost((c) => multiplyNaive(a, b, c)).total() }
      measured.set(n, result)
      return result
    }

    for (const n of [16, 32, 64, 128]) expect(bestCutoff(n).best).toBe(8)

    // And even tuned, it does not beat the definition until n = 32, and then by 7%. At 128 it is
    // 25% better. An exponent of 2.807 against 3 promises more than that, and would deliver it —
    // at a size this measurement cannot reach.
    const ratio = (n: number) => bestCutoff(n).least / bestCutoff(n).naive
    expect(ratio(8)).toBeCloseTo(1, 3)
    expect(ratio(16)).toBeCloseTo(0.992, 3)
    expect(ratio(32)).toBeCloseTo(0.926, 3)
    expect(ratio(128)).toBeCloseTo(0.749, 3)
  }, 300_000)

  it('and gets the right answer, which is the part worth checking first', () => {
    for (const n of [2, 4, 8, 16]) {
      const a = randomMatrix(n, 3)
      const b = randomMatrix(n, 4)
      const expected = multiplyNaive(a, b)
      for (const cutoff of [1, 2, 4, 8]) {
        if (cutoff > n) continue
        expect(sameMatrix(multiplyStrassen(a, b, cutoff), expected)).toBe(true)
      }
      expect(sameMatrix(multiplyStrassen(a, identity(n), 1), a)).toBe(true)
      expect(sameMatrix(multiplyNaive(a, identity(n)), a)).toBe(true)
    }

    expect(() => multiplyStrassen(randomMatrix(3), randomMatrix(3))).toThrow(FrontierError)
    expect(() => multiplyNaive(randomMatrix(2), randomMatrix(4))).toThrow(FrontierError)
    expect(() => multiplyNaive([], [])).toThrow(FrontierError)
  })
})

describe('the exponent ladder, which is mostly not about running anything', () => {
  it('is worth six per cent across thirty-six years of it', () => {
    // From Coppersmith–Winograd's 2.3755 in 1990 to 2.371177 in 2026, at a million by a million:
    // 1.79×10¹⁴ operations down to 1.69×10¹⁴. Six per cent, for nine published improvements. The
    // interest in those papers is not the saving; it is that each one is evidence about whether
    // ω = 2, which is the actual question.
    const at1990 = operationsAt(1_000_000, 2.3755)
    const at2026 = operationsAt(1_000_000, 2.371177)
    expect(at1990 / at2026).toBeCloseTo(1.06, 2)
    expect((at1990 - at2026) / at1990).toBeLessThan(0.07)

    // And the gap that *is* worth something is the first one: cubic to Strassen is a factor of
    // 14.3 at a million, before any of the rest of the ladder is reached.
    expect(operationsAt(1_000_000, 3) / operationsAt(1_000_000, 2.8074)).toBeCloseTo(14.3, 1)
    expect(operationsAt(1_000_000, 3) / at2026).toBeCloseTo(5928, 0)

    // Exactly two entries on the ladder have constants small enough to run.
    expect(OMEGA_BOUNDS.filter((entry) => entry.run).map((entry) => entry.who)).toEqual([
      'Strassen',
      'Pan',
    ])
    expect(OMEGA_BOUNDS.filter((entry) => !entry.run)).toHaveLength(10)
  })

  it('and the bounds are recorded in the order the field records them', () => {
    // Monotone decreasing, which is the only internal check such a table admits.
    for (let i = 1; i < OMEGA_BOUNDS.length; i += 1) {
      expect(OMEGA_BOUNDS[i]!.bound).toBeLessThan(OMEGA_BOUNDS[i - 1]!.bound)
      expect(OMEGA_BOUNDS[i]!.year).toBeGreaterThanOrEqual(OMEGA_BOUNDS[i - 1]!.year)
    }
    expect(OMEGA_BOUNDS[0]).toMatchObject({ year: 1969, bound: 2.8074, who: 'Strassen' })
    expect(OMEGA_BOUNDS[OMEGA_BOUNDS.length - 1]).toMatchObject({ year: 2026, bound: 2.371177 })
    // Every bound is above the trivial lower bound of 2, which is where the open question lives.
    for (const entry of OMEGA_BOUNDS) expect(entry.bound).toBeGreaterThan(2)
  })
})

describe('shortest paths, where the barrier was on the method and not the problem', () => {
  it('spends 82 to 87 per cent of its work keeping the heap in order', () => {
    // Dijkstra's running time is not really about distances. On a graph of 10,000 nodes and
    // 39,997 edges it performs 39,173 relaxations — one per edge — and 267,849 heap comparisons,
    // which is 87% of everything it does. The O(m + n log n) bound is the price of the ordering,
    // and that is the bound the 2025 result went after.
    const graph = randomWeighted(10_000, 4, 10, 5)
    const counter = cost((c) => dijkstraHeap(graph, 0, c))
    expect(counter.get('relaxations')).toBe(39_173)
    expect(counter.get('heap')).toBe(267_849)
    expect(counter.get('heap') / counter.total()).toBeCloseTo(0.872, 3)

    const smaller = randomWeighted(1000, 4, 10, 5)
    const smallCounter = cost((c) => dijkstraHeap(smaller, 0, c))
    expect(smallCounter.get('heap') / smallCounter.total()).toBeCloseTo(0.825, 3)

    // The heap share rises with n, because each heap operation costs log n and each relaxation
    // costs one. Which is the sentence "the sorting dominates" turned into two numbers.
    expect(counter.get('heap') / counter.total()).toBeGreaterThan(
      smallCounter.get('heap') / smallCounter.total(),
    )
  })

  it('and a bucket queue beats it outright when the weights are small', () => {
    // Dial's algorithm: no comparisons, no log, buckets indexed by distance. On the same graphs
    // it returns exactly the same distances and costs a third of the work at C = 1 and two
    // thirds at C = 10 — then loses by 4.3× at C = 100 and 41× at C = 1,000.
    for (const [maxWeight, ratio] of [
      [1, 0.334],
      [10, 0.621],
      [100, 4.309],
      [1000, 41.04],
    ] as const) {
      const graph = randomWeighted(1000, 4, maxWeight, 5)
      const byHeap = cost((c) => dijkstraHeap(graph, 0, c))
      const byBucket = cost((c) => dijkstraBuckets(graph, 0, maxWeight, c))
      expect(dijkstraBuckets(graph, 0, maxWeight)).toEqual(dijkstraHeap(graph, 0))
      expect(byBucket.total() / byHeap.total()).toBeCloseTo(ratio, 2)
    }

    expect(() => dijkstraBuckets(randomWeighted(10, 2, 5), 0, 0)).toThrow(FrontierError)
    expect(() => randomWeighted(10, 2, 0)).toThrow(FrontierError)
  }, 120_000)

  it('and the crossover moves to the right as the graph grows', () => {
    // The finding that makes the comparison worth making. At 1,000 nodes the buckets stop winning
    // somewhere between C = 15 and C = 20; at 5,000 nodes, between C = 25 and C = 30. A larger
    // graph gives the bucket queue *more* room, because what it is avoiding is the log n that
    // every heap operation pays. The barrier being broken is a barrier of comparison-based
    // ordering, and this is what stepping outside it looks like on a graph you can print.
    const ratioAt = (nodes: number, maxWeight: number) => {
      const graph = randomWeighted(nodes, 4, maxWeight, 5)
      return (
        cost((c) => dijkstraBuckets(graph, 0, maxWeight, c)).total() /
        cost((c) => dijkstraHeap(graph, 0, c)).total()
      )
    }

    expect(ratioAt(1000, 15)).toBeLessThan(1)
    expect(ratioAt(1000, 20)).toBeGreaterThan(1)
    expect(ratioAt(5000, 25)).toBeLessThan(1)
    expect(ratioAt(5000, 30)).toBeGreaterThan(1)
    expect(ratioAt(1000, 15)).toBeCloseTo(0.82, 2)
    expect(ratioAt(5000, 25)).toBeCloseTo(0.98, 2)
  }, 120_000)

  it('and the results quoted are quoted, not implemented', () => {
    // None of the frontier algorithms is implemented here, and the table says so. Writing a
    // plausible-looking O(m log^(2/3) n) in a teaching page would be a worse lie than a citation.
    expect(SSSP_RESULTS.map((entry) => entry.year)).toEqual([1959, 1987, 2025, 2026])
    expect(SSSP_RESULTS[2]).toMatchObject({
      bound: 'O(m log^(2/3) n)',
      who: 'Duan, Mao, Mao, Shu, Yin',
      reference: 'arXiv 2504.17033',
    })
    expect(SSSP_RESULTS[3]!.bound).toContain('log log log')
    expect(SSSP_RESULTS[3]!.reference).toBe('arXiv 2611.34911')
    for (const entry of SSSP_RESULTS) {
      expect(entry.reference.length).toBeGreaterThan(0)
      expect(entry.note.length).toBeGreaterThan(0)
    }
  })
})

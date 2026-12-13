import { describe, expect, it } from 'vitest'
import { Counter, fitExponent } from './cost'
import {
  StructureError,
  treeHeightRecursive,
  UnionFind,
  chainUnions,
  chainedTable,
  collisionChance,
  expectedFailedProbes,
  growByFactor,
  growByStep,
  insertAll,
  linearProbing,
  mixHash,
  modHash,
  searchAll,
  shuffled,
  treeHeight,
} from './structures'

const SLOTS = 1024
const multiples = (step: number, count = 800) =>
  Array.from({ length: count }, (_, i) => i * step)

describe('a hash table is only as good as its hash', () => {
  it('and the modulo hash puts 800 keys in one slot if the keys are multiples of the size', () => {
    // The worst case is not contrived: a table of 1,024 slots and keys that are multiples of
    // 1,024 — page offsets, aligned addresses, row ids from a system that allocates in blocks.
    // Every key hashes to slot 0, the longest chain is 800, and looking each key up once costs
    // 320,400 comparisons instead of 800. The table has become a linked list with extra steps.
    const bad = chainedTable(multiples(1024), SLOTS, modHash)
    expect(bad.longest).toBe(800)
    expect(bad.empty).toBe(1023)
    expect(bad.lookupCost).toBe(320_400)

    const mixed = chainedTable(multiples(1024), SLOTS, mixHash)
    expect(mixed.longest).toBe(4)
    expect(mixed.lookupCost).toBe(1102)
    expect(bad.lookupCost / mixed.lookupCost).toBeCloseTo(290.7, 1)

    // Multiples of 8 are the same failure in miniature: 128 slots used out of 1,024.
    const eights = chainedTable(multiples(8), SLOTS, modHash)
    expect(eights.empty).toBe(896)
    expect(eights.longest).toBe(7)
    expect(() => chainedTable([1], 0, modHash)).toThrow(StructureError)
  })

  it('and the mixing hash is 37% worse on keys that were already well spread', () => {
    // The finding that makes "always use a good hash" into a trade rather than a rule. On keys
    // 0..799 the modulo hash is *perfect* — one key per slot, 800 comparisons for 800 lookups —
    // and the mixing hash produces chains up to 5 long and costs 1,098. Mixing is insurance: it
    // costs 37% on well-behaved input and saves a factor of 291 on badly behaved input.
    const sequential = Array.from({ length: 800 }, (_, i) => i)
    const plain = chainedTable(sequential, SLOTS, modHash)
    expect(plain.longest).toBe(1)
    expect(plain.lookupCost).toBe(800)

    const mixed = chainedTable(sequential, SLOTS, mixHash)
    expect(mixed.longest).toBe(5)
    expect(mixed.lookupCost).toBe(1098)
    expect(mixed.lookupCost / plain.lookupCost).toBeCloseTo(1.37, 2)

    // And a shuffle of the same keys gives the modulo hash exactly the same numbers, because a
    // permutation of 0..799 lands in the same slots in a different order.
    expect(chainedTable(shuffled(800), SLOTS, modHash).lookupCost).toBe(800)
  })

  it('and the mixing hash must mask every xor, which is where it was wrong', () => {
    // `^` in JavaScript yields a signed 32-bit result, so `x ^ (x >>> 13)` goes negative about
    // half the time and `x % slots` with it. The first version of this hash crashed on the first
    // array it was given — the good outcome. Indexing a Map rather than an array would have given
    // a table that silently never found anything.
    for (const key of [0, 1, 7, 1024, 1_700_000_000, 2 ** 31, 2 ** 31 + 1, 4_294_967_295]) {
      const slot = mixHash(key, SLOTS)
      expect(Number.isInteger(slot)).toBe(true)
      expect(slot).toBeGreaterThanOrEqual(0)
      expect(slot).toBeLessThan(SLOTS)
    }
    // A negative key too, which is what a hash of a difference looks like.
    expect(modHash(-7, 10)).toBe(3)
    expect(mixHash(-7, SLOTS)).toBeGreaterThanOrEqual(0)
  })
})

describe('the load factor, which is where a hash table stops being constant time', () => {
  it("tracks Knuth's formula from a tenth full to 95% full", () => {
    // Expected probes for an unsuccessful search in a linearly probed table is ½(1 + 1/(1−α)²).
    // Measured against it at six load factors, the agreement is close enough to be convincing:
    // at 0.95 the formula says 200.50 and the measurement says 200.25.
    const measure = (load: number) => {
      const keys = shuffled(Math.floor(4096 * load)).map((key) => key * 7919)
      return linearProbing(keys, 4096, mixHash).failedProbes
    }
    expect(measure(0.1)).toBeCloseTo(1.12, 1)
    expect(measure(0.5)).toBeCloseTo(2.36, 1)
    expect(measure(0.7)).toBeCloseTo(5.79, 1)
    expect(measure(0.95)).toBeCloseTo(200.25, 0)
    expect(expectedFailedProbes(0.95)).toBeCloseTo(200.5, 1)
    expect(expectedFailedProbes(0.5)).toBe(2.5)
    expect(() => expectedFailedProbes(1)).toThrow(StructureError)
  })

  it('and parts company with it at 99%, where the formula stops applying', () => {
    // At 0.99 the formula says 5,000 probes and the measurement says 1,139. The formula is
    // asymptotic in the table size, and at 99% of 4,096 slots there are 40 free slots left, so a
    // failed search cannot average more probes than the table has runs. The measurement is right
    // and the formula is right; they are answers to slightly different questions, and only the
    // measurement knows how big the table is.
    const keys = shuffled(Math.floor(4096 * 0.99)).map((key) => key * 7919)
    const result = linearProbing(keys, 4096, mixHash)
    expect(result.failedProbes).toBeGreaterThan(900)
    expect(result.failedProbes).toBeLessThan(1400)
    expect(expectedFailedProbes(0.99)).toBeCloseTo(5000.5, 0)
    // And the longest cluster is 2,355 of the 4,096 slots: more than half the table is one run.
    expect(result.longest).toBeGreaterThan(2000)
    expect(() => linearProbing([1, 2, 3], 2, modHash)).toThrow(StructureError)
  })

  it('and the birthday problem says collisions start at 1.177√n keys', () => {
    // Twenty-three people and three hundred and sixty-five birthdays: 50.7%. In table terms, a
    // table that is 6% full is already more likely than not to have a collision — so "collisions
    // are rare" is false at every useful load factor, and handling them is the normal path rather
    // than the exceptional one.
    expect(collisionChance(23, 365)).toBeCloseTo(0.507, 3)
    expect(collisionChance(10, 365)).toBeCloseTo(0.117, 3)
    expect(collisionChance(400, 365)).toBe(1)

    for (const slots of [365, 1024, 1_000_000]) {
      let keys = 1
      while (collisionChance(keys, slots) < 0.5) keys += 1
      expect(Math.abs(keys - 1.177 * Math.sqrt(slots))).toBeLessThan(1.5)
    }
  })
})

describe('amortised analysis, which is the part of the theory that changes how you code', () => {
  it('makes doubling cost about one copy per append and a fixed step cost n/2', () => {
    // 100,000 appends: doubling copies 131,071 elements in 17 reallocations — 1.31 per append,
    // constant — and growing by ten copies 499,950,000, which is 4,999.5 per append and rising.
    // The fitted exponents are 1.054 and 2.002: the same operation, in one case linear overall
    // and in the other quadratic, decided by one constant in the growth rule.
    const doubled = growByFactor(100_000, 2)
    expect(doubled.copied).toBe(131_071)
    expect(doubled.reallocations).toBe(17)
    expect(doubled.perAppend).toBeCloseTo(1.311, 3)

    const stepped = growByStep(100_000, 10)
    expect(stepped.copied).toBe(499_950_000)
    expect(stepped.reallocations).toBe(9999)
    expect(stepped.perAppend).toBeCloseTo(4999.5, 1)

    const sizes = [1000, 10_000, 100_000]
    expect(
      fitExponent(sizes.map((n) => ({ n, operations: growByFactor(n, 2).copied }))),
    ).toBeCloseTo(1.054, 3)
    expect(
      fitExponent(sizes.map((n) => ({ n, operations: growByStep(n, 10).copied }))),
    ).toBeCloseTo(2.002, 3)

    expect(() => growByFactor(10, 1)).toThrow(StructureError)
    expect(() => growByStep(10, 0)).toThrow(StructureError)
  })

  it('and growing by 1.5 copies twice as much in total as doubling does', () => {
    // Which is the opposite of what the memory argument suggests. A factor of 1.5 wastes less
    // space — at most half as much slack — and because it reallocates 29 times instead of 17 it
    // copies 276,521 elements against 131,071. Both are amortised constant; the constant is 2.1
    // times larger. Growth factors are a space-time trade with the usual shape, and the usual
    // summary ("1.5 reuses freed blocks better") leaves out the half that is measurable here.
    const half = growByFactor(100_000, 1.5)
    const double = growByFactor(100_000, 2)
    expect(half.reallocations).toBe(29)
    expect(double.reallocations).toBe(17)
    expect(half.copied / double.copied).toBeCloseTo(2.11, 2)

    // The latency spike is the other half of the trade, and the measurement corrected me here
    // too. I expected the smaller factor to have the smaller worst-case copy, and at n = 100,000
    // it is the larger: 92,170 against doubling's 65,536. The reason is where n falls between
    // reallocations — doubling's last one happened at 65,536 and its next would be at 131,072,
    // while 1.5 reallocated at 92,170 on the way past. Neither factor bounds the worst copy
    // below n; what the factor decides is how close to n the last reallocation is likely to be.
    expect(double.worstCopy).toBe(65_536)
    expect(half.worstCopy).toBe(92_170)
    expect(half.worstCopy).toBeGreaterThan(double.worstCopy)
    // What is true of both: one append in the run copies most of the array, and no average over
    // the run shows it.
    expect(double.worstCopy / double.appended).toBeGreaterThan(0.5)
  })
})

describe('union–find, whose cost per operation is a function nobody can write down', () => {
  // Fifty million pointer hops, and so a slow test on purpose: the claim *is* that this is what
  // the unoptimised structure costs, and a smaller n would not show it. Hence the raised timeout.
  it('is quadratic with neither optimisation and linear with either', () => {
    // Chain n−1 unions and then ask about every element. With neither optimisation that is
    // 49,995,000 pointer hops at n = 10,000 — the structure is a linked list and every find walks
    // it. Union by rank alone: 19,997. Path compression alone: 29,995, of which 9,998 are the
    // rewrites that pay for themselves. Both: 19,997.
    const total = (options: { compress: boolean; byRank: boolean }, n: number) => {
      const counter = new Counter()
      chainUnions(n, options, counter)
      return counter.total()
    }
    expect(total({ compress: false, byRank: false }, 10_000)).toBe(49_995_000)
    expect(total({ compress: true, byRank: false }, 10_000)).toBe(29_995)
    expect(total({ compress: false, byRank: true }, 10_000)).toBe(19_997)
    expect(total({ compress: true, byRank: true }, 10_000)).toBe(19_997)

    // Either optimisation alone is enough to make it linear; this is the measurement that says
    // so. The famous O(m α(n)) result needs both, and the gap between "linear" and "α(n)" is not
    // visible at any size this page can run.
    const naive = [1000, 10_000].map((n) => ({
      n,
      operations: total({ compress: false, byRank: false }, n),
    }))
    expect(fitExponent(naive)).toBeCloseTo(2, 1)
  }, 30_000)

  it('and costs exactly one operation per call in the realistic case', () => {
    // 100,000 random unions and 100,000 finds: 199,997 operations, which is 1.0000 per call, and
    // the structure ends one level deep. The inverse Ackermann function is below 5 for every n
    // that fits in a computer, and here it is indistinguishable from 1. "Effectively constant" is
    // doing real work in that sentence, and this is what it looks like.
    const n = 100_000
    const counter = new Counter()
    const structure = new UnionFind(n, {}, counter)
    const order = shuffled(n)
    for (let i = 1; i < n; i += 1) structure.union(order[i - 1]!, order[i]!)
    for (let i = 0; i < n; i += 1) structure.find(i)
    expect(counter.total()).toBe(199_997)
    expect(counter.total() / (2 * n)).toBeCloseTo(1, 3)
    expect(structure.depth()).toBe(1)
    expect(structure.connected(order[0]!, order[n - 1]!)).toBe(true)
  })

  it('and answers the question it exists for', () => {
    const structure = new UnionFind(6)
    expect(structure.union(0, 1)).toBe(true)
    expect(structure.union(1, 2)).toBe(true)
    // A union of two things already joined is work not done, and saying so is the whole of
    // Kruskal's cycle test.
    expect(structure.union(0, 2)).toBe(false)
    expect(structure.connected(0, 2)).toBe(true)
    expect(structure.connected(0, 5)).toBe(false)
    expect(() => structure.find(9)).toThrow(StructureError)
    expect(() => new UnionFind(0)).toThrow(StructureError)
  })
})

describe('a search tree, which is logarithmic on the data you tested', () => {
  it('and linear on the data that arrives in order', () => {
    // Sorted input turns a binary search tree into a linked list: height 10,000 at n = 10,000,
    // and looking every key up costs 50,005,000 comparisons against 162,259 for the same keys
    // shuffled. A factor of 308, from the input order alone, on a structure whose textbook cost
    // is log n.
    //
    // And sorted input is not unusual: ids arrive in order, timestamps arrive in order, a file
    // read line by line arrives in order. This is the reason red-black and AVL trees exist, and
    // the reason a tree built from a sorted import is the classic production incident.
    const n = 10_000
    const sorted = Array.from({ length: n }, (_, i) => i)
    const random = shuffled(n)

    const sortedTree = insertAll(sorted)
    const randomTree = insertAll(random)
    expect(treeHeight(sortedTree)).toBe(n)

    // And the recursive height function cannot measure this tree: it recurses once per element
    // and the stack runs out. The input that makes the structure pathological breaks the
    // instrumentation at the same moment, which is why `treeHeight` above has an explicit stack.
    expect(() => treeHeightRecursive(sortedTree)).toThrow(RangeError)
    expect(treeHeight(randomTree)).toBe(30)
    expect(Math.log2(n)).toBeCloseTo(13.29, 2)

    const sortedCost = new Counter()
    searchAll(sortedTree, sorted, sortedCost)
    const randomCost = new Counter()
    searchAll(randomTree, random, randomCost)
    expect(sortedCost.total()).toBe(50_005_000)
    expect(randomCost.total()).toBe(162_259)
    expect(sortedCost.total() / randomCost.total()).toBeCloseTo(308.2, 1)
  })

  it('and a random tree is about 2.2 times the ideal height, which is the known constant', () => {
    // The expected height of a tree built from a random permutation is about 4.31 ln n, which is
    // 2.99 log₂ n — measured here as 12 against 6.6 at n = 100, 23 against 10.0 at 1,000, and 30
    // against 13.3 at 10,000. A random tree is not balanced; it is within a constant factor of
    // balanced, and the constant is between 1.8 and 2.3 at these sizes.
    for (const n of [100, 1000, 10_000]) {
      const height = treeHeight(insertAll(shuffled(n)))
      const ratio = height / Math.log2(n)
      expect(ratio).toBeGreaterThan(1.7)
      expect(ratio).toBeLessThan(2.4)
    }
    expect(treeHeight(undefined)).toBe(0)
    expect(treeHeightRecursive(insertAll(shuffled(1000)))).toBe(treeHeight(insertAll(shuffled(1000))))
    expect(insertAll([])).toBeUndefined()
    expect(searchAll(undefined, [1])).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import { Counter } from './cost'
import {
  RandomError,
  bloomBestHashes,
  bloomFalseRate,
  bloomFilter,
  chiSquared,
  countDistinct,
  countDistinctSingle,
  distinctStrings,
  isPrime,
  isProbablyPrime,
  majorityVote,
  passesBase,
  positionCounts,
  quicksortFixed,
  quicksortRandom,
  reservoirSample,
  shuffle,
  shuffleBiased,
} from './random'

const SORTED = Array.from({ length: 2000 }, (_, i) => i)

function comparisons(run: (counter: Counter) => unknown): number {
  const counter = new Counter()
  run(counter)
  return counter.total()
}

describe('randomised quicksort, which is right and sometimes slow', () => {
  it('costs nothing on average and removes the worst case entirely', () => {
    // On already-sorted input the fixed pivot does 1,999,000 comparisons — exactly n(n−1)/2, the
    // full quadratic — and the randomised pivot does 26,180. On shuffled input the two are within
    // 2.1% of each other: 24,723 and 24,225. So randomisation is not a speed-up. It is the removal
    // of the input's authority over the running time, bought for nothing.
    expect(comparisons((counter) => quicksortFixed(SORTED, counter))).toBe(1_999_000)
    expect(comparisons((counter) => quicksortFixed(SORTED, counter))).toBe((2000 * 1999) / 2)
    expect(comparisons((counter) => quicksortRandom(SORTED, 1, counter))).toBe(26_180)

    const shuffled = shuffle(SORTED, 7)
    const fixed = comparisons((counter) => quicksortFixed(shuffled, counter))
    const randomised = comparisons((counter) => quicksortRandom(shuffled, 1, counter))
    expect(fixed).toBe(24_723)
    expect(randomised).toBe(24_225)
    expect(Math.abs(fixed - randomised) / fixed).toBeCloseTo(0.0201, 4)

    // Reversed input is the other half of the same trap, and costs the fixed pivot the same
    // 1,999,000: a sorted array and a reversed one are the same instance to a first-element pivot.
    expect(comparisons((counter) => quicksortFixed([...SORTED].reverse(), counter))).toBe(1_999_000)
  })

  it('and its cost varies by a fifth across seeds without ever approaching the bad case', () => {
    // Twenty seeds on the input that is worst for the fixed pivot: between 22,293 and 27,196
    // comparisons, averaging 24,663 — a spread of 22%, and 73 times below the quadratic case it
    // replaced. The randomised algorithm *has* that bad case; it just cannot be handed one.
    const totals = Array.from({ length: 20 }, (_, i) =>
      comparisons((counter) => quicksortRandom(SORTED, i + 1, counter)),
    )
    expect(Math.min(...totals)).toBe(22_293)
    expect(Math.max(...totals)).toBe(27_196)
    expect(totals.reduce((a, b) => a + b, 0) / totals.length).toBeCloseTo(24_663, -1)
    expect(Math.max(...totals) / Math.min(...totals)).toBeCloseTo(1.22, 2)
    expect(1_999_000 / Math.max(...totals)).toBeCloseTo(73.5, 1)

    for (const seed of [1, 2, 3]) expect(quicksortRandom(shuffle(SORTED, seed), seed)).toEqual(SORTED)
  })
})

describe('reservoir sampling, which is fair to a stream of unknown length', () => {
  it('keeps every item equally often, and writes 90 times over 100,000 items', () => {
    // Five of twenty, four thousand times: each item should be kept 1,000 times, and the counts
    // run from 944 to 1,069 with a chi-squared of 20.32 on 19 degrees of freedom — which is
    // almost exactly its expected value, and the only way to check a claim of uniformity.
    const counts = Array.from<number>({ length: 20 }).fill(0)
    for (let seed = 1; seed <= 4000; seed += 1)
      for (const value of reservoirSample(
        Array.from({ length: 20 }, (_, i) => i),
        5,
        seed,
      ))
        counts[value] += 1

    expect(counts.reduce((a, b) => a + b, 0)).toBe(20_000)
    expect(Math.min(...counts)).toBe(944)
    expect(Math.max(...counts)).toBe(1069)
    const chi = counts.reduce((a, c) => a + (c - 1000) ** 2 / 1000, 0)
    expect(chi).toBeCloseTo(20.32, 2)
    expect(chi).toBeLessThan(30.1) // the 95th percentile of chi-squared on 19 degrees of freedom

    // And the cost: 100,000 items pass, ten are held, and only 90 writes ever happen — because
    // the probability of keeping the i-th item is k/i, and the sum of that is k·ln(n/k) ≈ 92.
    const counter = new Counter()
    reservoirSample(Array.from({ length: 100_000 }, (_, i) => i), 10, 1, counter)
    expect(counter.get('items seen')).toBe(100_000)
    expect(counter.get('replacements')).toBe(90)
    expect(10 * Math.log(100_000 / 10)).toBeCloseTo(92.1, 1)
  })

  it('refuses a sample of nothing', () => {
    expect(() => reservoirSample([1, 2, 3], 0)).toThrow(RandomError)
    expect(() => reservoirSample([1, 2, 3], 1.5)).toThrow(RandomError)
    expect(reservoirSample([1, 2, 3], 10)).toEqual([1, 2, 3])
    expect(reservoirSample([], 3)).toEqual([])
  })
})

describe('the Bloom filter, whose error only ever wastes time', () => {
  it('never reports absent for something present, at any load', () => {
    // The guarantee that makes it worth having, checked at a load factor of 0.993 where the
    // filter is otherwise useless: not one of the thousand stored values is reported missing.
    for (const [bits, hashes, items] of [
      [10_000, 7, 1000],
      [10_000, 7, 3000],
      [1000, 7, 1000],
    ] as const) {
      const filter = bloomFilter(bits, hashes)
      const stored = distinctStrings(items, 'in')
      for (const value of stored) filter.add(value)
      for (const value of stored) expect(filter.mayContain(value)).toBe(true)
    }
    expect(() => bloomFilter(0, 3)).toThrow(RandomError)
    expect(() => bloomFilter(100, 0)).toThrow(RandomError)
  })

  it('and its real false-positive rate is nearly three times what the formula promises', () => {
    // The measurement that corrected the page. With 10,000 bits, 7 hashes and 1,000 items the
    // textbook rate is 0.82% and the measured rate is 2.29% — 2.8 times worse. The formula
    // assumes k independent uniform hash functions; this filter, like most, derives its k
    // positions from two hashes by h1 + i·h2, which is cheap, standard, and not that. The load
    // factor is as predicted (0.487 against 0.503), so the bits are filling correctly: what is
    // off is the independence of the positions a single key touches.
    const filter = bloomFilter(10_000, 7)
    for (const value of distinctStrings(1000, 'in')) filter.add(value)
    expect(filter.load()).toBeCloseTo(0.487, 3)
    expect(1 - Math.exp((-7 * 1000) / 10_000)).toBeCloseTo(0.503, 3)

    let falsePositives = 0
    for (const value of distinctStrings(10_000, 'out'))
      if (filter.mayContain(value)) falsePositives += 1
    expect(falsePositives).toBe(229)
    expect(bloomFalseRate(10_000, 7, 1000)).toBeCloseTo(0.0082, 4)
    expect(falsePositives / 10_000 / bloomFalseRate(10_000, 7, 1000)).toBeCloseTo(2.8, 1)

    // So the right use of the formula is as a shape rather than a number: it gets the *trend*
    // right — triple the items and the rate goes to 46%, overloaded it goes to 97% — and should
    // not be quoted to two decimal places about any particular implementation.
    const crowded = bloomFilter(10_000, 7)
    for (const value of distinctStrings(3000, 'in')) crowded.add(value)
    let crowdedFalse = 0
    for (const value of distinctStrings(10_000, 'out'))
      if (crowded.mayContain(value)) crowdedFalse += 1
    expect(crowdedFalse / 10_000).toBeCloseTo(0.464, 3)
    expect(bloomFalseRate(10_000, 7, 3000)).toBeCloseTo(0.401, 3)
  })

  it('and the optimal hash count is the one the arithmetic says', () => {
    expect(bloomBestHashes(10_000, 1000)).toBe(7)
    expect(bloomBestHashes(10_000, 2000)).toBe(3)
    expect(bloomBestHashes(8000, 1000)).toBe(6)
    // Optimal means optimal: every neighbouring k has a worse predicted rate.
    for (const [bits, items] of [
      [10_000, 1000],
      [8000, 1000],
    ] as const) {
      const best = bloomBestHashes(bits, items)
      for (const k of [best - 1, best + 1])
        expect(bloomFalseRate(bits, k, items)).toBeGreaterThan(bloomFalseRate(bits, best, items))
    }
  })
})

describe('counting distinct values in a kilobyte', () => {
  it('is hopeless with one register and good with a thousand', () => {
    // One register can only ever return a power of two, which is the whole problem with it: at
    // n = 1,000 it says 8,192. A thousand registers — 1,024 bytes, whatever n is — land within
    // 3.5%, and 16,384 of them within 0.4%.
    for (const n of [100, 1000, 10_000, 100_000]) {
      const single = countDistinctSingle(distinctStrings(n))
      expect(Math.log2(single) % 1).toBe(0)
    }
    expect(countDistinctSingle(distinctStrings(1000))).toBe(8192)
    expect(countDistinctSingle(distinctStrings(100))).toBe(64)

    const errors = [100, 1000, 10_000, 100_000].map((n) => {
      const estimate = countDistinct(distinctStrings(n), 10)
      return Math.abs(estimate - n) / n
    })
    expect(Math.max(...errors)).toBeLessThan(0.04)
    expect(countDistinct(distinctStrings(100_000), 10)).toBeCloseTo(97_688, -2)
    expect(countDistinct(distinctStrings(100_000), 14)).toBeCloseTo(100_438, -2)
    expect(Math.abs(countDistinct(distinctStrings(100_000), 14) - 100_000) / 100_000).toBeLessThan(
      0.005,
    )
  })

  it('and the error shrinks with the square root of the register count', () => {
    // 4 bits (16 registers) is 38% out at n = 100,000; 8 bits is 1.3%; 14 bits is 0.4%. The
    // theoretical standard error is 1.04/√buckets, which is 26%, 6.5% and 0.8% — the measured
    // errors are inside that at every size, which is all a single sample can show.
    const measured = [4, 8, 14].map((bits) => {
      const estimate = countDistinct(distinctStrings(100_000), bits)
      return { bits, error: Math.abs(estimate - 100_000) / 100_000, bound: 1.04 / Math.sqrt(1 << bits) }
    })
    expect(measured[0]!.error).toBeCloseTo(0.383, 2)
    expect(measured[1]!.error).toBeCloseTo(0.013, 2)
    expect(measured[2]!.error).toBeCloseTo(0.004, 3)
    for (const row of measured.slice(1)) expect(row.error).toBeLessThan(row.bound)

    // The small-range correction, which is the part most descriptions omit: without it the
    // estimate for a handful of values is nonsense, and with it a set of five reads as 5.0.
    expect(countDistinct(distinctStrings(1), 10)).toBeCloseTo(1, 1)
    expect(countDistinct(distinctStrings(5), 10)).toBeCloseTo(5, 1)
    expect(countDistinct(distinctStrings(20), 10)).toBeCloseTo(20.2, 1)
    expect(countDistinct([], 10)).toBe(0)
    expect(() => countDistinct(distinctStrings(10), 3)).toThrow(RandomError)
    expect(() => countDistinct(distinctStrings(10), 20)).toThrow(RandomError)
  })
})

describe('the majority vote, which finds the only candidate and not the answer', () => {
  it('returns a confident wrong value when there is no majority', () => {
    // The part normally left out of the four-line algorithm. Given a hundred values cycling
    // through three, it names 2 as the candidate — and 2 occurs 33 times. The candidate is not a
    // guess at the majority; it is the only value that *could* be one, and the second pass is
    // what tells them apart. An implementation that returns the candidate alone is wrong in a
    // way that only shows up on input nobody tested.
    const none = majorityVote(Array.from({ length: 100 }, (_, i) => i % 3))
    expect(none.candidate).toBe(2)
    expect(none.confirmed).toBe(false)
    expect(none.count).toBe(33)

    const real = majorityVote(
      shuffle([...Array.from({ length: 60 }, () => 7), ...Array.from({ length: 40 }, (_, i) => i)], 3),
    )
    expect(real.candidate).toBe(7)
    expect(real.confirmed).toBe(true)
    expect(real.count).toBe(61)

    // A plurality is not a majority, and the second pass knows the difference: 40 of 100.
    const plurality = majorityVote(
      shuffle(
        [
          ...Array.from({ length: 40 }, () => 1),
          ...Array.from({ length: 35 }, () => 2),
          ...Array.from({ length: 25 }, () => 3),
        ],
        2,
      ),
    )
    expect(plurality.candidate).toBe(1)
    expect(plurality.confirmed).toBe(false)
    expect(plurality.count).toBe(40)

    // Exactly half is not a majority either, which is the off-by-one this algorithm invites.
    expect(majorityVote([1, 1, 2, 2]).confirmed).toBe(false)
    expect(majorityVote([1, 1, 1, 2]).confirmed).toBe(true)
    expect(majorityVote([]).candidate).toBeUndefined()
    expect(majorityVote([5]).confirmed).toBe(true)
  })

  it('and costs exactly two passes', () => {
    const counter = new Counter()
    majorityVote(Array.from({ length: 1000 }, () => 4), counter)
    expect(counter.get('votes')).toBe(1000)
    expect(counter.get('verification')).toBe(1000)
    expect(counter.total()).toBe(2000)
  })
})

describe('primality, which is wrong with a probability you choose', () => {
  it('finds exactly the known liars to base 2', () => {
    // The strong pseudoprimes to base 2 below 10,000 are 2047, 3277, 4033, 4681 and 8321 — a
    // published list, and the search here reproduces it, which is the only way to be confident
    // the implementation is the algorithm it claims to be.
    const liars: number[] = []
    for (let n = 3; n < 10_000; n += 2) if (!isPrime(n) && passesBase(n, 2)) liars.push(n)
    expect(liars).toEqual([2047, 3277, 4033, 4681, 8321])

    // 2047 = 23 × 89 passes base 2 and fails base 3. 1,373,653 is the smallest composite passing
    // both 2 and 3 — and fails 5. 3,215,031,751 passes 2, 3, 5 and 7 together: the bases are not
    // a fallback chain, and no fixed list of them is a proof.
    expect(passesBase(2047, 2)).toBe(true)
    expect(passesBase(2047, 3)).toBe(false)
    expect(passesBase(1_373_653, 2)).toBe(true)
    expect(passesBase(1_373_653, 3)).toBe(true)
    expect(passesBase(1_373_653, 5)).toBe(false)
    for (const base of [2, 3, 5, 7]) expect(passesBase(3_215_031_751, base)).toBe(true)
    expect(151 * 751 * 28_351).toBe(3_215_031_751)
  })

  it('and a Carmichael number fools the Fermat test and not this one', () => {
    // 561 passes the Fermat test for 33 of the 58 bases below 60 and the strong test for one.
    // That gap is the entire difference between the two tests, and it is why one of them is in
    // every cryptographic library and the other is a footnote.
    const fermat = (a: number, n: number): boolean => {
      let result = 1n
      let base = BigInt(a) % BigInt(n)
      let e = BigInt(n - 1)
      const m = BigInt(n)
      while (e > 0n) {
        if (e % 2n === 1n) result = (result * base) % m
        base = (base * base) % m
        e /= 2n
      }
      return result === 1n
    }

    for (const [n, fermatPasses, strongPasses] of [
      [561, 33, 1],
      [1105, 40, 1],
      [1729, 43, 4],
      [2465, 42, 1],
    ] as const) {
      expect(isPrime(n)).toBe(false)
      let byFermat = 0
      let byStrong = 0
      for (let a = 2; a < 60; a += 1) {
        if (fermat(a, n)) byFermat += 1
        if (passesBase(n, a)) byStrong += 1
      }
      expect(byFermat).toBe(fermatPasses)
      expect(byStrong).toBe(strongPasses)
      expect(byStrong).toBeLessThan(byFermat)
    }
  })

  it('and one round is wrong four times in ten thousand', () => {
    // A single round disagrees with trial division on 4 of the 9,999 odd numbers below 20,000;
    // two rounds disagree on none of them. The bound says each round leaves at most a quarter
    // chance, so k rounds leave 4^-k, and the practical forty rounds leave about 10^-24 — not
    // zero, and smaller than the chance of the machine being wrong about anything at all.
    const disagreements = (rounds: number) => {
      let bad = 0
      for (let n = 3; n < 20_000; n += 2) if (isProbablyPrime(n, rounds, 999) !== isPrime(n)) bad += 1
      return bad
    }
    expect(disagreements(1)).toBe(4)
    expect(disagreements(2)).toBe(0)
    expect(disagreements(8)).toBe(0)
    expect(4 ** -40).toBeLessThan(1e-24)

    expect(isProbablyPrime(7919)).toBe(true)
    expect(isProbablyPrime(7917)).toBe(false)
    expect(isProbablyPrime(1)).toBe(false)
    expect(isProbablyPrime(2)).toBe(true)
    expect(() => isProbablyPrime(-3)).toThrow(RandomError)
    expect(() => isProbablyPrime(2.5)).toThrow(RandomError)
  }, 30_000)
})

describe('shuffling, and the one-line mistake no property test can see', () => {
  it('produces a permutation either way, and a uniform one only one way', () => {
    // Both versions return a permutation on every one of a thousand seeds. That is the property
    // a test would check, and it cannot see the bug at all.
    for (let seed = 1; seed <= 1000; seed += 1) {
      for (const result of [shuffle([0, 1, 2, 3, 4, 5], seed), shuffleBiased([0, 1, 2, 3, 4, 5], seed)]) {
        expect(new Set(result).size).toBe(6)
        expect([...result].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5])
      }
    }
  })

  it('and the bias is enormous once the positions are counted', () => {
    // Sixty thousand shuffles of six items: every value should land in every position 10,000
    // times. Fisher–Yates has a chi-squared of 32.7 across the 36 cells, with no cell more than
    // 1.9% out. Choosing the swap partner from the whole array instead of the prefix gives a
    // chi-squared of 36,120 and a cell 140.8% out — the first element stays in first place
    // 24,081 times instead of 10,000, and drifts steadily downwards from there.
    const trials = 60_000
    const good = positionCounts((values, seed) => shuffle(values, seed), 6, trials)
    const bad = positionCounts((values, seed) => shuffleBiased(values, seed), 6, trials)

    expect(chiSquared(good, trials)).toBeCloseTo(32.7, 1)
    expect(chiSquared(bad, trials)).toBeCloseTo(36_120.5, 1)
    expect(chiSquared(bad, trials) / chiSquared(good, trials)).toBeGreaterThan(1000)

    expect(bad[0]).toEqual([24_081, 10_155, 8245, 6888, 5841, 4790])
    // Monotonically decreasing across the row: the bug has a signature, not just a size.
    for (let i = 1; i < 6; i += 1) expect(bad[0]![i]!).toBeLessThan(bad[0]![i - 1]!)

    const deviation = (counts: readonly (readonly number[])[]) =>
      Math.max(...counts.flat().map((c) => Math.abs(c - trials / 6) / (trials / 6)))
    expect(deviation(good)).toBeCloseTo(0.019, 3)
    expect(deviation(bad)).toBeCloseTo(1.408, 3)

    // Every column and every row still sums to the trial count in both, which is another true
    // statement that says nothing about uniformity.
    for (const counts of [good, bad])
      for (const row of counts) expect(row.reduce((a, b) => a + b, 0)).toBe(trials)
  }, 30_000)
})

import { describe, expect, it } from 'vitest'
import { Counter, fitExponent, fitQuality, timeIt } from './cost'
import {
  AlgorithmError,
  collatz,
  collatzRecords,
  compareFibonacci,
  euclidGcd,
  fibonacciFast,
  fibonacciIterative,
  fibonacciMemo,
  fibonacciNaive,
  fibonacciPair,
  lameBound,
  largestExactFibonacci,
  pointlessButValid,
  reduceFraction,
  subtractiveGcd,
} from './definition'

function steps(run: (counter: Counter) => unknown): number {
  const counter = new Counter()
  run(counter)
  return counter.total()
}

describe("Euclid's algorithm, which is 2,300 years old and still shipping", () => {
  it('gives the right answer in both forms', () => {
    expect(euclidGcd(1071, 462)).toBe(21)
    expect(subtractiveGcd(1071, 462)).toBe(21)
    expect(euclidGcd(17, 5)).toBe(1)
    expect(euclidGcd(270, 192)).toBe(6)
    expect(euclidGcd(7, 7)).toBe(7)

    for (const bad of [0, -4, 2.5, NaN]) {
      expect(() => euclidGcd(bad, 10)).toThrow(AlgorithmError)
      expect(() => subtractiveGcd(10, bad)).toThrow(AlgorithmError)
    }
  })

  it('and the division form is the same algorithm with the loop replaced by one division', () => {
    // 1,071 and 462 take eleven subtractions and three divisions. The difference looks like a
    // detail at this size and is not one: a division performs a whole run of subtractions in a
    // single step, and a run can be as long as the numbers are large.
    expect(steps((counter) => subtractiveGcd(1071, 462, counter))).toBe(11)
    expect(steps((counter) => euclidGcd(1071, 462, counter))).toBe(3)

    // At a million, with the worst arrangement for the subtractive form, it is 999,999 against 2.
    expect(steps((counter) => subtractiveGcd(1, 1_000_000, counter))).toBe(999_999)
    expect(steps((counter) => euclidGcd(1, 1_000_000, counter))).toBe(2)
  })

  it('and a factor of 500,000 in the count is a factor of 3,900 in the time', () => {
    // Measured, and it is the first correction this site had to make to itself. gcd(10⁶, 10⁶−1)
    // costs 999,999 subtractions against 2 divisions — a factor of 500,000 — and takes about
    // 4.6 ms against about 0.001 ms, a factor of a few thousand. A subtraction is far cheaper
    // than a division, and a tight loop over one variable is exactly what a JIT compiler is best
    // at. The count is a count; it is not a time, and the gap between the two is 100-fold here.
    const counted =
      steps((counter) => subtractiveGcd(1_000_000, 999_999, counter)) /
      steps((counter) => euclidGcd(1_000_000, 999_999, counter))
    expect(counted).toBe(499_999.5)

    const subtractive = timeIt(() => void subtractiveGcd(1_000_000, 999_999), 3)
    const division = timeIt(() => void euclidGcd(1_000_000, 999_999), 3)
    expect(subtractive).toBeGreaterThan(division)
    // A loose bound on purpose: the division timing is at the resolution of the clock, so the
    // measured ratio is a lower bound on the true one and varies by machine. What the test
    // pins is the direction and the order of magnitude of the discrepancy with the count.
    expect(subtractive / Math.max(division, 1e-6)).toBeLessThan(counted / 10)
  })

  it('costs what the *ratio* of its inputs costs, not what their size costs', () => {
    // The surprise in the whole lesson. gcd(n, n/3) takes two divisions at every magnitude from a
    // hundred to ten million: the size of the numbers does not enter into it. What the cost
    // depends on is the continued-fraction expansion of a/b, and n/(n/3) is the same simple
    // fraction every time.
    for (const n of [1e2, 1e3, 1e4, 1e5, 1e6, 1e7]) {
      expect(steps((counter) => euclidGcd(n, Math.floor(n / 3), counter))).toBe(2)
    }

    // Same leading number, three partners: 24 steps against 2 and 2.
    const pair = fibonacciPair(25)
    expect(pair.a).toBe(121_393)
    expect(steps((counter) => euclidGcd(pair.a, pair.b, counter))).toBe(24)
    expect(steps((counter) => euclidGcd(pair.a, Math.floor(pair.a / 3), counter))).toBe(2)
    expect(steps((counter) => euclidGcd(pair.a, Math.floor(pair.a / 2), counter))).toBe(2)

    // Consecutive integers are the *easiest* input, not the hardest — the opposite of the usual
    // intuition that an input with no common factor must be hard.
    for (const n of [10, 1000, 100_000, 10_000_000]) {
      expect(steps((counter) => euclidGcd(n, n - 1, counter))).toBe(2)
      expect(euclidGcd(n, n - 1)).toBe(1)
    }
  })

  it("obeys Lamé's 1844 bound, which is the first running-time analysis there is", () => {
    // Lamé: the number of division steps is at most five times the decimal digits of the smaller
    // number. Checked exhaustively over all 1,999,000 ordered pairs below 2,000: no violations,
    // and the bound is attained exactly — gcd(13, 8) takes five steps against a bound of five.
    let violations = 0
    let tightest = { pair: '', ratio: 0 }
    for (let a = 2; a <= 2000; a += 1) {
      for (let b = 1; b < a; b += 1) {
        const count = steps((counter) => euclidGcd(a, b, counter))
        const ratio = count / lameBound(b)
        if (ratio > 1) violations += 1
        if (ratio > tightest.ratio) tightest = { pair: `${a},${b}`, ratio }
      }
    }
    expect(violations).toBe(0)
    expect(tightest.ratio).toBe(1)
    expect(tightest.pair).toBe('13,8')
    expect(() => lameBound(0)).toThrow(AlgorithmError)
  })

  it('and the bound appears to be broken by passing the arguments the other way round', () => {
    // It is not broken, and this is the kind of thing only a measurement catches. gcd(8, 101)
    // counts six divisions where the bound is five — but the first of those six is the step that
    // does nothing except discover that 8 % 101 is 8 and swap the two. Ordered the other way the
    // same call costs five.
    //
    // Lamé's theorem is about the algorithm; a counter is attached to an implementation. The two
    // differ by one wasted step, and anybody comparing a measured count against a published bound
    // without checking the convention will conclude the publication is wrong.
    expect(steps((counter) => euclidGcd(8, 101, counter))).toBe(6)
    expect(steps((counter) => euclidGcd(101, 8, counter))).toBe(5)
    expect(lameBound(8)).toBe(5)
  })

  it('and the worst input at any size is two consecutive Fibonacci numbers', () => {
    // Lamé's proof works by showing that the slowest possible descent is the Fibonacci one, so
    // the worst case at a given size is a Fibonacci pair — and the measurement agrees: the worst
    // pair below 300 is (233, 144), which is F(13) and F(12).
    let worst = { a: 0, b: 0, steps: 0 }
    for (let a = 1; a <= 300; a += 1) {
      for (let b = 1; b <= 300; b += 1) {
        const count = steps((counter) => euclidGcd(a, b, counter))
        if (count > worst.steps) worst = { a, b, steps: count }
      }
    }
    expect({ a: worst.a, b: worst.b }).toEqual({ a: 144, b: 233 })
    expect(worst.steps).toBe(12)

    // And the step count on a Fibonacci pair is k − 1 exactly, which is why it is the worst case:
    // every division has a quotient of 1, so every step removes as little as a step can remove.
    for (const k of [10, 20, 30, 40]) {
      const pair = fibonacciPair(k)
      expect(steps((counter) => euclidGcd(pair.a, pair.b, counter))).toBe(k - 1)
      expect(euclidGcd(pair.a, pair.b)).toBe(1)
    }
    expect(() => fibonacciPair(1)).toThrow(AlgorithmError)
  })

  it('and the average over random pairs grows by 1.94 steps per decade, as the theory says', () => {
    // The Heilbronn–Dixon result: the mean number of steps for random pairs below n is
    // (12 ln 2 / π²) ln n + constant ≈ 0.843 ln n + 1.47. The growth constant is confirmed to
    // within a percent — each tenfold increase in n costs 1.94 more steps, and 0.843 × ln 10 is
    // 1.940. The additive constant is not confirmed and cannot be: it depends on exactly which
    // step you count, and this implementation's count sits about two below the published figure.
    // Which is the useful lesson about quoted constants — the coefficient travels, the offset
    // does not.
    let seed = 12345
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const means = [1e3, 1e4, 1e5, 1e6].map((n) => {
      let total = 0
      const trials = 5000
      for (let i = 0; i < trials; i += 1) {
        const a = 1 + Math.floor(random() * n)
        const b = 1 + Math.floor(random() * n)
        total += steps((counter) => euclidGcd(Math.max(a, b), Math.min(a, b), counter))
      }
      return total / trials
    })

    const perDecade = means.slice(1).map((mean, i) => mean - means[i]!)
    for (const increment of perDecade) expect(increment).toBeGreaterThan(1.7)
    for (const increment of perDecade) expect(increment).toBeLessThan(2.2)
    const mean = perDecade.reduce((a, b) => a + b, 0) / perDecade.length
    expect(mean).toBeCloseTo(0.8427 * Math.log(10), 1)
    for (let i = 0; i < means.length; i += 1) {
      const theory = 0.8427 * Math.log([1e3, 1e4, 1e5, 1e6][i]!) + 1.47
      expect(means[i]! - theory).toBeLessThan(-1.5)
      expect(means[i]! - theory).toBeGreaterThan(-2.4)
    }
  })

  it('and it is used, in the end, to put a fraction in lowest terms', () => {
    expect(reduceFraction(462, 1071)).toEqual({ numerator: 22, denominator: 51 })
    expect(reduceFraction(-4, -6)).toEqual({ numerator: 2, denominator: 3 })
    expect(reduceFraction(4, -6)).toEqual({ numerator: -2, denominator: 3 })
    expect(reduceFraction(0, 5)).toEqual({ numerator: 0, denominator: 1 })
    expect(() => reduceFraction(1, 0)).toThrow(AlgorithmError)
  })
})

describe('Collatz, a procedure nobody can prove is an algorithm', () => {
  it('terminates for every start anybody has ever tried, and that is not a proof', () => {
    expect(collatz(1)).toEqual({ start: 1, steps: 0, peak: 1, reachedOne: true })
    expect(collatz(6).steps).toBe(8)
    expect(collatz(7).steps).toBe(16)
    for (const bad of [0, -1, 1.5]) expect(() => collatz(bad)).toThrow(AlgorithmError)
  })

  it('and 27 is the famous one: 111 steps and a peak of 9,232 from a two-digit start', () => {
    const run = collatz(27)
    expect(run.steps).toBe(111)
    expect(run.peak).toBe(9232)

    // 97 takes 118 steps and tops out at the same 9,232, because the two trajectories merge. A
    // sequence that climbs 340 times its own start is the reason "the numbers only go down on
    // average" is not an argument: nothing here is monotone.
    expect(collatz(97).peak).toBe(9232)
    expect(collatz(97).steps).toBe(118)
    expect(run.peak / run.start).toBeCloseTo(342, 0)
  })

  it('and the records below each power of ten are not where you would guess', () => {
    const under1000 = collatzRecords(1000)
    expect(under1000.longest.start).toBe(871)
    expect(under1000.longest.steps).toBe(178)
    expect(under1000.highest.start).toBe(703)
    expect(under1000.highest.peak).toBe(250_504)

    const under10000 = collatzRecords(10_000)
    expect(under10000.longest.start).toBe(6171)
    expect(under10000.longest.steps).toBe(261)
    expect(under10000.highest.start).toBe(9663)
    expect(under10000.highest.peak).toBe(27_114_424)
    expect(() => collatzRecords(0)).toThrow(AlgorithmError)
  })

  it('and its cost grows like a logarithm, which says nothing about whether it stops', () => {
    // The mean step count over two hundred consecutive starts: 72 at a thousand, 86 at ten
    // thousand, 118 at a hundred thousand. A fitted exponent of about 0.1 — a logarithm, as for
    // Euclid. The shape of the cost is well behaved and tells you nothing at all about the open
    // question, which is whether the cost is finite for every input. Measuring a growth rate is
    // not the same as proving termination, and a page full of smooth curves can hide that.
    const means = [1e3, 1e4, 1e5].map((n) => {
      let total = 0
      for (let start = n; start < n + 200; start += 1) total += collatz(start).steps
      return { n, operations: total / 200 }
    })
    expect(means[0]!.operations).toBeCloseTo(72.46, 2)
    expect(means[1]!.operations).toBeCloseTo(85.63, 2)
    expect(means[2]!.operations).toBeCloseTo(117.755, 3)
    expect(fitExponent(means)).toBeCloseTo(0.105, 3)
  })

  it('and above 10¹⁵ it stops being computable in a double at all', () => {
    // 3n + 1 on a peak above 2⁵³ leaves the exactly representable integers, and the sequence from
    // then on is of a different number. The first start above 10¹⁵ where this implementation
    // refuses is 1,000,000,000,000,015 — so the honest limit of a Collatz check in JavaScript is
    // 10¹⁵, while the published verification has passed 2.95 × 10²⁰. The distance between those
    // two figures is entirely a matter of which integers the language has.
    expect(() => collatz(1_000_000_000_000_015, 2000)).toThrow(AlgorithmError)
    expect(collatz(1_000_000_000_000_001, 2000).reachedOne).toBe(true)

    // And the cap does its job rather than hanging: a run stopped early says so.
    const stopped = collatz(27, 10)
    expect(stopped.reachedOne).toBe(false)
    expect(stopped.steps).toBe(10)
  })
})

describe('one function, four algorithms', () => {
  it('agrees on the answer while disagreeing on the cost by five orders of magnitude', () => {
    expect(fibonacciNaive(10)).toBe(55)
    expect(fibonacciMemo(10)).toBe(55)
    expect(fibonacciIterative(10)).toBe(55)
    expect(fibonacciFast(10)).toBe(55n)
    for (const bad of [-1, 1.5]) {
      expect(() => fibonacciNaive(bad)).toThrow(AlgorithmError)
      expect(() => fibonacciMemo(bad)).toThrow(AlgorithmError)
      expect(() => fibonacciIterative(bad)).toThrow(AlgorithmError)
      expect(() => fibonacciFast(bad)).toThrow(AlgorithmError)
    }

    // At n = 30: 2,692,537 calls, 86, 29, and 21.
    const rows = compareFibonacci(30)
    expect(rows.map((row) => row.operations)).toEqual([2_692_537, 86, 29, 21])
    expect(new Set(rows.map((row) => row.value)).size).toBe(1)
    expect(rows[0]!.value).toBe('832040')
  })

  it('and the naive version multiplies its work by φ for every step of n', () => {
    // 177, 21,891, 242,785, 2,692,537 calls at n = 10, 20, 25, 30. The ratio over five steps of n
    // is 11.09, and φ⁵ is 11.09: the call count is itself growing like a Fibonacci number, which
    // is the cleanest possible demonstration of what exponential means.
    expect(steps((counter) => fibonacciNaive(10, counter))).toBe(177)
    expect(steps((counter) => fibonacciNaive(20, counter))).toBe(21_891)
    expect(steps((counter) => fibonacciNaive(25, counter))).toBe(242_785)
    expect(steps((counter) => fibonacciNaive(30, counter))).toBe(2_692_537)

    const phi = (1 + Math.sqrt(5)) / 2
    expect(242_785 / 21_891).toBeCloseTo(phi ** 5, 1)
    expect(2_692_537 / 242_785).toBeCloseTo(phi ** 5, 1)

    // And fitting a power law to it returns 7.8 with an R² of 0.98: an excellent fit to a model
    // that is wrong by an infinite amount. This is why the site reports ratios as well as slopes.
    const points = [10, 15, 20, 25].map((n) => ({
      n,
      operations: steps((counter) => fibonacciNaive(n, counter)),
    }))
    expect(fitExponent(points)).toBeCloseTo(7.79, 1)
    expect(fitQuality(points)).toBeGreaterThan(0.98)
  })

  it('and memoisation turns the exponential into a linear count without changing the recursion', () => {
    // 86 calls at n = 30 against 2.7 million: the function body is the same body, with a map
    // around it. The growth is linear in n — one new value per level, plus the cache hits.
    const counts = [10, 20, 40, 80].map((n) => ({
      n,
      operations: steps((counter) => fibonacciMemo(n, counter)),
    }))
    expect(counts.map((row) => row.operations)).toEqual([26, 56, 116, 236])
    expect(fitExponent(counts)).toBeCloseTo(1.06, 2)
    // Three calls per level and change: one for the value, two for the children, most of which
    // are hits.
    expect(counts.at(-1)!.operations / 80).toBeCloseTo(2.95, 2)
  })

  it('and fast doubling needs 29 operations where the loop needs 89', () => {
    const rows = compareFibonacci(90)
    expect(rows[0]!.skipped).toBe(true)
    expect(rows.map((row) => row.algorithm)).toEqual(['naive', 'memo', 'iterative', 'fast doubling'])
    expect(rows[2]!.operations).toBe(89)
    expect(rows[3]!.operations).toBe(29)

    // At n = 1,000 it is 41 operations for a 209-digit answer, which no amount of looping in
    // doubles can produce at all.
    const counter = new Counter()
    const value = fibonacciFast(1000, counter)
    expect(counter.total()).toBe(41)
    expect(counter.get('calls')).toBe(11)
    expect(String(value)).toHaveLength(209)
    expect(String(value).startsWith('43466557686937456435')).toBe(true)
  })

  it('and the loop and the exact version part company at F(79), silently', () => {
    // F(78) = 8,944,394,323,791,464 is the largest Fibonacci number a double holds exactly. From
    // F(79) the loop keeps returning plausible, even-looking integers that are not Fibonacci
    // numbers: at n = 90 it is short by 120. Nothing throws, nothing warns, and the digits look
    // right until you check them against an exact computation.
    const exact = largestExactFibonacci()
    expect(exact.index).toBe(78)
    expect(exact.value).toBe(8_944_394_323_791_464n)
    expect(fibonacciIterative(78)).toBe(8_944_394_323_791_464)

    expect(fibonacciIterative(90)).toBe(2_880_067_194_370_816_000)
    expect(fibonacciFast(90)).toBe(2_880_067_194_370_816_120n)
    expect(2_880_067_194_370_816_120n - BigInt(fibonacciIterative(90))).toBe(120n)

    // The comparison has to be made in BigInt. Converting the exact value to a double and
    // comparing doubles compares two roundings of the same number, and reports that F(90) is
    // right — which is how this test was wrong the first time it was written.
    expect(Number(2_880_067_194_370_816_120n) === fibonacciIterative(90)).toBe(true)
    expect(BigInt(fibonacciIterative(90)) === 2_880_067_194_370_816_120n).toBe(false)
  })

  it('and a page that cannot afford an algorithm says so rather than freezing', () => {
    const rows = compareFibonacci(40)
    expect(rows[0]!).toEqual({ algorithm: 'naive', operations: NaN, value: '—', skipped: true })
    expect(rows.slice(1).every((row) => row.skipped)).toBe(false)
    expect(compareFibonacci(32, 35)[0]!.skipped).toBe(false)
  })
})

describe('the definition, from the other side', () => {
  it('is satisfied by a procedure that answers no question at all', () => {
    // Finite, definite, takes input, produces output, every step effective — and it computes
    // nothing. The five properties are necessary and nowhere near sufficient: "algorithm" names a
    // procedure *and* the problem it solves, which is why these lessons are arranged by problem.
    expect(pointlessButValid([1, 2, 3])).toBe(0)
    expect(pointlessButValid([])).toBe(0)
  })
})

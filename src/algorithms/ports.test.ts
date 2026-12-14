import { describe, expect, it } from 'vitest'
import {
  CSHARP_SORTS,
  DIVERGENCES,
  PORT_MODULES,
  PortsError,
  ROUNDING_CASES,
  bloomRun,
  builtInSort,
  doubleCeiling,
  fibonacciDouble,
  fibonacciExact,
  keepsOrderOfEquals,
  recursionDepth,
  roundHalfEven,
  roundHalfUp,
  taggedInput,
  textbookRate,
} from './ports'

describe('the library sort, where one language has one answer and the other three', () => {
  it('is stable here, and the sorted keys say nothing about whether it is', () => {
    // ES2019 requires it, so there is one answer and it is yes. The tags come back 1,4,7 then
    // 0,2,5 then 3,6 — each group in arrival order.
    expect(keepsOrderOfEquals(builtInSort)).toBe(true)
    expect(builtInSort(taggedInput()).map((item) => item.tag)).toEqual([1, 4, 7, 0, 2, 5, 3, 6])

    // And this is why the question cannot be answered by looking at output: the keys come back
    // 11122233 from a stable sort and 11122233 from an unstable one. The whole difference is in
    // a field the comparator never saw.
    expect(builtInSort(taggedInput()).map((item) => item.key).join('')).toBe('11122233')

    // A sort that does not sort is a different fault and is reported as one, so that a stability
    // result can never be read off a wrong answer.
    expect(() => keepsOrderOfEquals((values) => values)).toThrow(PortsError)
  })

  it('and C# answers the same question three ways', () => {
    // Measured by ButTheStandardLibraryIsWhereTheTwoLanguagesActuallyDiffer in the C# suite:
    // Array.Sort and List<T>.Sort are introsort and reorder equal keys; OrderBy does not. The two
    // unstable ones are the two that look like the obvious default.
    expect(CSHARP_SORTS.map((sort) => sort.stable)).toEqual([false, false, true])
    expect(CSHARP_SORTS.filter((sort) => sort.stable)).toHaveLength(1)
  })
})

describe('rounding, which appeared four times in one port', () => {
  it('differs on exactly half of the halves and on nothing else', () => {
    // Away-from-zero and to-even disagree only at an exact midpoint, and there only half the
    // time: of the 1,001 halves from 0.5 to 1000.5 they differ on 501 and agree on 500. Which is
    // the whole reason this survives a test suite — a test that happens to use 3.5 proves the two
    // rules identical. (The split is 501/500 rather than 500/500 because the run starts at 0.5,
    // where they differ. I wrote 500 before measuring it, which is the same mistake this file is
    // about.)
    let differ = 0
    let agree = 0
    for (let i = 1; i <= 2001; i += 2) {
      if (roundHalfUp(i / 2) === roundHalfEven(i / 2)) agree += 1
      else differ += 1
    }
    expect(differ).toBe(501)
    expect(agree).toBe(500)
    expect(differ + agree).toBe(1001)

    // Away from a midpoint they are the same function.
    for (const value of [2.4, 2.6, -2.4, 0.1, 99.99]) {
      expect(roundHalfUp(value)).toBe(roundHalfEven(value))
    }
    expect(roundHalfEven(2.5)).toBe(2)
    expect(roundHalfEven(3.5)).toBe(4)
    expect(roundHalfEven(4.5)).toBe(4)
    expect(roundHalfEven(0.5)).toBe(0)
    expect(Math.round(2.5)).toBe(3)
    expect(Math.round(-2.5)).toBe(-2)
  })

  it('and every value the port met is an exact midpoint', () => {
    // 5/2, 17/8, 9/16 and 65/16: all exactly representable in binary, all exactly halfway at the
    // number of digits asked for. The four are the edge count in the graph generator, the greedy
    // cover's ratio at k = 16, and the best and worst compression ratios at sixteen bits.
    expect(ROUNDING_CASES).toHaveLength(4)
    for (const subject of ROUNDING_CASES) {
      const scaled = subject.value * 10 ** subject.digits
      expect(scaled - Math.floor(scaled)).toBe(0.5)
      expect(roundHalfUp(subject.value, subject.digits)).not.toBe(
        roundHalfEven(subject.value, subject.digits),
      )
      // `toFixed` rounds the same way `Math.round` does, so the printed column diverges with the
      // computed one — which is how two of these four were found, in a diff of printed output.
      expect(subject.value.toFixed(subject.digits)).toBe(
        roundHalfUp(subject.value, subject.digits).toFixed(subject.digits),
      )
    }
    expect(ROUNDING_CASES.map((subject) => subject.value.toFixed(subject.digits))).toEqual([
      '3',
      '2.13',
      '0.563',
      '4.063',
    ])
    expect(
      ROUNDING_CASES.map((subject) =>
        roundHalfEven(subject.value, subject.digits).toFixed(subject.digits),
      ),
    ).toEqual(['2', '2.12', '0.562', '4.062'])
  })

  it('and floor(x + 0.5) is what the port writes instead of either default', () => {
    // The repair, where a count has to match across the two languages: neither `Math.round` nor
    // `Math.Round`, but the arithmetic spelt out. It agrees with away-from-zero on all four, by
    // construction — which is the point, since the TypeScript side was there first.
    for (const subject of ROUNDING_CASES) {
      const scale = 10 ** subject.digits
      expect(Math.floor(subject.value * scale + 0.5) / scale).toBe(
        roundHalfUp(subject.value, subject.digits),
      )
    }
  })
})

describe('the integer ceiling, the one divergence JavaScript cannot show', () => {
  it('stops being exact at F(79), one short, and says nothing about it', () => {
    // 8,944,394,323,791,464 is the last Fibonacci number a double holds exactly. The next is
    // 14,472,334,024,676,221 and the double says ...220: short by one, silently, with no flag of
    // any kind. Found by comparing against BigInt — comparing two doubles compares two roundings
    // of the same number and would have reported this as fine.
    const ceiling = doubleCeiling()
    expect(ceiling.lastExact).toBe(78)
    expect(ceiling.lastExactValue).toBe(8_944_394_323_791_464)
    expect(ceiling.firstWrong).toBe(79)
    expect(ceiling.said).toBe(14_472_334_024_676_220)
    expect(ceiling.shouldHaveSaid).toBe(14_472_334_024_676_221n)
    expect(ceiling.shortBy).toBe(1n)

    // And it is the 2^53 boundary rather than anything about Fibonacci: F(78) is under it and
    // F(79) is over.
    expect(ceiling.lastExactValue).toBeLessThan(2 ** 53)
    expect(ceiling.said).toBeGreaterThan(2 ** 53)
  })

  it('and the checked long reaches F(92) and then throws', () => {
    // Measured by ButTheCheckedLongGetsFourteenMoreTermsAndThenSaysSo. Fourteen more terms, and
    // then a loud failure instead of a quiet one: F(92) is the largest that fits in a signed
    // 64-bit integer and F(93) is the first that does not, where the C# loop raises
    // OverflowException and the double here returns an answer and no warning.
    expect(fibonacciExact(92)).toBe(7_540_113_804_746_346_429n)
    expect(fibonacciExact(92) < 2n ** 63n).toBe(true)
    expect(fibonacciExact(93) < 2n ** 63n).toBe(false)
    expect(92 - 78).toBe(14)

    // And the error is 254, not the 262 the printed numbers suggest — because what JavaScript
    // prints is not what it holds. `12200160415121877000` is the shortest decimal that round-trips
    // to the stored double; the stored double is ...876992. Subtracting the printed forms gives
    // the wrong error, which is how this assertion was wrong the first time.
    expect(fibonacciDouble(93)).toBe(12_200_160_415_121_877_000)
    expect(String(fibonacciDouble(93))).toBe('12200160415121877000')
    expect(BigInt(fibonacciDouble(93))).toBe(12_200_160_415_121_876_992n)
    expect(BigInt(fibonacciDouble(93)) - fibonacciExact(93)).toBe(254n)

    // The four gaps the lesson's table shows, each taken against the stored value. F(92) is off
    // by 67 — not by 1 like F(79), and not by the 429 the printed decimals suggest.
    const gaps = [78, 79, 92, 93].map((n) => {
      const stored = BigInt(fibonacciDouble(n))
      const exact = fibonacciExact(n)
      return stored > exact ? stored - exact : exact - stored
    })
    expect(gaps).toEqual([0n, 1n, 67n, 254n])

    expect(() => fibonacciDouble(-1)).toThrow(PortsError)
    expect(() => fibonacciExact(1.5)).toThrow(PortsError)
  })
})

describe('the stack, which belongs to the machine and not to the program', () => {
  it('ends in an exception this function can catch and return from', () => {
    // The number is this engine's and is reported rather than asserted — it was 12,501 under Node
    // when this was written, and a browser will say something else. What is asserted is that the
    // limit arrives catchably: `recursionDepth` returns a number instead of ending the process,
    // which is precisely what the same code in C# cannot do, because StackOverflowException
    // cannot be caught at all.
    const depth = recursionDepth()
    expect(depth).toBeGreaterThan(1000)
    expect(depth).toBeLessThan(1_000_000)

    // Stable within a run, which is worth knowing before putting it on a page: three calls in a
    // row agree, so the figure a reader sees is not noise.
    expect(recursionDepth()).toBe(depth)

    // And the comparison the structures lesson makes is between frames of different sizes, not
    // between languages at one size: a bare call reaches further than the tree-height recursion,
    // which dies below 10,000 on the same machine where .NET holds 14,834 of it.
    expect(depth).toBeGreaterThan(10_000)
  })
})

describe('the Bloom sum that left 32 bits', () => {
  it('reaches seven times the 32-bit ceiling and stays exact in a double', () => {
    // h1 + i·h2 + i² with two 32-bit hashes and i up to 6 reaches 30,054,792,386 — just under
    // seven times 2^32, and far under 2^53, so a double holds every one of them exactly. Nothing
    // in the TypeScript needs to know that.
    const widened = bloomRun(false)
    expect(widened.largestSum).toBe(30_054_792_386)
    expect(widened.largestSum / 2 ** 32).toBeCloseTo(6.998, 3)
    expect(widened.largestSum).toBeLessThan(Number.MAX_SAFE_INTEGER)
  })

  it('and wrapping it builds a different filter rather than a broken one', () => {
    // The same code over `uint` wraps at 2^32, which is what the first draft of the C# port did.
    // Both filters work: both report every stored value present, and both have a false-positive
    // rate about 2.8 times the textbook formula. They are simply not the same filter — 240 false
    // positives against 206, and a bit load of 0.489 against 0.484.
    const widened = bloomRun(false)
    const wrapped = bloomRun(true)
    expect(widened.falsePositives).toBe(240)
    expect(wrapped.falsePositives).toBe(206)
    expect(widened.load).toBeCloseTo(0.4893, 4)
    expect(wrapped.load).toBeCloseTo(0.4837, 4)

    // Which is the reason this one had to be repaired rather than recorded. Every property a
    // Bloom filter guarantees holds in both, so no test of the guarantee could have caught it —
    // only a diff of the counts against the other language.
    expect(widened.rate / textbookRate(10_000, 7, 1000)).toBeCloseTo(2.93, 2)
    expect(wrapped.rate / textbookRate(10_000, 7, 1000)).toBeCloseTo(2.51, 2)
    expect(widened.falsePositives).toBeGreaterThan(wrapped.falsePositives)
  })
})

describe('the port, as a table', () => {
  it('has eleven modules, four of which turned nothing up at all', () => {
    expect(PORT_MODULES).toHaveLength(11)
    expect(PORT_MODULES.filter((module) => module.cause === 'none')).toHaveLength(4)
    expect(PORT_MODULES.map((module) => module.id)).toContain('frontier')

    // Only two probes printed different lines, and both differences are the same rounding rule.
    const printed = PORT_MODULES.filter((module) => module.printedDifferently)
    expect(printed.map((module) => module.id)).toEqual(['hard', 'limits'])
    for (const module of printed) expect(module.cause).toBe('rounding')
  })

  it('and six divergences, two of them reproducible here', () => {
    expect(DIVERGENCES).toHaveLength(6)
    expect(DIVERGENCES.filter((divergence) => divergence.reproduced).map((d) => d.id)).toEqual([
      'rounding',
      'bloom',
    ])
    // Every cited test is named in full, so a reader can find it rather than take it on trust.
    for (const divergence of DIVERGENCES) {
      expect(divergence.test).toMatch(/^[A-Z][A-Za-z]+$/)
      expect(divergence.test.length).toBeGreaterThan(20)
    }
  })

  it('and names a cause for every module that turned something up', () => {
    // The causes are the point of the table: not one of them is an algorithm, and every module
    // that diverged did so for one of five reasons that have nothing to do with what it computes.
    const causes = new Set(PORT_MODULES.map((module) => module.cause))
    expect([...causes].sort()).toEqual([
      'arithmetic',
      'library',
      'machine',
      'none',
      'rounding',
      'type',
    ])
    expect(PORT_MODULES.filter((module) => module.cause === 'rounding')).toHaveLength(3)
  })
})

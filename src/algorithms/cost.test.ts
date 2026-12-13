import { describe, expect, it } from 'vitest'
import {
  CLASSES,
  Counter,
  CostError,
  SHAPES,
  classify,
  crossover,
  fitExponent,
  fitQuality,
  localExponent,
  measure,
  scaleShapeTo,
  sweep,
  timeIt,
} from './cost'

const SIZES = [100, 200, 400, 800, 1600, 3200]

function pointsOf(shape: (n: number) => number) {
  return SIZES.map((n) => ({ n, operations: shape(n) }))
}

describe('counting what an algorithm does', () => {
  it('tallies by kind and refuses to pretend the kinds are comparable', () => {
    const counter = new Counter()
    counter.count('comparisons', 3)
    counter.count('swaps')
    counter.count('comparisons')
    expect(counter.get('comparisons')).toBe(4)
    expect(counter.get('swaps')).toBe(1)
    expect(counter.get('never happened')).toBe(0)
    expect(counter.total()).toBe(5)
    expect(counter.snapshot()).toEqual({ comparisons: 4, swaps: 1 })

    counter.reset()
    expect(counter.total()).toBe(0)
  })

  it('measures one run and sweeps a range of sizes', () => {
    const one = measure(10, (counter) => {
      for (let i = 0; i < 10; i += 1) counter.count('steps')
      return 'done'
    })
    expect(one).toEqual({ n: 10, counts: { steps: 10 }, operations: 10, result: 'done' })

    const rows = sweep([1, 2, 3], (n, counter) => {
      counter.count('steps', n * n)
      return n * n
    })
    expect(rows.map((row) => row.operations)).toEqual([1, 4, 9])
    expect(rows.map((row) => row.result)).toEqual([1, 4, 9])
    expect(() => sweep([], () => 0)).toThrow(CostError)
  })
})

describe('fitting a growth law to measurements', () => {
  it('recovers the exponent of every power law exactly', () => {
    expect(fitExponent(pointsOf(SHAPES.linear!))).toBeCloseTo(1, 12)
    expect(fitExponent(pointsOf(SHAPES.quadratic!))).toBeCloseTo(2, 12)
    expect(fitExponent(pointsOf(SHAPES.cubic!))).toBeCloseTo(3, 12)
    expect(fitExponent(pointsOf(SHAPES.constant!))).toBeCloseTo(0, 12)
    expect(fitQuality(pointsOf(SHAPES.quadratic!))).toBeCloseTo(1, 12)

    expect(() => fitExponent([{ n: 10, operations: 5 }])).toThrow(CostError)
    expect(() => fitExponent([{ n: 10, operations: 1 }, { n: 10, operations: 2 }])).toThrow(CostError)
    expect(() => fitQuality(pointsOf(SHAPES.linear!).slice(0, 2))).toThrow(CostError)
  })

  it('and n log n has no exponent, so the one it is given depends on where you look', () => {
    // The measurement that makes the rest of this site careful about quoted complexities. A power
    // law has one exponent everywhere; n log n does not, so the fitted slope is a property of the
    // range of sizes rather than of the algorithm. Over 100..200 it is 1.202; over 100..10⁶ it is
    // 1.119, and it keeps falling towards 1 for as long as you keep measuring.
    const over = (top: number) =>
      fitExponent([100, top].map((n) => ({ n, operations: n * Math.log2(n) })))
    expect(over(200)).toBeCloseTo(1.2023, 4)
    expect(over(400)).toBeCloseTo(1.1898, 4)
    expect(over(10_000)).toBeCloseTo(1.1505, 4)
    expect(over(1_000_000)).toBeCloseTo(1.1193, 4)
    expect(over(1e12)).toBeLessThan(over(1e6))

    // And the excess over 1 is exactly the slope a pure logarithm gets on the same sizes, which is
    // the arithmetic reason the two are hard to tell apart: the signal distinguishing n log n from
    // n *is* the signal distinguishing log n from a constant.
    const linearithmic = fitExponent(pointsOf(SHAPES.linearithmic!))
    const logarithmic = fitExponent(pointsOf(SHAPES.logarithmic!))
    expect(linearithmic - 1).toBeCloseTo(logarithmic, 12)
    expect(logarithmic).toBeCloseTo(0.1611, 4)
  })

  it('reports a local slope between two sizes, which is all two runs can support', () => {
    const points = pointsOf(SHAPES.linearithmic!)
    const locals = points.slice(1).map((point, i) => localExponent(points[i]!, point))
    // Falling all the way: 1.202, 1.177, 1.158, 1.142, 1.130. Two runs of an n log n algorithm
    // report an exponent that is wrong by up to 20%, and nothing in the two runs says so.
    expect(locals[0]).toBeCloseTo(1.2023, 4)
    expect(locals.at(-1)).toBeCloseTo(1.1295, 4)
    expect(locals.every((slope, i) => i === 0 || slope < locals[i - 1]!)).toBe(true)

    expect(() => localExponent({ n: 5, operations: 1 }, { n: 5, operations: 2 })).toThrow(CostError)
    expect(() => localExponent({ n: 0, operations: 1 }, { n: 5, operations: 2 })).toThrow(CostError)
  })

  it('and a power law fits an exponential beautifully and tells you nothing', () => {
    // 2ⁿ measured at five sizes: R² = 0.98, which by the usual standard is an excellent fit, and
    // the exponent is 7.8, which is not a complexity class. A good fit to the wrong model is the
    // most dangerous measurement on this page, because the number that would warn you — R² — is
    // the number that looks fine.
    const exponential = [10, 15, 20, 25, 30].map((n) => ({ n, operations: 2 ** n }))
    expect(fitQuality(exponential)).toBeGreaterThan(0.97)
    expect(fitExponent(exponential)).toBeGreaterThan(6)

    // What does catch it: the ratio between successive doublings of n is constant for a power law
    // and explodes for an exponential.
    const ratios = exponential.slice(1).map((row, i) => row.operations / exponential[i]!.operations)
    expect(ratios.every((ratio) => ratio === 32)).toBe(true)
    const quadratic = [10, 15, 20, 25, 30].map((n) => ({ n, operations: n * n }))
    const quadraticRatios = quadratic.slice(1).map((row, i) => row.operations / quadratic[i]!.operations)
    expect(Math.max(...quadraticRatios) / Math.min(...quadraticRatios)).toBeLessThan(2)
  })
})

describe('naming the class from the measurements', () => {
  it('gets every textbook shape right when the shape is exact', () => {
    for (const name of ['constant', 'logarithmic', 'linear', 'linearithmic', 'quadratic', 'cubic']) {
      expect(classify(pointsOf(SHAPES[name]!)).cls).toBe(name)
    }
    expect(CLASSES).toContain('worse than cubic')
    expect(classify([10, 12, 14, 16].map((n) => ({ n, operations: 2 ** n }))).cls).toBe(
      'worse than cubic',
    )
  })

  it('and gets a quadratic with a linear term in it wrong, which is most real code', () => {
    // n²/2 + 1000n is quadratic, and at these sizes the linear term is most of the work: the
    // fitted slope is 1.27 and the verdict comes back "linearithmic". The classifier is not
    // broken — the data really does look like n log n over this range — which is the point. An
    // asymptotic class is a statement about sizes you did not measure.
    const mixed = SIZES.map((n) => ({ n, operations: (n * n) / 2 + 1000 * n }))
    const verdict = classify(mixed)
    expect(verdict.cls).toBe('linearithmic')
    expect(verdict.slope).toBeCloseTo(1.254, 3)

    // Measure the same algorithm a thousand times further out and it owns up.
    const further = [1e5, 2e5, 4e5, 8e5].map((n) => ({ n, operations: (n * n) / 2 + 1000 * n }))
    expect(classify(further).cls).toBe('quadratic')
    expect(classify(further).slope).toBeCloseTo(1.99, 2)
  })
})

describe('crossovers and shapes', () => {
  it('finds where the better algorithm takes over, and requires it to stay ahead', () => {
    // 50n against n²: equal at 50, so 51 is the first size where the linear one is strictly ahead
    // and stays ahead.
    const sizes = [10, 20, 40, 51, 80, 160]
    expect(crossover(sizes, (n) => n * n, (n) => 50 * n)).toBe(51)
    // Nothing crosses: undefined rather than a number that would be read as a size.
    expect(crossover(sizes, (n) => n, (n) => n * n)).toBeUndefined()
    // A single early crossing that does not hold is not reported as the crossover: at n = 20 the
    // better curve is ahead and at n = 30 it is behind again, so the answer is the later size
    // where it goes ahead and stays there.
    const noisy = [10, 20, 30, 40]
    expect(crossover(noisy, (n) => (n === 20 || n === 40 ? 1000 : 10), () => 100)).toBe(40)
    // And when it never settles, nothing is returned rather than the first crossing.
    expect(crossover(noisy, (n) => (n === 20 ? 1000 : 10), () => 100)).toBeUndefined()
  })

  it('scales a textbook curve to a measurement so the shapes can be compared at all', () => {
    const anchor = { n: 1000, operations: 2_500_000 }
    const fitted = scaleShapeTo(SHAPES.quadratic!, anchor)
    expect(fitted(1000)).toBeCloseTo(2_500_000, 6)
    expect(fitted(2000)).toBeCloseTo(10_000_000, 6)
    expect(() => scaleShapeTo(() => 0, anchor)).toThrow(CostError)
  })

  it('and the factorial shape passes 2ⁿ at n = 4 and the number of atoms at n = 58', () => {
    expect(SHAPES.factorial!(4)).toBe(24)
    expect(SHAPES.exponential!(4)).toBe(16)
    expect(SHAPES.factorial!(3)).toBeLessThan(SHAPES.exponential!(3))
    const atoms = 1e80
    const first = [...Array(100).keys()].find((n) => SHAPES.factorial!(n) > atoms)
    expect(first).toBe(59)
  })
})

describe('timing, as distinct from counting', () => {
  it('reports the fastest repeat rather than the mean', () => {
    let runs = 0
    const ms = timeIt(() => {
      runs += 1
      // Enough work that the timer has something to measure on every platform.
      let total = 0
      for (let i = 0; i < 50_000; i += 1) total += i
      expect(total).toBe(1_249_975_000)
    }, 3)
    expect(runs).toBe(3)
    expect(ms).toBeGreaterThanOrEqual(0)
    expect(ms).toBeLessThan(1000)
    expect(() => timeIt(() => {}, 0)).toThrow(CostError)
  })
})

import { describe, expect, it } from 'vitest'
import { Counter, crossover, fitExponent, timeIt } from './cost'
import {
  SORTERS,
  SortError,
  compareSorters,
  countingSort,
  inputOf,
  isSorted,
  keepsOrderOfEquals,
  lowerBound,
  mergeSort,
  quickSort,
  quickSortLastPivot,
  selectionSort,
  type Sorter,
} from './sorting'

function comparisonsOf(sort: Sorter, input: readonly number[]): number {
  const counter = new Counter()
  sort(input, counter)
  return counter.get('comparisons')
}

function movesOf(sort: Sorter, input: readonly number[]): number {
  const counter = new Counter()
  sort(input, counter)
  return counter.get('moves')
}

describe('seven algorithms for one problem', () => {
  it('all of them sort, which is the assertion every other one here rests on', () => {
    for (const kind of ['sorted', 'reversed', 'shuffled', 'few unique'] as const) {
      for (const n of [0, 1, 2, 3, 17, 500]) {
        const input = inputOf(kind, n)
        const expected = [...input].sort((a, b) => a - b)
        for (const [name, sort] of Object.entries(SORTERS)) {
          expect(sort(input), `${name} on ${kind} at n=${n}`).toEqual(expected)
        }
        expect(countingSort(input, { low: 0, high: Math.max(n, 1) })).toEqual(expected)
      }
    }
    expect(isSorted([1, 2, 2, 3])).toBe(true)
    expect(isSorted([1, 3, 2])).toBe(false)
    expect(() => inputOf('sorted', 1.5)).toThrow(SortError)
  })

  it('and the shuffle is fixed, so a count quoted on the page is the count a reader sees', () => {
    expect(inputOf('shuffled', 8)).toEqual(inputOf('shuffled', 8))
    expect(inputOf('shuffled', 8)).not.toEqual(inputOf('sorted', 8))
    expect(comparisonsOf(SORTERS.insertion!, inputOf('shuffled', 1000))).toBe(260_005)
  })
})

describe('the lower bound, which is a theorem rather than an estimate', () => {
  it('is log₂(n!), and stays finite long past the point where n! does not', () => {
    expect(lowerBound(0)).toBe(0)
    expect(lowerBound(1)).toBe(0)
    expect(lowerBound(2)).toBeCloseTo(1, 12)
    expect(lowerBound(3)).toBeCloseTo(Math.log2(6), 12)
    expect(lowerBound(100)).toBeCloseTo(524.76, 2)
    expect(lowerBound(1000)).toBeCloseTo(8529.4, 1)

    // 1,000,000! has 5,565,709 digits and overflows a double by an enormous margin; the number of
    // comparisons needed to sort a million things is 18,488,885, which is an ordinary number. The
    // bound has to be computed through logarithms or it cannot be computed at all.
    expect(lowerBound(1_000_000)).toBeCloseTo(18_488_885, 0)
    expect(Number.isFinite(lowerBound(1e9))).toBe(true)
    expect(() => lowerBound(-1)).toThrow(SortError)
  })

  it('and merge sort comes within 5% of it, while heapsort is reliably twice it', () => {
    // The ratio of actual comparisons to the information-theoretic minimum, measured at four
    // sizes. Merge sort closes on the bound as n grows — 1.16 at a hundred, 1.05 at a hundred
    // thousand — and heapsort sits at almost exactly 2 at every size, which is a fact about
    // heapsort's sift-down rather than about n: each sift compares twice per level.
    const ratios = (name: string) =>
      [100, 1000, 10_000, 100_000].map(
        (n) => comparisonsOf(SORTERS[name]!, inputOf('shuffled', n)) / lowerBound(n),
      )

    const merge = ratios('merge')
    expect(merge[0]).toBeCloseTo(1.161, 3)
    expect(merge[3]).toBeCloseTo(1.052, 3)
    expect(merge.every((ratio, i) => i === 0 || ratio < merge[i - 1]!)).toBe(true)

    const heap = ratios('heap')
    for (const ratio of heap) expect(ratio).toBeGreaterThan(1.9)
    for (const ratio of heap) expect(ratio).toBeLessThan(2.0)

    const quick = ratios('quick')
    for (const ratio of quick) expect(ratio).toBeGreaterThan(1.2)
    for (const ratio of quick) expect(ratio).toBeLessThan(1.35)
  })

  it('and counting sort goes under the bound, because the bound is about comparisons', () => {
    // 2n operations to sort n numbers — a tenth of the comparison bound at a million — and no
    // comparison anywhere in it. The theorem is not violated: it is a statement about algorithms
    // that learn about their input only by comparing elements, and this one reads the values.
    for (const n of [1000, 100_000]) {
      const counter = new Counter()
      const out = countingSort(inputOf('shuffled', n), { low: 0, high: n - 1 }, counter)
      expect(isSorted(out)).toBe(true)
      expect(counter.total()).toBe(2 * n)
      expect(counter.get('comparisons')).toBe(0)
      expect(counter.total()).toBeLessThan(lowerBound(n))
    }

    // And the price, which the operation counter cannot see: three numbers spread over four
    // million cost six operations and a four-million-slot array. The resource that hurts here is
    // memory, and a page that counts only operations would report this as the cheapest sort on
    // the site.
    const counter = new Counter()
    expect(countingSort([1, 500_000, 4_000_000], { low: 0, high: 4_000_000 }, counter)).toEqual([
      1, 500_000, 4_000_000,
    ])
    expect(counter.total()).toBe(6)
    expect(() => countingSort([1], { low: 0, high: 9_000_000 })).toThrow(SortError)
    expect(() => countingSort([1.5], { low: 0, high: 10 })).toThrow(SortError)
    expect(() => countingSort([99], { low: 0, high: 10 })).toThrow(SortError)
    expect(() => countingSort([1], { low: 10, high: 0 })).toThrow(SortError)
  })
})

describe('the input decides, more than the algorithm does', () => {
  it('gives insertion sort a best case of n−1 and a worst of n²/2', () => {
    expect(comparisonsOf(SORTERS.insertion!, inputOf('sorted', 1000))).toBe(999)
    expect(movesOf(SORTERS.insertion!, inputOf('sorted', 1000))).toBe(0)
    expect(comparisonsOf(SORTERS.insertion!, inputOf('reversed', 1000))).toBe(499_500)
    expect(comparisonsOf(SORTERS.insertion!, inputOf('shuffled', 1000))).toBe(260_005)

    // Which is a factor of 500 between the best and worst case of one algorithm on inputs of the
    // same size. "Insertion sort is O(n²)" describes one of those three columns.
    expect(499_500 / 999).toBeCloseTo(500, 0)
  })

  it('and gives selection sort no best case at all', () => {
    // Exactly n(n−1)/2 comparisons on every input, because the inner loop has no exit: it must
    // see every remaining element to know which is smallest. The compensation is the move count —
    // at most n−1 swaps, the fewest of anything here, which is why it survives where a move means
    // writing a disk block.
    for (const kind of ['sorted', 'reversed', 'shuffled', 'few unique'] as const) {
      expect(comparisonsOf(selectionSort, inputOf(kind, 1000))).toBe(499_500)
    }
    expect(movesOf(selectionSort, inputOf('reversed', 1000))).toBe(1000)
    expect(movesOf(selectionSort, inputOf('shuffled', 1000))).toBe(1980)
    expect(movesOf(selectionSort, inputOf('sorted', 1000))).toBe(0)

    // Against merge sort's ten thousand moves on the same shuffled input: selection sort makes
    // five times fewer moves than the asymptotically better algorithm.
    expect(movesOf(mergeSort, inputOf('shuffled', 1000))).toBe(9286)
  })

  it('and makes merge sort linear on sorted input, from one extra comparison', () => {
    // The check before each merge — is the end of the left run already below the start of the
    // right — costs one comparison per merge and turns n log n into exactly n−1 on data that was
    // already in order. Nearly sorted data is the commonest real input there is, and this is why
    // production merge sorts have that line.
    expect(comparisonsOf(mergeSort, inputOf('sorted', 1000))).toBe(999)
    expect(comparisonsOf(mergeSort, inputOf('sorted', 10_000))).toBe(9999)
    expect(movesOf(mergeSort, inputOf('sorted', 10_000))).toBe(0)
    expect(comparisonsOf(mergeSort, inputOf('shuffled', 10_000))).toBe(126_473)
  })

  it("and quicksort's real worst case is repeated keys, not sorted input", () => {
    // The usual story is that quicksort dies on sorted input, which the median-of-three pivot
    // fixes. The input it actually dies on is one with few distinct values: at n = 1000 with five
    // distinct keys the median-of-three version takes 104,485 comparisons — twelve times the
    // bound and ten times what it costs on sorted input — because every partition puts the whole
    // equal run on one side. Production quicksorts answer this with three-way partitioning, not
    // with a better pivot.
    const fewUnique = inputOf('few unique', 1000)
    expect(comparisonsOf(quickSort, fewUnique)).toBe(104_485)
    expect(comparisonsOf(quickSort, inputOf('sorted', 1000))).toBe(9520)
    expect(comparisonsOf(quickSort, inputOf('shuffled', 1000))).toBe(10_998)
    expect(comparisonsOf(quickSort, fewUnique) / lowerBound(1000)).toBeCloseTo(12.25, 2)
  })

  it('and the textbook pivot turns the commonest input into the worst case', () => {
    // A sorted array is not an adversarial input, it is *the* input. With the last element as the
    // pivot it costs n(n−1)/2: at n = 5000 that is 12,497,500 comparisons against a bound of
    // 54,233, a factor of 230. Median of three costs 60,678 on the same input, 1.12 times the
    // bound.
    expect(comparisonsOf(quickSortLastPivot, inputOf('sorted', 5000))).toBe(12_497_500)
    expect(comparisonsOf(quickSort, inputOf('sorted', 5000))).toBe(60_678)
    expect(12_497_500 / lowerBound(5000)).toBeCloseTo(230.4, 1)

    // And the failure that a comparison count cannot show: the recursion is n deep, so past a
    // certain size the program does not sort slowly, it dies. Reported rather than demonstrated.
    expect(() => quickSortLastPivot(inputOf('sorted', 30_000))).toThrow(SortError)
  })
})

describe('what the fitted exponents say, and what they leave out', () => {
  it('separates the quadratic three from the n log n three, and no further', () => {
    const sizes = [100, 200, 400, 800, 1600, 3200]
    const slope = (name: string) =>
      fitExponent(
        sizes.map((n) => ({ n, operations: comparisonsOf(SORTERS[name]!, inputOf('shuffled', n)) })),
      )

    expect(slope('insertion')).toBeCloseTo(2.0, 1)
    expect(slope('selection')).toBeCloseTo(2.0, 1)
    expect(slope('bubble')).toBeCloseTo(2.0, 1)

    // All three of the good ones come back at about 1.17, and they differ from each other by a
    // factor of two in the count. The exponent is the right answer to the wrong question: it
    // tells you which group an algorithm is in and nothing about which member of it to use.
    for (const name of ['merge', 'heap', 'quick']) {
      expect(slope(name)).toBeGreaterThan(1.15)
      expect(slope(name)).toBeLessThan(1.21)
    }
    const at3200 = (name: string) => comparisonsOf(SORTERS[name]!, inputOf('shuffled', 3200))
    expect(at3200('heap') / at3200('merge')).toBeCloseTo(1.84, 1)
  })
})

describe('the crossover, counted and then timed', () => {
  it('puts insertion sort ahead of merge sort below n = 4 by comparisons', () => {
    // Which is almost certainly not what you expected, and it is not what production libraries do
    // either: they switch at something between 10 and 30. By comparison count merge sort is ahead
    // from n = 4 — it is, after all, the one within 16% of the information bound.
    const sizes = [2, 4, 8, 12, 16, 20, 24, 32, 48, 64, 128]
    const byComparisons = crossover(
      sizes,
      (n) => comparisonsOf(SORTERS.insertion!, inputOf('shuffled', n)),
      (n) => comparisonsOf(SORTERS.merge!, inputOf('shuffled', n)),
    )
    expect(byComparisons).toBe(4)
    expect(comparisonsOf(SORTERS.insertion!, inputOf('shuffled', 16))).toBe(86)
    expect(comparisonsOf(SORTERS.merge!, inputOf('shuffled', 16))).toBe(57)
  })

  it('and the clock puts it at about a hundred, which is why libraries switch there', () => {
    // The finding this whole section exists for. Counted, merge sort wins from n = 4. Timed,
    // insertion sort wins up to n = 64 and loses from n = 128 — a factor of twenty-five between
    // what the count says and what the clock says. Merge sort allocates a buffer and recurses;
    // insertion sort walks one array with two variables. Neither of those appears in a comparison
    // count, and both of them are most of the time at these sizes.
    const faster = (n: number): 'insertion' | 'merge' => {
      const input = inputOf('shuffled', n)
      const insertion = timeIt(() => void SORTERS.insertion!(input), 200)
      const merge = timeIt(() => void SORTERS.merge!(input), 200)
      return insertion < merge ? 'insertion' : 'merge'
    }
    // Timings vary by machine, so the assertion is on the two ends rather than on the exact
    // crossing: small inputs go to insertion sort, large ones to merge sort, and the count was
    // wrong about the small end by more than an order of magnitude.
    expect(faster(8)).toBe('insertion')
    expect(faster(1024)).toBe('merge')
    // A wall-clock test needs a wall-clock timeout. Vitest's default five seconds is enough
    // when this file runs alone and is not enough when the suite runs in parallel with the kem
    // module, which saturates the machine — the measurement was never the problem, the budget was.
  }, 120_000)

  it('and ranks the three good sorts differently from the count, again', () => {
    // At n = 100,000 the comparison counts rank them merge (1.60M) < quick (1.96M) < heap
    // (3.02M), and the clock ranks them quick < merge < heap. The count says merge sort does 19%
    // less work than quicksort; the clock says it takes longer. Quicksort's partition is one pass
    // over contiguous memory, and merge sort's is a copy out and back.
    const input = inputOf('shuffled', 100_000)
    const counts = {
      merge: comparisonsOf(SORTERS.merge!, input),
      quick: comparisonsOf(SORTERS.quick!, input),
      heap: comparisonsOf(SORTERS.heap!, input),
    }
    expect(counts.merge).toBeLessThan(counts.quick)
    expect(counts.quick).toBeLessThan(counts.heap)
    expect(counts.merge).toBe(1_595_098)
    expect(counts.quick).toBe(1_957_249)
    expect(counts.heap).toBe(3_019_837)

    // What the clock says, measured five times over rather than once. The first version of this
    // test asserted the whole ranking — quick < heap < merge — and it passed alone and failed
    // when the suite ran all fourteen files at once. Measuring the instability rather than
    // asserting past it: over twelve trials on an idle machine that ranking came out 10 times,
    // "quick < merge < heap" once, and "heap < quick < merge" once. So the ordering of quick and
    // heap is not a reproducible measurement and is not asserted here.
    //
    // What *is* reproducible is the inversion the lesson is about: merge sort's time against
    // quicksort's ranged from 1.28 to 2.15 across those twelve trials and was above 1 in every
    // one of them. Merge sort does 19% fewer comparisons and takes at least 28% longer, because
    // quicksort's partition is one pass over contiguous memory and merge sort's is a copy out
    // and back. The count and the clock disagree, and only one of them is an instrument that
    // gives the same reading twice.
    const median = (run: () => void): number => {
      const samples = Array.from({ length: 5 }, () => timeIt(run, 3)).sort((a, b) => a - b)
      return samples[2]!
    }
    const times = {
      merge: median(() => void SORTERS.merge!(input)),
      quick: median(() => void SORTERS.quick!(input)),
      heap: median(() => void SORTERS.heap!(input)),
    }
    expect(times.merge).toBeGreaterThan(times.quick)
    expect(times.merge / times.quick).toBeGreaterThan(1.1)
    for (const value of Object.values(times)) expect(value).toBeGreaterThan(0)

    // And the count's ranking, which does not move: merge < quick < heap, every run, every
    // machine, forever.
    expect(counts.merge).toBeLessThan(counts.quick)
    expect(counts.quick).toBeLessThan(counts.heap)
    // A wall-clock test needs a wall-clock timeout. Vitest's default five seconds is enough
    // when this file runs alone and is not enough when the suite runs in parallel with the kem
    // module, which saturates the machine — the measurement was never the problem, the budget was.
  }, 120_000)
})

describe('stability, which costs nothing to want and is not free to have', () => {
  it('holds for insertion, bubble and merge, and fails for selection, heap and quick', () => {
    expect(keepsOrderOfEquals(SORTERS.insertion!)).toBe(true)
    expect(keepsOrderOfEquals(SORTERS.bubble!)).toBe(true)
    expect(keepsOrderOfEquals(SORTERS.merge!)).toBe(true)
    expect(keepsOrderOfEquals(SORTERS.selection!)).toBe(false)
    expect(keepsOrderOfEquals(SORTERS.heap!)).toBe(false)
    expect(keepsOrderOfEquals(SORTERS.quick!)).toBe(false)
  })

  it('and the first version of this test could not fail, which is how the fault was found', () => {
    // Written first with the tag encoded into the compared value, every algorithm came back
    // stable — including heapsort, which is famously not. Making the elements distinct removes
    // the equal elements, and a test with nothing to detect detects nothing. The fix is the
    // `keyOf` parameter: the sorter compares the key, the test reads the whole number.
    //
    // Kept as a test because the broken version is reproducible in one line, and because "the
    // assertion passed" and "the property holds" are different claims.
    const distinct = Array.from({ length: 40 }, (_, i) => (i % 3) * 1000 + i)
    const sortedWithoutKey = SORTERS.heap!(distinct)
    expect(isSorted(sortedWithoutKey)).toBe(true)
    let inversions = 0
    for (let i = 1; i < sortedWithoutKey.length; i += 1) {
      const a = sortedWithoutKey[i - 1]!
      const b = sortedWithoutKey[i]!
      if (Math.floor(a / 1000) === Math.floor(b / 1000) && b < a) inversions += 1
    }
    expect(inversions).toBe(0)
  })
})

describe('the whole comparison, as the page shows it', () => {
  it('reports every sorter with its ratio to the bound and a check that it sorted', () => {
    const rows = compareSorters(inputOf('shuffled', 500), Counter)
    expect(rows).toHaveLength(7)
    expect(rows.every((row) => row.sorted)).toBe(true)
    expect(rows.every((row) => row.ofOptimal >= 1)).toBe(true)
    expect(rows.map((row) => row.algorithm)).toContain('quick (last pivot)')

    // A sorter that refuses is reported as a row rather than thrown out of the table: the page
    // needs to show the refusal, which is itself a measurement.
    //
    // Narrowed to the one algorithm on purpose. Asking for the whole table at 30,000 runs
    // selection sort on 30,000 sorted elements — 450 million comparisons and about 25 seconds,
    // which is how this test first failed. The quadratic sorters and the n log n sorters cannot
    // be measured at the same sizes, and that is not a limitation of the harness.
    const refused = compareSorters(inputOf('sorted', 30_000), Counter, ['quick (last pivot)'])
    expect(refused).toHaveLength(1)
    expect(refused[0]!.sorted).toBe(false)
    expect(Number.isNaN(refused[0]!.comparisons)).toBe(true)
    expect(() => compareSorters([1, 2], Counter, ['no such sorter'])).toThrow(SortError)
  })
})

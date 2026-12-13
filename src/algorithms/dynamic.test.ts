import { describe, expect, it } from 'vitest'
import { Counter } from './cost'
import {
  DynamicError,
  type Item,
  SCHEDULE_RULES,
  coinGaps,
  editDistance,
  editDistanceMatrix,
  editDistanceRows,
  fewestCoins,
  greedyCoins,
  knapsackFractional,
  knapsackGreedy,
  knapsackMemo,
  knapsackTable,
  longestCommonSubsequence,
  longestIncreasingBinary,
  longestIncreasingQuadratic,
  randomIntervals,
  randomItems,
  randomValues,
  ratioTrap,
  schedule,
} from './dynamic'

describe('edit distance, where the famous cost is the memory and not the time', () => {
  it('computes the distance everyone knows', () => {
    expect(editDistance('kitten', 'sitting').distance).toBe(3)
    expect(editDistance('algorithm', 'logarithm').distance).toBe(3)
    expect(editDistance('same', 'same').distance).toBe(0)
    expect(editDistance('', 'abc').distance).toBe(3)
    expect(editDistance('abc', '').distance).toBe(3)
    expect(editDistance('kitten', 'sitting').cells).toBe(42)
  })

  it('and the two-row version does exactly as much work in 1/130th of the space', () => {
    // 258 against 252 characters. The cell counts are *identical* — 65,016 either way — because
    // the recurrence only ever reads the row above; the rest of the table is kept for the
    // reconstruction and nothing else. Dropping it takes the space from 65,527 numbers to 506.
    const a = 'the quick brown fox jumps over the lazy dog'.repeat(6)
    const b = 'the quick brown cat jumped over a lazy dog'.repeat(6)
    const table = editDistance(a, b)
    const rows = editDistanceRows(a, b)

    expect(table.distance).toBe(48)
    expect(rows.distance).toBe(table.distance)
    expect(table.cells).toBe(65_016)
    expect(rows.cells).toBe(table.cells)
    expect(table.memory).toBe(65_527)
    expect(rows.memory).toBe(506)
    expect(table.memory / rows.memory).toBeCloseTo(129.5, 1)

    // So "dynamic programming is expensive" is, here, a claim about memory wearing a claim about
    // time's clothes. The time is the same and the space is a choice — paid for by giving up the
    // ability to read the edits back, which is why a diff keeps the table and a spell checker
    // does not.
  })

  it('reads the longest common subsequence back out of its table', () => {
    const found = longestCommonSubsequence('algorithm', 'logarithm')
    expect(found.length).toBe(7)
    expect(found.text).toBe('lgrithm')
    expect(found.cells).toBe(81)
    expect(longestCommonSubsequence('abc', 'abc').text).toBe('abc')
    expect(longestCommonSubsequence('abc', 'xyz').length).toBe(0)
  })
})

describe('making change, where greedy is right or wrong by arithmetic', () => {
  it('is exactly optimal on the coins in circulation, on every amount up to 200', () => {
    // Not an argument — a search. Both systems are checked at every amount, and neither has a
    // single amount where taking the largest coin that fits is not the fewest coins. That is a
    // property of the coins rather than of the algorithm, and it is a designed one.
    expect(coinGaps([1, 2, 5, 10, 20, 50, 100, 200], 200)).toEqual([])
    expect(coinGaps([1, 5, 10, 25], 200)).toEqual([])
    expect(coinGaps([5, 10, 25], 200)).toEqual([])
  })

  it('and wrong on coin sets that are a single digit away', () => {
    // {1,3,4}: wrong on 49 of the first 200 amounts, and never wrong by more than one coin.
    const gaps = coinGaps([1, 3, 4], 200)
    expect(gaps).toHaveLength(49)
    expect(Math.max(...gaps.map((gap) => gap.greedy! - gap.optimal!))).toBe(1)
    expect(gaps[0]).toEqual({ amount: 6, greedy: 3, optimal: 2 })
    expect(greedyCoins([1, 3, 4], 6)).toEqual([4, 1, 1])
    expect(fewestCoins([1, 3, 4], 6)).toEqual([3, 3])

    // {1,7,10} is worse: 57 amounts wrong and an excess of up to three coins. At 14 greedy pays
    // 10+1+1+1+1 where 7+7 would do.
    const seven = coinGaps([1, 7, 10], 200)
    expect(seven).toHaveLength(57)
    expect(Math.max(...seven.map((gap) => gap.greedy! - gap.optimal!))).toBe(3)
    expect(seven[0]).toEqual({ amount: 14, greedy: 5, optimal: 2 })
    expect(greedyCoins([1, 7, 10], 14)).toEqual([10, 1, 1, 1, 1])
    expect(fewestCoins([1, 7, 10], 14)).toEqual([7, 7])
  })

  it('and on {3,4} it reports that a solvable problem has no solution', () => {
    // The failure that is not a matter of degree. Of the first 200 amounts, 97 are ones greedy
    // cannot make at all — and in every one of those 97 the amount *is* makeable. Six is the
    // smallest: greedy takes a 4, is left with 2, and declares the problem impossible, while
    // 3+3 was there the whole time.
    const gaps = coinGaps([3, 4], 200)
    expect(gaps).toHaveLength(97)
    expect(gaps.every((gap) => gap.greedy === undefined && gap.optimal !== undefined)).toBe(true)
    expect(greedyCoins([3, 4], 6)).toBeUndefined()
    expect(fewestCoins([3, 4], 6)).toEqual([3, 3])

    // Five genuinely cannot be made, and both agree about that: the table says impossible when
    // and only when it is. Greedy's "no" means two different things and does not distinguish them.
    expect(greedyCoins([3, 4], 5)).toBeUndefined()
    expect(fewestCoins([3, 4], 5)).toBeUndefined()

    // Where the counts tie, the two can still disagree about which coins — which is fine, and is
    // why `coinGaps` compares counts and not coin lists.
    expect(greedyCoins([3, 4], 7)).toEqual([4, 3])
    expect(fewestCoins([3, 4], 7)).toEqual([3, 4])
  })

  it('and the price of being right is the whole table below the answer', () => {
    // 198p in UK coins: greedy makes seven choices and is right. The table fills 1,205 cells to
    // reach the same answer, because it computes the fewest coins for every amount from 1 to 198
    // on the way to 198. That is 172 times the work for a result that is identical on this
    // coin set — and the only way to know it is identical is to have run both.
    const table = new Counter()
    const greedy = new Counter()
    fewestCoins([1, 2, 5, 10, 20, 50, 100, 200], 198, table)
    greedyCoins([1, 2, 5, 10, 20, 50, 100, 200], 198, greedy)
    expect(greedy.total()).toBe(7)
    expect(table.total()).toBe(1205)
    expect(greedyCoins([1, 2, 5, 10, 20, 50, 100, 200], 198)).toEqual([100, 50, 20, 20, 5, 2, 1])
  })

  it('refuses coins that are not coins', () => {
    expect(() => greedyCoins([], 5)).toThrow(DynamicError)
    expect(() => greedyCoins([0, 1], 5)).toThrow(DynamicError)
    expect(() => greedyCoins([1, 2.5], 5)).toThrow(DynamicError)
    expect(() => fewestCoins([1], -1)).toThrow(DynamicError)
    expect(greedyCoins([1, 5], 0)).toEqual([])
  })
})

describe('the knapsack, where the same greedy rule is exact and catastrophic', () => {
  it('is a hundred times wrong on two items', () => {
    // A light item with the best value per unit weight, and a heavy one worth a hundred times
    // more. Greedy takes the light one, has 99 units of room left and nothing that fits.
    const items = ratioTrap(100)
    expect(knapsackGreedy(items, 100)).toEqual({ value: 10, weight: 1, chosen: ['light'] })
    expect(knapsackTable(items, 100).value).toBe(1000)
    expect(knapsackTable(items, 100).chosen).toEqual(['heavy'])

    // The ratio has no bound: the gap is whatever the capacity is made to be.
    expect(knapsackTable(ratioTrap(1000), 1000).value / knapsackGreedy(ratioTrap(1000), 1000).value).toBe(1000)
  })

  it('and almost right on random instances, which is why it ships', () => {
    // The finding that makes the trap above worth stating carefully. Over 200 random instances
    // of twelve items, greedy is suboptimal on 83 of them — 42 per cent — and yet never worse
    // than a factor of 1.219. It is usually a little wrong and occasionally unboundedly wrong,
    // and no amount of testing on random input distinguishes those two facts.
    let losses = 0
    let worst = 1
    for (let seed = 1; seed <= 200; seed += 1) {
      const items = randomItems(12, seed)
      const greedy = knapsackGreedy(items, 60).value
      const best = knapsackTable(items, 60).value
      if (greedy < best) losses += 1
      worst = Math.max(worst, best / greedy)
    }
    expect(losses).toBe(83)
    expect(worst).toBeCloseTo(1.219, 3)
  })

  it('and exactly optimal the moment items may be cut', () => {
    // The identical rule, sorted the identical way. What changed is whether the last choice can
    // be taken in part, and that alone turns a heuristic into a theorem. It is also an upper
    // bound on the whole-item answer, which is what branch and bound prunes with.
    const items = randomItems(12, 7)
    expect(knapsackFractional(items, 60)).toBeCloseTo(227, 2)
    expect(knapsackTable(items, 60).value).toBe(222)
    expect(knapsackGreedy(items, 60).value).toBe(190)
    expect(knapsackFractional(items, 60)).toBeGreaterThanOrEqual(knapsackTable(items, 60).value)

    // On the trap, where the heavy item fills the sack exactly, the bound is tight.
    expect(knapsackFractional(ratioTrap(100), 100)).toBe(1000)
  })

  it('and the table computes states no sequence of choices can reach', () => {
    // The pseudo-polynomial illusion, measured. Multiply every weight by ten and the table grows
    // ten times — 2,814 cells to 28,014 — while the number of states memoised recursion actually
    // visits does not move at all: 1,144, every time. The table's size is set by the *numbers*
    // in the input and the reachable set by the *combinatorics*, and only one of those two got
    // bigger. At ×50 the table computes 140,014 cells of which 0.8 per cent can ever be reached.
    const sizes = [1, 10, 50].map((scale) => {
      const items: Item[] = randomItems(14, 3).map((item) => ({ ...item, weight: item.weight * scale }))
      const capacity = 200 * scale
      const tableCounter = new Counter()
      const table = knapsackTable(items, capacity, tableCounter)
      const memo = knapsackMemo(items, capacity)
      expect(memo.value).toBe(table.value)
      return { scale, cells: table.cells, visited: memo.visited }
    })

    expect(sizes.map((row) => row.cells)).toEqual([2814, 28_014, 140_014])
    expect(sizes.map((row) => row.visited)).toEqual([1144, 1144, 1144])
    expect(sizes[2]!.visited / sizes[2]!.cells).toBeCloseTo(0.008, 3)

    // Both reconstruct the same packing, which is the part worth checking: a cheaper way of
    // computing the same number is only useful if it also answers *which items*.
    const items = randomItems(14, 3)
    expect(knapsackMemo(items, 200).chosen.slice().sort()).toEqual(
      knapsackTable(items, 200).chosen.slice().sort(),
    )
  })

  it('refuses a capacity that is not a capacity', () => {
    expect(() => knapsackTable([], -1)).toThrow(DynamicError)
    expect(() => knapsackGreedy([], 2.5)).toThrow(DynamicError)
    expect(() => ratioTrap(1)).toThrow(DynamicError)
    expect(knapsackTable([], 10)).toMatchObject({ value: 0, chosen: [] })
  })
})

describe('interval scheduling, where four plausible rules rank by how badly they lose', () => {
  it('schedules optimally by earliest finishing time, and badly by earliest start', () => {
    // One interval covering the whole day defeats earliest-start on four intervals: it is first,
    // it is taken, and nothing else fits.
    const trap = [
      { start: 0, end: 100 },
      { start: 1, end: 2 },
      { start: 3, end: 4 },
      { start: 5, end: 6 },
    ]
    expect(schedule(trap, 'earliest finish')).toHaveLength(3)
    expect(schedule(trap, 'earliest start')).toHaveLength(1)

    // And three intervals defeat shortest-first: the short one in the middle overlaps both of
    // the two that would otherwise fit together.
    const middle = [
      { start: 0, end: 5 },
      { start: 4, end: 6 },
      { start: 5, end: 10 },
    ]
    expect(schedule(middle, 'earliest finish')).toHaveLength(2)
    expect(schedule(middle, 'shortest')).toHaveLength(1)
  })

  it('and the ranking over 100 random instances is nothing like the ranking of the proofs', () => {
    // Three of the four rules are unproved and only one of them is bad. Earliest-start is short
    // on 99 instances of 100 and loses more than a quarter of the schedule; shortest-first is
    // short on 16 and loses 1.5 per cent; fewest-conflicts is short on one. "Unproved" and
    // "wrong in practice" turn out to be almost unrelated properties — which is exactly why the
    // proof is the thing worth having, since no amount of this table tells you where the
    // remaining 0.1 per cent is.
    const totals = new Map<string, { total: number; short: number }>()
    let best = 0
    for (const rule of SCHEDULE_RULES) totals.set(rule, { total: 0, short: 0 })
    for (let seed = 1; seed <= 100; seed += 1) {
      const intervals = randomIntervals(40, 100, seed)
      const optimal = schedule(intervals, 'earliest finish').length
      best += optimal
      for (const rule of SCHEDULE_RULES) {
        const got = schedule(intervals, rule).length
        const row = totals.get(rule)!
        row.total += got
        if (got < optimal) row.short += 1
      }
    }

    expect(best).toBe(1166)
    expect(totals.get('earliest finish')).toEqual({ total: 1166, short: 0 })
    expect(totals.get('earliest start')).toEqual({ total: 842, short: 99 })
    expect(totals.get('shortest')).toEqual({ total: 1149, short: 16 })
    expect(totals.get('fewest conflicts')).toEqual({ total: 1165, short: 1 })
    expect(totals.get('earliest start')!.total / best).toBeCloseTo(0.722, 3)
    expect(totals.get('shortest')!.total / best).toBeCloseTo(0.985, 3)
  })

  it('and fewest-conflicts fails only on a tie, which the rule never says how to break', () => {
    // This took a search to find, and the result corrected what the module's own comment said.
    // Seven intervals, in this order, cost fewest-conflicts one appointment. The same seven
    // sorted by start time are scheduled optimally: nothing about the set is hard, and the
    // failure is entirely in which of several equally-conflicted intervals got looked at first.
    const instance = [
      { start: 41, end: 49 },
      { start: 36, end: 45 },
      { start: 46, end: 58 },
      { start: 52, end: 72 },
      { start: 28, end: 29 },
      { start: 22, end: 40 },
      { start: 59, end: 77 },
    ]
    expect(schedule(instance, 'fewest conflicts')).toHaveLength(3)
    expect(schedule(instance, 'earliest finish')).toHaveLength(4)
    expect(schedule([...instance].sort((a, b) => a.start - b.start), 'fewest conflicts')).toHaveLength(4)

    // So the rule as it is usually stated — "take whichever conflicts with fewest others" — is
    // not a complete algorithm. Two implementations of it disagree, and the disagreement is not
    // a bug in either. Earliest-finish has nothing to tie-break: the sort key decides, and where
    // two intervals finish together they are interchangeable by the exchange argument itself.
    const reordered = randomIntervals(30, 100, 40)
    expect(schedule(reordered, 'earliest finish')).toHaveLength(
      schedule([...reordered].reverse(), 'earliest finish').length,
    )
  })

  it('refuses an interval that ends before it starts', () => {
    expect(() => schedule([{ start: 5, end: 1 }])).toThrow(DynamicError)
    expect(schedule([])).toEqual([])
    expect(schedule([{ start: 1, end: 1 }])).toHaveLength(1)
  })
})

describe('the longest increasing subsequence, where a better idea beats the table outright', () => {
  it('agrees on the length and disagrees on the subsequence', () => {
    // Both are correct and they return different answers, because the answer is a length and the
    // subsequence is only a witness to it. A test that compared the sequences would fail on two
    // correct implementations, which is how an over-specified test outlives its usefulness.
    const values = randomValues(4000, 11)
    const quadratic = new Counter()
    const binary = new Counter()
    const slow = longestIncreasingQuadratic(values, quadratic)
    const fast = longestIncreasingBinary(values, binary)

    expect(slow.length).toBe(121)
    expect(fast.length).toBe(121)
    expect(slow.sequence.join()).not.toBe(fast.sequence.join())
    for (const found of [slow, fast]) {
      expect(found.sequence).toHaveLength(found.length)
      for (let i = 1; i < found.sequence.length; i += 1)
        expect(found.sequence[i]!).toBeGreaterThan(found.sequence[i - 1]!)
    }

    expect(quadratic.total()).toBe(7_998_000)
    expect(binary.total()).toBe(24_713)
    expect(quadratic.total() / binary.total()).toBeCloseTo(323.6, 1)
  })

  it('and the quadratic version has no best case at all', () => {
    // Already-sorted input is the easiest instance there is — the answer is the whole array — and
    // the quadratic recurrence still pays every one of its 1,999,000 comparisons for it, because
    // the loop bounds do not depend on the data. The binary version pays 17,964.
    const sorted = Array.from({ length: 2000 }, (_, i) => i)
    const quadratic = new Counter()
    const binary = new Counter()
    longestIncreasingQuadratic(sorted, quadratic)
    longestIncreasingBinary(sorted, binary)
    expect(quadratic.total()).toBe((2000 * 1999) / 2)
    expect(quadratic.total()).toBe(1_999_000)
    expect(binary.total()).toBe(17_964)

    expect(longestIncreasingBinary(sorted).length).toBe(2000)
    expect(longestIncreasingBinary(sorted.slice().reverse()).length).toBe(1)
    expect(longestIncreasingQuadratic(sorted.slice().reverse()).length).toBe(1)
  })

  it('handles the small cases both ways', () => {
    const digits = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5]
    expect(longestIncreasingQuadratic(digits)).toEqual({ length: 4, sequence: [3, 4, 5, 9] })
    expect(longestIncreasingBinary(digits)).toEqual({ length: 4, sequence: [1, 2, 3, 5] })
    for (const run of [longestIncreasingQuadratic, longestIncreasingBinary]) {
      expect(run([])).toEqual({ length: 0, sequence: [] })
      expect(run([7])).toEqual({ length: 1, sequence: [7] })
      expect(run([5, 5, 5]).length).toBe(1)
    }
  })
})

describe('the table a page can show', () => {
  it('matches the distance the instrumented version counts', () => {
    const matrix = editDistanceMatrix('kitten', 'sitting')
    expect(matrix).toHaveLength(7)
    expect(matrix[0]).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(matrix[6]![7]).toBe(editDistance('kitten', 'sitting').distance)
    expect(matrix[6]![7]).toBe(3)
    // The diagonal of a word against itself is all zeroes, and nothing else in the table is.
    const same = editDistanceMatrix('abcd', 'abcd')
    expect(same.map((row, i) => row[i])).toEqual([0, 0, 0, 0, 0])
  })
})

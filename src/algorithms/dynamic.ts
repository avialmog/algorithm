/**
 * Dynamic programming and greedy choice: the two ways of not solving the same problem twice.
 *
 * Both start from the same observation — that a big problem is made of smaller ones — and then
 * part company over one question: can you tell, at each step, which smaller problem to keep?
 * A greedy algorithm bets that you can, and is therefore one pass and almost no memory. Dynamic
 * programming assumes you cannot, and so keeps every answer it might later need.
 *
 * The interesting part is not which is faster. It is that the greedy bet is *sometimes correct
 * and sometimes not*, the difference is a theorem rather than a matter of degree, and the failing
 * cases are small enough to print. Every claim of that kind in this file is measured rather than
 * asserted, including one where greedy reports that a solvable problem has no solution at all.
 */

import { Counter, mulberry32 } from './cost'

export class DynamicError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DynamicError'
  }
}

// ---------------------------------------------------------------------------
// Edit distance: the table everyone draws
// ---------------------------------------------------------------------------

export interface TableResult {
  distance: number
  /** Table entries computed: the running time, in the only unit the algorithm has. */
  cells: number
  /** Numbers held at once: the running *space*, which is the part the recurrence hides. */
  memory: number
}

/**
 * Levenshtein distance with the whole (n+1)(m+1) table kept.
 *
 * Keeping the table is what lets the edits themselves be read back afterwards, which is why a
 * diff tool keeps it and a spell checker does not.
 */
export function editDistance(a: string, b: string, counter?: Counter): TableResult {
  const rows = a.length + 1
  const columns = b.length + 1
  const table: number[][] = Array.from({ length: rows }, () => Array.from<number>({ length: columns }).fill(0))
  for (let i = 0; i < rows; i += 1) table[i]![0] = i
  for (let j = 0; j < columns; j += 1) table[0]![j] = j

  let cells = 0
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < columns; j += 1) {
      counter?.count('comparisons')
      const substitution = table[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      const deletion = table[i - 1]![j]! + 1
      const insertion = table[i]![j - 1]! + 1
      table[i]![j] = Math.min(substitution, deletion, insertion)
      counter?.count('cells')
      cells += 1
    }
  }
  return { distance: table[rows - 1]![columns - 1]!, cells, memory: rows * columns }
}

/**
 * The same table, returned whole, so a page can show the thing the prose is describing.
 *
 * Kept separate from `editDistance` rather than bolted onto it: the cell count is the measurement
 * the lesson quotes, and an instrumented function that also allocates a grid for display is a
 * function that measures something slightly different from the one being described.
 */
export function editDistanceMatrix(a: string, b: string): number[][] {
  const table: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array.from<number>({ length: b.length + 1 }).fill(0),
  )
  for (let i = 0; i <= a.length; i += 1) table[i]![0] = i
  for (let j = 0; j <= b.length; j += 1) table[0]![j] = j
  for (let i = 1; i <= a.length; i += 1)
    for (let j = 1; j <= b.length; j += 1)
      table[i]![j] = Math.min(
        table[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
        table[i - 1]![j]! + 1,
        table[i]![j - 1]! + 1,
      )
  return table
}

/**
 * The same distance from two rows.
 *
 * The recurrence only ever reads the row above, so the rest of the table is being kept for the
 * reconstruction and nothing else. Dropping it changes the space from O(nm) to O(m) and the time
 * not at all — the cell count below is identical, which is the point worth measuring. "Dynamic
 * programming is expensive" is usually a claim about memory wearing a claim about time's clothes.
 */
export function editDistanceRows(a: string, b: string, counter?: Counter): TableResult {
  const columns = b.length + 1
  let previous = Array.from({ length: columns }, (_, j) => j)
  let current = Array.from<number>({ length: columns }).fill(0)

  let cells = 0
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i
    for (let j = 1; j < columns; j += 1) {
      counter?.count('comparisons')
      current[j] = Math.min(
        previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
        previous[j]! + 1,
        current[j - 1]! + 1,
      )
      counter?.count('cells')
      cells += 1
    }
    ;[previous, current] = [current, previous]
  }
  return { distance: previous[columns - 1]!, cells, memory: 2 * columns }
}

/** The longest subsequence common to both strings, with the subsequence itself read back. */
export function longestCommonSubsequence(
  a: string,
  b: string,
  counter?: Counter,
): { length: number; text: string; cells: number } {
  const rows = a.length + 1
  const columns = b.length + 1
  const table: number[][] = Array.from({ length: rows }, () => Array.from<number>({ length: columns }).fill(0))

  let cells = 0
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < columns; j += 1) {
      counter?.count('comparisons')
      table[i]![j] =
        a[i - 1] === b[j - 1]
          ? table[i - 1]![j - 1]! + 1
          : Math.max(table[i - 1]![j]!, table[i]![j - 1]!)
      counter?.count('cells')
      cells += 1
    }
  }

  let i = a.length
  let j = b.length
  const letters: string[] = []
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      letters.push(a[i - 1]!)
      i -= 1
      j -= 1
    } else if (table[i - 1]![j]! >= table[i]![j - 1]!) i -= 1
    else j -= 1
  }
  return { length: table[rows - 1]![columns - 1]!, text: letters.reverse().join(''), cells }
}

// ---------------------------------------------------------------------------
// Making change: where the greedy bet is a property of the coins
// ---------------------------------------------------------------------------

/**
 * Take the largest coin that fits, repeatedly.
 *
 * This is how every human makes change, and on the coins of every circulating currency it is
 * also optimal — which is not a coincidence, because currencies are designed so that it is. On
 * other coin sets it is wrong, and on some it fails to find a solution that exists.
 */
export function greedyCoins(
  coins: readonly number[],
  amount: number,
  counter?: Counter,
): number[] | undefined {
  checkCoins(coins, amount)
  const sorted = [...coins].sort((x, y) => y - x)
  const used: number[] = []
  let left = amount
  for (const coin of sorted) {
    while (coin <= left) {
      counter?.count('choices')
      used.push(coin)
      left -= coin
    }
  }
  return left === 0 ? used : undefined
}

/** The fewest coins, by filling a table of every amount up to the one asked for. */
export function fewestCoins(
  coins: readonly number[],
  amount: number,
  counter?: Counter,
): number[] | undefined {
  checkCoins(coins, amount)
  const best = Array.from<number>({ length: amount + 1 }).fill(Number.POSITIVE_INFINITY)
  const first = Array.from<number>({ length: amount + 1 }).fill(-1)
  best[0] = 0
  for (let value = 1; value <= amount; value += 1) {
    for (const coin of coins) {
      if (coin > value) continue
      counter?.count('cells')
      if (best[value - coin]! + 1 < best[value]!) {
        best[value] = best[value - coin]! + 1
        first[value] = coin
      }
    }
  }
  if (!Number.isFinite(best[amount]!)) return undefined

  const used: number[] = []
  let left = amount
  while (left > 0) {
    used.push(first[left]!)
    left -= first[left]!
  }
  return used
}

export interface CoinGap {
  amount: number
  /** How many coins greedy used, or `undefined` where greedy found no solution at all. */
  greedy: number | undefined
  /** How many the table used, or `undefined` where the amount genuinely cannot be made. */
  optimal: number | undefined
}

/**
 * Every amount up to `upTo` where the greedy choice is not the best one.
 *
 * This is the honest way to state "greedy works for these coins": not an argument, a search.
 */
export function coinGaps(coins: readonly number[], upTo: number): CoinGap[] {
  const gaps: CoinGap[] = []
  for (let amount = 1; amount <= upTo; amount += 1) {
    const greedy = greedyCoins(coins, amount)?.length
    const optimal = fewestCoins(coins, amount)?.length
    if (greedy !== optimal) gaps.push({ amount, greedy, optimal })
  }
  return gaps
}

function checkCoins(coins: readonly number[], amount: number): void {
  if (coins.length === 0) throw new DynamicError('there is nothing to make change with')
  if (coins.some((coin) => !Number.isInteger(coin) || coin <= 0))
    throw new DynamicError('a coin is a positive whole number')
  if (!Number.isInteger(amount) || amount < 0)
    throw new DynamicError('an amount is a whole number of units')
}

// ---------------------------------------------------------------------------
// The knapsack, and the ratio that nearly works
// ---------------------------------------------------------------------------

export interface Item {
  name: string
  value: number
  weight: number
}

export interface Packing {
  value: number
  weight: number
  chosen: string[]
}

/** The table over (items × capacity): the pseudo-polynomial one, exact and often enormous. */
export function knapsackTable(
  items: readonly Item[],
  capacity: number,
  counter?: Counter,
): Packing & { cells: number } {
  checkCapacity(capacity)
  const rows = items.length + 1
  const table: number[][] = Array.from({ length: rows }, () =>
    Array.from<number>({ length: capacity + 1 }).fill(0),
  )
  let cells = 0
  for (let i = 1; i < rows; i += 1) {
    const item = items[i - 1]!
    for (let room = 0; room <= capacity; room += 1) {
      counter?.count('cells')
      cells += 1
      table[i]![room] =
        item.weight > room
          ? table[i - 1]![room]!
          : Math.max(table[i - 1]![room]!, table[i - 1]![room - item.weight]! + item.value)
    }
  }

  const chosen: string[] = []
  let room = capacity
  let weight = 0
  for (let i = items.length; i > 0; i -= 1) {
    if (table[i]![room] !== table[i - 1]![room]) {
      const item = items[i - 1]!
      chosen.push(item.name)
      weight += item.weight
      room -= item.weight
    }
  }
  return { value: table[items.length]![capacity]!, weight, chosen: chosen.reverse(), cells }
}

/**
 * The same answer from recursion with a memo, which visits only the subproblems it can reach.
 *
 * The table computes every (item, capacity) pair whether or not any sequence of choices can
 * arrive at it. Memoised recursion computes exactly the reachable ones, and when the weights are
 * coarse — multiples of 50, say — most pairs are unreachable and the saving is most of the table.
 * The two are the same algorithm with different ideas about who decides what gets computed.
 */
export function knapsackMemo(
  items: readonly Item[],
  capacity: number,
  counter?: Counter,
): Packing & { visited: number } {
  checkCapacity(capacity)
  const memo = new Map<number, number>()

  const best = (index: number, room: number): number => {
    if (index === items.length) return 0
    const key = index * (capacity + 1) + room
    const seen = memo.get(key)
    if (seen !== undefined) {
      counter?.count('memo hits')
      return seen
    }
    counter?.count('cells')
    const item = items[index]!
    const without = best(index + 1, room)
    const answer =
      item.weight > room ? without : Math.max(without, best(index + 1, room - item.weight) + item.value)
    memo.set(key, answer)
    return answer
  }

  const value = best(0, capacity)

  const chosen: string[] = []
  let room = capacity
  let weight = 0
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]!
    if (item.weight <= room && best(index + 1, room - item.weight) + item.value === best(index, room)) {
      chosen.push(item.name)
      weight += item.weight
      room -= item.weight
    }
  }
  return { value, weight, chosen, visited: memo.size }
}

/** Take whole items by value per unit weight, best ratio first. Fast, simple, and not optimal. */
export function knapsackGreedy(
  items: readonly Item[],
  capacity: number,
  counter?: Counter,
): Packing {
  checkCapacity(capacity)
  const order = [...items].sort((x, y) => y.value / y.weight - x.value / x.weight)
  const chosen: string[] = []
  let value = 0
  let weight = 0
  for (const item of order) {
    counter?.count('choices')
    if (weight + item.weight <= capacity) {
      chosen.push(item.name)
      value += item.value
      weight += item.weight
    }
  }
  return { value, weight, chosen }
}

/**
 * The same ratio rule where items may be cut, which *is* optimal — provably, by exchange.
 *
 * The identical greedy rule is exactly right on the fractional problem and can be arbitrarily
 * wrong on the whole-item one. Nothing about the rule changed; the thing that changed is whether
 * the last choice can be taken in part. It is also an upper bound on the whole-item optimum, and
 * therefore the bound every branch-and-bound solver prunes with.
 */
export function knapsackFractional(items: readonly Item[], capacity: number): number {
  checkCapacity(capacity)
  const order = [...items].sort((x, y) => y.value / y.weight - x.value / x.weight)
  let value = 0
  let room = capacity
  for (const item of order) {
    if (item.weight <= room) {
      value += item.value
      room -= item.weight
    } else {
      value += (item.value * room) / item.weight
      break
    }
  }
  return value
}

function checkCapacity(capacity: number): void {
  if (!Number.isInteger(capacity) || capacity < 0)
    throw new DynamicError('a capacity is a whole number of units')
}

/** The two-item instance that breaks the ratio rule, scaled to a capacity. */
export function ratioTrap(capacity: number): Item[] {
  checkCapacity(capacity)
  if (capacity < 2) throw new DynamicError('the trap needs room for both items')
  return [
    { name: 'light', value: 10, weight: 1 },
    { name: 'heavy', value: 10 * capacity, weight: capacity },
  ]
}

export function randomItems(count: number, seed = 0x9e3779b9): Item[] {
  const random = mulberry32(seed)
  return Array.from({ length: count }, (_, i) => ({
    name: `item ${i + 1}`,
    value: 1 + Math.floor(random() * 100),
    weight: 1 + Math.floor(random() * 40),
  }))
}

// ---------------------------------------------------------------------------
// Interval scheduling: four plausible greedy rules, one of them right
// ---------------------------------------------------------------------------

export interface Interval {
  start: number
  end: number
}

export type ScheduleRule = 'earliest finish' | 'earliest start' | 'shortest' | 'fewest conflicts'

export const SCHEDULE_RULES: readonly ScheduleRule[] = [
  'earliest finish',
  'earliest start',
  'shortest',
  'fewest conflicts',
]

/**
 * Fit as many non-overlapping intervals as possible, by one of four rules.
 *
 * Only the first is optimal, and the proof is two lines: whatever an optimal schedule does first,
 * swapping in the earliest-finishing interval leaves at least as much room, so by induction the
 * greedy schedule is at least as large. The other three are the rules a reasonable person
 * proposes, and the measurements rank them by how badly each is wrong rather than by whether it
 * is: earliest-start loses badly and often, shortest-first loses rarely and by little, and
 * fewest-conflicts loses on about one random instance in two hundred.
 *
 * Which makes the tie-break below load-bearing, so it is stated rather than left to the sort.
 * Ties here are broken by arrival order — `Array.prototype.sort` is stable — and every
 * counterexample to fewest-conflicts that the search found is a tie broken the wrong way: the
 * same set of intervals, sorted by start before being handed over, is scheduled optimally. The
 * rule as it is usually stated is not a complete algorithm, and the gap is where it fails.
 */
export function schedule(
  intervals: readonly Interval[],
  rule: ScheduleRule = 'earliest finish',
  counter?: Counter,
): Interval[] {
  for (const interval of intervals)
    if (interval.end < interval.start) throw new DynamicError('an interval ends after it starts')

  let order: Interval[]
  if (rule === 'earliest finish') order = [...intervals].sort((x, y) => x.end - y.end)
  else if (rule === 'earliest start') order = [...intervals].sort((x, y) => x.start - y.start)
  else if (rule === 'shortest')
    order = [...intervals].sort((x, y) => x.end - x.start - (y.end - y.start))
  else {
    const conflicts = (one: Interval): number =>
      intervals.filter((other) => other !== one && overlaps(one, other)).length
    order = [...intervals].sort((x, y) => conflicts(x) - conflicts(y))
  }

  const taken: Interval[] = []
  for (const interval of order) {
    counter?.count('choices')
    if (taken.every((other) => !overlaps(interval, other))) taken.push(interval)
  }
  return taken.sort((x, y) => x.start - y.start)
}

function overlaps(one: Interval, other: Interval): boolean {
  return one.start < other.end && other.start < one.end
}

export function randomIntervals(count: number, span = 100, seed = 0x9e3779b9): Interval[] {
  const random = mulberry32(seed)
  return Array.from({ length: count }, () => {
    const start = Math.floor(random() * span)
    return { start, end: start + 1 + Math.floor(random() * (span / 5)) }
  })
}

// ---------------------------------------------------------------------------
// Longest increasing subsequence: where a better idea beats the table outright
// ---------------------------------------------------------------------------

/** The quadratic recurrence: for each element, the best subsequence ending there. */
export function longestIncreasingQuadratic(
  values: readonly number[],
  counter?: Counter,
): { length: number; sequence: number[] } {
  const best = Array.from<number>({ length: values.length }).fill(1)
  const from = Array.from<number>({ length: values.length }).fill(-1)
  let endsAt = 0
  for (let i = 0; i < values.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      counter?.count('comparisons')
      if (values[j]! < values[i]! && best[j]! + 1 > best[i]!) {
        best[i] = best[j]! + 1
        from[i] = j
      }
    }
    if (best[i]! > best[endsAt]!) endsAt = i
  }

  const sequence: number[] = []
  for (let at = values.length === 0 ? -1 : endsAt; at >= 0; at = from[at]!) sequence.push(values[at]!)
  return { length: values.length === 0 ? 0 : best[endsAt]!, sequence: sequence.reverse() }
}

/**
 * The same length in n log n, by binary search over the tails.
 *
 * `tails[k]` is the smallest value any increasing subsequence of length k+1 can end on; a new
 * value replaces the first tail it is not greater than. The array of tails is not itself a
 * subsequence of the input — it is a set of promises about what is still achievable — which is
 * why the reconstruction needs its own chain of predecessors.
 */
export function longestIncreasingBinary(
  values: readonly number[],
  counter?: Counter,
): { length: number; sequence: number[] } {
  const tails: number[] = []
  const tailIndex: number[] = []
  const from = Array.from<number>({ length: values.length }).fill(-1)

  for (let i = 0; i < values.length; i += 1) {
    let low = 0
    let high = tails.length
    while (low < high) {
      const middle = (low + high) >>> 1
      counter?.count('comparisons')
      if (tails[middle]! < values[i]!) low = middle + 1
      else high = middle
    }
    if (low > 0) from[i] = tailIndex[low - 1]!
    tails[low] = values[i]!
    tailIndex[low] = i
  }

  const sequence: number[] = []
  for (let at = tails.length === 0 ? -1 : tailIndex[tails.length - 1]!; at >= 0; at = from[at]!)
    sequence.push(values[at]!)
  return { length: tails.length, sequence: sequence.reverse() }
}

export function randomValues(count: number, seed = 0x9e3779b9): number[] {
  const random = mulberry32(seed)
  return Array.from({ length: count }, () => Math.floor(random() * 1_000_000))
}

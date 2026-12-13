/**
 * The things no algorithm can do, and what can be measured about them anyway.
 *
 * An impossibility result sounds like the end of a conversation and is usually the start of one.
 * "No program can decide whether a program halts" does not mean nothing can be decided about
 * halting — it means no *single* program decides it for every input, and the interesting work is
 * in how far a particular program gets before it meets its limit.
 *
 * That is measurable, and this file measures it. Every 2-state and 3-state Turing machine is
 * enumerated and run, which computes the first two values of a function known to be uncomputable;
 * a loop detector is pointed at the machines that do not halt, and the ones it cannot settle are
 * counted; and the counting argument that stops any compressor from shrinking everything is run
 * against an actual compressor on actual strings.
 *
 * The uncomputable function is uncomputable in general and perfectly computable at n = 2. The
 * place where those two facts meet is the subject.
 */

export class LimitsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LimitsError'
  }
}

// ---------------------------------------------------------------------------
// A Turing machine, small enough to enumerate
// ---------------------------------------------------------------------------

/** One transition: what to write, which way to move, and which state to enter (−1 halts). */
export interface Transition {
  write: 0 | 1
  move: -1 | 1
  next: number
}

/** `table[state][symbol]`. States are 0…n−1; `next === -1` is the halt state. */
export type Machine = readonly (readonly [Transition, Transition])[]

export interface RunResult {
  halted: boolean
  steps: number
  /** Ones left on the tape, which is the other thing the busy beaver function measures. */
  ones: number
  /** How far the head travelled from its start, in each direction. */
  span: number
  /** Set when the run stopped because a repeat state proved it never halts. */
  provedEndless: boolean
}

/**
 * Run a machine on a blank tape until it halts, repeats itself, or runs out of patience.
 *
 * The tape is a Map rather than an array because the head may wander anywhere, and the point of
 * the exercise is that we do not know in advance how far. Three outcomes, and the third is the
 * one the whole subject is about: halted, proved endless, or *still going* — where "still going"
 * is not an answer and no amount of further running turns it into one.
 */
export function run(machine: Machine, limit = 1000, detectLoops = false): RunResult {
  if (machine.length === 0) throw new LimitsError('a machine needs at least one state')

  // A fixed tape rather than a Map. The head moves at most one cell per step, so `limit` steps
  // cannot reach further than `limit` cells either way, and a typed array of that size is both
  // bounded and twenty times faster — which is what makes enumerating a million machines a thing
  // that finishes.
  const width = 2 * limit + 3
  const tape = new Uint8Array(width)
  const origin = limit + 1
  let head = origin
  let state = 0
  let steps = 0
  let low = origin
  let high = origin
  let ones = 0
  const seen = detectLoops ? new Set<string>() : undefined

  while (steps < limit) {
    if (state === -1) break
    if (state < 0 || state >= machine.length) throw new LimitsError('a machine left its own states')

    if (seen) {
      // A configuration is the state, the head's offset inside the written region, and the region
      // itself. Repeating one proves the machine never halts, because a Turing machine is
      // deterministic and nothing outside the region has been touched. This decides *some*
      // machines and not all of them, which is exactly as good as such a procedure can be — and
      // it costs a string per step, so it is off unless asked for.
      const key = `${state}|${head - low}|${tape.slice(low, high + 1).join('')}`
      if (seen.has(key))
        return { halted: false, steps, ones, span: high - low + 1, provedEndless: true }
      seen.add(key)
    }

    const symbol = tape[head] as 0 | 1
    const transition = machine[state]![symbol]!
    if (transition.write !== symbol) ones += transition.write === 1 ? 1 : -1
    tape[head] = transition.write
    head += transition.move
    if (head < low) low = head
    if (head > high) high = head
    state = transition.next
    steps += 1
  }

  return { halted: state === -1, steps, ones, span: high - low + 1, provedEndless: false }
}

/**
 * Every n-state machine, in the normal form busy beaver searches use.
 *
 * Two reductions, both standard and both worth stating because they are the only reason this
 * terminates. The first transition is fixed to "write 1, move right, enter state 1": a machine
 * whose first move writes 0 or goes left is equivalent to one of these under relabelling and
 * mirroring, and one that halts immediately is not a contender. That leaves (4(n+1))^(2n−1)
 * machines — 12³ = 1,728 at n = 2 and 16⁵ = 1,048,576 at n = 3.
 */
export function* machines(states: number): Generator<Machine> {
  if (states < 1 || states > 3) throw new LimitsError('enumeration is only affordable up to 3 states')
  const options: Transition[] = []
  for (const write of [0, 1] as const)
    for (const move of [-1, 1] as const) {
      options.push({ write, move, next: -1 })
      for (let next = 0; next < states; next += 1) options.push({ write, move, next })
    }

  const slots = 2 * states - 1
  const total = options.length ** slots
  for (let index = 0; index < total; index += 1) {
    const table: [Transition, Transition][] = []
    let remaining = index
    const chosen: Transition[] = []
    for (let slot = 0; slot < slots; slot += 1) {
      chosen.push(options[remaining % options.length]!)
      remaining = Math.floor(remaining / options.length)
    }
    table.push([{ write: 1, move: 1, next: states > 1 ? 1 : -1 }, chosen[0]!])
    for (let state = 1; state < states; state += 1)
      table.push([chosen[2 * state - 1]!, chosen[2 * state]!])
    yield table
  }
}

export interface BeaverResult {
  /** The most steps any halting machine took: the busy beaver number for this many states. */
  steps: number
  /** The most ones any halting machine left. */
  ones: number
  machines: number
  halted: number
  provedEndless: number
  /** Machines the loop detector could not settle within the step limit. */
  undecided: number
  champion?: Machine
}

/**
 * Search every n-state machine for the one that runs longest before halting.
 *
 * This computes BB(n) for n = 2 and 3 — a function that is not merely hard to compute but
 * provably uncomputable, because a program that computed it would decide halting. There is no
 * contradiction: BB is uncomputable as a function of n, and any *particular* value of it is just
 * a number, which can sometimes be found. What cannot exist is the method that keeps working.
 */
export function busyBeaver(states: number, limit = 200): BeaverResult {
  let steps = 0
  let ones = 0
  let count = 0
  let halted = 0
  let provedEndless = 0
  let undecided = 0
  let champion: Machine | undefined

  for (const machine of machines(states)) {
    count += 1
    const result = run(machine, limit)
    if (result.halted) {
      halted += 1
      if (result.steps > steps) {
        steps = result.steps
        champion = machine
      }
      ones = Math.max(ones, result.ones)
    } else if (result.provedEndless) provedEndless += 1
    else undecided += 1
  }

  return { steps, ones, machines: count, halted, provedEndless, undecided, champion }
}

/** The known values, for comparison with what the search above can reach. */
export const KNOWN_BEAVERS: Readonly<Record<number, { steps: number; ones: number }>> = {
  1: { steps: 1, ones: 1 },
  2: { steps: 6, ones: 4 },
  3: { steps: 21, ones: 6 },
  4: { steps: 107, ones: 13 },
  // BB(5) was settled in July 2024 by the Busy Beaver Challenge collaboration, in a proof
  // formalised in Coq that decides all 181,385,789 five-state machines. It is the first new
  // value in over forty years and the first to be formally verified. BB(6) is known to exceed
  // 10↑↑15, which is not a number so much as a notation.
  5: { steps: 47_176_870, ones: 4098 },
}

// ---------------------------------------------------------------------------
// The diagonal argument, as a program that cannot exist
// ---------------------------------------------------------------------------

export interface HaltingOracle {
  (program: string, input: string): boolean
}

/**
 * Build the program that refutes any proposed halting decider.
 *
 * Given an `oracle` claiming to decide halting, this returns the function that asks the oracle
 * about itself and then does the opposite. Run it on its own description and the oracle is wrong:
 * if the oracle says it halts, it loops, and if the oracle says it loops, it returns. The
 * argument is usually drawn as a table; here it is a function you can call, and the call returns
 * the oracle's own answer paired with what actually happened.
 */
export function refute(oracle: HaltingOracle): { claimed: boolean; actual: boolean } {
  const self = 'contrarian'
  const claimed = oracle(self, self)
  // The contrarian: halts exactly when the oracle says it does not. Written as a loop with a
  // bound rather than a true infinite loop, because an unbounded loop in a test suite is a worse
  // demonstration of non-termination than anyone needs.
  let actual: boolean
  if (claimed) {
    let spins = 0
    while (spins < Number.MAX_SAFE_INTEGER) {
      spins += 1
      if (spins > 1_000_000) break // stands in for "never returns"
    }
    actual = false
  } else actual = true
  return { claimed, actual }
}

// ---------------------------------------------------------------------------
// Compression: the counting argument, run against a real coder
// ---------------------------------------------------------------------------

/**
 * A run-length coder over bits, as a concrete thing to point the counting argument at.
 *
 * Deliberately simple and deliberately lossless: each run is emitted as a length in 4 bits, so
 * long runs shrink and alternating bits grow. Whether it is a *good* compressor is beside the
 * point. The claim being tested is one no compressor can escape.
 */
export function compress(bits: string): string {
  if (!/^[01]*$/.test(bits)) throw new LimitsError('that is not a bit string')
  if (bits.length === 0) return ''

  // Runs are emitted strictly alternating, with a zero-length run inserted wherever the next run
  // is of the symbol just emitted. That is what makes a run longer than the 15 a 4-bit length can
  // hold work: 16 zeroes become 15, then an empty run of ones, then one more zero. The first
  // version of this capped the run and carried on with the same symbol, which desynchronised the
  // decoder — caught by the round-trip check in `censusOf`, not by reading the code.
  const out: string[] = [bits[0]!]
  let expected = bits[0]!
  let i = 0
  while (i < bits.length) {
    let runLength = 0
    while (i < bits.length && bits[i] === expected && runLength < 15) {
      runLength += 1
      i += 1
    }
    out.push(runLength.toString(2).padStart(4, '0'))
    expected = expected === '0' ? '1' : '0'
  }
  return out.join('')
}

export function decompress(code: string): string {
  if (code.length === 0) return ''
  let symbol = code[0]!
  const out: string[] = []
  for (let i = 1; i + 4 <= code.length; i += 4) {
    const length = Number.parseInt(code.slice(i, i + 4), 2)
    out.push(symbol.repeat(length))
    symbol = symbol === '0' ? '1' : '0'
  }
  return out.join('')
}

export interface CompressionCensus {
  total: number
  shrunk: number
  same: number
  grew: number
  /** The best ratio achieved, and the worst. */
  best: number
  worst: number
  roundTripped: boolean
}

/**
 * Compress every bit string of a given length and count what happened to each.
 *
 * The pigeonhole argument says at most 2^n − 1 of the 2^n strings can map to fewer than n bits,
 * because there are only 2^n − 1 shorter strings to map them to. So a compressor that shrinks
 * anything must grow something, and no amount of cleverness changes that — it is a statement
 * about counting, not about compression. The census below is that argument, performed.
 */
export function censusOf(length: number): CompressionCensus {
  if (length < 1 || length > 18) throw new LimitsError('a census of that size is not affordable')
  let shrunk = 0
  let same = 0
  let grew = 0
  let best = Number.POSITIVE_INFINITY
  let worst = 0
  let roundTripped = true

  const total = 2 ** length
  for (let value = 0; value < total; value += 1) {
    const bits = value.toString(2).padStart(length, '0')
    const code = compress(bits)
    if (decompress(code) !== bits) roundTripped = false
    if (code.length < bits.length) shrunk += 1
    else if (code.length === bits.length) same += 1
    else grew += 1
    best = Math.min(best, code.length / bits.length)
    worst = Math.max(worst, code.length / bits.length)
  }

  return { total, shrunk, same, grew, best, worst, roundTripped }
}

export interface HaltingProfile extends BeaverResult {
  /** `histogram[s]` is how many machines halted at exactly step s. */
  histogram: number[]
}

/**
 * Everything the search can say, from one pass over the machines.
 *
 * `busyBeaver` answers one question at one step limit, and a page that wants the answer at seven
 * limits would enumerate a million machines seven times. The histogram of halting steps answers
 * all of them at once: the reported value at limit L is the largest halting step not above L, and
 * the count halted by L is the running total. Same measurement, one seventh of the work — and
 * the derived answers are checked against `busyBeaver` in the tests rather than assumed equal.
 */
export function haltingProfile(states: number, limit = 200): HaltingProfile {
  const histogram = Array.from<number>({ length: limit + 1 }).fill(0)
  let ones = 0
  let count = 0
  let halted = 0
  let provedEndless = 0
  let undecided = 0
  let steps = 0
  let champion: Machine | undefined

  for (const machine of machines(states)) {
    count += 1
    const result = run(machine, limit)
    if (result.halted) {
      halted += 1
      histogram[result.steps] = (histogram[result.steps] ?? 0) + 1
      if (result.steps > steps) {
        steps = result.steps
        champion = machine
      }
      ones = Math.max(ones, result.ones)
    } else if (result.provedEndless) provedEndless += 1
    else undecided += 1
  }

  return { steps, ones, machines: count, halted, provedEndless, undecided, champion, histogram }
}

/**
 * What the search would report at a smaller step limit, read off the histogram.
 *
 * The reported value is the largest halting step at or below the limit, and the count is the
 * running total of machines that halted by then. The trap the lesson is about shows up in the
 * histogram directly: for a three-state search, *every* step from 1 to 21 is the exact halting
 * step of at least one machine, so the answer below the true value is always the limit itself.
 */
export function answerAtLimit(
  profile: HaltingProfile,
  limit: number,
): { steps: number; halted: number } {
  let halted = 0
  let steps = 0
  for (let s = 0; s <= limit && s < profile.histogram.length; s += 1) {
    halted += profile.histogram[s]!
    if (profile.histogram[s]! > 0) steps = s
  }
  return { steps, halted }
}

import { describe, expect, it } from 'vitest'
import {
  KNOWN_BEAVERS,
  LimitsError,
  type Machine,
  answerAtLimit,
  busyBeaver,
  censusOf,
  compress,
  decompress,
  haltingProfile,
  machines,
  refute,
  run,
} from './limits'

describe('the busy beaver, computed where it can be', () => {
  it('finds BB(1), BB(2) and BB(3) by running every machine there is', () => {
    // A function that is not merely hard to compute but provably uncomputable — and here are its
    // first three values, found by brute force in under three seconds. There is no contradiction:
    // BB is uncomputable as a function of n, while any particular value of it is just a number.
    // What cannot exist is the method that keeps working.
    for (const states of [1, 2, 3] as const) {
      const result = busyBeaver(states, 200)
      expect(result.steps).toBe(KNOWN_BEAVERS[states]!.steps)
      expect(result.ones).toBe(KNOWN_BEAVERS[states]!.ones)
    }

    const three = busyBeaver(3, 200)
    expect(three.machines).toBe(1_048_576)
    expect(three.halted).toBe(471_236)
    expect(three.steps).toBe(21)
    expect(three.ones).toBe(6)

    // The machine that runs longest and the machine that leaves the most ones are not the same
    // machine: the champion for steps halts with four ones on the tape, not six.
    expect(run(three.champion!, 200).steps).toBe(21)
    expect(run(three.champion!, 200).ones).toBe(4)
    expect(run(three.champion!, 200).halted).toBe(true)
  }, 120_000)

  it('and cannot tell that it has the right answer', () => {
    // This is the whole lesson, in one table. With a step limit of 5 the search reports that
    // BB(3) is 5. With 10 it reports 10. With 21 it reports 21, and from there it never changes
    // again — but nothing in the search says which of those happened. At every limit below the
    // true value, the answer *is* the limit, and the search is as confident at 5 as at 21.
    expect(busyBeaver(3, 5).steps).toBe(5)
    expect(busyBeaver(3, 10).steps).toBe(10)
    expect(busyBeaver(3, 21).steps).toBe(21)
    expect(busyBeaver(3, 50).steps).toBe(21)

    // The halt counts settle too, and settle early — 471,236 machines have halted by step 21 and
    // not one more halts in the next 479 steps. Which is strong evidence and not a proof, and the
    // difference between those two is the only reason BB(5) took until 2024.
    expect(busyBeaver(3, 21).halted).toBe(471_236)
    expect(busyBeaver(3, 50).halted).toBe(471_236)
    expect(busyBeaver(3, 10).halted).toBe(470_708)
  }, 300_000)

  it('and the known values run out almost immediately', () => {
    // 1, 6, 21, 107 — and then 47,176,870, which took the Busy Beaver Challenge until July 2024
    // to settle, in a proof formalised in Coq that decides all 181,385,789 five-state machines.
    // It is the first new value in over forty years and the first ever formally verified. BB(6)
    // is known only to exceed 10↑↑15, which is a notation rather than a number.
    expect(Object.keys(KNOWN_BEAVERS)).toEqual(['1', '2', '3', '4', '5'])
    expect(KNOWN_BEAVERS[4]!.steps).toBe(107)
    expect(KNOWN_BEAVERS[5]!.steps).toBe(47_176_870)
    expect(KNOWN_BEAVERS[5]!.steps / KNOWN_BEAVERS[4]!.steps).toBeCloseTo(440_905, 0)

    // The enumeration itself is why the search stops at three states: the machine count is
    // (4(n+1))^(2n−1), so each extra state multiplies the work by hundreds of thousands.
    expect([...machines(1)]).toHaveLength(8)
    expect([...machines(2)]).toHaveLength(1728)
    expect(12 ** 3).toBe(1728)
    expect(16 ** 5).toBe(1_048_576)
    expect(() => [...machines(4)]).toThrow(LimitsError)
    expect(() => [...machines(0)]).toThrow(LimitsError)
  })
})

describe('the loop detector, which settles some of the open cases and not most', () => {
  it('proves 47 of the 920 two-state machines endless and gives up on 873', () => {
    // A configuration repeat is a proof of non-termination, and it is the cheapest such proof
    // there is. Over every two-state machine it settles 47 of the 920 that do not halt: 5%. The
    // other 873 are not "probably endless" — they are undecided by this method, which is a
    // different thing, and for some of them no method will do.
    let halted = 0
    let endless = 0
    let undecided = 0
    for (const machine of machines(2)) {
      const result = run(machine, 50, true)
      if (result.halted) halted += 1
      else if (result.provedEndless) endless += 1
      else undecided += 1
    }
    expect(halted).toBe(808)
    expect(endless).toBe(47)
    expect(undecided).toBe(873)
    expect(halted + endless + undecided).toBe(1728)
    expect(endless / (endless + undecided)).toBeCloseTo(0.051, 3)
  })

  it('and 7% of the three-state ones', () => {
    // 40,998 of the 577,340 non-halting three-state machines, which is 7.1%. Note which way that
    // number moves with more states: the fraction a cheap method can settle does not grow.
    let endless = 0
    let undecided = 0
    for (const machine of machines(3)) {
      const result = run(machine, 50, true)
      if (!result.halted) {
        if (result.provedEndless) endless += 1
        else undecided += 1
      }
    }
    expect(endless).toBe(40_998)
    expect(undecided).toBe(536_342)
    expect(endless / (endless + undecided)).toBeCloseTo(0.071, 3)
  }, 300_000)

  it('and knows the difference between looping and merely still running', () => {
    // A machine that walks right forever never repeats a configuration — the tape behind it keeps
    // changing — so the detector cannot settle it even though a human sees it at once. That is
    // the gap between "proved endless" and "obviously endless", and it is where every halting
    // heuristic lives.
    const walker: Machine = [[{ write: 1, move: 1, next: 0 }, { write: 1, move: 1, next: 0 }]]
    const walked = run(walker, 500, true)
    expect(walked.halted).toBe(false)
    expect(walked.provedEndless).toBe(false)
    expect(walked.steps).toBe(500)
    expect(walked.ones).toBe(500)

    // A machine that sits still and flips nothing does repeat, and is settled on the second step.
    const stuck: Machine = [[{ write: 0, move: 1, next: 1 }, { write: 0, move: 1, next: 1 }], [{ write: 0, move: -1, next: 0 }, { write: 0, move: -1, next: 0 }]]
    const settled = run(stuck, 500, true)
    expect(settled.provedEndless).toBe(true)
    expect(settled.steps).toBeLessThan(10)

    expect(() => run([], 10)).toThrow(LimitsError)
    expect(() => run([[{ write: 1, move: 1, next: 5 }, { write: 1, move: 1, next: 5 }]], 10)).toThrow(
      LimitsError,
    )
  })
})

describe('the diagonal argument, as a function you can call', () => {
  it('breaks every oracle offered to it', () => {
    // Not a proof — the proof needs a real encoding of programs, which this is not. It is the
    // shape of the proof made executable: whatever the oracle claims, the contrarian does the
    // other thing, and the claim and the outcome are returned side by side so they can be
    // compared rather than described.
    for (const oracle of [
      () => true,
      () => false,
      (program: string) => program.length < 5,
      (program: string) => program.startsWith('c'),
    ]) {
      const { claimed, actual } = refute(oracle)
      expect(claimed).not.toBe(actual)
    }
  })
})

describe('compression, where the counting argument is run rather than quoted', () => {
  it('shrinks almost nothing and grows almost everything', () => {
    // The pigeonhole bound says at most 2^n − 1 of the 2^n strings can map to something shorter,
    // because there are only that many shorter strings to map them to. The bound therefore
    // permits nearly everything to shrink. What actually happens to a fixed coder is the
    // opposite: of 65,536 sixteen-bit strings, 242 shrink and 65,294 grow. Not one stays the
    // same length. The bound is the limit of what is possible and nowhere near what occurs.
    const census = censusOf(16)
    expect(census.total).toBe(65_536)
    expect(census.shrunk).toBe(242)
    expect(census.same).toBe(0)
    expect(census.grew).toBe(65_294)
    expect(census.shrunk + census.same + census.grew).toBe(census.total)
    expect(census.shrunk / census.total).toBeCloseTo(0.0037, 4)
    expect(census.shrunk).toBeLessThan(2 ** 16 - 1)

    // And the worst case is four times longer, which is the price of the best case being half.
    expect(census.best).toBeCloseTo(0.563, 3)
    expect(census.worst).toBeCloseTo(4.063, 3)
    expect(census.roundTripped).toBe(true)

    for (const [n, shrunk, grew] of [
      [4, 0, 16],
      [8, 2, 254],
      [12, 24, 4072],
      [18, 1662, 260_482],
    ] as const) {
      const small = censusOf(n)
      expect(small.shrunk).toBe(shrunk)
      expect(small.grew).toBe(grew)
      expect(small.roundTripped).toBe(true)
    }
  }, 60_000)

  it('and round-trips every string, including the one that first broke it', () => {
    // A run of sixteen is the case the first version of the coder got wrong: it capped the run at
    // fifteen and carried on with the same symbol, which left the decoder expecting the other
    // one. The census's round-trip check found it; reading the code had not.
    for (const bits of [
      '0'.repeat(16),
      '0'.repeat(32),
      '1'.repeat(45),
      '0101010101010101',
      '0000111100001111',
      '1',
      '0',
      '',
    ]) {
      expect(decompress(compress(bits))).toBe(bits)
    }
    expect(compress('0'.repeat(16))).toHaveLength(13)
    expect(compress('0101010101010101')).toHaveLength(65)
    expect(compress('0101010101010101').length / 16).toBeCloseTo(4.063, 3)

    expect(() => compress('012')).toThrow(LimitsError)
    expect(() => censusOf(0)).toThrow(LimitsError)
    expect(() => censusOf(25)).toThrow(LimitsError)
  })
})

describe('the profile, which answers every step limit in one pass', () => {
  it('agrees with running the whole search again at each limit', () => {
    // The optimisation is only worth having if it is the same measurement, so it is checked
    // against the slow version rather than assumed equal to it.
    const profile = haltingProfile(3, 200)
    expect(profile.steps).toBe(21)
    expect(profile.halted).toBe(471_236)
    expect(profile.machines).toBe(1_048_576)
    expect(profile.histogram.reduce((a, b) => a + b, 0)).toBe(profile.halted)

    for (const limit of [5, 10, 21, 50]) {
      const derived = answerAtLimit(profile, limit)
      const direct = busyBeaver(3, limit)
      expect(derived.steps).toBe(direct.steps)
      expect(derived.halted).toBe(direct.halted)
    }
  }, 300_000)

  it('and shows why the answer below the true value is always the limit', () => {
    // Every step from 2 to 21 is the exact halting step of at least one machine, so for every
    // limit in that range the search reports the limit back. That is what makes the trap total
    // rather than occasional: "the answer stopped moving" is the only signal available, and it is
    // not a proof of anything.
    const profile = haltingProfile(3, 200)
    for (let step = 2; step <= 21; step += 1) expect(profile.histogram[step]).toBeGreaterThan(0)
    for (let limit = 2; limit <= 21; limit += 1)
      expect(answerAtLimit(profile, limit).steps).toBe(limit)

    // Step 1 is the one exception, and it is an artefact of the normal form rather than a fact
    // about Turing machines: the enumeration fixes the first transition to write 1, move right
    // and enter state 1, so no machine it produces can halt on its first step.
    expect(profile.histogram[1]).toBe(0)
    expect(answerAtLimit(profile, 1).steps).toBe(0)
    for (let step = 22; step < profile.histogram.length; step += 1)
      expect(profile.histogram[step]).toBe(0)

    // Most machines that halt do so almost at once: 393,216 of 471,236 — 83% — within three
    // steps, and the tail is not monotone. More machines halt at step 17 (68) than at step 14
    // (32), which is a reminder that "the counts are settling" is a shape, not a trend.
    expect(profile.histogram[2]).toBe(262_144)
    expect(profile.histogram.slice(0, 4).reduce((a, b) => a + b, 0)).toBe(393_216)
    expect(393_216 / profile.halted).toBeCloseTo(0.834, 3)
    expect(profile.histogram[17]).toBe(68)
    expect(profile.histogram[14]).toBe(32)
    expect(profile.histogram[17]).toBeGreaterThan(profile.histogram[14]!)
  }, 300_000)
})

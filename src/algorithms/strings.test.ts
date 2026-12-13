import { describe, expect, it } from 'vitest'
import { Counter } from './cost'
import {
  SEARCHES,
  TextError,
  adversarialText,
  allAgree,
  horspoolSearch,
  kmpSearch,
  naiveSearch,
  prefixFunction,
  proseOf,
  rabinKarp,
} from './strings'

const PROSE = proseOf(20_000)

function counts(run: (counter: Counter) => unknown): Record<string, number> {
  const counter = new Counter()
  run(counter)
  return counter.snapshot()
}

function comparisonsOf(run: (counter: Counter) => unknown): number {
  const counter = new Counter()
  run(counter)
  return counter.get('comparisons')
}

describe('four algorithms that must agree before anything else matters', () => {
  it('find the same occurrences in prose and in pathological text', () => {
    for (const pattern of ['question', 'the', 'xylophone', 'input about its', 'a']) {
      expect(allAgree(PROSE, pattern)).toBe(true)
    }
    const { text, pattern } = adversarialText(500, 10)
    expect(allAgree(text, pattern)).toBe(true)
    expect(naiveSearch(text, pattern)).toEqual([])
    expect(naiveSearch('aaa', 'aa')).toEqual([0, 1])
    expect(kmpSearch('aaa', 'aa')).toEqual([0, 1])
    expect(horspoolSearch('aaa', 'aa')).toEqual([0, 1])
    expect(rabinKarp('aaa', 'aa').found).toEqual([0, 1])

    for (const search of Object.values(SEARCHES)) {
      expect(() => search('text', '')).toThrow(TextError)
      // A pattern longer than the text occurs nowhere rather than throwing.
      expect(search('ab', 'abcdef')).toEqual([])
    }
    expect(() => prefixFunction('')).toThrow(TextError)
    expect(() => rabinKarp('abc', 'b', { modulus: 1 })).toThrow(TextError)
    expect(() => adversarialText(5, 50)).toThrow(TextError)
  })
})

describe('the naive algorithm, which is usually fine and occasionally catastrophic', () => {
  it('costs barely more than the text length on English-like text', () => {
    // 21,266 comparisons on 19,999 characters: 1.06 per character. English almost never has long
    // repeated prefixes, so the inner loop exits on the first or second character, and the
    // algorithm that is quadratic in theory is linear in fact.
    expect(comparisonsOf((counter) => naiveSearch(PROSE, 'question', counter))).toBe(21_266)
    expect(21_266 / PROSE.length).toBeCloseTo(1.06, 2)
    expect(naiveSearch(PROSE, 'question')).toHaveLength(182)
  })

  it('and 50 times the text length on a run of one character', () => {
    // 'aaaa…a' searched for 'aaa…ab': every position matches m−1 characters and then fails.
    // 990,100 comparisons for 10,000 characters of text — and the text is not exotic. A run of
    // one character is a blank document, a padded field, a column of zeroes, a file of spaces.
    const { text, pattern } = adversarialText(10_000, 100)
    expect(comparisonsOf((counter) => naiveSearch(text, pattern, counter))).toBe(990_100)
    expect(990_100 / text.length).toBeCloseTo(99, 0)

    // The same input costs KMP 20,098 and Horspool 9,901: a factor of 50 and 100.
    expect(comparisonsOf((counter) => kmpSearch(text, pattern, counter))).toBe(20_098)
    expect(comparisonsOf((counter) => horspoolSearch(text, pattern, counter))).toBe(9901)
  })
})

describe('Knuth–Morris–Pratt, whose product is a guarantee', () => {
  it('computes the prefix function the whole algorithm rests on', () => {
    expect(prefixFunction('abcabcd')).toEqual([0, 0, 0, 1, 2, 3, 0])
    expect(prefixFunction('aaaa')).toEqual([0, 1, 2, 3])
    expect(prefixFunction('abab')).toEqual([0, 0, 1, 2])
    expect(prefixFunction('ababcababd')).toEqual([0, 0, 1, 2, 0, 1, 2, 3, 4, 0])
    // A pattern with no repeated prefix at all gets a table of zeroes, and KMP on it degenerates
    // to the naive scan — which is the right thing, because there is nothing to reuse.
    expect(prefixFunction('question')).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
  })

  it('never exceeds 2n comparisons, on any input tried', () => {
    // The bound is 2n and the measurements land at 2.001n, 2.010n and 2.100n — the excess over 2n
    // being the m comparisons spent building the table. On prose it is 1.000n, because a text
    // without repeated prefixes never makes the inner loop run at all.
    for (const [n, m, ratio] of [
      [10_000, 10, 2.001],
      [10_000, 100, 2.01],
      [10_000, 1000, 2.1],
    ] as const) {
      const { text, pattern } = adversarialText(n, m)
      const total = comparisonsOf((counter) => kmpSearch(text, pattern, counter))
      expect(total / n).toBeCloseTo(ratio, 2)
      expect(total).toBeLessThanOrEqual(2 * n + m)
    }
    expect(comparisonsOf((counter) => kmpSearch(PROSE, 'question', counter)) / PROSE.length).toBeCloseTo(
      1,
      2,
    )
  })

  it('and is beaten by the naive loop on ordinary text, which is the trade', () => {
    // 20,006 against 21,266 — KMP wins by 6% here, and on a text with no repetition at all the
    // naive loop can win outright. What KMP buys is not speed on the average case; it is the
    // absence of a bad case. That matters exactly when somebody else chooses the input.
    const kmp = comparisonsOf((counter) => kmpSearch(PROSE, 'question', counter))
    const naive = comparisonsOf((counter) => naiveSearch(PROSE, 'question', counter))
    expect(kmp).toBe(20_006)
    expect(naive).toBe(21_266)
    expect(kmp).toBeLessThan(naive)
    expect(naive / kmp).toBeLessThan(1.1)

    // On a short common pattern the naive loop is 3% worse, and on the adversarial text it is
    // 4,900% worse. The average case barely separates them and the worst case separates them
    // completely.
    const shortNaive = comparisonsOf((counter) => naiveSearch(PROSE, 'the', counter))
    const shortKmp = comparisonsOf((counter) => kmpSearch(PROSE, 'the', counter))
    expect(shortNaive / shortKmp).toBeCloseTo(1.03, 2)
  })
})

describe('Boyer–Moore–Horspool, which does not look at most of the text', () => {
  it('examines a tenth of a character per character for a long pattern', () => {
    // The result that no asymptotic statement can express: for a 48-character pattern Horspool
    // makes 4,754 comparisons over 50,000 characters of text — 0.095 per character. It cannot
    // have looked at most of the text, and it is still correct, because a character absent from
    // the pattern lets the whole pattern shift past it.
    const long = proseOf(50_000)
    const per = (pattern: string) =>
      comparisonsOf((counter) => horspoolSearch(long, pattern, counter)) / long.length

    expect(per('q')).toBeCloseTo(1, 2)
    expect(per('qu')).toBeCloseTo(0.535, 2)
    expect(per('question')).toBeCloseTo(0.236, 2)
    expect(per('returns an answer to every question it was given')).toBeCloseTo(0.095, 2)

    // And therefore: a longer pattern is searched for *faster*, which is the opposite of every
    // other algorithm here.
    expect(per('question')).toBeLessThan(per('qu'))
    expect(per('returns an answer to every question it was given')).toBeLessThan(per('question'))
  })

  it('and on prose it is a third of the work of anything else', () => {
    const horspool = comparisonsOf((counter) => horspoolSearch(PROSE, 'question', counter))
    expect(horspool).toBe(4712)
    expect(horspool).toBeLessThan(comparisonsOf((c) => kmpSearch(PROSE, 'question', c)) / 4)
  })
})

describe('Rabin–Karp, which is fast and can be wrong', () => {
  it('makes a tenth of the character comparisons and ten times the arithmetic', () => {
    // This is the measurement that exposes the harness rather than the algorithm. Counting only
    // character comparisons, Rabin–Karp is the clear winner: 1,456 against the naive loop's
    // 21,266. Counting everything it does, it is the clear loser: 41,439 operations, because
    // every one of the 19,991 windows costs a hash comparison and a rolling update.
    //
    // Neither number is wrong and neither is the answer. A count in one currency flatters
    // whichever algorithm spends the other one, and the only honest report is both columns.
    const snapshot = counts((counter) => rabinKarp(PROSE, 'question', {}, counter))
    expect(snapshot.comparisons).toBe(1456)
    expect(snapshot['hash comparisons']).toBe(19_992)
    expect(snapshot.rolls).toBe(19_991)
    const total = Object.values(snapshot).reduce((a, b) => a + b, 0)
    expect(total).toBe(41_439)
    expect(total).toBeGreaterThan(comparisonsOf((c) => naiveSearch(PROSE, 'question', c)))
  })

  it('and a small modulus produces matches that are not there', () => {
    // 182 real occurrences. With a 1,000,000,007 modulus the hash matches exactly 182 times. With
    // a modulus of 1,009 it matches 230 times — 48 of them are collisions. With 13 it matches
    // 1,704 times, of which 1,522 are false.
    //
    // Verification catches every one, which is why it is on by default; the unverified version is
    // kept to show what "expected linear time" costs when the expectation fails. An implementation
    // that skips the check because the hash is "good enough" is a correct program only for as
    // long as nobody chooses its input.
    const real = 182
    expect(rabinKarp(PROSE, 'question').found).toHaveLength(real)

    for (const [modulus, hits, falsePositives] of [
      [1_000_000_007, 182, 0],
      [1009, 230, 48],
      [101, 432, 250],
      [13, 1704, 1522],
    ] as const) {
      const verified = rabinKarp(PROSE, 'question', { modulus })
      expect(verified.hashHits).toBe(hits)
      expect(verified.falsePositives).toBe(falsePositives)
      expect(verified.found).toHaveLength(real)

      const unverified = rabinKarp(PROSE, 'question', { modulus, verify: false })
      expect(unverified.found).toHaveLength(hits)
    }

    // The failure is one-directional, and that is worth asserting: a collision adds a match that
    // is not there, and the rolling hash never *misses* one that is. A missed match would be a
    // bug in the rolling update rather than a collision.
    for (const modulus of [13, 101, 1009]) {
      const found = rabinKarp(PROSE, 'question', { modulus, verify: false }).found
      for (const index of rabinKarp(PROSE, 'question').found) expect(found).toContain(index)
    }
  })
})

describe('the prose generator, so every count above is reproducible', () => {
  it('produces the same text every time and the expected occurrence counts', () => {
    expect(proseOf(100)).toBe(proseOf(100))
    expect(proseOf(20_000)).toBe(PROSE)
    expect(PROSE).toHaveLength(19_999)
    expect(PROSE.startsWith('algorithm answer a that halts')).toBe(true)
    expect(naiveSearch(PROSE, 'question')).toHaveLength(182)
    expect(naiveSearch(PROSE, 'the')).toHaveLength(172)
    expect(naiveSearch(PROSE, 'xylophone')).toHaveLength(0)
  })
})

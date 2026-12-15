import { describe, expect, it } from 'vitest'
import vectors from '../../vectors/ml-kem-acvp.json'
import { Counter } from './cost'
import {
  ACVP_CENSUS,
  DECISION_BOUNDARY,
  KemError,
  N,
  PARAMETER_SETS,
  Q,
  RIGHT_HALF,
  WRONG_HALF,
  byteDecode,
  byteEncode,
  compress,
  compressWith,
  decapsulate,
  decompress,
  decryptionMargin,
  encapsulate,
  fromHex,
  inverseNtt,
  isValidDecapsulationKey,
  isValidEncapsulationKey,
  keyGen,
  multiplyNtts,
  ntt,
  parameterSet,
  sampleNtt,
  samplePolyCbd,
  schoolbookMultiply,
  sha3_256,
  sha3_512,
  shake128,
  shake256,
  sizes,
  toHex,
  zetas,
} from './kem'

/** FIPS 203 Appendix A, transcribed so the computed table can be checked against it. */
const PUBLISHED_ZETAS = [
  1, 1729, 2580, 3289, 2642, 630, 1897, 848, 1062, 1919, 193, 797, 2786, 3260, 569, 1746,
  296, 2447, 1339, 1476, 3046, 56, 2240, 1333, 1426, 2094, 535, 2882, 2393, 2879, 1974, 821,
  289, 331, 3253, 1756, 1197, 2304, 2277, 2055, 650, 1977, 2513, 632, 2865, 33, 1320, 1915,
  2319, 1435, 807, 452, 1438, 2868, 1534, 2402, 2647, 2617, 1481, 648, 2474, 3110, 1227, 910,
  17, 2761, 583, 2649, 1637, 723, 2288, 1100, 1409, 2662, 3281, 233, 756, 2156, 3015, 3050,
  1703, 1651, 2789, 1789, 1847, 952, 1461, 2687, 939, 2308, 2437, 2388, 733, 2337, 268, 641,
  1584, 2298, 2037, 3220, 375, 2549, 2090, 1645, 1063, 319, 2773, 757, 2099, 561, 2466, 2594,
  2804, 1092, 403, 1026, 1143, 2150, 2775, 886, 1722, 1212, 1874, 1029, 2110, 2935, 885, 2154,
]

const empty = new Uint8Array(0)
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text)
const fill = (value: number): Uint8Array => new Uint8Array(32).fill(value)

describe('the sponge, which is where all of ML-KEM’s randomness comes from', () => {
  it('reproduces the published digests of the empty string', () => {
    // The four FIPS 202 functions, against their best-known values. These are the only assertions
    // in this file that could be written from memory, and they are the ones that caught the first
    // bug: the round-constant LFSR fed back on the output bit instead of the high bit, which gives
    // a permutation that looks fine, mixes fine, and hashes to the wrong thing.
    expect(toHex(sha3_256(empty))).toBe(
      'a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a',
    )
    expect(toHex(sha3_512(empty))).toBe(
      'a69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a6' +
        '15b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26',
    )
    expect(toHex(shake128(empty, 32))).toBe(
      '7f9c2ba4e88f827d616045507605853ed73b8093f6efbc88eb1a6eacfa66ef26',
    )
    expect(toHex(shake256(empty, 32))).toBe(
      '46b9dd2b0ba88d13233b3feb743eeb243fcd52ea62b81b82b50c27646ed5762f',
    )
    expect(toHex(sha3_256(bytes('abc')))).toBe(
      '3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532',
    )
  })

  it('and its rate is what separates SHA3-256 from SHA3-512', () => {
    // The capacity is twice the digest length and the rate is what is left of 1600 bits, so
    // SHA3-256 absorbs 136 bytes a block and SHA3-512 absorbs 72. That is the whole difference
    // between them: same permutation, same padding, different mouthful.
    expect((1600 - 512) / 8).toBe(136)
    expect((1600 - 1024) / 8).toBe(72)

    // And a long input costs proportionally more permutations, which is the only thing the sponge
    // charges for. 300 bytes is three blocks of SHA3-256 and five of SHA3-512.
    const long = new Uint8Array(300).fill(7)
    const wide = new Counter()
    const narrow = new Counter()
    sha3_256(long, wide)
    sha3_512(long, narrow)
    expect(wide.get('permutation')).toBe(3)
    expect(narrow.get('permutation')).toBe(5)
  })
})

describe('the transform, which is why 3329 is the modulus', () => {
  it('computes the same 128 roots FIPS 203 prints in its appendix', () => {
    // Computed from ζ = 17 and a 7-bit reversal, then checked against the table in the standard.
    // This is the one external check in this module that is not a test vector, and it is worth
    // having: a table that is only ever copied is a table nobody has verified.
    expect([...zetas()]).toEqual(PUBLISHED_ZETAS)
    expect(zetas()[0]).toBe(1)
    expect(zetas()[64]).toBe(17)

    // 17 has order 256 mod 3329, which is the fact the whole transform rests on.
    let power = 1
    for (let i = 0; i < 256; i += 1) power = (power * 17) % Q
    expect(power).toBe(1)
    let half = 1
    for (let i = 0; i < 128; i += 1) half = (half * 17) % Q
    expect(half).toBe(Q - 1)
  })

  it('and the product it computes is the product, at a hundredth of the multiplications', () => {
    const f = new Int16Array(N)
    const g = new Int16Array(N)
    let state = 987654321
    const next = (): number => {
      state = (state * 1103515245 + 12345) & 0x7fffffff
      return state % Q
    }
    for (let i = 0; i < N; i += 1) f[i] = next()
    for (let i = 0; i < N; i += 1) g[i] = next()

    // The transform round-trips, which is necessary and nowhere near sufficient — the first
    // version of this module round-tripped perfectly and multiplied wrongly, because the quadratic
    // modulus of each coordinate was computed as ζ^(BitRev7(i)+1) instead of ζ^(2·BitRev7(i)+1).
    expect([...inverseNtt(ntt(f))]).toEqual([...f])

    // So the product is checked against the obvious one, coefficient for coefficient.
    const fast = inverseNtt(multiplyNtts(ntt(f), ntt(g)))
    const slow = schoolbookMultiply(f, g)
    expect([...fast]).toEqual([...slow])

    // And here is the trade. The naive product of two 256-coefficient polynomials is 65,536
    // coefficient multiplications. In the transform domain it is 640 — five per coordinate over
    // 128 coordinates, because each coordinate is a 2×2 product modulo a quadratic, not a scalar
    // one. A hundred and two times fewer.
    const pointwise = new Counter()
    multiplyNtts(ntt(f), ntt(g), pointwise)
    const oneTransform = new Counter()
    ntt(f, oneTransform)
    const naive = new Counter()
    schoolbookMultiply(f, g, naive)
    expect(pointwise.get('multiply')).toBe(640)
    expect(oneTransform.get('multiply')).toBe(896)
    expect(naive.get('multiply')).toBe(65_536)
    expect(naive.get('multiply') / pointwise.get('multiply')).toBeCloseTo(102.4, 1)

    // Paying for the transforms as well — two forward and one inverse — it is 19.7 times, which is
    // the honest figure for a single isolated product. The reason the real figure is nearer the
    // hundred is that ML-KEM never multiplies in isolation: the matrix Â is sampled directly in
    // the transform domain and never leaves it, and ŝ is transformed once and used k times.
    const withTransforms = pointwise.get('multiply') + 3 * oneTransform.get('multiply')
    expect(withTransforms).toBe(3328)
    expect(naive.get('multiply') / withTransforms).toBeCloseTo(19.69, 2)
  })
})

describe('rejection sampling, which has a rate and therefore a cost', () => {
  it('accepts 0.8114 of its candidates against a predicted 0.8127', () => {
    // Three bytes give two 12-bit candidates and each survives if it is below 3329, so the
    // predicted rate is 3329/4096 = 0.81274. Over a thousand seeds: 157,751 draws, and the
    // measured rate is 0.81141 — one part in eight hundred below the prediction, which is the
    // sampling error of 315,502 candidates and not a bias.
    let draws = 0
    let accepted = 0
    let least = Number.POSITIVE_INFINITY
    let most = 0
    for (let i = 0; i < 1000; i += 1) {
      const seed = new Uint8Array(34)
      seed[0] = i & 0xff
      seed[1] = (i >> 8) & 0xff
      const report = sampleNtt(seed)
      draws += report.draws
      accepted += report.accepted
      least = Math.min(least, report.draws)
      most = Math.max(most, report.draws)
    }
    expect(draws).toBe(157_751)
    expect(accepted).toBe(1000 * N)
    expect(accepted / (2 * draws)).toBeCloseTo(0.81141, 5)
    expect(Q / 4096).toBeCloseTo(0.81274, 5)

    // The consequence is that the XOF read is not a fixed length. 146 draws at the luckiest seed
    // and 172 at the unluckiest, which is 438 bytes against 516 — an eighteen per cent spread in
    // how much output the sponge has to produce for one polynomial of a public matrix.
    expect(least).toBe(146)
    expect(most).toBe(172)
    expect(3 * least).toBe(438)
    expect(3 * most).toBe(516)
    expect((3 * draws) / 1000).toBeCloseTo(473.3, 1)

    // 128 draws is the floor — two candidates each, none rejected — and the measured mean is
    // 157.751, which is 1.2324 times it. The predicted overhead is 4096/3329 = 1.2304. Two parts
    // in a thousand apart, and the agreement is the point: the rate predicts the cost.
    expect(draws / 1000).toBeCloseTo(157.751, 3)
    expect(draws / 1000 / 128).toBeCloseTo(1.2324, 4)
    expect(4096 / Q).toBeCloseTo(1.2304, 4)
    expect(draws / 1000 / 128 / (4096 / Q)).toBeCloseTo(1, 2)
    expect(least).toBeGreaterThan(128)
  }, 120_000)

  it('and the binomial sampler is symmetric and small', () => {
    // Every coefficient is the difference of two sums of η bits, so it lives in [-η, η] and is
    // centred. At η = 2 the five outcomes come in the proportions 1:4:6:4:1 — which is the only
    // reason decryption works: the error has to stay far below q/4, and this distribution puts it
    // within 2 of zero every time.
    const counts = new Map<number, number>()
    for (let seed = 0; seed < 200; seed += 1) {
      const material = shake256(Uint8Array.of(seed), 128)
      const poly = samplePolyCbd(material, 2)
      for (const value of poly) {
        const signed = value > Q / 2 ? value - Q : value
        counts.set(signed, (counts.get(signed) ?? 0) + 1)
      }
    }
    expect([...counts.keys()].sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2])
    const total = 200 * N
    expect((counts.get(0) ?? 0) / total).toBeCloseTo(6 / 16, 2)
    expect((counts.get(1) ?? 0) / total).toBeCloseTo(4 / 16, 2)
    expect((counts.get(2) ?? 0) / total).toBeCloseTo(1 / 16, 2)

    // Symmetric in expectation and not in any one sample: 3,289 twos against 3,221 minus-twos out
    // of 51,200 coefficients. A test that demanded they be equal would be a test of the seed, so
    // what is asserted is that the ratio is one to within a per cent and a half.
    expect(counts.get(2)! / counts.get(-2)!).toBeCloseTo(1, 1)
    expect(counts.get(1)! / counts.get(-1)!).toBeCloseTo(1, 1)

    expect(() => samplePolyCbd(new Uint8Array(10), 2)).toThrow(KemError)
    expect(() => sampleNtt(new Uint8Array(33))).toThrow(KemError)
  }, 120_000)
})

describe('compression, which throws away a third of the ciphertext', () => {
  it('loses exactly the bound it promises and no more', () => {
    // Compress to d bits and back, over every residue mod q. The worst error is ⌈q/2^(d+1)⌋ at
    // every d, and the mean is half of it: 2 and 0.770 at the ten bits of u, 1 and 0.385 at the
    // eleven of ML-KEM-1024. At the four bits of v it is 104, which is an eighth of the q/4 that
    // would break a bit — the cheapest part of the ciphertext carries the most error on purpose.
    const measured = [4, 5, 10, 11].map((d) => {
      let worst = 0
      let total = 0
      for (let x = 0; x < Q; x += 1) {
        const back = decompress(compress(x, d), d)
        const error = Math.min(Math.abs(back - x), Q - Math.abs(back - x))
        worst = Math.max(worst, error)
        total += error
      }
      return { d, worst, mean: total / Q }
    })
    expect(measured.map((row) => row.worst)).toEqual([104, 52, 2, 1])
    expect(measured.map((row) => Math.round(Q / 2 ** (row.d + 1)))).toEqual([104, 52, 2, 1])
    expect(measured[0]!.mean).toBeCloseTo(52.016, 3)
    expect(measured[2]!.mean).toBeCloseTo(0.77, 3)
    expect(measured[3]!.mean).toBeCloseTo(0.385, 3)

    // The other direction is exact, which FIPS 203 states as a property and is worth checking
    // rather than believing: decompressing and recompressing returns every d-bit value unchanged.
    for (const d of [1, 4, 5, 10, 11]) {
      for (let y = 0; y < 1 << d; y += 1) expect(compress(decompress(y, d), d)).toBe(y)
    }
  }, 120_000)

  it('and encode and decode are inverse at every width the scheme uses', () => {
    const poly = new Int16Array(N)
    for (let i = 0; i < N; i += 1) poly[i] = i % Q
    for (const d of [1, 4, 5, 10, 11, 12]) {
      const reduced = new Int16Array(N)
      for (let i = 0; i < N; i += 1) reduced[i] = poly[i]! % (d < 12 ? 1 << d : Q)
      const encoded = byteEncode(reduced, d)
      expect(encoded.length).toBe(32 * d)
      expect([...byteDecode(encoded, d)]).toEqual([...reduced])
    }
  })
})

describe('the rounding constant, which fifty-three of fifty-four official vectors forgive', () => {
  it('differs from the near miss at exactly one residue per width', () => {
    // 1664 is right and 1665 is wrong, and both read as "round to nearest". Over all 3329
    // residues they disagree at precisely one of them, at every d: x = 832, 104, 52, 1250 and 625
    // for d = 1, 4, 5, 10 and 11. The residue is 1664 · 2^-d mod q, which is an ordinary division
    // while 2^d divides 1664 and a wrap-around once it does not.
    const residues = [1, 4, 5, 10, 11].map((d) => {
      const differing: number[] = []
      for (let x = 0; x < Q; x += 1) {
        if (compressWith(x, d, RIGHT_HALF) !== compressWith(x, d, WRONG_HALF)) differing.push(x)
      }
      return { d, differing }
    })
    expect(residues.map((row) => row.differing.length)).toEqual([1, 1, 1, 1, 1])
    expect(residues.map((row) => row.differing[0])).toEqual([832, 104, 52, 1250, 625])
    for (const { d, differing } of residues) {
      expect((2 ** d * differing[0]!) % Q).toBe(RIGHT_HALF)
    }
    expect(RIGHT_HALF).toBe(1664)
    expect(WRONG_HALF).toBe(1665)

    // At d = 1 that residue is the decision boundary itself: 832 is q/4, the value at which a
    // message bit is genuinely ambiguous. At the ten and eleven bits of u it is an ordinary
    // interior value, which is what makes it dangerous — nothing about it looks like an edge.
    expect(residues[0]!.differing[0]).toBe(DECISION_BOUNDARY)
  }, 120_000)

  it('and is wrong for a quarter to a third of all real messages', () => {
    // The measurement that matters. Two hundred messages per parameter set, under one key each:
    // the two rules produce different ciphertexts for 50, 54 and 67 of them. A receiver using the
    // other rule derives a different shared secret in every one of those cases — not a degraded
    // one, a different one, which is a total interoperability failure.
    const rates = ['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024'].map((name) => {
      const set = parameterSet(name)
      const ek = fromHex(vectors.encaps.find((entry) => entry.set === name)!.ek)
      let differ = 0
      for (let i = 0; i < 200; i += 1) {
        const m = new Uint8Array(32)
        m[0] = i & 0xff
        m[1] = (i >> 8) & 0xff
        const right = encapsulate(ek, m, set, undefined, RIGHT_HALF)
        const wrong = encapsulate(ek, m, set, undefined, WRONG_HALF)
        if (toHex(right.ciphertext) !== toHex(wrong.ciphertext)) differ += 1
      }
      return differ
    })
    expect(rates).toEqual([50, 54, 67])

    // And the rate follows from the residue count: a ciphertext compresses 256(k + 1)
    // coefficients, each with one chance in 3329 of landing on the bad one, so the chance of a
    // clean ciphertext is about e^(-256(k+1)/3329) — 0.79, 0.74 and 0.68. Measured: 0.75, 0.73,
    // 0.67. The arithmetic predicts the measurement to within a few per cent, which is the check
    // that the mechanism is understood and not merely observed.
    const predicted = [2, 3, 4].map((k) => 1 - Math.exp((-256 * (k + 1)) / Q))
    expect(predicted[0]).toBeCloseTo(0.206, 3)
    expect(predicted[1]).toBeCloseTo(0.265, 3)
    expect(predicted[2]).toBeCloseTo(0.319, 3)
    for (let i = 0; i < 3; i += 1) expect(rates[i]! / 200).toBeCloseTo(predicted[i]!, 1)
  }, 120_000)
})

describe('ML-KEM against NIST’s own vectors, which is the only correctness this file claims', () => {
  it('and the census the lesson quotes is the census the file holds', () => {
    // The page quotes these counts rather than importing 287 KB of hexadecimal into a reader's
    // bundle, so the counts have to be checked against the file here or they are just a claim.
    expect(ACVP_CENSUS.keyGen).toBe(vectors.keyGen.length)
    expect(ACVP_CENSUS.encaps).toBe(vectors.encaps.length)
    expect(ACVP_CENSUS.decaps).toBe(vectors.decaps.length)
    expect(ACVP_CENSUS.encapsKeyCheck).toBe(vectors.encapsKeyCheck.length)
    expect(ACVP_CENSUS.decapsKeyCheck).toBe(vectors.decapsKeyCheck.length)
    expect(ACVP_CENSUS.total).toBe(
      vectors.keyGen.length + vectors.encaps.length + vectors.decaps.length +
        vectors.encapsKeyCheck.length + vectors.decapsKeyCheck.length,
    )

    // And the discriminating subset is the one that compresses anything: encapsulation and
    // decapsulation. Key generation never calls Compress, and neither key check does.
    expect(ACVP_CENSUS.discriminating).toBe(vectors.encaps.length + vectors.decaps.length)
    expect(ACVP_CENSUS.total - ACVP_CENSUS.discriminating).toBe(33)
  }, 120_000)

  it('reproduces all nine key generations byte for byte', () => {
    expect(vectors.keyGen).toHaveLength(9)
    for (const testCase of vectors.keyGen) {
      const set = parameterSet(testCase.set)
      const { ek, dk } = keyGen(fromHex(testCase.d), fromHex(testCase.z), set)
      expect(toHex(ek)).toBe(testCase.ek)
      expect(toHex(dk)).toBe(testCase.dk)
      expect(ek.length).toBe(sizes(set).encapsulationKey)
      expect(dk.length).toBe(sizes(set).decapsulationKey)
    }
  }, 120_000)

  it('and all nine encapsulations, ciphertext and shared secret', () => {
    expect(vectors.encaps).toHaveLength(9)
    for (const testCase of vectors.encaps) {
      const set = parameterSet(testCase.set)
      const { sharedSecret, ciphertext } = encapsulate(fromHex(testCase.ek), fromHex(testCase.m), set)
      expect(toHex(ciphertext)).toBe(testCase.c)
      expect(toHex(sharedSecret)).toBe(testCase.k)
    }
  }, 120_000)

  it('and all twelve decapsulations, implicit rejection included', () => {
    // Six valid ciphertexts and six modified ones. The modified ones are the interesting half:
    // NIST's expected key for them is J(z ‖ c), the implicit-rejection output, so these vectors
    // check that a tampered ciphertext yields a well-defined wrong answer rather than an error.
    expect(vectors.decaps).toHaveLength(12)
    let rejected = 0
    for (const testCase of vectors.decaps) {
      const set = parameterSet(testCase.set)
      const result = decapsulate(fromHex(testCase.dk), fromHex(testCase.c), set)
      expect(toHex(result.sharedSecret)).toBe(testCase.k)
      expect(result.rejected).toBe(testCase.reason === 'modified ciphertext')
      if (result.rejected) rejected += 1
    }
    expect(rejected).toBe(6)
  }, 120_000)

  it('and all twenty-four key checks, in both directions', () => {
    // The modulus check on an encapsulation key and the hash check on a decapsulation key. Both
    // are easy to leave out — nothing in a key's own use needs them — and both are required.
    for (const testCase of vectors.encapsKeyCheck) {
      expect(isValidEncapsulationKey(fromHex(testCase.ek), parameterSet(testCase.set))).toBe(testCase.valid)
    }
    for (const testCase of vectors.decapsKeyCheck) {
      expect(isValidDecapsulationKey(fromHex(testCase.dk), parameterSet(testCase.set))).toBe(testCase.valid)
    }
    expect(vectors.encapsKeyCheck.filter((entry) => !entry.valid)).toHaveLength(6)
    expect(vectors.decapsKeyCheck.filter((entry) => !entry.valid)).toHaveLength(6)
    expect(new Set(vectors.encapsKeyCheck.map((entry) => entry.reason))).toEqual(
      new Set(['valid encapsulation key', 'noisy linear system values too large']),
    )
    expect(new Set(vectors.decapsKeyCheck.map((entry) => entry.reason))).toEqual(
      new Set(['valid decapsulation key', 'modified H']),
    )
  }, 120_000)

  it('and exactly one of the fifty-four catches the rounding near miss', () => {
    // The finding of this module. With 1665 in place of 1664 the implementation still reproduces
    // all nine key generations — compression is not involved — all nine encapsulations, and eleven
    // of the twelve decapsulations. One vector fails: a single valid ML-KEM-1024 decapsulation,
    // where the re-encryption lands on the bad residue and the ciphertext comparison then rejects
    // a ciphertext that should have been accepted.
    let wrongEncaps = 0
    for (const testCase of vectors.encaps) {
      const set = parameterSet(testCase.set)
      const { ciphertext } = encapsulate(fromHex(testCase.ek), fromHex(testCase.m), set, undefined, WRONG_HALF)
      if (toHex(ciphertext) === testCase.c) wrongEncaps += 1
    }
    expect(wrongEncaps).toBe(9)

    const survivors: number[] = []
    for (const testCase of vectors.decaps) {
      const set = parameterSet(testCase.set)
      const result = decapsulate(fromHex(testCase.dk), fromHex(testCase.c), set, undefined, WRONG_HALF)
      if (toHex(result.sharedSecret) !== testCase.k) survivors.push(testCase.tcId)
    }
    expect(survivors).toHaveLength(1)
    expect(survivors[0]).toBe(98)
    expect(survivors).toHaveLength(ACVP_CENSUS.caughtByTheNearMiss)
    expect(vectors.decaps.find((entry) => entry.tcId === 98)?.set).toBe('ML-KEM-1024')
    expect(vectors.decaps.find((entry) => entry.tcId === 98)?.reason).toBe('valid decapsulation')

    // Which is luck, and the arithmetic says how much. Nine encapsulation vectors all coming back
    // clean has a probability of about 0.79³ · 0.74³ · 0.68³ ≈ 0.06 — one chance in sixteen. Had
    // NIST generated one more ML-KEM-1024 encapsulation, or had this project trimmed its copy of
    // the file differently, the bug would have been caught at the first run instead of the third.
    const clean = [2, 3, 4].map((k) => Math.exp((-256 * (k + 1)) / Q))
    expect(clean.reduce((all, one) => all * one ** 3, 1)).toBeCloseTo(0.063, 3)
  }, 120_000)
})

describe('the scheme end to end, where the shared secret is the whole point', () => {
  it('agrees on a secret neither side sent', () => {
    for (const set of PARAMETER_SETS) {
      const { ek, dk } = keyGen(fill(1), fill(2), set)
      const { sharedSecret, ciphertext } = encapsulate(ek, fill(3), set)
      const opened = decapsulate(dk, ciphertext, set)
      expect(toHex(opened.sharedSecret)).toBe(toHex(sharedSecret))
      expect(opened.rejected).toBe(false)
      expect(sharedSecret.length).toBe(32)
      expect(ciphertext.length).toBe(sizes(set).ciphertext)
    }
  }, 120_000)

  it('and gives a different, well-defined secret for every tampered ciphertext', () => {
    // Implicit rejection, which is what makes ML-KEM chosen-ciphertext secure. Eight single-bit
    // flips of one ciphertext byte: eight rejections, eight distinct shared secrets, and not one
    // of them is the real one. No error is raised and nothing distinguishes the outputs, which is
    // the point — an attacker who submits a doctored ciphertext learns a random-looking key and
    // cannot tell that from success.
    const set = parameterSet('ML-KEM-768')
    const { ek, dk } = keyGen(fill(5), fill(6), set)
    const real = encapsulate(ek, fill(9), set)
    const secrets = new Set<string>()
    let rejections = 0
    for (let bit = 0; bit < 8; bit += 1) {
      const tampered = Uint8Array.from(real.ciphertext)
      tampered[0] ^= 1 << bit
      const result = decapsulate(dk, tampered, set)
      if (result.rejected) rejections += 1
      secrets.add(toHex(result.sharedSecret))
    }
    expect(rejections).toBe(8)
    expect(secrets.size).toBe(8)
    expect(secrets.has(toHex(real.sharedSecret))).toBe(false)
  }, 120_000)

  it('and one flipped bit of the message changes almost every byte of the ciphertext', () => {
    // 1,086 of 1,088 bytes, and all 32 of the shared secret. The two that stay the same are what
    // chance gives you: 1,088 bytes each with one chance in 256 of coinciding is 4.25 expected
    // matches, and two is an ordinary draw from that. Nothing is preserved by construction.
    const set = parameterSet('ML-KEM-768')
    const { ek } = keyGen(fill(5), fill(6), set)
    const base = encapsulate(ek, fill(9), set)
    const other = encapsulate(ek, Uint8Array.from(fill(9), (b, i) => (i === 0 ? b ^ 1 : b)), set)
    let differingBytes = 0
    for (let i = 0; i < base.ciphertext.length; i += 1) {
      if (base.ciphertext[i] !== other.ciphertext[i]) differingBytes += 1
    }
    expect(differingBytes).toBe(1086)
    expect(base.ciphertext.length - differingBytes).toBeLessThan(3 * (1088 / 256))

    let differingSecret = 0
    for (let i = 0; i < 32; i += 1) if (base.sharedSecret[i] !== other.sharedSecret[i]) differingSecret += 1
    expect(differingSecret).toBe(32)
  }, 120_000)

  it('and rejects a key of the wrong length or the wrong residues', () => {
    const set = parameterSet('ML-KEM-768')
    expect(() => encapsulate(new Uint8Array(100), fill(1), set)).toThrow(KemError)
    expect(() => encapsulate(fromHex(vectors.encaps[3]!.ek), new Uint8Array(31), set)).toThrow(KemError)
    expect(() => keyGen(new Uint8Array(31), fill(1), set)).toThrow(KemError)
    expect(() => keyGen(fill(1), new Uint8Array(31), set)).toThrow(KemError)
    expect(() => parameterSet('ML-KEM-640')).toThrow(KemError)
    expect(() => fromHex('abc')).toThrow(KemError)
  }, 120_000)
})

describe('the margin, which is the closest a measurement gets to 2^-164.8', () => {
  it('leaves about three quarters of the way to the boundary unused', () => {
    // The failure probability cannot be tested — 2^-164.8 is not reachable by any number of runs —
    // but the quantity it is a probability about can be watched on every single decapsulation.
    // Decryption recovers w, which should sit near 0 or near q/2, and the bit it carries survives
    // until the error reaches q/4 = 832. Over eight keys per parameter set the worst coefficient
    // still had 583, 606 and 626 of those 832 left.
    const worst = ['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024'].map((name) => {
      const set = parameterSet(name)
      let smallest = Q
      for (let trial = 0; trial < 8; trial += 1) {
        const { ek, dk } = keyGen(fill(trial + 1), fill(trial + 100), set)
        const m = fill(trial + 7)
        const { ciphertext } = encapsulate(ek, m, set)
        smallest = Math.min(smallest, decryptionMargin(dk, ciphertext, m, set))
      }
      return smallest
    })
    expect(worst).toEqual([583, 606, 626])
    expect(DECISION_BOUNDARY).toBe(832)
    for (const margin of worst) expect(margin / DECISION_BOUNDARY).toBeGreaterThan(0.7)

    // And the margin is tightest at ML-KEM-512, which is the parameter set with the largest η₁ and
    // the largest published failure probability — 2^-138.8 against 2^-164.8. The ordering of the
    // measured margins is the ordering of the published exponents, which is the only cross-check
    // available between a measurement and a bound nobody can reach.
    expect(PARAMETER_SETS.map((set) => set.failureExponent)).toEqual([-138.8, -164.8, -174.8])
    expect(worst[0]).toBeLessThan(worst[1]!)
    expect(worst[1]).toBeLessThan(worst[2]!)
  }, 120_000)
})

describe('the parameter sets, as sizes rather than names', () => {
  it('derives every published length from k, du and dv', () => {
    // Table 3 of FIPS 203, recomputed rather than copied: 384k + 32 for the encapsulation key,
    // 768k + 96 for the decapsulation key, 32(du·k + dv) for the ciphertext.
    expect(PARAMETER_SETS.map((set) => sizes(set).encapsulationKey)).toEqual([800, 1184, 1568])
    expect(PARAMETER_SETS.map((set) => sizes(set).decapsulationKey)).toEqual([1632, 2400, 3168])
    expect(PARAMETER_SETS.map((set) => sizes(set).ciphertext)).toEqual([768, 1088, 1568])
    expect(PARAMETER_SETS.map((set) => sizes(set).sharedSecret)).toEqual([32, 32, 32])
    expect(PARAMETER_SETS.map((set) => set.category)).toEqual([1, 3, 5])

    // Which is the price of the whole exercise, and it is a size and not a time. An X25519 public
    // key is 32 bytes; ML-KEM-768's is 37 times that, and its ciphertext 34 times. That is the
    // number that decides whether a protocol can adopt it, not any operation count on this page.
    expect(Math.round(1184 / 32)).toBe(37)
    expect(Math.round(1088 / 32)).toBe(34)
  })

  it('and spends a measurable number of permutations and multiplications on each', () => {
    // The real cost, counted rather than timed. One ML-KEM-768 key generation is 43 Keccak
    // permutations and 11,136 coefficient multiplications; encapsulation is 44 and 13,952;
    // decapsulation is 44 and 19,456 — more than encapsulation because it decrypts and then
    // re-encrypts, which is the price of implicit rejection.
    const measured = ['ML-KEM-512', 'ML-KEM-768', 'ML-KEM-1024'].map((name) => {
      const set = parameterSet(name)
      const keyCounter = new Counter()
      const pair = keyGen(fill(1), fill(2), set, keyCounter)
      const encapsCounter = new Counter()
      const sealed = encapsulate(pair.ek, fill(3), set, encapsCounter)
      const decapsCounter = new Counter()
      decapsulate(pair.dk, sealed.ciphertext, set, decapsCounter)
      return {
        permutations: [keyCounter.get('permutation'), encapsCounter.get('permutation'), decapsCounter.get('permutation')],
        multiplies: [keyCounter.get('multiply'), encapsCounter.get('multiply'), decapsCounter.get('multiply')],
      }
    })
    expect(measured.map((row) => row.permutations)).toEqual([[27, 26, 26], [43, 44, 44], [69, 70, 70]])
    expect(measured.map((row) => row.multiplies)).toEqual([
      [6144, 8320, 12_288],
      [11_136, 13_952, 19_456],
      [17_408, 20_864, 27_904],
    ])

    // Decapsulation costs more multiplications than encapsulation at every parameter set, because
    // it decrypts and then re-encrypts. The ratio is 1.48, 1.39 and 1.34 — written down as three
    // numbers because the first draft of this test asserted one, and it is not one: the decryption
    // it adds costs k transforms while the encryption it repeats costs k², so the surcharge thins
    // as the module grows.
    const surcharge = measured.map((row) => row.multiplies[2]! / row.multiplies[1]!)
    expect(surcharge[0]).toBeCloseTo(1.48, 2)
    expect(surcharge[1]).toBeCloseTo(1.39, 2)
    expect(surcharge[2]).toBeCloseTo(1.34, 2)
    expect(surcharge[0]).toBeGreaterThan(surcharge[2]!)

    // And the permutation count grows with k² while the multiplication count grows with k, because
    // the matrix is k² polynomials to sample and only k of them are ever multiplied by a vector.
    expect(measured[2]!.permutations[0]! / measured[0]!.permutations[0]!).toBeCloseTo(2.56, 1)
    expect(measured[2]!.multiplies[0]! / measured[0]!.multiplies[0]!).toBeCloseTo(2.83, 1)
  }, 120_000)
})

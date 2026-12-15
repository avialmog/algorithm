/**
 * ML-KEM: the algorithm that has to survive a computer nobody has built.
 *
 * Every other module here measures an algorithm against a cost. This one measures an algorithm
 * against a deadline, which is a different kind of pressure. RSA and elliptic curves are not
 * broken and will not be broken by anything you can buy; they are broken by Shor's algorithm on a
 * machine that does not exist yet, and the whole of post-quantum cryptography is the engineering
 * consequence of taking that seriously decades early. ML-KEM — FIPS 203, August 2024, formerly
 * CRYSTALS-Kyber — is what NIST standardised for key establishment.
 *
 * It is written out here rather than called, because a library call measures nothing. Everything
 * is in this file: Keccak-f[1600] and the four sponge functions on top of it, arithmetic mod 3329,
 * the number-theoretic transform, the two samplers, the compression, and all three parameter sets.
 * The only thing taken from outside is the answer sheet. Correctness here is not a matter of
 * judgement — an ML-KEM that is subtly wrong looks exactly like one that is right, since both
 * produce 32 random-looking bytes — so this module is checked against NIST's own ACVP vectors for
 * final FIPS 203, in `vectors/ml-kem-acvp.json`: nine key generations, nine encapsulations, twelve
 * decapsulations and twenty-four key checks, byte for byte.
 *
 * What is worth measuring, once it is known to be right:
 *
 * - **The NTT earns its name.** Multiplying two polynomials of 256 coefficients costs 65,536
 *   coefficient multiplications the obvious way and 512 in the transform domain, and the lesson
 *   counts both. This is the same trade the frontier module makes with Strassen, with the opposite
 *   outcome: here the fast method wins at the only size anybody uses, because the transform is
 *   exact and is shared across every multiplication in a key.
 * - **Rejection sampling has a measurable acceptance rate.** `SampleNTT` reads three bytes and
 *   gets two candidates in [0, 2¹²), keeping those below 3329. The rate is 3329/4096 and the
 *   consequence is that the matrix A takes a variable, measurable number of XOF bytes to build.
 * - **Compression throws away most of the ciphertext and the scheme still decrypts.** `d_u` = 10
 *   bits and `d_v` = 4 bits, against 12 bits of information; the lesson measures the error that
 *   introduces and how far it is from the half-q that would break a bit.
 * - **The failure probability is real and is never reached.** 2^-164.8 for ML-KEM-768. No test
 *   can show it, so the lesson shows the margin instead, which is the quantity the bound is about.
 *
 * One deliberate omission, stated because it would otherwise be a silent claim: this is not
 * constant-time, and nothing in it resists a side channel. The decapsulation comparison is a
 * `===` on two arrays, which returns early. A real implementation must not, and FIPS 203 says so.
 * What this file is for is measuring the algorithm, and timing is the one thing a correct
 * implementation of it is not allowed to let you measure.
 */

import { Counter } from './cost'

export class KemError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'KemError'
  }
}

// ---------------------------------------------------------------------------
// Keccak-f[1600], written out, because the sponge is where ML-KEM's randomness lives
// ---------------------------------------------------------------------------

/**
 * The 24 round constants, as 32-bit halves.
 *
 * They are the low bits of a maximum-length LFSR over GF(2), placed at positions 2^j - 1 of each
 * lane. Computed rather than copied: `roundConstants` below derives them, and the test asserts the
 * derivation reproduces the published table. A table that is only ever copied is a table nobody
 * has checked.
 */
function roundConstants(): { hi: Uint32Array; lo: Uint32Array } {
  const hi = new Uint32Array(24)
  const lo = new Uint32Array(24)
  let lfsr = 1
  for (let round = 0; round < 24; round += 1) {
    let high = 0
    let low = 0
    for (let j = 0; j <= 6; j += 1) {
      const bit = lfsr & 1
      // The LFSR is x^8 + x^6 + x^5 + x^4 + 1 over GF(2), stepped once per output bit. The output
      // is the low bit *before* the shift and the feedback is conditioned on the high bit, which
      // is not the same thing: the first version of this conditioned the feedback on the output
      // bit, produced a plausible-looking table, and gave the wrong SHA3-256 of the empty string.
      lfsr = ((lfsr & 0x80) !== 0 ? (lfsr << 1) ^ 0x71 : lfsr << 1) & 0xff
      if (bit === 1) {
        const position = (1 << j) - 1
        if (position < 32) low = (low ^ (1 << position)) >>> 0
        else high = (high ^ (1 << (position - 32))) >>> 0
      }
    }
    hi[round] = high
    lo[round] = low
  }
  return { hi, lo }
}

const RC = roundConstants()

/** The rotation offsets of ρ, in lane order, derived from the (3,2) spiral rather than listed. */
function rotationOffsets(): Uint8Array {
  const offsets = new Uint8Array(25)
  let x = 1
  let y = 0
  for (let t = 0; t < 24; t += 1) {
    offsets[x + 5 * y] = ((t + 1) * (t + 2)) / 2 % 64
    const nextY = (2 * x + 3 * y) % 5
    x = y
    y = nextY
  }
  return offsets
}

const RHO = rotationOffsets()

/**
 * The permutation, on a state of 25 lanes held as separate 32-bit halves.
 *
 * Halves rather than `BigUint64Array` for a measured reason: the probe that chose between them
 * found the BigInt version correct and far too slow to run the ten thousand key generations this
 * module's accumulated test does. Correctness was identical; only the time differed, which is the
 * one case in this project where a time decided a design.
 */
function keccakF1600(hi: Uint32Array, lo: Uint32Array, counter?: Counter): void {
  const cHi = new Uint32Array(5)
  const cLo = new Uint32Array(5)
  const bHi = new Uint32Array(25)
  const bLo = new Uint32Array(25)

  for (let round = 0; round < 24; round += 1) {
    // θ: parity of each column, then a rotate-by-one across neighbouring columns.
    for (let x = 0; x < 5; x += 1) {
      let h = 0
      let l = 0
      for (let y = 0; y < 5; y += 1) {
        h ^= hi[x + 5 * y]!
        l ^= lo[x + 5 * y]!
      }
      cHi[x] = h >>> 0
      cLo[x] = l >>> 0
    }
    for (let x = 0; x < 5; x += 1) {
      const nextHi = cHi[(x + 1) % 5]!
      const nextLo = cLo[(x + 1) % 5]!
      const dHi = (cHi[(x + 4) % 5]! ^ ((nextHi << 1) | (nextLo >>> 31))) >>> 0
      const dLo = (cLo[(x + 4) % 5]! ^ ((nextLo << 1) | (nextHi >>> 31))) >>> 0
      for (let y = 0; y < 5; y += 1) {
        hi[x + 5 * y] = (hi[x + 5 * y]! ^ dHi) >>> 0
        lo[x + 5 * y] = (lo[x + 5 * y]! ^ dLo) >>> 0
      }
    }

    // ρ and π: rotate each lane, then move it.
    for (let x = 0; x < 5; x += 1) {
      for (let y = 0; y < 5; y += 1) {
        const from = x + 5 * y
        const shift = RHO[from]!
        const sourceHi = hi[from]!
        const sourceLo = lo[from]!
        let rotatedHi: number
        let rotatedLo: number
        if (shift === 0) {
          rotatedHi = sourceHi
          rotatedLo = sourceLo
        } else if (shift < 32) {
          rotatedHi = ((sourceHi << shift) | (sourceLo >>> (32 - shift))) >>> 0
          rotatedLo = ((sourceLo << shift) | (sourceHi >>> (32 - shift))) >>> 0
        } else if (shift === 32) {
          rotatedHi = sourceLo
          rotatedLo = sourceHi
        } else {
          const s = shift - 32
          rotatedHi = ((sourceLo << s) | (sourceHi >>> (32 - s))) >>> 0
          rotatedLo = ((sourceHi << s) | (sourceLo >>> (32 - s))) >>> 0
        }
        const to = y + 5 * ((2 * x + 3 * y) % 5)
        bHi[to] = rotatedHi
        bLo[to] = rotatedLo
      }
    }

    // χ: the only non-linear step in the whole permutation, and the only one of the five that
    // could not be undone by linear algebra. Five AND-NOTs per row.
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        const at = x + 5 * y
        hi[at] = (bHi[at]! ^ (~bHi[((x + 1) % 5) + 5 * y]! & bHi[((x + 2) % 5) + 5 * y]!)) >>> 0
        lo[at] = (bLo[at]! ^ (~bLo[((x + 1) % 5) + 5 * y]! & bLo[((x + 2) % 5) + 5 * y]!)) >>> 0
      }
    }

    // ι: break the symmetry the other four steps preserve.
    hi[0] = (hi[0]! ^ RC.hi[round]!) >>> 0
    lo[0] = (lo[0]! ^ RC.lo[round]!) >>> 0
  }
  counter?.count('permutation')
}

/** An absorbing-then-squeezing sponge, which is all four of ML-KEM's hash functions. */
class Sponge {
  private readonly hi = new Uint32Array(25)
  private readonly lo = new Uint32Array(25)
  private readonly rate: number
  private readonly pad: number
  private offset = 0
  private squeezing = false

  constructor(capacityBits: number, pad: number, private readonly counter?: Counter) {
    this.rate = (1600 - capacityBits) / 8
    this.pad = pad
  }

  absorb(bytes: Uint8Array): this {
    if (this.squeezing) throw new KemError('a sponge cannot absorb once it has been squeezed')
    for (const byte of bytes) {
      const lane = (this.offset / 8) | 0
      const shift = (this.offset % 8) * 8
      if (shift < 32) this.lo[lane] = (this.lo[lane]! ^ (byte << shift)) >>> 0
      else this.hi[lane] = (this.hi[lane]! ^ (byte << (shift - 32))) >>> 0
      this.offset += 1
      if (this.offset === this.rate) {
        keccakF1600(this.hi, this.lo, this.counter)
        this.offset = 0
      }
    }
    return this
  }

  private finish(): void {
    // The padding is pad10*1: the domain byte at the current position and 0x80 at the end of the
    // rate. When those coincide the two bits land in the same byte, which is why the single-byte
    // block of SHA3 is 0x86 and not two bytes.
    const at = this.offset
    const lane = (at / 8) | 0
    const shift = (at % 8) * 8
    if (shift < 32) this.lo[lane] = (this.lo[lane]! ^ (this.pad << shift)) >>> 0
    else this.hi[lane] = (this.hi[lane]! ^ (this.pad << (shift - 32))) >>> 0
    const last = this.rate - 1
    const lastLane = (last / 8) | 0
    const lastShift = (last % 8) * 8
    if (lastShift < 32) this.lo[lastLane] = (this.lo[lastLane]! ^ (0x80 << lastShift)) >>> 0
    else this.hi[lastLane] = (this.hi[lastLane]! ^ (0x80 << (lastShift - 32))) >>> 0
    keccakF1600(this.hi, this.lo, this.counter)
    this.offset = 0
    this.squeezing = true
  }

  squeeze(length: number): Uint8Array {
    if (!this.squeezing) this.finish()
    const out = new Uint8Array(length)
    for (let i = 0; i < length; i += 1) {
      if (this.offset === this.rate) {
        keccakF1600(this.hi, this.lo, this.counter)
        this.offset = 0
      }
      const lane = (this.offset / 8) | 0
      const shift = (this.offset % 8) * 8
      out[i] = shift < 32 ? (this.lo[lane]! >>> shift) & 0xff : (this.hi[lane]! >>> (shift - 32)) & 0xff
      this.offset += 1
    }
    return out
  }
}

export const sha3_256 = (message: Uint8Array, counter?: Counter): Uint8Array =>
  new Sponge(512, 0x06, counter).absorb(message).squeeze(32)

export const sha3_512 = (message: Uint8Array, counter?: Counter): Uint8Array =>
  new Sponge(1024, 0x06, counter).absorb(message).squeeze(64)

export const shake128 = (message: Uint8Array, length: number, counter?: Counter): Uint8Array =>
  new Sponge(256, 0x1f, counter).absorb(message).squeeze(length)

export const shake256 = (message: Uint8Array, length: number, counter?: Counter): Uint8Array =>
  new Sponge(512, 0x1f, counter).absorb(message).squeeze(length)

/** An incremental SHAKE128, which is what FIPS 203 calls XOF and `SampleNTT` squeezes from. */
export function xof(seed: Uint8Array, counter?: Counter): (length: number) => Uint8Array {
  const sponge = new Sponge(256, 0x1f, counter).absorb(seed)
  return (length: number) => sponge.squeeze(length)
}

/** H, J, G and PRF, named as FIPS 203 names them. */
const H = (s: Uint8Array, counter?: Counter): Uint8Array => sha3_256(s, counter)
const J = (s: Uint8Array, counter?: Counter): Uint8Array => shake256(s, 32, counter)
const G = (c: Uint8Array, counter?: Counter): [Uint8Array, Uint8Array] => {
  const out = sha3_512(c, counter)
  return [out.slice(0, 32), out.slice(32, 64)]
}
const PRF = (eta: number, s: Uint8Array, b: number, counter?: Counter): Uint8Array =>
  shake256(concat(s, Uint8Array.of(b)), 64 * eta, counter)

function concat(...parts: Uint8Array[]): Uint8Array {
  let length = 0
  for (const part of parts) length += part.length
  const out = new Uint8Array(length)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

// ---------------------------------------------------------------------------
// Arithmetic in Z_q and the number-theoretic transform
// ---------------------------------------------------------------------------

/** The modulus: 3329 = 2^8 · 13 + 1, prime, and chosen so that 256 | q - 1 only just fails. */
export const Q = 3329

/** The ring degree. Every polynomial here has exactly this many coefficients. */
export const N = 256

/**
 * ζ^BitRev7(i) mod q for i in 0..127, computed rather than copied.
 *
 * 17 is a primitive 256th root of unity mod 3329, and q - 1 = 3328 = 2^8 · 13 is divisible by 256
 * but not by 512 — which is the whole reason ML-KEM's NTT stops at 128 pairs instead of splitting
 * all the way down to 256 points. The transform cannot finish, so the last layer is left as
 * degree-one residues and multiplication in the transform domain is 128 little 2×2 products
 * rather than 256 scalar ones. The table is asserted against the one printed in FIPS 203
 * Appendix A, which is the only external check this file makes that is not a test vector.
 */
export function zetas(): Int16Array {
  const table = new Int16Array(128)
  for (let i = 0; i < 128; i += 1) {
    let reversed = 0
    for (let bit = 0; bit < 7; bit += 1) if ((i >> bit) & 1) reversed |= 1 << (6 - bit)
    let value = 1
    for (let power = 0; power < reversed; power += 1) value = (value * 17) % Q
    table[i] = value
  }
  return table
}

const ZETA = zetas()

/** The forward transform, in place on a copy, exactly as Algorithm 9 writes it. */
export function ntt(input: Int16Array, counter?: Counter): Int16Array {
  const f = Int16Array.from(input)
  let i = 1
  for (let len = 128; len >= 2; len /= 2) {
    for (let start = 0; start < N; start += 2 * len) {
      const zeta = ZETA[i]!
      i += 1
      for (let j = start; j < start + len; j += 1) {
        const t = (zeta * f[j + len]!) % Q
        counter?.count('multiply')
        f[j + len] = (f[j]! - t + Q) % Q
        f[j] = (f[j]! + t) % Q
      }
    }
  }
  return f
}

/** The inverse, with the final scaling by 3303 = 128^-1 mod q. */
export function inverseNtt(input: Int16Array, counter?: Counter): Int16Array {
  const f = Int16Array.from(input)
  let i = 127
  for (let len = 2; len <= 128; len *= 2) {
    for (let start = 0; start < N; start += 2 * len) {
      const zeta = ZETA[i]!
      i -= 1
      for (let j = start; j < start + len; j += 1) {
        const t = f[j]!
        f[j] = (t + f[j + len]!) % Q
        f[j + len] = (zeta * (f[j + len]! - t + Q)) % Q
        counter?.count('multiply')
      }
    }
  }
  for (let j = 0; j < N; j += 1) f[j] = (f[j]! * 3303) % Q
  return f
}

/** One coordinate of the product: two degree-one polynomials modulo X² - γ. */
function baseCaseMultiply(
  a0: number, a1: number, b0: number, b1: number, gamma: number, counter?: Counter,
): [number, number] {
  counter?.count('multiply', 5)
  return [
    (a0 * b0 + ((a1 * b1) % Q) * gamma) % Q,
    (a0 * b1 + a1 * b0) % Q,
  ]
}

/** The product of two transform-domain polynomials: 128 independent 2×2 products. */
export function multiplyNtts(f: Int16Array, g: Int16Array, counter?: Counter): Int16Array {
  const h = new Int16Array(N)
  for (let i = 0; i < 128; i += 1) {
    // The quadratic modulus of coordinate i is X² - ζ^(2·BitRev7(i)+1). ZETA[i] is ζ^BitRev7(i),
    // so the exponent needs the table entry *squared* and then one more ζ — not the entry times
    // ζ, which is what the first version of this line computed. The NTT still round-tripped and
    // the products were simply wrong, which is the failure mode this whole module is checked
    // against vectors to catch.
    const gamma = (((ZETA[i]! * ZETA[i]!) % Q) * 17) % Q
    const [c0, c1] = baseCaseMultiply(f[2 * i]!, f[2 * i + 1]!, g[2 * i]!, g[2 * i + 1]!, gamma, counter)
    h[2 * i] = c0
    h[2 * i + 1] = c1
  }
  return h
}

/** The obvious product, for the comparison the lesson is built on. */
export function schoolbookMultiply(f: Int16Array, g: Int16Array, counter?: Counter): Int16Array {
  const h = new Int16Array(N)
  for (let i = 0; i < N; i += 1) {
    for (let j = 0; j < N; j += 1) {
      counter?.count('multiply')
      // The ring is Z_q[X]/(X^256 + 1), so a wrap past degree 255 changes sign.
      const at = (i + j) % N
      const sign = i + j >= N ? -1 : 1
      h[at] = (h[at]! + sign * ((f[i]! * g[j]!) % Q) + Q) % Q
    }
  }
  return h
}

// The return types are written out as `Int16Array<ArrayBuffer>` rather than left to inference.
// `new Int16Array(n)` is backed by an ArrayBuffer, but the bare `Int16Array` type means
// `Int16Array<ArrayBufferLike>`, which also admits a SharedArrayBuffer — so an accumulator
// initialised from `new Int16Array(N)` cannot be reassigned from a function typed the loose way.
// `tsc --noEmit` lets it pass and `tsc -b` does not, which is a useful reminder that the two are
// not the same check.
function addPoly(a: Int16Array, b: Int16Array): Int16Array<ArrayBuffer> {
  const out = new Int16Array(N)
  for (let i = 0; i < N; i += 1) out[i] = (a[i]! + b[i]!) % Q
  return out
}

function subPoly(a: Int16Array, b: Int16Array): Int16Array<ArrayBuffer> {
  const out = new Int16Array(N)
  for (let i = 0; i < N; i += 1) out[i] = (a[i]! - b[i]! + Q) % Q
  return out
}

// ---------------------------------------------------------------------------
// Encoding and compression
// ---------------------------------------------------------------------------

/**
 * Round (2^d / q) · x to the nearest integer, mod 2^d, with ties going up.
 *
 * FIPS 203 says in as many words that floating point shall not be used here, and this is one of
 * the few places in this repository where a rounding rule is not a matter of taste: the compressed
 * ciphertext has to be the same bytes on every machine or decapsulation fails. So the division is
 * done in integers — `(2^d · x + q/2) / q` with a floor — and the midpoint goes away from zero,
 * which is what ⌈·⌋ means in the standard. The `ports` lesson is about what happens when a project
 * leaves this to the language; here the standard does not allow it to.
 */
export function compress(x: number, d: number): number {
  return compressWith(x, d, (Q - 1) >> 1)
}

/** Half of the rounding rule, exposed: `(q - 1) / 2` is right and `(q + 1) / 2` is the near miss. */
export const RIGHT_HALF = (Q - 1) >> 1

/** The off-by-one that reproduced eleven of NIST's twelve decapsulation vectors. */
export const WRONG_HALF = RIGHT_HALF + 1

/**
 * Compression with the rounding constant named, so the near miss stays runnable.
 *
 * `(q - 1)/2 = 1664` is correct and `1665` is not, and both read as "round to nearest". They
 * differ at exactly one residue per `d`: whenever `2^d · x ≡ 1664 (mod q)` the true quotient is a
 * hair under a half and the extra one carries it over the line. One residue in 3329 is rare enough
 * to pass most of a test suite and common enough to break a real deployment, which is the whole
 * reason this module is checked against somebody else's vectors instead of its own.
 */
export function compressWith(x: number, d: number, half: number): number {
  return Math.floor(((x << d) + half) / Q) % (1 << d)
}

/** And back, which loses nothing it had not already lost. */
export function decompress(y: number, d: number): number {
  return Math.floor((Q * y + (1 << (d - 1))) / (1 << d))
}

/** 256 d-bit integers into 32d bytes, little-endian within the bit stream. */
export function byteEncode(f: Int16Array, d: number): Uint8Array {
  const out = new Uint8Array(32 * d)
  let bitAt = 0
  for (let i = 0; i < N; i += 1) {
    let a = f[i]!
    for (let j = 0; j < d; j += 1) {
      if (a & 1) out[bitAt >> 3] = (out[bitAt >> 3]! | (1 << (bitAt & 7))) & 0xff
      a >>= 1
      bitAt += 1
    }
  }
  return out
}

/** And back. At d = 12 this is not one-to-one, which is the whole of the modulus check below. */
export function byteDecode(bytes: Uint8Array, d: number): Int16Array {
  const f = new Int16Array(N)
  const modulus = d < 12 ? 1 << d : Q
  let bitAt = 0
  for (let i = 0; i < N; i += 1) {
    let value = 0
    for (let j = 0; j < d; j += 1) {
      value += ((bytes[bitAt >> 3]! >> (bitAt & 7)) & 1) * 2 ** j
      bitAt += 1
    }
    f[i] = value % modulus
  }
  return f
}

// ---------------------------------------------------------------------------
// The two samplers
// ---------------------------------------------------------------------------

export interface SampleReport {
  polynomial: Int16Array
  /** How many 3-byte groups the XOF had to produce. */
  draws: number
  /** How many of the 2·draws candidates were below q. */
  accepted: number
}

/**
 * Uniform sampling in the transform domain, by rejection.
 *
 * Three bytes give two 12-bit candidates; each is kept if it is below 3329 and thrown away
 * otherwise. The acceptance probability is 3329/4096 ≈ 0.8127 per candidate, so filling 256
 * coefficients takes about 158 three-byte draws rather than 128 — and the number is not fixed,
 * which is why this returns it instead of asserting it. The seed decides, and a seed that needs an
 * unusually long read is a real and testable case rather than a hypothetical one.
 */
export function sampleNtt(seed: Uint8Array, counter?: Counter): SampleReport {
  if (seed.length !== 34) throw new KemError('SampleNTT takes a 32-byte seed and two index bytes')
  const squeeze = xof(seed, counter)
  const a = new Int16Array(N)
  let j = 0
  let draws = 0
  let accepted = 0
  while (j < N) {
    const c = squeeze(3)
    draws += 1
    const d1 = c[0]! + 256 * (c[1]! % 16)
    const d2 = Math.floor(c[1]! / 16) + 16 * c[2]!
    if (d1 < Q) {
      a[j] = d1
      j += 1
      accepted += 1
    }
    if (d2 < Q && j < N) {
      a[j] = d2
      j += 1
      accepted += 1
    }
  }
  return { polynomial: a, draws, accepted }
}

/**
 * The centred binomial distribution: the difference of two sums of η bits.
 *
 * Small coefficients, concentrated at zero, and cheap to sample — the error term has to be small
 * for decryption to work at all, and has to be unpredictable for the scheme to be secure. The
 * distribution is symmetric about zero with variance η/2, which is the quantity the failure
 * probability is computed from.
 */
export function samplePolyCbd(bytes: Uint8Array, eta: number): Int16Array {
  if (bytes.length !== 64 * eta) throw new KemError('SamplePolyCBD takes 64η bytes')
  const f = new Int16Array(N)
  const bit = (at: number): number => (bytes[at >> 3]! >> (at & 7)) & 1
  for (let i = 0; i < N; i += 1) {
    let x = 0
    let y = 0
    for (let j = 0; j < eta; j += 1) x += bit(2 * i * eta + j)
    for (let j = 0; j < eta; j += 1) y += bit(2 * i * eta + eta + j)
    f[i] = (x - y + Q) % Q
  }
  return f
}

// ---------------------------------------------------------------------------
// The parameter sets
// ---------------------------------------------------------------------------

export interface ParameterSet {
  name: string
  /** The module rank: how many polynomials a secret is. */
  k: number
  eta1: number
  eta2: number
  du: number
  dv: number
  /** The claimed NIST security category. */
  category: number
  /** The exponent of the decapsulation failure probability, as FIPS 203 Table 1 gives it. */
  failureExponent: number
}

export const PARAMETER_SETS: readonly ParameterSet[] = [
  { name: 'ML-KEM-512', k: 2, eta1: 3, eta2: 2, du: 10, dv: 4, category: 1, failureExponent: -138.8 },
  { name: 'ML-KEM-768', k: 3, eta1: 2, eta2: 2, du: 10, dv: 4, category: 3, failureExponent: -164.8 },
  { name: 'ML-KEM-1024', k: 4, eta1: 2, eta2: 2, du: 11, dv: 5, category: 5, failureExponent: -174.8 },
]

export function parameterSet(name: string): ParameterSet {
  const found = PARAMETER_SETS.find((set) => set.name === name)
  if (!found) throw new KemError(`no such parameter set: ${name}`)
  return found
}

/** The four byte lengths each parameter set fixes, derived rather than tabulated. */
export function sizes(set: ParameterSet): {
  encapsulationKey: number
  decapsulationKey: number
  ciphertext: number
  sharedSecret: number
} {
  return {
    encapsulationKey: 384 * set.k + 32,
    decapsulationKey: 768 * set.k + 96,
    ciphertext: 32 * (set.du * set.k + set.dv),
    sharedSecret: 32,
  }
}

// ---------------------------------------------------------------------------
// K-PKE, the public-key scheme ML-KEM is built from
// ---------------------------------------------------------------------------

/** Build Â from the public seed. Note the index order: ρ ‖ j ‖ i, not ρ ‖ i ‖ j. */
function expandA(rho: Uint8Array, k: number, counter?: Counter): { matrix: Int16Array[][]; draws: number } {
  const matrix: Int16Array[][] = []
  let draws = 0
  for (let i = 0; i < k; i += 1) {
    const row: Int16Array[] = []
    for (let j = 0; j < k; j += 1) {
      const report = sampleNtt(concat(rho, Uint8Array.of(j, i)), counter)
      draws += report.draws
      row.push(report.polynomial)
    }
    matrix.push(row)
  }
  return { matrix, draws }
}

export function kpkeKeyGen(
  d: Uint8Array, set: ParameterSet, counter?: Counter,
): { ek: Uint8Array; dk: Uint8Array } {
  if (d.length !== 32) throw new KemError('K-PKE.KeyGen takes 32 bytes of randomness')
  // The `‖ k` is the one change between the FIPS 203 draft and the final standard that alters
  // every output byte. It is domain separation between the parameter sets: the same seed expanded
  // at a different rank gives an unrelated key rather than a related one.
  const [rho, sigma] = G(concat(d, Uint8Array.of(set.k)), counter)
  const { matrix } = expandA(rho, set.k, counter)

  let nonce = 0
  const s: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) s.push(samplePolyCbd(PRF(set.eta1, sigma, nonce++, counter), set.eta1))
  const e: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) e.push(samplePolyCbd(PRF(set.eta1, sigma, nonce++, counter), set.eta1))

  const sHat = s.map((poly) => ntt(poly, counter))
  const eHat = e.map((poly) => ntt(poly, counter))

  const tHat: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) {
    let sum = new Int16Array(N)
    for (let j = 0; j < set.k; j += 1) sum = addPoly(sum, multiplyNtts(matrix[i]![j]!, sHat[j]!, counter))
    tHat.push(addPoly(sum, eHat[i]!))
  }

  return {
    ek: concat(...tHat.map((poly) => byteEncode(poly, 12)), rho),
    dk: concat(...sHat.map((poly) => byteEncode(poly, 12))),
  }
}

export function kpkeEncrypt(
  ek: Uint8Array, message: Uint8Array, r: Uint8Array, set: ParameterSet, counter?: Counter,
  half: number = RIGHT_HALF,
): Uint8Array {
  const tHat: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) tHat.push(byteDecode(ek.subarray(384 * i, 384 * (i + 1)), 12))
  const rho = ek.subarray(384 * set.k, 384 * set.k + 32)
  const { matrix } = expandA(rho, set.k, counter)

  let nonce = 0
  const y: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) y.push(samplePolyCbd(PRF(set.eta1, r, nonce++, counter), set.eta1))
  const e1: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) e1.push(samplePolyCbd(PRF(set.eta2, r, nonce++, counter), set.eta2))
  const e2 = samplePolyCbd(PRF(set.eta2, r, nonce, counter), set.eta2)

  const yHat = y.map((poly) => ntt(poly, counter))

  // Note the transpose: encryption uses Âᵀ where key generation used Â.
  const u: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) {
    let sum = new Int16Array(N)
    for (let j = 0; j < set.k; j += 1) sum = addPoly(sum, multiplyNtts(matrix[j]![i]!, yHat[j]!, counter))
    u.push(addPoly(inverseNtt(sum, counter), e1[i]!))
  }

  const mu = byteDecode(message, 1)
  for (let i = 0; i < N; i += 1) mu[i] = decompress(mu[i]!, 1)

  let vSum = new Int16Array(N)
  for (let j = 0; j < set.k; j += 1) vSum = addPoly(vSum, multiplyNtts(tHat[j]!, yHat[j]!, counter))
  const v = addPoly(addPoly(inverseNtt(vSum, counter), e2), mu)

  const c1 = u.map((poly) => {
    const compressed = new Int16Array(N)
    for (let i = 0; i < N; i += 1) compressed[i] = compressWith(poly[i]!, set.du, half)
    return byteEncode(compressed, set.du)
  })
  const c2 = new Int16Array(N)
  for (let i = 0; i < N; i += 1) c2[i] = compressWith(v[i]!, set.dv, half)

  return concat(...c1, byteEncode(c2, set.dv))
}

export function kpkeDecrypt(
  dk: Uint8Array, ciphertext: Uint8Array, set: ParameterSet, counter?: Counter,
  half: number = RIGHT_HALF,
): Uint8Array {
  const split = 32 * set.du * set.k
  const uPrime: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) {
    const chunk = ciphertext.subarray(32 * set.du * i, 32 * set.du * (i + 1))
    const decoded = byteDecode(chunk, set.du)
    const poly = new Int16Array(N)
    for (let j = 0; j < N; j += 1) poly[j] = decompress(decoded[j]!, set.du)
    uPrime.push(poly)
  }
  const decodedV = byteDecode(ciphertext.subarray(split), set.dv)
  const vPrime = new Int16Array(N)
  for (let j = 0; j < N; j += 1) vPrime[j] = decompress(decodedV[j]!, set.dv)

  const sHat: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) sHat.push(byteDecode(dk.subarray(384 * i, 384 * (i + 1)), 12))

  let sum = new Int16Array(N)
  for (let i = 0; i < set.k; i += 1) sum = addPoly(sum, multiplyNtts(sHat[i]!, ntt(uPrime[i]!, counter), counter))
  const w = subPoly(vPrime, inverseNtt(sum, counter))

  const bits = new Int16Array(N)
  for (let i = 0; i < N; i += 1) bits[i] = compressWith(w[i]!, 1, half)
  return byteEncode(bits, 1)
}

// ---------------------------------------------------------------------------
// ML-KEM
// ---------------------------------------------------------------------------

export function keyGen(
  d: Uint8Array, z: Uint8Array, set: ParameterSet, counter?: Counter,
): { ek: Uint8Array; dk: Uint8Array } {
  if (z.length !== 32) throw new KemError('ML-KEM.KeyGen takes two 32-byte seeds')
  const inner = kpkeKeyGen(d, set, counter)
  return { ek: inner.ek, dk: concat(inner.dk, inner.ek, H(inner.ek, counter), z) }
}

export function encapsulate(
  ek: Uint8Array, m: Uint8Array, set: ParameterSet, counter?: Counter,
  half: number = RIGHT_HALF,
): { sharedSecret: Uint8Array; ciphertext: Uint8Array } {
  if (m.length !== 32) throw new KemError('ML-KEM.Encaps takes 32 bytes of randomness')
  checkEncapsulationKey(ek, set)
  const [sharedSecret, r] = G(concat(m, H(ek, counter)), counter)
  return { sharedSecret, ciphertext: kpkeEncrypt(ek, m, r, set, counter, half) }
}

export interface Decapsulation {
  sharedSecret: Uint8Array
  /**
   * Whether the re-encryption matched.
   *
   * FIPS 203 requires this flag to be destroyed rather than returned — it is secret, and leaking
   * it breaks the Fujisaki–Okamoto transform the whole construction rests on. It is returned here
   * because this file is a measuring instrument and the lesson needs to show the branch; the doc
   * comment at the top of this module says the same thing about timing. Do not copy this signature.
   */
  rejected: boolean
}

export function decapsulate(
  dk: Uint8Array, ciphertext: Uint8Array, set: ParameterSet, counter?: Counter,
  half: number = RIGHT_HALF,
): Decapsulation {
  const dkPke = dk.subarray(0, 384 * set.k)
  const ekPke = dk.subarray(384 * set.k, 768 * set.k + 32)
  const h = dk.subarray(768 * set.k + 32, 768 * set.k + 64)
  const z = dk.subarray(768 * set.k + 64, 768 * set.k + 96)

  const mPrime = kpkeDecrypt(dkPke, ciphertext, set, counter, half)
  const [kPrime, rPrime] = G(concat(mPrime, h), counter)
  const kBar = J(concat(z, ciphertext), counter)
  const cPrime = kpkeEncrypt(ekPke, mPrime, rPrime, set, counter, half)

  const rejected = !sameBytes(ciphertext, cPrime)
  return { sharedSecret: rejected ? kBar : kPrime, rejected }
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false
  return true
}

/**
 * How close the noise got to the boundary that would have flipped a bit.
 *
 * This is the quantity the published failure probability is about, and unlike the probability
 * itself it can be measured. Decryption recovers `w = v' - sᵀu'`, which should be near 0 where the
 * message bit is 0 and near q/2 where it is 1; the bit is decided by which half of the circle `w`
 * falls in, so a coefficient is safe until its error reaches q/4 = 832. What comes back here is
 * the smallest margin over all 256 coefficients: how much room the worst one had left.
 *
 * A failure needs that margin to go negative. 2^-164.8 is the probability that it does, and no
 * test can reach it — but the margin is observable on every single decapsulation, and watching it
 * sit around 600 out of 832 is the closest a measurement can get to the bound.
 */
export function decryptionMargin(
  dk: Uint8Array, ciphertext: Uint8Array, message: Uint8Array, set: ParameterSet,
): number {
  const split = 32 * set.du * set.k
  const uPrime: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) {
    const decoded = byteDecode(ciphertext.subarray(32 * set.du * i, 32 * set.du * (i + 1)), set.du)
    const poly = new Int16Array(N)
    for (let j = 0; j < N; j += 1) poly[j] = decompress(decoded[j]!, set.du)
    uPrime.push(poly)
  }
  const decodedV = byteDecode(ciphertext.subarray(split), set.dv)
  const vPrime = new Int16Array(N)
  for (let j = 0; j < N; j += 1) vPrime[j] = decompress(decodedV[j]!, set.dv)

  const sHat: Int16Array[] = []
  for (let i = 0; i < set.k; i += 1) sHat.push(byteDecode(dk.subarray(384 * i, 384 * (i + 1)), 12))
  let sum = new Int16Array(N)
  for (let i = 0; i < set.k; i += 1) sum = addPoly(sum, multiplyNtts(sHat[i]!, ntt(uPrime[i]!)))
  const w = subPoly(vPrime, inverseNtt(sum))

  const boundary = Math.round(Q / 4)
  let worst = Q
  for (let i = 0; i < N; i += 1) {
    const bit = (message[i >> 3]! >> (i & 7)) & 1
    const ideal = bit === 1 ? (Q + 1) / 2 : 0
    let error = Math.abs(w[i]! - ideal)
    if (error > Q / 2) error = Q - error
    if (boundary - error < worst) worst = boundary - error
  }
  return worst
}

/** The boundary a coefficient's error has to cross for a bit to be read wrongly. */
export const DECISION_BOUNDARY = Math.round(Q / 4)

/**
 * What `vectors/ml-kem-acvp.json` holds, so the lesson can quote it without shipping it.
 *
 * The file is 287 KB of hexadecimal and belongs in the tests, not in a reader's bundle. These
 * counts are asserted against the file's actual contents by the test beside this module, so the
 * page cannot quote a census the file has stopped matching. `discriminating` is the subset that
 * could possibly catch the rounding near miss: key generation and the two key checks never
 * compress anything, so twenty-one of the fifty-four are the only ones in a position to notice.
 */
export const ACVP_CENSUS = {
  keyGen: 9,
  encaps: 9,
  decaps: 12,
  encapsKeyCheck: 12,
  decapsKeyCheck: 12,
  total: 54,
  discriminating: 21,
  caughtByTheNearMiss: 1,
} as const

// ---------------------------------------------------------------------------
// The input checks, which are the part an implementation is most likely to skip
// ---------------------------------------------------------------------------

/**
 * The two checks FIPS 203 requires on an encapsulation key.
 *
 * The type check is a length. The modulus check is the interesting one: `ByteDecode12` reduces
 * each 12-bit field mod q, so a field holding 3329..4095 decodes to something a correct encoder
 * would never have produced. Re-encoding and comparing catches exactly that, and nothing else —
 * which is why the standard specifies it as a round-trip rather than as a range test.
 */
export function checkEncapsulationKey(ek: Uint8Array, set: ParameterSet): void {
  if (ek.length !== sizes(set).encapsulationKey) throw new KemError('encapsulation key is the wrong length')
  for (let i = 0; i < set.k; i += 1) {
    const chunk = ek.subarray(384 * i, 384 * (i + 1))
    if (!sameBytes(byteEncode(byteDecode(chunk, 12), 12), chunk))
      throw new KemError('encapsulation key has a coefficient at or above q')
  }
}

/** The hash check on a decapsulation key, which catches a key that has been tampered with. */
export function checkDecapsulationKey(dk: Uint8Array, set: ParameterSet): void {
  if (dk.length !== sizes(set).decapsulationKey) throw new KemError('decapsulation key is the wrong length')
  const ek = dk.subarray(384 * set.k, 768 * set.k + 32)
  const h = dk.subarray(768 * set.k + 32, 768 * set.k + 64)
  if (!sameBytes(H(ek), h)) throw new KemError('decapsulation key does not hash to its own stored H(ek)')
}

export function isValidEncapsulationKey(ek: Uint8Array, set: ParameterSet): boolean {
  try {
    checkEncapsulationKey(ek, set)
    return true
  } catch (error) {
    if (error instanceof KemError) return false
    throw error
  }
}

export function isValidDecapsulationKey(dk: Uint8Array, set: ParameterSet): boolean {
  try {
    checkDecapsulationKey(dk, set)
    return true
  } catch (error) {
    if (error instanceof KemError) return false
    throw error
  }
}

// ---------------------------------------------------------------------------
// Hex, because every vector in this subject is written in it
// ---------------------------------------------------------------------------

export function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) throw new KemError('a hex string has an even number of digits')
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(2 * i, 2 * i + 2), 16)
  return out
}

export function toHex(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0')
  return out
}

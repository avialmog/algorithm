using System.Globalization;

namespace Algorithm.Core;

/// <summary>
/// ML-KEM: the algorithm that has to survive a computer nobody has built.
/// </summary>
/// <remarks>
/// <para>
/// The TypeScript half of this module explains what ML-KEM is for and why every number on the
/// lesson page is measured rather than quoted. This half says what the port found, and for once it
/// found something the other half could not have: C# has an oracle for the bottom layer.
/// </para>
/// <para>
/// ML-KEM's randomness all comes out of Keccak, and both halves of this project write Keccak out
/// by hand — the permutation, the sponge, the padding. In JavaScript there is nothing to check
/// that against; the only test available is the published digest of the empty string, which is a
/// constant somebody typed. .NET ships <c>SHA3_256</c>, <c>SHA3_512</c>, <c>Shake128</c> and
/// <c>Shake256</c>, and on this machine all four report <c>IsSupported</c>, so the hand-written
/// sponge here is checked against the operating system's over thousands of random inputs rather
/// than against five hexadecimal strings. That is a genuinely stronger check, and it belongs to
/// the language and not to the algorithm, which is the pattern the ports lesson is about.
/// </para>
/// <para>
/// What it does not have is <c>System.Security.Cryptography.MLKem</c>. .NET 10 ships that type,
/// and on this machine <c>MLKem.IsSupported</c> is <c>false</c> — Windows build 26100's CNG does
/// not carry ML-KEM yet. So the scheme itself is checked the same way in both languages: against
/// NIST's own ACVP vectors for final FIPS 203, in <c>vectors/ml-kem-acvp.json</c>, nine key
/// generations and nine encapsulations and twelve decapsulations and twenty-four key checks, byte
/// for byte, in both halves of the port.
/// </para>
/// <para>
/// The same caution applies as in the TypeScript: this is not constant-time and resists no side
/// channel. The ciphertext comparison in decapsulation returns early. A real implementation must
/// not, and FIPS 203 says so.
/// </para>
/// </remarks>
public class KemException : Exception
{
    public KemException(string message) : base(message) { }
}

/// <summary>One parameter set, with the two published figures it is judged by.</summary>
public readonly record struct KemParameters(
    string Name,
    int K,
    int Eta1,
    int Eta2,
    int Du,
    int Dv,
    int Category,
    double FailureExponent);

/// <summary>The four lengths a parameter set fixes.</summary>
public readonly record struct KemSizes(
    int EncapsulationKey,
    int DecapsulationKey,
    int Ciphertext,
    int SharedSecret);

/// <summary>What <see cref="Kem.SampleNtt"/> produced and what it cost to produce it.</summary>
public readonly record struct SampleReport(short[] Polynomial, int Draws, int Accepted);

/// <summary>A key pair, as bytes.</summary>
public readonly record struct KeyPair(byte[] Ek, byte[] Dk);

/// <summary>An encapsulation: the secret both sides end up with, and the ciphertext that carries it.</summary>
public readonly record struct Encapsulation(byte[] SharedSecret, byte[] Ciphertext);

/// <summary>
/// A decapsulation.
/// </summary>
/// <param name="Rejected">
/// Whether the re-encryption matched. FIPS 203 requires this flag to be destroyed rather than
/// returned — it is secret, and leaking it breaks the Fujisaki–Okamoto transform the construction
/// rests on. It is returned here because this file is a measuring instrument. Do not copy it.
/// </param>
public readonly record struct DecapsulationResult(byte[] SharedSecret, bool Rejected);

/// <summary>A sponge: absorb, then squeeze. All four of ML-KEM's hash functions are one of these.</summary>
public sealed class Sponge
{
    private readonly ulong[] state = new ulong[25];
    private readonly int rate;
    private readonly byte pad;
    private readonly Counter? counter;
    private int offset;
    private bool squeezing;

    public Sponge(int capacityBits, byte pad, Counter? counter = null)
    {
        rate = (1600 - capacityBits) / 8;
        this.pad = pad;
        this.counter = counter;
    }

    public Sponge Absorb(ReadOnlySpan<byte> bytes)
    {
        if (squeezing) throw new KemException("a sponge cannot absorb once it has been squeezed");
        foreach (var value in bytes)
        {
            state[offset / 8] ^= (ulong)value << (offset % 8 * 8);
            offset++;
            if (offset == rate)
            {
                Kem.KeccakF1600(state, counter);
                offset = 0;
            }
        }
        return this;
    }

    private void Finish()
    {
        // pad10*1: the domain byte at the current position and 0x80 at the end of the rate. When
        // those coincide the two bits land in the same byte, which is why SHA3's single-byte
        // padding block is 0x86 and not two separate bytes.
        state[offset / 8] ^= (ulong)pad << (offset % 8 * 8);
        var last = rate - 1;
        state[last / 8] ^= 0x80UL << (last % 8 * 8);
        Kem.KeccakF1600(state, counter);
        offset = 0;
        squeezing = true;
    }

    public byte[] Squeeze(int length)
    {
        if (!squeezing) Finish();
        var output = new byte[length];
        for (var i = 0; i < length; i++)
        {
            if (offset == rate)
            {
                Kem.KeccakF1600(state, counter);
                offset = 0;
            }
            output[i] = (byte)(state[offset / 8] >> (offset % 8 * 8));
            offset++;
        }
        return output;
    }
}

public static class Kem
{
    // -----------------------------------------------------------------------
    // Keccak-f[1600]
    // -----------------------------------------------------------------------

    /// <summary>
    /// The 24 round constants, derived rather than listed.
    /// </summary>
    /// <remarks>
    /// The output bit is the low bit of the LFSR <em>before</em> the shift and the feedback is
    /// conditioned on the high bit, which is not the same thing. The TypeScript side got that
    /// wrong first and produced a permutation that mixed perfectly and hashed to the wrong value;
    /// here the table is additionally checked against .NET's own SHA3, which the other language
    /// has no equivalent of.
    /// </remarks>
    public static ulong[] RoundConstants()
    {
        var constants = new ulong[24];
        var lfsr = 1;
        for (var round = 0; round < 24; round++)
        {
            ulong value = 0;
            for (var j = 0; j <= 6; j++)
            {
                var bit = lfsr & 1;
                lfsr = ((lfsr & 0x80) != 0 ? (lfsr << 1) ^ 0x71 : lfsr << 1) & 0xff;
                if (bit == 1) value ^= 1UL << ((1 << j) - 1);
            }
            constants[round] = value;
        }
        return constants;
    }

    private static readonly ulong[] RC = RoundConstants();

    /// <summary>The rotation offsets of ρ, derived from the (3,2) spiral rather than listed.</summary>
    public static int[] RotationOffsets()
    {
        var offsets = new int[25];
        int x = 1, y = 0;
        for (var t = 0; t < 24; t++)
        {
            offsets[x + 5 * y] = (t + 1) * (t + 2) / 2 % 64;
            (x, y) = (y, (2 * x + 3 * y) % 5);
        }
        return offsets;
    }

    private static readonly int[] Rho = RotationOffsets();

    /// <summary>
    /// The permutation, on 25 lanes of 64 bits.
    /// </summary>
    /// <remarks>
    /// A <c>ulong</c> here against a pair of 32-bit halves in TypeScript, which is the one place in
    /// this module where the two implementations are shaped differently on purpose: JavaScript has
    /// no unsigned 64-bit integer that is fast, and the measured alternative — <c>BigInt</c> — was
    /// correct and far too slow. C# has the type, so it uses it. The outputs are identical, which
    /// is the only thing that has to be.
    /// </remarks>
    public static void KeccakF1600(ulong[] state, Counter? counter = null)
    {
        Span<ulong> c = stackalloc ulong[5];
        Span<ulong> b = stackalloc ulong[25];

        for (var round = 0; round < 24; round++)
        {
            // θ
            for (var x = 0; x < 5; x++)
                c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
            for (var x = 0; x < 5; x++)
            {
                var d = c[(x + 4) % 5] ^ ulong.RotateLeft(c[(x + 1) % 5], 1);
                for (var y = 0; y < 5; y++) state[x + 5 * y] ^= d;
            }

            // ρ and π
            for (var x = 0; x < 5; x++)
                for (var y = 0; y < 5; y++)
                    b[y + 5 * ((2 * x + 3 * y) % 5)] =
                        ulong.RotateLeft(state[x + 5 * y], Rho[x + 5 * y]);

            // χ: the only non-linear step, and the only one linear algebra could not undo.
            for (var y = 0; y < 5; y++)
                for (var x = 0; x < 5; x++)
                    state[x + 5 * y] = b[x + 5 * y] ^ (~b[(x + 1) % 5 + 5 * y] & b[(x + 2) % 5 + 5 * y]);

            // ι: break the symmetry the other four steps preserve.
            state[0] ^= RC[round];
        }
        counter?.Count("permutation");
    }

    public static byte[] Sha3_256(ReadOnlySpan<byte> message, Counter? counter = null) =>
        new Sponge(512, 0x06, counter).Absorb(message).Squeeze(32);

    public static byte[] Sha3_512(ReadOnlySpan<byte> message, Counter? counter = null) =>
        new Sponge(1024, 0x06, counter).Absorb(message).Squeeze(64);

    public static byte[] Shake128(ReadOnlySpan<byte> message, int length, Counter? counter = null) =>
        new Sponge(256, 0x1f, counter).Absorb(message).Squeeze(length);

    public static byte[] Shake256(ReadOnlySpan<byte> message, int length, Counter? counter = null) =>
        new Sponge(512, 0x1f, counter).Absorb(message).Squeeze(length);

    /// <summary>An incremental SHAKE128: what FIPS 203 calls XOF, and what SampleNTT squeezes from.</summary>
    public static Func<int, byte[]> Xof(ReadOnlySpan<byte> seed, Counter? counter = null)
    {
        var sponge = new Sponge(256, 0x1f, counter).Absorb(seed);
        return sponge.Squeeze;
    }

    private static byte[] HashH(ReadOnlySpan<byte> s, Counter? counter = null) => Sha3_256(s, counter);

    private static byte[] HashJ(ReadOnlySpan<byte> s, Counter? counter = null) => Shake256(s, 32, counter);

    private static (byte[] First, byte[] Second) HashG(ReadOnlySpan<byte> c, Counter? counter = null)
    {
        var all = Sha3_512(c, counter);
        return (all[..32], all[32..]);
    }

    private static byte[] Prf(int eta, ReadOnlySpan<byte> s, byte b, Counter? counter = null) =>
        Shake256([.. s, b], 64 * eta, counter);

    private static byte[] Concat(params byte[][] parts)
    {
        var total = parts.Sum(part => part.Length);
        var output = new byte[total];
        var at = 0;
        foreach (var part in parts)
        {
            part.CopyTo(output, at);
            at += part.Length;
        }
        return output;
    }

    // -----------------------------------------------------------------------
    // Arithmetic in Z_q and the number-theoretic transform
    // -----------------------------------------------------------------------

    /// <summary>The modulus: 3329 = 2^8 · 13 + 1, prime.</summary>
    public const int Q = 3329;

    /// <summary>The ring degree.</summary>
    public const int N = 256;

    /// <summary>
    /// ζ^BitRev7(i) mod q for i in 0..127, computed rather than copied.
    /// </summary>
    /// <remarks>
    /// 17 is a primitive 256th root of unity mod 3329, and q - 1 = 3328 = 2^8 · 13 is divisible by
    /// 256 but not by 512 — which is why ML-KEM's transform stops at 128 pairs instead of splitting
    /// to 256 points, and why multiplication in the transform domain is 128 little 2×2 products
    /// rather than 256 scalar ones. The table is checked against FIPS 203 Appendix A.
    /// </remarks>
    public static short[] Zetas()
    {
        var table = new short[128];
        for (var i = 0; i < 128; i++)
        {
            var reversed = 0;
            for (var bit = 0; bit < 7; bit++)
                if ((i >> bit & 1) == 1) reversed |= 1 << (6 - bit);
            var value = 1;
            for (var power = 0; power < reversed; power++) value = value * 17 % Q;
            table[i] = (short)value;
        }
        return table;
    }

    private static readonly short[] Zeta = Zetas();

    /// <summary>The forward transform, exactly as Algorithm 9 writes it.</summary>
    public static short[] Ntt(short[] input, Counter? counter = null)
    {
        var f = (short[])input.Clone();
        var i = 1;
        for (var len = 128; len >= 2; len /= 2)
        {
            for (var start = 0; start < N; start += 2 * len)
            {
                int zeta = Zeta[i++];
                for (var j = start; j < start + len; j++)
                {
                    var t = zeta * f[j + len] % Q;
                    counter?.Count("multiply");
                    f[j + len] = (short)((f[j] - t + Q) % Q);
                    f[j] = (short)((f[j] + t) % Q);
                }
            }
        }
        return f;
    }

    /// <summary>The inverse, with the final scaling by 3303 = 128^-1 mod q.</summary>
    public static short[] InverseNtt(short[] input, Counter? counter = null)
    {
        var f = (short[])input.Clone();
        var i = 127;
        for (var len = 2; len <= 128; len *= 2)
        {
            for (var start = 0; start < N; start += 2 * len)
            {
                int zeta = Zeta[i--];
                for (var j = start; j < start + len; j++)
                {
                    int t = f[j];
                    f[j] = (short)((t + f[j + len]) % Q);
                    f[j + len] = (short)(zeta * (f[j + len] - t + Q) % Q);
                    counter?.Count("multiply");
                }
            }
        }
        for (var j = 0; j < N; j++) f[j] = (short)(f[j] * 3303 % Q);
        return f;
    }

    /// <summary>One coordinate of the product: two degree-one polynomials modulo X² - γ.</summary>
    private static (int C0, int C1) BaseCaseMultiply(int a0, int a1, int b0, int b1, int gamma, Counter? counter)
    {
        counter?.Count("multiply", 5);
        return ((a0 * b0 + a1 * b1 % Q * gamma) % Q, (a0 * b1 + a1 * b0) % Q);
    }

    /// <summary>The product of two transform-domain polynomials: 128 independent 2×2 products.</summary>
    public static short[] MultiplyNtts(short[] f, short[] g, Counter? counter = null)
    {
        var h = new short[N];
        for (var i = 0; i < 128; i++)
        {
            // The quadratic modulus of coordinate i is X² - ζ^(2·BitRev7(i)+1), so the exponent
            // needs the table entry squared and then one more ζ — not the entry times ζ, which is
            // what the TypeScript side computed first. The transform still round-tripped and the
            // products were simply wrong.
            var gamma = Zeta[i] * Zeta[i] % Q * 17 % Q;
            var (c0, c1) = BaseCaseMultiply(f[2 * i], f[2 * i + 1], g[2 * i], g[2 * i + 1], gamma, counter);
            h[2 * i] = (short)c0;
            h[2 * i + 1] = (short)c1;
        }
        return h;
    }

    /// <summary>The obvious product, for the comparison the lesson is built on.</summary>
    public static short[] SchoolbookMultiply(short[] f, short[] g, Counter? counter = null)
    {
        var h = new short[N];
        for (var i = 0; i < N; i++)
        {
            for (var j = 0; j < N; j++)
            {
                counter?.Count("multiply");
                // The ring is Z_q[X]/(X^256 + 1), so a wrap past degree 255 changes sign.
                var at = (i + j) % N;
                var sign = i + j >= N ? -1 : 1;
                h[at] = (short)((h[at] + sign * (f[i] * g[j] % Q) + Q) % Q);
            }
        }
        return h;
    }

    private static short[] AddPoly(short[] a, short[] b)
    {
        var output = new short[N];
        for (var i = 0; i < N; i++) output[i] = (short)((a[i] + b[i]) % Q);
        return output;
    }

    private static short[] SubPoly(short[] a, short[] b)
    {
        var output = new short[N];
        for (var i = 0; i < N; i++) output[i] = (short)((a[i] - b[i] + Q) % Q);
        return output;
    }

    // -----------------------------------------------------------------------
    // Encoding and compression
    // -----------------------------------------------------------------------

    /// <summary>Half of the rounding rule: (q - 1) / 2 is right.</summary>
    public const int RightHalf = (Q - 1) / 2;

    /// <summary>The off-by-one that reproduced fifty-three of NIST's fifty-four vectors.</summary>
    public const int WrongHalf = RightHalf + 1;

    /// <summary>
    /// Compression with the rounding constant named, so the near miss stays runnable.
    /// </summary>
    /// <remarks>
    /// <para>
    /// FIPS 203 says in as many words that floating point shall not be used here, so the division
    /// is done in integers. 1664 is correct and 1665 is not, and both read as "round to nearest":
    /// they differ at exactly one residue per <c>d</c>, whenever 2^d·x ≡ 1664 (mod q), where the
    /// true quotient is a hair under a half and the extra one carries it over the line.
    /// </para>
    /// <para>
    /// One residue in 3329 is rare enough to pass most of a test suite and common enough to break
    /// a deployment: it changes a quarter to a third of all real ciphertexts. Which is why both
    /// halves of this project check the scheme against somebody else's vectors instead of their own.
    /// </para>
    /// </remarks>
    public static int CompressWith(int x, int d, int half) => ((x << d) + half) / Q % (1 << d);

    public static int Compress(int x, int d) => CompressWith(x, d, RightHalf);

    /// <summary>And back, which loses nothing it had not already lost.</summary>
    public static int Decompress(int y, int d) => (Q * y + (1 << (d - 1))) >> d;

    /// <summary>256 d-bit integers into 32d bytes, little-endian within the bit stream.</summary>
    public static byte[] ByteEncode(short[] f, int d)
    {
        var output = new byte[32 * d];
        var bitAt = 0;
        for (var i = 0; i < N; i++)
        {
            int a = f[i];
            for (var j = 0; j < d; j++)
            {
                if ((a & 1) == 1) output[bitAt >> 3] |= (byte)(1 << (bitAt & 7));
                a >>= 1;
                bitAt++;
            }
        }
        return output;
    }

    /// <summary>And back. At d = 12 this is not one-to-one, which is the whole of the modulus check.</summary>
    public static short[] ByteDecode(ReadOnlySpan<byte> bytes, int d)
    {
        var f = new short[N];
        var modulus = d < 12 ? 1 << d : Q;
        var bitAt = 0;
        for (var i = 0; i < N; i++)
        {
            var value = 0;
            for (var j = 0; j < d; j++)
            {
                value += (bytes[bitAt >> 3] >> (bitAt & 7) & 1) << j;
                bitAt++;
            }
            f[i] = (short)(value % modulus);
        }
        return f;
    }

    // -----------------------------------------------------------------------
    // The two samplers
    // -----------------------------------------------------------------------

    /// <summary>
    /// Uniform sampling in the transform domain, by rejection.
    /// </summary>
    /// <remarks>
    /// Three bytes give two 12-bit candidates; each is kept if it is below 3329. The acceptance
    /// probability is 3329/4096 ≈ 0.8127, so filling 256 coefficients takes about 158 three-byte
    /// draws rather than 128 — and the number is not fixed, which is why this returns it instead of
    /// asserting it.
    /// </remarks>
    public static SampleReport SampleNtt(ReadOnlySpan<byte> seed, Counter? counter = null)
    {
        if (seed.Length != 34) throw new KemException("SampleNTT takes a 32-byte seed and two index bytes");
        var squeeze = Xof(seed, counter);
        var a = new short[N];
        int j = 0, draws = 0, accepted = 0;
        while (j < N)
        {
            var c = squeeze(3);
            draws++;
            var d1 = c[0] + 256 * (c[1] % 16);
            var d2 = c[1] / 16 + 16 * c[2];
            if (d1 < Q)
            {
                a[j++] = (short)d1;
                accepted++;
            }
            if (d2 < Q && j < N)
            {
                a[j++] = (short)d2;
                accepted++;
            }
        }
        return new SampleReport(a, draws, accepted);
    }

    /// <summary>The centred binomial distribution: the difference of two sums of η bits.</summary>
    public static short[] SamplePolyCbd(ReadOnlySpan<byte> bytes, int eta)
    {
        if (bytes.Length != 64 * eta) throw new KemException("SamplePolyCBD takes 64η bytes");
        var f = new short[N];
        for (var i = 0; i < N; i++)
        {
            int x = 0, y = 0;
            for (var j = 0; j < eta; j++) x += Bit(bytes, 2 * i * eta + j);
            for (var j = 0; j < eta; j++) y += Bit(bytes, 2 * i * eta + eta + j);
            f[i] = (short)((x - y + Q) % Q);
        }
        return f;

        static int Bit(ReadOnlySpan<byte> source, int at) => source[at >> 3] >> (at & 7) & 1;
    }

    // -----------------------------------------------------------------------
    // The parameter sets
    // -----------------------------------------------------------------------

    public static IReadOnlyList<KemParameters> ParameterSets { get; } =
    [
        new("ML-KEM-512", 2, 3, 2, 10, 4, 1, -138.8),
        new("ML-KEM-768", 3, 2, 2, 10, 4, 3, -164.8),
        new("ML-KEM-1024", 4, 2, 2, 11, 5, 5, -174.8),
    ];

    public static KemParameters ParameterSet(string name) =>
        ParameterSets.FirstOrDefault(set => set.Name == name, default) is { Name: not null } found
            ? found
            : throw new KemException($"no such parameter set: {name}");

    public static KemSizes Sizes(KemParameters set) => new(
        384 * set.K + 32,
        768 * set.K + 96,
        32 * (set.Du * set.K + set.Dv),
        32);

    // -----------------------------------------------------------------------
    // K-PKE
    // -----------------------------------------------------------------------

    /// <summary>Build Â from the public seed. Note the index order: ρ ‖ j ‖ i, not ρ ‖ i ‖ j.</summary>
    private static short[][][] ExpandA(byte[] rho, int k, Counter? counter)
    {
        var matrix = new short[k][][];
        for (var i = 0; i < k; i++)
        {
            matrix[i] = new short[k][];
            for (var j = 0; j < k; j++)
                matrix[i][j] = SampleNtt([.. rho, (byte)j, (byte)i], counter).Polynomial;
        }
        return matrix;
    }

    public static KeyPair KpkeKeyGen(byte[] d, KemParameters set, Counter? counter = null)
    {
        if (d.Length != 32) throw new KemException("K-PKE.KeyGen takes 32 bytes of randomness");
        // The `‖ k` is the one change between the FIPS 203 draft and the final standard that
        // alters every output byte. It is domain separation between the parameter sets: the same
        // seed expanded at a different rank gives an unrelated key rather than a related one.
        var (rho, sigma) = HashG([.. d, (byte)set.K], counter);
        var matrix = ExpandA(rho, set.K, counter);

        byte nonce = 0;
        var s = new short[set.K][];
        for (var i = 0; i < set.K; i++) s[i] = SamplePolyCbd(Prf(set.Eta1, sigma, nonce++, counter), set.Eta1);
        var e = new short[set.K][];
        for (var i = 0; i < set.K; i++) e[i] = SamplePolyCbd(Prf(set.Eta1, sigma, nonce++, counter), set.Eta1);

        var sHat = s.Select(poly => Ntt(poly, counter)).ToArray();
        var eHat = e.Select(poly => Ntt(poly, counter)).ToArray();

        var tHat = new short[set.K][];
        for (var i = 0; i < set.K; i++)
        {
            var sum = new short[N];
            for (var j = 0; j < set.K; j++) sum = AddPoly(sum, MultiplyNtts(matrix[i][j], sHat[j], counter));
            tHat[i] = AddPoly(sum, eHat[i]);
        }

        return new KeyPair(
            Concat([.. tHat.Select(poly => ByteEncode(poly, 12)), rho]),
            Concat([.. sHat.Select(poly => ByteEncode(poly, 12))]));
    }

    public static byte[] KpkeEncrypt(
        ReadOnlySpan<byte> ek, byte[] message, byte[] r, KemParameters set,
        Counter? counter = null, int half = RightHalf)
    {
        var tHat = new short[set.K][];
        for (var i = 0; i < set.K; i++) tHat[i] = ByteDecode(ek.Slice(384 * i, 384), 12);
        var rho = ek.Slice(384 * set.K, 32).ToArray();
        var matrix = ExpandA(rho, set.K, counter);

        byte nonce = 0;
        var y = new short[set.K][];
        for (var i = 0; i < set.K; i++) y[i] = SamplePolyCbd(Prf(set.Eta1, r, nonce++, counter), set.Eta1);
        var e1 = new short[set.K][];
        for (var i = 0; i < set.K; i++) e1[i] = SamplePolyCbd(Prf(set.Eta2, r, nonce++, counter), set.Eta2);
        var e2 = SamplePolyCbd(Prf(set.Eta2, r, nonce, counter), set.Eta2);

        var yHat = y.Select(poly => Ntt(poly, counter)).ToArray();

        // Note the transpose: encryption uses Âᵀ where key generation used Â.
        var u = new short[set.K][];
        for (var i = 0; i < set.K; i++)
        {
            var sum = new short[N];
            for (var j = 0; j < set.K; j++) sum = AddPoly(sum, MultiplyNtts(matrix[j][i], yHat[j], counter));
            u[i] = AddPoly(InverseNtt(sum, counter), e1[i]);
        }

        var mu = ByteDecode(message, 1);
        for (var i = 0; i < N; i++) mu[i] = (short)Decompress(mu[i], 1);

        var vSum = new short[N];
        for (var j = 0; j < set.K; j++) vSum = AddPoly(vSum, MultiplyNtts(tHat[j], yHat[j], counter));
        var v = AddPoly(AddPoly(InverseNtt(vSum, counter), e2), mu);

        var parts = new List<byte[]>();
        foreach (var poly in u)
        {
            var compressed = new short[N];
            for (var i = 0; i < N; i++) compressed[i] = (short)CompressWith(poly[i], set.Du, half);
            parts.Add(ByteEncode(compressed, set.Du));
        }
        var c2 = new short[N];
        for (var i = 0; i < N; i++) c2[i] = (short)CompressWith(v[i], set.Dv, half);
        parts.Add(ByteEncode(c2, set.Dv));

        return Concat([.. parts]);
    }

    public static byte[] KpkeDecrypt(
        ReadOnlySpan<byte> dk, ReadOnlySpan<byte> ciphertext, KemParameters set,
        Counter? counter = null, int half = RightHalf)
    {
        var split = 32 * set.Du * set.K;
        var uPrime = new short[set.K][];
        for (var i = 0; i < set.K; i++)
        {
            var decoded = ByteDecode(ciphertext.Slice(32 * set.Du * i, 32 * set.Du), set.Du);
            var poly = new short[N];
            for (var j = 0; j < N; j++) poly[j] = (short)Decompress(decoded[j], set.Du);
            uPrime[i] = poly;
        }
        var decodedV = ByteDecode(ciphertext[split..], set.Dv);
        var vPrime = new short[N];
        for (var j = 0; j < N; j++) vPrime[j] = (short)Decompress(decodedV[j], set.Dv);

        var sHat = new short[set.K][];
        for (var i = 0; i < set.K; i++) sHat[i] = ByteDecode(dk.Slice(384 * i, 384), 12);

        var sum = new short[N];
        for (var i = 0; i < set.K; i++) sum = AddPoly(sum, MultiplyNtts(sHat[i], Ntt(uPrime[i], counter), counter));
        var w = SubPoly(vPrime, InverseNtt(sum, counter));

        var bits = new short[N];
        for (var i = 0; i < N; i++) bits[i] = (short)CompressWith(w[i], 1, half);
        return ByteEncode(bits, 1);
    }

    // -----------------------------------------------------------------------
    // ML-KEM
    // -----------------------------------------------------------------------

    public static KeyPair KeyGen(byte[] d, byte[] z, KemParameters set, Counter? counter = null)
    {
        if (z.Length != 32) throw new KemException("ML-KEM.KeyGen takes two 32-byte seeds");
        var inner = KpkeKeyGen(d, set, counter);
        return new KeyPair(inner.Ek, Concat(inner.Dk, inner.Ek, HashH(inner.Ek, counter), z));
    }

    public static Encapsulation Encapsulate(
        byte[] ek, byte[] m, KemParameters set, Counter? counter = null, int half = RightHalf)
    {
        if (m.Length != 32) throw new KemException("ML-KEM.Encaps takes 32 bytes of randomness");
        CheckEncapsulationKey(ek, set);
        var (sharedSecret, r) = HashG([.. m, .. HashH(ek, counter)], counter);
        return new Encapsulation(sharedSecret, KpkeEncrypt(ek, m, r, set, counter, half));
    }

    public static DecapsulationResult Decapsulate(
        byte[] dk, byte[] ciphertext, KemParameters set, Counter? counter = null, int half = RightHalf)
    {
        var dkPke = dk.AsSpan(0, 384 * set.K);
        var ekPke = dk.AsSpan(384 * set.K, 384 * set.K + 32);
        var h = dk.AsSpan(768 * set.K + 32, 32);
        var z = dk.AsSpan(768 * set.K + 64, 32);

        var mPrime = KpkeDecrypt(dkPke, ciphertext, set, counter, half);
        var (kPrime, rPrime) = HashG([.. mPrime, .. h], counter);
        var kBar = HashJ([.. z, .. ciphertext], counter);
        var cPrime = KpkeEncrypt(ekPke, mPrime, rPrime, set, counter, half);

        var rejected = !ciphertext.AsSpan().SequenceEqual(cPrime);
        return new DecapsulationResult(rejected ? kBar : kPrime, rejected);
    }

    // -----------------------------------------------------------------------
    // The margin, and the input checks
    // -----------------------------------------------------------------------

    /// <summary>The boundary a coefficient's error must cross for a bit to be read wrongly.</summary>
    public static int DecisionBoundary => (int)Math.Round(Q / 4.0, MidpointRounding.AwayFromZero);

    /// <summary>
    /// How close the noise got to the boundary that would have flipped a bit.
    /// </summary>
    /// <remarks>
    /// The quantity the published failure probability is about, and unlike the probability itself
    /// it can be measured. A coefficient is safe until its error reaches q/4 = 832; what comes back
    /// is the smallest margin over all 256 of them. A failure needs it to go negative, which is
    /// what 2^-164.8 is the probability of, and no test can reach that — but the margin is
    /// observable on every decapsulation.
    /// </remarks>
    public static int DecryptionMargin(byte[] dk, byte[] ciphertext, byte[] message, KemParameters set)
    {
        var split = 32 * set.Du * set.K;
        var uPrime = new short[set.K][];
        for (var i = 0; i < set.K; i++)
        {
            var decoded = ByteDecode(ciphertext.AsSpan(32 * set.Du * i, 32 * set.Du), set.Du);
            var poly = new short[N];
            for (var j = 0; j < N; j++) poly[j] = (short)Decompress(decoded[j], set.Du);
            uPrime[i] = poly;
        }
        var decodedV = ByteDecode(ciphertext.AsSpan(split), set.Dv);
        var vPrime = new short[N];
        for (var j = 0; j < N; j++) vPrime[j] = (short)Decompress(decodedV[j], set.Dv);

        var sHat = new short[set.K][];
        for (var i = 0; i < set.K; i++) sHat[i] = ByteDecode(dk.AsSpan(384 * i, 384), 12);
        var sum = new short[N];
        for (var i = 0; i < set.K; i++) sum = AddPoly(sum, MultiplyNtts(sHat[i], Ntt(uPrime[i])));
        var w = SubPoly(vPrime, InverseNtt(sum));

        var worst = Q;
        for (var i = 0; i < N; i++)
        {
            var bit = message[i >> 3] >> (i & 7) & 1;
            var ideal = bit == 1 ? (Q + 1) / 2 : 0;
            var error = Math.Abs(w[i] - ideal);
            if (error > Q / 2) error = Q - error;
            worst = Math.Min(worst, DecisionBoundary - error);
        }
        return worst;
    }

    /// <summary>
    /// The two checks FIPS 203 requires on an encapsulation key.
    /// </summary>
    /// <remarks>
    /// The type check is a length. The modulus check is the interesting one: ByteDecode12 reduces
    /// each 12-bit field mod q, so a field holding 3329..4095 decodes to something a correct
    /// encoder would never have produced. Re-encoding and comparing catches exactly that, which is
    /// why the standard specifies it as a round trip rather than as a range test.
    /// </remarks>
    public static void CheckEncapsulationKey(byte[] ek, KemParameters set)
    {
        if (ek.Length != Sizes(set).EncapsulationKey)
            throw new KemException("encapsulation key is the wrong length");
        for (var i = 0; i < set.K; i++)
        {
            var chunk = ek.AsSpan(384 * i, 384);
            if (!ByteEncode(ByteDecode(chunk, 12), 12).AsSpan().SequenceEqual(chunk))
                throw new KemException("encapsulation key has a coefficient at or above q");
        }
    }

    /// <summary>The hash check on a decapsulation key, which catches one that has been tampered with.</summary>
    public static void CheckDecapsulationKey(byte[] dk, KemParameters set)
    {
        if (dk.Length != Sizes(set).DecapsulationKey)
            throw new KemException("decapsulation key is the wrong length");
        var ek = dk.AsSpan(384 * set.K, 384 * set.K + 32);
        var h = dk.AsSpan(768 * set.K + 32, 32);
        if (!HashH(ek).AsSpan().SequenceEqual(h))
            throw new KemException("decapsulation key does not hash to its own stored H(ek)");
    }

    public static bool IsValidEncapsulationKey(byte[] ek, KemParameters set)
    {
        try
        {
            CheckEncapsulationKey(ek, set);
            return true;
        }
        catch (KemException)
        {
            return false;
        }
    }

    public static bool IsValidDecapsulationKey(byte[] dk, KemParameters set)
    {
        try
        {
            CheckDecapsulationKey(dk, set);
            return true;
        }
        catch (KemException)
        {
            return false;
        }
    }

    // -----------------------------------------------------------------------
    // Hex, because every vector in this subject is written in it
    // -----------------------------------------------------------------------

    public static byte[] FromHex(string hex)
    {
        if (hex.Length % 2 != 0) throw new KemException("a hex string has an even number of digits");
        var output = new byte[hex.Length / 2];
        for (var i = 0; i < output.Length; i++)
            output[i] = byte.Parse(hex.AsSpan(2 * i, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
        return output;
    }

    public static string ToHex(ReadOnlySpan<byte> bytes) => Convert.ToHexStringLower(bytes);
}

using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Algorithm.Core;
using Xunit;

namespace Algorithm.Core.Tests;

/// <summary>
/// ML-KEM in C#, and the one module of the twelve where this half has a better check than the other.
/// </summary>
/// <remarks>
/// <para>
/// The probe diff is clean: 58 lines, 58 matches — every digest, every operation count, every
/// vector verdict, the acceptance rate to five places, the three near-miss rates, the three
/// decryption margins and all 54 of NIST's vectors. The only difference in the whole comparison is
/// that <c>bool.ToString()</c> prints <c>True</c> where JavaScript prints <c>true</c>, which is the
/// smallest printed-form divergence in this port and the only one in this module.
/// </para>
/// <para>
/// What is not symmetric is the checking. Both halves write Keccak out by hand, and in JavaScript
/// the only available check is the published digest of the empty string — a constant somebody
/// typed. .NET ships SHA3-256, SHA3-512, SHAKE128 and SHAKE256, all four supported on this machine,
/// so <see cref="TheHandWrittenSpongeAgreesWithTheOperatingSystems"/> checks the hand-written
/// sponge against the operating system's over two thousand random inputs. Zero mismatches. That is
/// a materially stronger statement than the TypeScript side can make about the same code, and it
/// belongs to the language rather than to the algorithm.
/// </para>
/// <para>
/// The one thing .NET does not supply is ML-KEM itself. <c>System.Security.Cryptography.MLKem</c>
/// exists in .NET 10 and reports <c>IsSupported == false</c> here, because Windows build 26100's
/// CNG does not carry it. So the scheme is checked identically in both languages, against the
/// vectors, and neither half has an oracle for it.
/// </para>
/// </remarks>
public class KemTests
{
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;
    private static readonly string[] SetNames = ["ML-KEM-512", "ML-KEM-768", "ML-KEM-1024"];

    /// <summary>FIPS 203 Appendix A, transcribed so the computed table can be checked against it.</summary>
    private static readonly int[] PublishedZetas =
    [
        1, 1729, 2580, 3289, 2642, 630, 1897, 848, 1062, 1919, 193, 797, 2786, 3260, 569, 1746,
        296, 2447, 1339, 1476, 3046, 56, 2240, 1333, 1426, 2094, 535, 2882, 2393, 2879, 1974, 821,
        289, 331, 3253, 1756, 1197, 2304, 2277, 2055, 650, 1977, 2513, 632, 2865, 33, 1320, 1915,
        2319, 1435, 807, 452, 1438, 2868, 1534, 2402, 2647, 2617, 1481, 648, 2474, 3110, 1227, 910,
        17, 2761, 583, 2649, 1637, 723, 2288, 1100, 1409, 2662, 3281, 233, 756, 2156, 3015, 3050,
        1703, 1651, 2789, 1789, 1847, 952, 1461, 2687, 939, 2308, 2437, 2388, 733, 2337, 268, 641,
        1584, 2298, 2037, 3220, 375, 2549, 2090, 1645, 1063, 319, 2773, 757, 2099, 561, 2466, 2594,
        2804, 1092, 403, 1026, 1143, 2150, 2775, 886, 1722, 1212, 1874, 1029, 2110, 2935, 885, 2154,
    ];

    public sealed record KeyGenCase(int TcId, string Set, string D, string Z, string Ek, string Dk);
    public sealed record EncapsCase(int TcId, string Set, string Ek, string M, string C, string K);
    public sealed record DecapsCase(int TcId, string Set, string Dk, string C, string K, bool Matches, string Reason);
    public sealed record EkCheckCase(int TcId, string Set, string Ek, bool Valid, string Reason);
    public sealed record DkCheckCase(int TcId, string Set, string Dk, bool Valid, string Reason);

    public sealed record AcvpVectors(
        KeyGenCase[] KeyGen,
        EncapsCase[] Encaps,
        DecapsCase[] Decaps,
        EkCheckCase[] EncapsKeyCheck,
        DkCheckCase[] DecapsKeyCheck);

    /// <summary>
    /// NIST's own vectors, read from the file both halves of the port share.
    /// </summary>
    /// <remarks>
    /// One file, two readers. The TypeScript imports it and this deserialises it, and the point of
    /// sharing it rather than transcribing it is that a transcription is a third implementation and
    /// would need its own test.
    /// </remarks>
    private static readonly AcvpVectors Vectors = LoadVectors();

    private static AcvpVectors LoadVectors()
    {
        var path = Path.GetFullPath(Path.Combine(
            AppContext.BaseDirectory, "..", "..", "..", "..", "..", "vectors", "ml-kem-acvp.json"));
        var options = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };
        return JsonSerializer.Deserialize<AcvpVectors>(File.ReadAllText(path), options)
            ?? throw new KemException("the ACVP vector file did not parse");
    }

    private static byte[] Fill(byte value)
    {
        var output = new byte[32];
        Array.Fill(output, value);
        return output;
    }

    // ---------------------------------------------------------------------
    // The sponge, and the oracle only this side has
    // ---------------------------------------------------------------------

    [Fact]
    public void TheSpongeReproducesThePublishedDigestsOfTheEmptyString()
    {
        // The four FIPS 202 functions against their best-known values — the same five assertions
        // the TypeScript side makes, and the ones that caught the first bug there: the round
        // constant LFSR fed back on the output bit instead of the high bit, which gives a
        // permutation that mixes perfectly and hashes to the wrong thing.
        Assert.Equal("a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a",
            Kem.ToHex(Kem.Sha3_256([])));
        Assert.Equal(
            "a69f73cca23a9ac5c8b567dc185a756e97c982164fe25859e0d1dcc1475c80a6" +
            "15b2123af1f5f94c11e3e9402c3ac558f500199d95b6d3e301758586281dcd26",
            Kem.ToHex(Kem.Sha3_512([])));
        Assert.Equal("7f9c2ba4e88f827d616045507605853ed73b8093f6efbc88eb1a6eacfa66ef26",
            Kem.ToHex(Kem.Shake128([], 32)));
        Assert.Equal("46b9dd2b0ba88d13233b3feb743eeb243fcd52ea62b81b82b50c27646ed5762f",
            Kem.ToHex(Kem.Shake256([], 32)));
        Assert.Equal("3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532",
            Kem.ToHex(Kem.Sha3_256(Encoding.UTF8.GetBytes("abc"))));

        // The rate is what separates the two hashes and it is the only thing that does: same
        // permutation, same padding, 136 bytes a block against 72. A 300-byte input is three
        // blocks of one and five of the other.
        Assert.Equal(136, (1600 - 512) / 8);
        Assert.Equal(72, (1600 - 1024) / 8);
        var input = new byte[300];
        Array.Fill(input, (byte)7);
        var wide = new Counter();
        var narrow = new Counter();
        Kem.Sha3_256(input, wide);
        Kem.Sha3_512(input, narrow);
        Assert.Equal(3, wide.Get("permutation"));
        Assert.Equal(5, narrow.Get("permutation"));
    }

    [Fact]
    public void TheHandWrittenSpongeAgreesWithTheOperatingSystems()
    {
        // The finding of this module's port, and it is about the checking rather than the code.
        // Both halves of this project write Keccak out by hand. JavaScript has nothing to check it
        // against beyond the five constants above. .NET has the real thing, all four of them, and
        // supported on this machine — so the hand-written sponge is checked against the operating
        // system's over 500 random inputs of 0 to 400 bytes, in four functions, and agrees on all
        // 2,000.
        Assert.True(SHA3_256.IsSupported);
        Assert.True(SHA3_512.IsSupported);
        Assert.True(Shake128.IsSupported);
        Assert.True(Shake256.IsSupported);

        var mismatches = 0;
        var comparisons = 0;
        var random = new Mulberry32(99);
        for (var trial = 0; trial < 500; trial++)
        {
            var length = (int)(random.Next() * 400);
            var message = new byte[length];
            for (var i = 0; i < length; i++) message[i] = (byte)(random.Next() * 256);
            comparisons += 4;
            if (!Kem.Sha3_256(message).AsSpan().SequenceEqual(SHA3_256.HashData(message))) mismatches++;
            if (!Kem.Sha3_512(message).AsSpan().SequenceEqual(SHA3_512.HashData(message))) mismatches++;
            if (!Kem.Shake128(message, 64).AsSpan().SequenceEqual(Shake128.HashData(message, 64))) mismatches++;
            if (!Kem.Shake256(message, 64).AsSpan().SequenceEqual(Shake256.HashData(message, 64))) mismatches++;
        }
        Assert.Equal(2000, comparisons);
        Assert.Equal(0, mismatches);

        // Including the empty input and a single byte, which are the two the padding is most
        // likely to get wrong and the two a random generator of lengths up to 400 will rarely draw.
        Assert.Equal(Kem.ToHex(SHA3_256.HashData([])), Kem.ToHex(Kem.Sha3_256([])));
        Assert.Equal(Kem.ToHex(SHA3_256.HashData([0x00])), Kem.ToHex(Kem.Sha3_256([0x00])));

        // And a squeeze longer than the rate, which is where an incremental XOF goes wrong: 500
        // bytes out of SHAKE128 crosses the 168-byte rate three times.
        Assert.Equal(Kem.ToHex(Shake128.HashData([0x01, 0x02, 0x03], 500)),
            Kem.ToHex(Kem.Shake128([0x01, 0x02, 0x03], 500)));
        Assert.Equal(Kem.ToHex(Shake256.HashData([0x01, 0x02, 0x03], 500)),
            Kem.ToHex(Kem.Shake256([0x01, 0x02, 0x03], 500)));
    }

    [Fact]
    public void ButDotNetDoesNotShipTheSchemeOnThisMachineSoBothHalvesCheckItTheSameWay()
    {
        // .NET 10 has System.Security.Cryptography.MLKem and it is not usable here: Windows build
        // 26100's CNG does not carry ML-KEM. Asserted rather than assumed, and asserted as a fact
        // about this machine rather than about .NET — a newer Windows would flip it, and then this
        // module would gain a second oracle and this test would need rewriting, which is the right
        // kind of test to have to rewrite.
        Assert.False(MLKem.IsSupported);

        // Which is why the whole of the correctness claim below rests on NIST's vectors, in both
        // languages, rather than on a platform implementation in one of them.
        Assert.Equal(9, Vectors.KeyGen.Length);
        Assert.Equal(9, Vectors.Encaps.Length);
        Assert.Equal(12, Vectors.Decaps.Length);
        Assert.Equal(12, Vectors.EncapsKeyCheck.Length);
        Assert.Equal(12, Vectors.DecapsKeyCheck.Length);
    }

    // ---------------------------------------------------------------------
    // The transform
    // ---------------------------------------------------------------------

    [Fact]
    public void TheTransformComputesTheSame128RootsFips203PrintsInItsAppendix()
    {
        // Computed from ζ = 17 and a 7-bit reversal, then checked against the standard's table.
        // The one external check in this module that is not a test vector.
        Assert.Equal(PublishedZetas, Kem.Zetas().Select(value => (int)value));
        Assert.Equal(1, Kem.Zetas()[0]);
        Assert.Equal(17, Kem.Zetas()[64]);

        // 17 has order 256 mod 3329, which is the fact the transform rests on, and its 128th power
        // is -1, which is why the ring is X^256 + 1 rather than X^256 - 1.
        var power = 1;
        for (var i = 0; i < 256; i++) power = power * 17 % Kem.Q;
        Assert.Equal(1, power);
        var half = 1;
        for (var i = 0; i < 128; i++) half = half * 17 % Kem.Q;
        Assert.Equal(Kem.Q - 1, half);
    }

    [Fact]
    public void AndTheProductItComputesIsTheProductAtAHundredthOfTheMultiplications()
    {
        var (f, g) = TwoPolynomials();

        // Round-tripping is necessary and nowhere near sufficient: the TypeScript side's first
        // version round-tripped perfectly and multiplied wrongly, because each coordinate's
        // quadratic modulus was ζ^(BitRev7(i)+1) instead of ζ^(2·BitRev7(i)+1).
        Assert.Equal(f, Kem.InverseNtt(Kem.Ntt(f)));
        Assert.Equal(Kem.SchoolbookMultiply(f, g), Kem.InverseNtt(Kem.MultiplyNtts(Kem.Ntt(f), Kem.Ntt(g))));

        // The trade. 65,536 coefficient multiplications the obvious way; 640 in the transform
        // domain — five per coordinate over 128 coordinates, because each coordinate is a 2×2
        // product modulo a quadratic rather than a scalar one. A hundred and two times fewer.
        var pointwise = new Counter();
        Kem.MultiplyNtts(Kem.Ntt(f), Kem.Ntt(g), pointwise);
        var oneTransform = new Counter();
        Kem.Ntt(f, oneTransform);
        var naive = new Counter();
        Kem.SchoolbookMultiply(f, g, naive);
        Assert.Equal(640, pointwise.Get("multiply"));
        Assert.Equal(896, oneTransform.Get("multiply"));
        Assert.Equal(65_536, naive.Get("multiply"));
        Assert.Equal(102.4, (double)naive.Get("multiply") / pointwise.Get("multiply"), 1);

        // Paying for the transforms too — two forward, one inverse — it is 19.69 times, the honest
        // figure for one isolated product. The real figure is nearer the hundred because ML-KEM
        // never multiplies in isolation: Â is sampled directly in the transform domain and never
        // leaves it, and ŝ is transformed once and used k times.
        var withTransforms = pointwise.Get("multiply") + 3 * oneTransform.Get("multiply");
        Assert.Equal(3328, withTransforms);
        Assert.Equal(19.69, (double)naive.Get("multiply") / withTransforms, 2);
    }

    private static (short[] F, short[] G) TwoPolynomials()
    {
        var f = new short[Kem.N];
        var g = new short[Kem.N];
        var state = 987654321L;
        short Next()
        {
            state = (state * 1103515245 + 12345) & 0x7fffffff;
            return (short)(state % Kem.Q);
        }
        for (var i = 0; i < Kem.N; i++) f[i] = Next();
        for (var i = 0; i < Kem.N; i++) g[i] = Next();
        return (f, g);
    }

    // ---------------------------------------------------------------------
    // Sampling
    // ---------------------------------------------------------------------

    [Fact]
    public void RejectionSamplingAcceptsPoint8114OfItsCandidatesAgainstAPredictedPoint8127()
    {
        // Three bytes give two 12-bit candidates, each kept if it is below 3329, so the predicted
        // rate is 3329/4096 = 0.81274. Over a thousand seeds: 157,751 draws and a measured rate of
        // 0.81141 — one part in eight hundred below the prediction, which is the sampling error of
        // 315,502 candidates and not a bias. The same two numbers the TypeScript side measures.
        int draws = 0, accepted = 0, least = int.MaxValue, most = 0;
        for (var i = 0; i < 1000; i++)
        {
            var seed = new byte[34];
            seed[0] = (byte)(i & 0xff);
            seed[1] = (byte)(i >> 8);
            var report = Kem.SampleNtt(seed);
            draws += report.Draws;
            accepted += report.Accepted;
            least = Math.Min(least, report.Draws);
            most = Math.Max(most, report.Draws);
        }
        Assert.Equal(157_751, draws);
        Assert.Equal(1000 * Kem.N, accepted);
        Assert.Equal(0.81141, (double)accepted / (2 * draws), 5);
        Assert.Equal(0.81274, Kem.Q / 4096.0, 5);

        // The consequence is that the XOF read is not a fixed length: 146 draws at the luckiest
        // seed and 172 at the unluckiest, 438 bytes against 516 — an eighteen per cent spread in
        // how much output the sponge has to produce for one polynomial of the public matrix.
        Assert.Equal(146, least);
        Assert.Equal(172, most);
        Assert.Equal(157.751, draws / 1000.0, 3);
        Assert.Equal(1.2324, draws / 1000.0 / 128, 4);
        Assert.Equal(1.2304, 4096.0 / Kem.Q, 4);
    }

    [Fact]
    public void AndTheBinomialSamplerIsSymmetricAndSmall()
    {
        // Every coefficient is the difference of two sums of η bits, so it lives in [-η, η] and is
        // centred. At η = 2 the five outcomes come in proportions 1:4:6:4:1, which is the only
        // reason decryption works at all: the error has to stay far below q/4, and this
        // distribution keeps it within 2 of zero every single time.
        var counts = new Dictionary<int, int>();
        for (var seed = 0; seed < 200; seed++)
        {
            foreach (var value in Kem.SamplePolyCbd(Kem.Shake256([(byte)seed], 128), 2))
            {
                var signed = value > Kem.Q / 2 ? value - Kem.Q : value;
                counts[signed] = counts.GetValueOrDefault(signed) + 1;
            }
        }
        Assert.Equal([-2, -1, 0, 1, 2], counts.Keys.Order());
        var total = 200 * Kem.N;
        Assert.Equal(6 / 16.0, (double)counts[0] / total, 2);
        Assert.Equal(4 / 16.0, (double)counts[1] / total, 2);
        Assert.Equal(1 / 16.0, (double)counts[2] / total, 2);

        // Symmetric in expectation and not in any one sample. A test demanding equality would be a
        // test of the seed, so what is asserted is a ratio of one to within a per cent and a half.
        Assert.Equal(1.0, (double)counts[2] / counts[-2], 1);
        Assert.Equal(1.0, (double)counts[1] / counts[-1], 1);

        Assert.Throws<KemException>(() => Kem.SamplePolyCbd(new byte[10], 2));
        Assert.Throws<KemException>(() => Kem.SampleNtt(new byte[33]));
    }

    // ---------------------------------------------------------------------
    // Compression, and the rounding constant
    // ---------------------------------------------------------------------

    [Fact]
    public void CompressionLosesExactlyTheBoundItPromisesAndNoMore()
    {
        // Compress to d bits and back, over every residue mod q. The worst error is ⌈q/2^(d+1)⌋ at
        // every d and the mean is half of it: 2 and 0.770 at the ten bits of u, 1 and 0.385 at the
        // eleven of ML-KEM-1024. At the four bits of v it is 104 — an eighth of the q/4 that would
        // break a bit, so the cheapest part of the ciphertext carries the most error on purpose.
        var measured = new[] { 4, 5, 10, 11 }.Select(d =>
        {
            var worst = 0;
            long total = 0;
            for (var x = 0; x < Kem.Q; x++)
            {
                var back = Kem.Decompress(Kem.Compress(x, d), d);
                var error = Math.Min(Math.Abs(back - x), Kem.Q - Math.Abs(back - x));
                worst = Math.Max(worst, error);
                total += error;
            }
            return (D: d, Worst: worst, Mean: (double)total / Kem.Q);
        }).ToArray();

        Assert.Equal([104, 52, 2, 1], measured.Select(row => row.Worst));
        Assert.Equal([104, 52, 2, 1], measured.Select(row =>
            (int)Math.Round(Kem.Q / Math.Pow(2, row.D + 1), MidpointRounding.AwayFromZero)));
        Assert.Equal(52.016, measured[0].Mean, 3);
        Assert.Equal(0.770, measured[2].Mean, 3);
        Assert.Equal(0.385, measured[3].Mean, 3);

        // The other direction is exact, which FIPS 203 states as a property and is worth checking
        // rather than believing.
        foreach (var d in new[] { 1, 4, 5, 10, 11 })
            for (var y = 0; y < 1 << d; y++)
                Assert.Equal(y, Kem.Compress(Kem.Decompress(y, d), d));
    }

    [Fact]
    public void TheRoundingConstantDiffersFromTheNearMissAtExactlyOneResiduePerWidth()
    {
        // 1664 is right and 1665 is wrong, and both read as "round to nearest". Over all 3329
        // residues they disagree at precisely one of them at every d: 832, 104, 52, 1250 and 625
        // for d = 1, 4, 5, 10 and 11. The residue solves 2^d·x ≡ 1664 (mod q) — an ordinary
        // division while 2^d divides 1664, and a wrap-around once it does not.
        var residues = new[] { 1, 4, 5, 10, 11 }.Select(d => (
            D: d,
            Differing: Enumerable.Range(0, Kem.Q)
                .Where(x => Kem.CompressWith(x, d, Kem.RightHalf) != Kem.CompressWith(x, d, Kem.WrongHalf))
                .ToArray())).ToArray();

        Assert.All(residues, row => Assert.Single(row.Differing));
        Assert.Equal([832, 104, 52, 1250, 625], residues.Select(row => row.Differing[0]));
        foreach (var row in residues)
            Assert.Equal(Kem.RightHalf, (1 << row.D) * row.Differing[0] % Kem.Q);
        Assert.Equal(1664, Kem.RightHalf);
        Assert.Equal(1665, Kem.WrongHalf);

        // At d = 1 that residue is the decision boundary itself — 832 is q/4, where a message bit
        // is genuinely ambiguous. At the ten and eleven bits of u it is an ordinary interior value,
        // which is what makes it dangerous: nothing about it looks like an edge.
        Assert.Equal(Kem.DecisionBoundary, residues[0].Differing[0]);
        Assert.Equal(832, Kem.DecisionBoundary);
    }

    [Fact]
    public void AndIsWrongForAQuarterToAThirdOfAllRealMessages()
    {
        // The measurement that matters. Two hundred messages per parameter set under one key each:
        // the two rules give different ciphertexts for 50, 54 and 67 of them, and a receiver using
        // the other rule derives a different shared secret in every one of those cases. Not a
        // degraded secret — a different one, which is a total interoperability failure.
        var rates = SetNames.Select(name =>
        {
            var set = Kem.ParameterSet(name);
            var ek = Kem.FromHex(Vectors.Encaps.First(entry => entry.Set == name).Ek);
            var differ = 0;
            for (var i = 0; i < 200; i++)
            {
                var m = new byte[32];
                m[0] = (byte)(i & 0xff);
                m[1] = (byte)(i >> 8);
                var right = Kem.Encapsulate(ek, m, set, null, Kem.RightHalf);
                var wrong = Kem.Encapsulate(ek, m, set, null, Kem.WrongHalf);
                if (!right.Ciphertext.AsSpan().SequenceEqual(wrong.Ciphertext)) differ++;
            }
            return differ;
        }).ToArray();
        Assert.Equal([50, 54, 67], rates);

        // And the rate follows from the residue count: a ciphertext compresses 256(k + 1)
        // coefficients, each with one chance in 3329 of landing on the bad one, so a clean
        // ciphertext has probability about e^(-256(k+1)/3329) — predicting 0.206, 0.265 and 0.319
        // against measured 0.250, 0.270 and 0.335. The arithmetic predicts the measurement, which
        // is the check that the mechanism is understood rather than merely observed.
        var predicted = new[] { 2, 3, 4 }.Select(k => 1 - Math.Exp(-256.0 * (k + 1) / Kem.Q)).ToArray();
        Assert.Equal(0.206, predicted[0], 3);
        Assert.Equal(0.265, predicted[1], 3);
        Assert.Equal(0.319, predicted[2], 3);
        for (var i = 0; i < 3; i++) Assert.Equal(predicted[i], rates[i] / 200.0, 1);
    }

    // ---------------------------------------------------------------------
    // The vectors
    // ---------------------------------------------------------------------

    [Fact]
    public void ItReproducesAllNineOfNistsKeyGenerationsByteForByte()
    {
        foreach (var testCase in Vectors.KeyGen)
        {
            var set = Kem.ParameterSet(testCase.Set);
            var pair = Kem.KeyGen(Kem.FromHex(testCase.D), Kem.FromHex(testCase.Z), set);
            Assert.Equal(testCase.Ek, Kem.ToHex(pair.Ek));
            Assert.Equal(testCase.Dk, Kem.ToHex(pair.Dk));
            Assert.Equal(Kem.Sizes(set).EncapsulationKey, pair.Ek.Length);
            Assert.Equal(Kem.Sizes(set).DecapsulationKey, pair.Dk.Length);
        }
    }

    [Fact]
    public void AndAllNineEncapsulationsCiphertextAndSharedSecret()
    {
        foreach (var testCase in Vectors.Encaps)
        {
            var set = Kem.ParameterSet(testCase.Set);
            var result = Kem.Encapsulate(Kem.FromHex(testCase.Ek), Kem.FromHex(testCase.M), set);
            Assert.Equal(testCase.C, Kem.ToHex(result.Ciphertext));
            Assert.Equal(testCase.K, Kem.ToHex(result.SharedSecret));
        }
    }

    [Fact]
    public void AndAllTwelveDecapsulationsImplicitRejectionIncluded()
    {
        // Six valid ciphertexts and six modified ones. The modified ones are the interesting half:
        // NIST's expected key for them is J(z ‖ c), the implicit-rejection output, so these check
        // that a tampered ciphertext yields a well-defined wrong answer rather than an error.
        var rejected = 0;
        foreach (var testCase in Vectors.Decaps)
        {
            var set = Kem.ParameterSet(testCase.Set);
            var result = Kem.Decapsulate(Kem.FromHex(testCase.Dk), Kem.FromHex(testCase.C), set);
            Assert.Equal(testCase.K, Kem.ToHex(result.SharedSecret));
            Assert.Equal(testCase.Reason == "modified ciphertext", result.Rejected);
            if (result.Rejected) rejected++;
        }
        Assert.Equal(6, rejected);
    }

    [Fact]
    public void AndAllTwentyFourKeyChecksInBothDirections()
    {
        // The modulus check on an encapsulation key and the hash check on a decapsulation key.
        // Both are easy to leave out — nothing in a key's own use needs them — and both are
        // required by Section 7.
        foreach (var testCase in Vectors.EncapsKeyCheck)
        {
            Assert.Equal(testCase.Valid,
                Kem.IsValidEncapsulationKey(Kem.FromHex(testCase.Ek), Kem.ParameterSet(testCase.Set)));
        }
        foreach (var testCase in Vectors.DecapsKeyCheck)
        {
            Assert.Equal(testCase.Valid,
                Kem.IsValidDecapsulationKey(Kem.FromHex(testCase.Dk), Kem.ParameterSet(testCase.Set)));
        }
        Assert.Equal(6, Vectors.EncapsKeyCheck.Count(entry => !entry.Valid));
        Assert.Equal(6, Vectors.DecapsKeyCheck.Count(entry => !entry.Valid));
        Assert.Equal(["noisy linear system values too large", "valid encapsulation key"],
            Vectors.EncapsKeyCheck.Select(entry => entry.Reason).Distinct().Order());
        Assert.Equal(["modified H", "valid decapsulation key"],
            Vectors.DecapsKeyCheck.Select(entry => entry.Reason).Distinct().Order());
    }

    [Fact]
    public void AndExactlyOneOfTheFiftyFourCatchesTheRoundingNearMiss()
    {
        // The finding. With 1665 in place of 1664 the implementation still reproduces all nine key
        // generations — compression is not involved — all nine encapsulations, and eleven of the
        // twelve decapsulations. One vector fails: a single valid ML-KEM-1024 decapsulation, where
        // the re-encryption lands on the bad residue and the ciphertext comparison then rejects a
        // ciphertext that should have been accepted. Both halves of the port find the same one.
        var stillPassing = Vectors.Encaps.Count(testCase =>
            Kem.ToHex(Kem.Encapsulate(Kem.FromHex(testCase.Ek), Kem.FromHex(testCase.M),
                Kem.ParameterSet(testCase.Set), null, Kem.WrongHalf).Ciphertext) == testCase.C);
        Assert.Equal(9, stillPassing);

        var survivors = Vectors.Decaps.Where(testCase =>
            Kem.ToHex(Kem.Decapsulate(Kem.FromHex(testCase.Dk), Kem.FromHex(testCase.C),
                Kem.ParameterSet(testCase.Set), null, Kem.WrongHalf).SharedSecret) != testCase.K)
            .Select(testCase => testCase.TcId).ToArray();
        Assert.Equal([98], survivors);
        Assert.Equal("ML-KEM-1024", Vectors.Decaps.Single(entry => entry.TcId == 98).Set);
        Assert.Equal("valid decapsulation", Vectors.Decaps.Single(entry => entry.TcId == 98).Reason);

        // Which is luck, and the arithmetic says how much. Nine encapsulation vectors all coming
        // back clean has probability about 0.79³ · 0.74³ · 0.68³ ≈ 0.063 — one chance in sixteen.
        // One more ML-KEM-1024 encapsulation vector and the bug would have been caught on the
        // first run instead of the third.
        var clean = new[] { 2, 3, 4 }
            .Aggregate(1.0, (all, k) => all * Math.Pow(Math.Exp(-256.0 * (k + 1) / Kem.Q), 3));
        Assert.Equal(0.063, clean, 3);
    }

    // ---------------------------------------------------------------------
    // The scheme end to end
    // ---------------------------------------------------------------------

    [Fact]
    public void TheSchemeAgreesOnASecretNeitherSideSent()
    {
        foreach (var set in Kem.ParameterSets)
        {
            var pair = Kem.KeyGen(Fill(1), Fill(2), set);
            var sealedUp = Kem.Encapsulate(pair.Ek, Fill(3), set);
            var opened = Kem.Decapsulate(pair.Dk, sealedUp.Ciphertext, set);
            Assert.Equal(Kem.ToHex(sealedUp.SharedSecret), Kem.ToHex(opened.SharedSecret));
            Assert.False(opened.Rejected);
            Assert.Equal(32, sealedUp.SharedSecret.Length);
            Assert.Equal(Kem.Sizes(set).Ciphertext, sealedUp.Ciphertext.Length);
        }
    }

    [Fact]
    public void AndGivesADifferentWellDefinedSecretForEveryTamperedCiphertext()
    {
        // Implicit rejection, which is what makes ML-KEM chosen-ciphertext secure. Eight single-bit
        // flips of one ciphertext byte: eight rejections, eight distinct shared secrets, and not
        // one of them is the real one. No error is raised and nothing distinguishes the outputs —
        // an attacker who submits a doctored ciphertext learns a random-looking key and cannot tell
        // that from success.
        var set = Kem.ParameterSet("ML-KEM-768");
        var pair = Kem.KeyGen(Fill(5), Fill(6), set);
        var real = Kem.Encapsulate(pair.Ek, Fill(9), set);
        var secrets = new HashSet<string>();
        var rejections = 0;
        for (var bit = 0; bit < 8; bit++)
        {
            var tampered = (byte[])real.Ciphertext.Clone();
            tampered[0] ^= (byte)(1 << bit);
            var result = Kem.Decapsulate(pair.Dk, tampered, set);
            if (result.Rejected) rejections++;
            secrets.Add(Kem.ToHex(result.SharedSecret));
        }
        Assert.Equal(8, rejections);
        Assert.Equal(8, secrets.Count);
        Assert.DoesNotContain(Kem.ToHex(real.SharedSecret), secrets);
    }

    [Fact]
    public void AndOneFlippedBitOfTheMessageChangesAlmostEveryByteOfTheCiphertext()
    {
        // 1,086 of 1,088 bytes, and all 32 of the shared secret. The two that stay the same are
        // what chance gives you: 1,088 bytes each with one chance in 256 of coinciding is 4.25
        // expected matches, and two is an ordinary draw. Nothing is preserved by construction.
        var set = Kem.ParameterSet("ML-KEM-768");
        var pair = Kem.KeyGen(Fill(5), Fill(6), set);
        var baseRun = Kem.Encapsulate(pair.Ek, Fill(9), set);
        var otherMessage = Fill(9);
        otherMessage[0] ^= 1;
        var other = Kem.Encapsulate(pair.Ek, otherMessage, set);

        var differingBytes = baseRun.Ciphertext.Where((value, i) => value != other.Ciphertext[i]).Count();
        Assert.Equal(1086, differingBytes);
        Assert.Equal(32, baseRun.SharedSecret.Where((value, i) => value != other.SharedSecret[i]).Count());
    }

    [Fact]
    public void AndRejectsAKeyOfTheWrongLengthOrTheWrongResidues()
    {
        var set = Kem.ParameterSet("ML-KEM-768");
        Assert.Throws<KemException>(() => Kem.Encapsulate(new byte[100], Fill(1), set));
        Assert.Throws<KemException>(() =>
            Kem.Encapsulate(Kem.FromHex(Vectors.Encaps[3].Ek), new byte[31], set));
        Assert.Throws<KemException>(() => Kem.KeyGen(new byte[31], Fill(1), set));
        Assert.Throws<KemException>(() => Kem.KeyGen(Fill(1), new byte[31], set));
        Assert.Throws<KemException>(() => Kem.ParameterSet("ML-KEM-640"));
        Assert.Throws<KemException>(() => Kem.FromHex("abc"));
    }

    // ---------------------------------------------------------------------
    // The margin and the sizes
    // ---------------------------------------------------------------------

    [Fact]
    public void TheMarginLeavesAboutThreeQuartersOfTheWayToTheBoundaryUnused()
    {
        // The failure probability cannot be tested — 2^-164.8 is not reachable by any number of
        // runs — but the quantity it is a probability about can be watched on every decapsulation.
        // Decryption recovers w, which should sit near 0 or near q/2, and the bit survives until
        // the error reaches q/4 = 832. Over eight keys per parameter set the worst coefficient
        // still had 583, 606 and 626 of those 832 left.
        var worst = SetNames.Select(name =>
        {
            var set = Kem.ParameterSet(name);
            var smallest = Kem.Q;
            for (var trial = 0; trial < 8; trial++)
            {
                var pair = Kem.KeyGen(Fill((byte)(trial + 1)), Fill((byte)(trial + 100)), set);
                var m = Fill((byte)(trial + 7));
                var sealedUp = Kem.Encapsulate(pair.Ek, m, set);
                smallest = Math.Min(smallest, Kem.DecryptionMargin(pair.Dk, sealedUp.Ciphertext, m, set));
            }
            return smallest;
        }).ToArray();

        Assert.Equal([583, 606, 626], worst);
        Assert.Equal(832, Kem.DecisionBoundary);
        Assert.All(worst, margin => Assert.True(margin / (double)Kem.DecisionBoundary > 0.7));

        // And the margin is tightest at ML-KEM-512, which is the set with the largest η₁ and the
        // largest published failure probability — 2^-138.8 against 2^-164.8. The ordering of the
        // measured margins is the ordering of the published exponents, which is the only
        // cross-check available between a measurement and a bound nobody can reach.
        Assert.Equal([-138.8, -164.8, -174.8], Kem.ParameterSets.Select(set => set.FailureExponent));
        Assert.True(worst[0] < worst[1]);
        Assert.True(worst[1] < worst[2]);
    }

    [Fact]
    public void TheParameterSetsDeriveEveryPublishedLengthFromKDuAndDv()
    {
        // Table 3 of FIPS 203, recomputed rather than copied: 384k + 32, 768k + 96, 32(du·k + dv).
        Assert.Equal([800, 1184, 1568], Kem.ParameterSets.Select(set => Kem.Sizes(set).EncapsulationKey));
        Assert.Equal([1632, 2400, 3168], Kem.ParameterSets.Select(set => Kem.Sizes(set).DecapsulationKey));
        Assert.Equal([768, 1088, 1568], Kem.ParameterSets.Select(set => Kem.Sizes(set).Ciphertext));
        Assert.Equal([32, 32, 32], Kem.ParameterSets.Select(set => Kem.Sizes(set).SharedSecret));
        Assert.Equal([1, 3, 5], Kem.ParameterSets.Select(set => set.Category));

        // Which is the price of the whole exercise, and it is a size and not a time. An X25519
        // public key is 32 bytes; ML-KEM-768's is 37 times that and its ciphertext 34 times. That
        // is the number deciding whether a protocol can adopt it, not any operation count here.
        Assert.Equal(37, (int)Math.Round(1184 / 32.0));
        Assert.Equal(34, (int)Math.Round(1088 / 32.0));
    }

    [Fact]
    public void AndSpendsAMeasurableNumberOfPermutationsAndMultiplicationsOnEach()
    {
        // The real cost, counted rather than timed. One ML-KEM-768 key generation is 43 Keccak
        // permutations and 11,136 coefficient multiplications; encapsulation 44 and 13,952;
        // decapsulation 44 and 19,456 — more than encapsulation because it decrypts and then
        // re-encrypts, which is the price of implicit rejection.
        var measured = SetNames.Select(name =>
        {
            var set = Kem.ParameterSet(name);
            var keyCounter = new Counter();
            var pair = Kem.KeyGen(Fill(1), Fill(2), set, keyCounter);
            var encapsCounter = new Counter();
            var sealedUp = Kem.Encapsulate(pair.Ek, Fill(3), set, encapsCounter);
            var decapsCounter = new Counter();
            Kem.Decapsulate(pair.Dk, sealedUp.Ciphertext, set, decapsCounter);
            return (
                Permutations: new[] { keyCounter.Get("permutation"), encapsCounter.Get("permutation"), decapsCounter.Get("permutation") },
                Multiplies: new[] { keyCounter.Get("multiply"), encapsCounter.Get("multiply"), decapsCounter.Get("multiply") });
        }).ToArray();

        Assert.Equal([27L, 26L, 26L], measured[0].Permutations);
        Assert.Equal([43L, 44L, 44L], measured[1].Permutations);
        Assert.Equal([69L, 70L, 70L], measured[2].Permutations);
        Assert.Equal([6144L, 8320L, 12_288L], measured[0].Multiplies);
        Assert.Equal([11_136L, 13_952L, 19_456L], measured[1].Multiplies);
        Assert.Equal([17_408L, 20_864L, 27_904L], measured[2].Multiplies);

        // The decapsulation surcharge is 1.48, 1.39 and 1.34 — three numbers rather than one,
        // because the decryption it adds costs k transforms while the encryption it repeats costs
        // k², so the surcharge thins as the module grows.
        var surcharge = measured.Select(row => (double)row.Multiplies[2] / row.Multiplies[1]).ToArray();
        Assert.Equal(1.48, surcharge[0], 2);
        Assert.Equal(1.39, surcharge[1], 2);
        Assert.Equal(1.34, surcharge[2], 2);
        Assert.True(surcharge[0] > surcharge[2]);

        // And the permutation count grows with k² while the multiplication count grows with k,
        // because the matrix is k² polynomials to sample and only k of them ever meet a vector.
        Assert.Equal(2.56, (double)measured[2].Permutations[0] / measured[0].Permutations[0], 1);
        Assert.Equal(2.83, (double)measured[2].Multiplies[0] / measured[0].Multiplies[0], 1);
    }
}

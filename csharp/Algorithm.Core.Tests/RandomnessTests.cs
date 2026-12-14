using System.Globalization;
using System.Numerics;
using Algorithm.Core;
using Xunit;

namespace Algorithm.Core.Tests;

/// <summary>
/// The C# half of the randomness module. Every number here was measured by a probe that printed
/// the same fifty-nine lines in both languages; the two outputs differ only where C# prints
/// <c>True</c> for <c>true</c>.
/// </summary>
/// <remarks>
/// One divergence had to be repaired rather than recorded. The Bloom filter's position formula
/// is <c>h1 + i·h2 + i²</c>, and in TypeScript each hash is forced back to uint32 with
/// <c>&gt;&gt;&gt; 0</c> while the combination is not — JavaScript numbers are doubles, so the
/// sum reaches about 3e10 and stays exact. Writing it in <c>uint</c> here wrapped mod 2^32 and
/// built a different filter: 206 false positives instead of 240 on the probe's first run. The
/// sum is now widened to <c>long</c>, which is what the original arithmetic actually does.
///
/// One guard does not port at all: TypeScript must reject a fractional sample size, because
/// <c>reservoirSample(values, 1.5)</c> is expressible there. In C# <c>k</c> is an <c>int</c> and
/// the type system has already refused it, so that test has no counterpart below.
/// </remarks>
public class RandomnessTests
{
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;
    private static readonly int[] Sorted = [.. Enumerable.Range(0, 2000)];

    private static long Comparisons(Action<Counter> run)
    {
        var counter = new Counter();
        run(counter);
        return counter.Get("comparisons");
    }

    // ---------------------------------------------------------------------
    // Randomised quicksort, which is right and sometimes slow
    // ---------------------------------------------------------------------

    [Fact]
    public void ItCostsNothingOnAverageAndRemovesTheWorstCaseEntirely()
    {
        // On already-sorted input the fixed pivot does 1,999,000 comparisons — exactly n(n−1)/2,
        // the full quadratic — and the randomised pivot does 26,180. On shuffled input the two
        // are within 2.1% of each other. So randomisation is not a speed-up: it is the removal of
        // the input's authority over the running time, bought for nothing.
        Assert.Equal(1_999_000, Comparisons(counter => Randomness.QuicksortFixed(Sorted, counter)));
        Assert.Equal(2000 * 1999 / 2, Comparisons(counter => Randomness.QuicksortFixed(Sorted, counter)));
        Assert.Equal(26_180, Comparisons(counter => Randomness.QuicksortRandom(Sorted, 1, counter)));

        var shuffled = Randomness.Shuffle(Sorted, 7);
        var fixedPivot = Comparisons(counter => Randomness.QuicksortFixed(shuffled, counter));
        var randomised = Comparisons(counter => Randomness.QuicksortRandom(shuffled, 1, counter));
        Assert.Equal(24_723, fixedPivot);
        Assert.Equal(24_225, randomised);
        Assert.Equal(0.0201, Math.Abs(fixedPivot - randomised) / (double)fixedPivot, 4);

        // Reversed input is the other half of the same trap and costs the fixed pivot the same
        // 1,999,000: a sorted array and a reversed one are the same instance to a first-element
        // pivot.
        Assert.Equal(1_999_000, Comparisons(counter =>
            Randomness.QuicksortFixed([.. Sorted.Reverse()], counter)));
    }

    [Fact]
    public void AndItsCostVariesByAFifthAcrossSeedsWithoutEverApproachingTheBadCase()
    {
        // Twenty seeds on the input that is worst for the fixed pivot: between 22,293 and 27,196
        // comparisons, averaging 24,663 — a spread of 22%, and 73 times below the quadratic case
        // it replaced. The randomised algorithm *has* that bad case; it just cannot be handed one.
        var totals = Enumerable.Range(1, 20)
            .Select(i => Comparisons(counter => Randomness.QuicksortRandom(Sorted, (uint)i, counter)))
            .ToArray();
        Assert.Equal(22_293, totals.Min());
        Assert.Equal(27_196, totals.Max());
        Assert.Equal(24_663.2, totals.Average(), 1);
        Assert.Equal(1.22, totals.Max() / (double)totals.Min(), 2);
        Assert.Equal(73.5, 1_999_000 / (double)totals.Max(), 1);

        foreach (uint seed in (uint[])[1, 2, 3])
            Assert.Equal(Sorted, Randomness.QuicksortRandom(Randomness.Shuffle(Sorted, seed), seed));
    }

    // ---------------------------------------------------------------------
    // Reservoir sampling, which is fair to a stream of unknown length
    // ---------------------------------------------------------------------

    [Fact]
    public void ItKeepsEveryItemEquallyOftenAndWrites90TimesOver100000Items()
    {
        // Five of twenty, four thousand times: each item should be kept 1,000 times, and the
        // counts run from 944 to 1,069 with a chi-squared of 20.32 on 19 degrees of freedom —
        // almost exactly its expected value, and the only way to check a claim of uniformity.
        var counts = new int[20];
        var twenty = Enumerable.Range(0, 20).ToArray();
        for (uint seed = 1; seed <= 4000; seed += 1)
            foreach (var value in Randomness.ReservoirSample(twenty, 5, seed)) counts[value] += 1;

        Assert.Equal(20_000, counts.Sum());
        Assert.Equal(944, counts.Min());
        Assert.Equal(1069, counts.Max());
        var chi = counts.Sum(count => Math.Pow(count - 1000, 2) / 1000);
        Assert.Equal(20.32, chi, 2);
        Assert.True(chi < 30.1); // the 95th percentile of chi-squared on 19 degrees of freedom

        // And the cost: 100,000 items pass, ten are held, and only 90 writes ever happen —
        // because the probability of keeping the i-th item is k/i, and the sum of that is
        // k·ln(n/k) ≈ 92.
        var counter = new Counter();
        Randomness.ReservoirSample([.. Enumerable.Range(0, 100_000)], 10, 1, counter);
        Assert.Equal(100_000, counter.Get("items seen"));
        Assert.Equal(90, counter.Get("replacements"));
        Assert.Equal(92.1, 10 * Math.Log(100_000 / 10.0), 1);
    }

    [Fact]
    public void AndItRefusesASampleOfNothing()
    {
        Assert.Throws<RandomException>(() => Randomness.ReservoirSample([1, 2, 3], 0));
        Assert.Equal([1, 2, 3], Randomness.ReservoirSample([1, 2, 3], 10));
        Assert.Empty(Randomness.ReservoirSample([], 3));
    }

    // ---------------------------------------------------------------------
    // The Bloom filter, whose error only ever wastes time
    // ---------------------------------------------------------------------

    [Theory]
    [InlineData(10_000, 7, 1000, 0.487)]
    [InlineData(10_000, 7, 3000, 0.825)]
    [InlineData(1000, 7, 1000, 0.993)]
    public void ItNeverReportsAbsentForSomethingPresentAtAnyLoad(int bits, int hashes, int items, double load)
    {
        // The guarantee that makes it worth having, checked up to a load factor of 0.993 where
        // the filter is otherwise useless: not one stored value is reported missing.
        var filter = new BloomFilter(bits, hashes);
        var stored = Randomness.DistinctStrings(items, "in");
        foreach (var value in stored) filter.Add(value);
        Assert.All(stored, value => Assert.True(filter.MayContain(value)));
        Assert.Equal(load, filter.Load(), 3);
    }

    [Fact]
    public void AndAFilterNeedsBitsAndHashFunctions()
    {
        Assert.Throws<RandomException>(() => new BloomFilter(0, 3));
        Assert.Throws<RandomException>(() => new BloomFilter(100, 0));
    }

    [Fact]
    public void AndItsRealFalsePositiveRateIsNearlyThreeTimesWhatTheFormulaPromises()
    {
        // The measurement that corrected the page, and it survives the port to the digit. With
        // 10,000 bits, 7 hashes and 1,000 items the textbook rate is 0.82% and the measured rate
        // is 2.29% — 2.8 times worse. The formula assumes k independent uniform hash functions;
        // this filter, like most, derives its k positions from two hashes by h1 + i·h2, which is
        // cheap, standard, and not that. The load factor is as predicted (0.487 against 0.503),
        // so the bits are filling correctly: what is off is the independence of the positions a
        // single key touches.
        var filter = new BloomFilter(10_000, 7);
        foreach (var value in Randomness.DistinctStrings(1000, "in")) filter.Add(value);
        Assert.Equal(0.487, filter.Load(), 3);
        Assert.Equal(0.503, 1 - Math.Exp(-7.0 * 1000 / 10_000), 3);

        var falsePositives = Randomness.DistinctStrings(10_000, "out").Count(filter.MayContain);
        Assert.Equal(229, falsePositives);
        Assert.Equal(0.0082, Randomness.BloomFalseRate(10_000, 7, 1000), 4);
        Assert.Equal(2.8, falsePositives / 10_000.0 / Randomness.BloomFalseRate(10_000, 7, 1000), 1);

        // So the right use of the formula is as a shape rather than a number: it gets the *trend*
        // right — triple the items and the rate goes to 46% — and should not be quoted to two
        // decimal places about any particular implementation.
        var crowded = new BloomFilter(10_000, 7);
        foreach (var value in Randomness.DistinctStrings(3000, "in")) crowded.Add(value);
        var crowdedFalse = Randomness.DistinctStrings(10_000, "out").Count(crowded.MayContain);
        Assert.Equal(0.464, crowdedFalse / 10_000.0, 3);
        Assert.Equal(0.401, Randomness.BloomFalseRate(10_000, 7, 3000), 3);
    }

    [Theory]
    [InlineData(10_000, 1000, 7)]
    [InlineData(10_000, 2000, 3)]
    [InlineData(8000, 1000, 6)]
    public void AndTheOptimalHashCountIsTheOneTheArithmeticSays(double bits, double items, int best)
    {
        Assert.Equal(best, Randomness.BloomBestHashes(bits, items));
        // Optimal means optimal: every neighbouring k has a worse predicted rate.
        foreach (var k in (int[])[best - 1, best + 1])
            Assert.True(Randomness.BloomFalseRate(bits, k, items)
                > Randomness.BloomFalseRate(bits, best, items));
    }

    // ---------------------------------------------------------------------
    // Counting distinct values in a kilobyte
    // ---------------------------------------------------------------------

    [Theory]
    [InlineData(100, 64, 0.0191)]
    [InlineData(1000, 8192, 0.0349)]
    [InlineData(10_000, 8192, 0.0266)]
    [InlineData(100_000, 131_072, 0.0231)]
    public void ItIsHopelessWithOneRegisterAndGoodWithAThousand(int n, int single, double error)
    {
        // One register can only ever return a power of two, which is the whole problem with it:
        // at n = 1,000 it says 8,192, and at n = 10,000 it says 8,192 again. A thousand
        // registers — 1,024 bytes, whatever n is — land within 3.5%.
        Assert.Equal(single, Randomness.CountDistinctSingle(Randomness.DistinctStrings(n)));
        Assert.Equal(0, Math.Log2(single) % 1);
        var estimate = Randomness.CountDistinct(Randomness.DistinctStrings(n), 10);
        Assert.Equal(error, Math.Abs(estimate - n) / n, 4);
        Assert.True(Math.Abs(estimate - n) / n < 0.04);
    }

    [Fact]
    public void AndSixteenThousandRegistersLandWithinHalfAPercent()
    {
        Assert.Equal(97_688, Randomness.CountDistinct(Randomness.DistinctStrings(100_000), 10), 0.5);
        Assert.Equal(100_438, Randomness.CountDistinct(Randomness.DistinctStrings(100_000), 14), 0.5);
        Assert.True(Math.Abs(Randomness.CountDistinct(Randomness.DistinctStrings(100_000), 14) - 100_000)
            / 100_000 < 0.005);
    }

    [Theory]
    [InlineData(4, 0.3833, 0.2600)]
    [InlineData(8, 0.0133, 0.0650)]
    [InlineData(14, 0.0044, 0.0081)]
    public void AndTheErrorShrinksWithTheSquareRootOfTheRegisterCount(int bits, double error, double bound)
    {
        // 4 bits (16 registers) is 38% out at n = 100,000; 8 bits is 1.3%; 14 bits is 0.4%. The
        // theoretical standard error is 1.04/√buckets, which is 26%, 6.5% and 0.8%. The measured
        // error is inside that bound at every size but the smallest, where 16 registers is too
        // few for the asymptotic promise to mean anything — which is itself the finding.
        var estimate = Randomness.CountDistinct(Randomness.DistinctStrings(100_000), bits);
        Assert.Equal(error, Math.Abs(estimate - 100_000) / 100_000, 4);
        Assert.Equal(bound, 1.04 / Math.Sqrt(1 << bits), 4);
        Assert.Equal(bits > 4, Math.Abs(estimate - 100_000) / 100_000 < bound);
    }

    [Fact]
    public void AndTheSmallRangeCorrectionIsThePartMostDescriptionsOmit()
    {
        // Without it the estimate for a handful of values is nonsense; with it a set of five
        // reads as 5.0.
        Assert.Equal(1, Randomness.CountDistinct(Randomness.DistinctStrings(1), 10), 1);
        Assert.Equal(5, Randomness.CountDistinct(Randomness.DistinctStrings(5), 10), 1);
        Assert.Equal(20.2, Randomness.CountDistinct(Randomness.DistinctStrings(20), 10), 1);
        Assert.Equal(0, Randomness.CountDistinct([], 10));
        Assert.Throws<RandomException>(() => Randomness.CountDistinct(Randomness.DistinctStrings(10), 3));
        Assert.Throws<RandomException>(() => Randomness.CountDistinct(Randomness.DistinctStrings(10), 20));
    }

    // ---------------------------------------------------------------------
    // The majority vote, which finds the only candidate and not the answer
    // ---------------------------------------------------------------------

    [Fact]
    public void ItReturnsAConfidentWrongValueWhenThereIsNoMajority()
    {
        // The part normally left out of the four-line algorithm. Given a hundred values cycling
        // through three it names 2 as the candidate — and 2 occurs 33 times. The candidate is not
        // a guess at the majority; it is the only value that *could* be one, and the second pass
        // is what tells them apart. An implementation that returns the candidate alone is wrong
        // in a way that only shows up on input nobody tested.
        var none = Randomness.MajorityVote([.. Enumerable.Range(0, 100).Select(i => i % 3)]);
        Assert.Equal(2, none.Candidate);
        Assert.False(none.Confirmed);
        Assert.Equal(33, none.Count);

        var real = Randomness.MajorityVote(Randomness.Shuffle(
            [.. Enumerable.Repeat(7, 60).Concat(Enumerable.Range(0, 40))], 3));
        Assert.Equal(7, real.Candidate);
        Assert.True(real.Confirmed);
        Assert.Equal(61, real.Count);

        // A plurality is not a majority, and the second pass knows the difference: 40 of 100.
        var plurality = Randomness.MajorityVote(Randomness.Shuffle(
            [.. Enumerable.Repeat(1, 40).Concat(Enumerable.Repeat(2, 35)).Concat(Enumerable.Repeat(3, 25))], 2));
        Assert.Equal(1, plurality.Candidate);
        Assert.False(plurality.Confirmed);
        Assert.Equal(40, plurality.Count);

        // Exactly half is not a majority either, which is the off-by-one this algorithm invites.
        Assert.False(Randomness.MajorityVote([1, 1, 2, 2]).Confirmed);
        Assert.True(Randomness.MajorityVote([1, 1, 1, 2]).Confirmed);
        Assert.Null(Randomness.MajorityVote([]).Candidate);
        Assert.True(Randomness.MajorityVote([5]).Confirmed);
    }

    [Fact]
    public void AndItCostsExactlyTwoPasses()
    {
        var counter = new Counter();
        Randomness.MajorityVote([.. Enumerable.Repeat(4, 1000)], counter);
        Assert.Equal(1000, counter.Get("votes"));
        Assert.Equal(1000, counter.Get("verification"));
        Assert.Equal(2000, counter.Total());
    }

    // ---------------------------------------------------------------------
    // Primality, which is wrong with a probability you choose
    // ---------------------------------------------------------------------

    [Fact]
    public void ItFindsExactlyTheKnownLiarsToBase2()
    {
        // The strong pseudoprimes to base 2 below 10,000 are 2047, 3277, 4033, 4681 and 8321 — a
        // published list, and the search here reproduces it, which is the only way to be
        // confident the implementation is the algorithm it claims to be.
        var liars = new List<long>();
        for (long n = 3; n < 10_000; n += 2)
            if (!Randomness.IsPrime(n) && Randomness.PassesBase(n, 2)) liars.Add(n);
        Assert.Equal([2047, 3277, 4033, 4681, 8321], liars);

        // 2047 = 23 × 89 passes base 2 and fails base 3. 1,373,653 is the smallest composite
        // passing both 2 and 3 — and fails 5. 3,215,031,751 passes 2, 3, 5 and 7 together: the
        // bases are not a fallback chain, and no fixed list of them is a proof.
        Assert.True(Randomness.PassesBase(2047, 2));
        Assert.False(Randomness.PassesBase(2047, 3));
        Assert.True(Randomness.PassesBase(1_373_653, 2));
        Assert.True(Randomness.PassesBase(1_373_653, 3));
        Assert.False(Randomness.PassesBase(1_373_653, 5));
        Assert.All((long[])[2, 3, 5, 7], b => Assert.True(Randomness.PassesBase(3_215_031_751, b)));
        Assert.Equal(3_215_031_751, 151L * 751 * 28_351);
    }

    [Theory]
    [InlineData(561, 33, 1)]
    [InlineData(1105, 40, 1)]
    [InlineData(1729, 43, 4)]
    [InlineData(2465, 42, 1)]
    public void AndACarmichaelNumberFoolsTheFermatTestAndNotThisOne(long n, int fermatPasses, int strongPasses)
    {
        // 561 passes the Fermat test for 33 of the 58 bases below 60 and the strong test for one.
        // That gap is the entire difference between the two tests, and it is why one of them is
        // in every cryptographic library and the other is a footnote.
        Assert.False(Randomness.IsPrime(n));
        var byFermat = 0;
        var byStrong = 0;
        for (var a = 2; a < 60; a += 1)
        {
            if (BigInteger.ModPow(a % n, n - 1, n) == 1) byFermat += 1;
            if (Randomness.PassesBase(n, a)) byStrong += 1;
        }
        Assert.Equal(fermatPasses, byFermat);
        Assert.Equal(strongPasses, byStrong);
        Assert.True(byStrong < byFermat);
    }

    [Theory]
    [InlineData(1, 4)]
    [InlineData(2, 0)]
    [InlineData(8, 0)]
    public void AndOneRoundIsWrongFourTimesInTenThousand(int rounds, int disagreements)
    {
        // A single round disagrees with trial division on 4 of the 9,999 odd numbers below
        // 20,000; two rounds disagree on none of them. The bound says each round leaves at most
        // a quarter chance, so k rounds leave 4^-k, and the practical forty rounds leave about
        // 10^-24 — not zero, and smaller than the chance of the machine being wrong about
        // anything at all.
        var bad = 0;
        for (long n = 3; n < 20_000; n += 2)
            if (Randomness.IsProbablyPrime(n, rounds, 999) != Randomness.IsPrime(n)) bad += 1;
        Assert.Equal(disagreements, bad);
        Assert.True(Math.Pow(4, -40) < 1e-24);
    }

    [Fact]
    public void AndItAnswersTheEasyCases()
    {
        Assert.True(Randomness.IsProbablyPrime(7919));
        Assert.False(Randomness.IsProbablyPrime(7917));
        Assert.False(Randomness.IsProbablyPrime(1));
        Assert.True(Randomness.IsProbablyPrime(2));
        Assert.Throws<RandomException>(() => Randomness.IsProbablyPrime(-3));
    }

    // ---------------------------------------------------------------------
    // Shuffling, and the one-line mistake no property test can see
    // ---------------------------------------------------------------------

    [Fact]
    public void ItProducesAPermutationEitherWayAndAUniformOneOnlyOneWay()
    {
        // Both versions return a permutation on every one of a thousand seeds. That is the
        // property a test would check, and it cannot see the bug at all.
        for (uint seed = 1; seed <= 1000; seed += 1)
            foreach (var result in (int[][])[
                Randomness.Shuffle([0, 1, 2, 3, 4, 5], seed),
                Randomness.ShuffleBiased([0, 1, 2, 3, 4, 5], seed)])
            {
                Assert.Equal(6, result.Distinct().Count());
                Assert.Equal([0, 1, 2, 3, 4, 5], result.OrderBy(value => value).ToArray());
            }
    }

    [Fact]
    public void AndTheBiasIsEnormousOnceThePositionsAreCounted()
    {
        // Sixty thousand shuffles of six items: every value should land in every position 10,000
        // times. Fisher–Yates has a chi-squared of 32.7 across the 36 cells, with no cell more
        // than 1.9% out. Choosing the swap partner from the whole array instead of the prefix
        // gives a chi-squared of 36,120 and a cell 140.8% out — the first element stays in first
        // place 24,081 times instead of 10,000, and drifts steadily downwards from there. Both
        // tables are identical to the TypeScript's, cell for cell.
        const int trials = 60_000;
        var good = Randomness.PositionCounts(Randomness.Shuffle, 6, trials);
        var bad = Randomness.PositionCounts(Randomness.ShuffleBiased, 6, trials);

        Assert.Equal(32.7, Randomness.ChiSquared(good, trials), 1);
        Assert.Equal(36_120.5, Randomness.ChiSquared(bad, trials), 1);
        Assert.True(Randomness.ChiSquared(bad, trials) / Randomness.ChiSquared(good, trials) > 1000);

        Assert.Equal([24_081, 10_155, 8245, 6888, 5841, 4790], bad[0]);
        // Monotonically decreasing across the row: the bug has a signature, not just a size.
        for (var i = 1; i < 6; i += 1) Assert.True(bad[0][i] < bad[0][i - 1]);

        static double Deviation(int[][] counts) =>
            counts.SelectMany(row => row).Max(c => Math.Abs(c - trials / 6.0) / (trials / 6.0));
        Assert.Equal(0.019, Deviation(good), 3);
        Assert.Equal(1.408, Deviation(bad), 3);

        // Every row still sums to the trial count in both, which is another true statement that
        // says nothing about uniformity.
        foreach (var counts in (int[][][])[good, bad])
            Assert.All(counts, row => Assert.Equal(trials, row.Sum()));
    }
}

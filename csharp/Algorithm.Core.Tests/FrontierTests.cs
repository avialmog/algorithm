using System.Globalization;
using Algorithm.Core;
using Xunit;

namespace Algorithm.Core.Tests;

/// <summary>
/// The C# half of the frontier module, and the only one of the eleven that diverges nowhere.
/// </summary>
/// <remarks>
/// Forty-three probe lines, forty-three matches — the operation counts, the per-cutoff tables,
/// the products cell for cell, the heap shares, the bucket ratios, and even the exponent ladder's
/// 1.791E+014 against 1.687E+014. There is a reason it is clean where the others were not: this
/// module's arithmetic is integer addition and multiplication inside the range of an <c>int</c>,
/// its one floating-point operation is <c>Math.Pow</c> on quantities nowhere near a midpoint, and
/// its only ordering is a hand-written heap rather than a library sort. Every divergence found
/// elsewhere in this port came from one of the three things this module does not do.
///
/// The one thing that did need a decision is the unreached distance: TypeScript fills the array
/// with <c>Number.POSITIVE_INFINITY</c> and C# needs a <c>double[]</c> for that to fit, even
/// though every finite distance here is a whole number.
/// </remarks>
public class FrontierTests
{
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;

    private static Counter Cost(Action<Counter> run)
    {
        var counter = new Counter();
        run(counter);
        return counter;
    }

    // ---------------------------------------------------------------------
    // Strassen, the only sub-cubic matrix algorithm anybody runs
    // ---------------------------------------------------------------------

    [Theory]
    [InlineData(8, 512, 343)]
    [InlineData(16, 4096, 2401)]
    [InlineData(32, 32_768, 16_807)]
    [InlineData(64, 262_144, 117_649)]
    [InlineData(128, 2_097_152, 823_543)]
    public void ItReachesItsExponentExactlyInMultiplications(int n, int cubic, int strassen)
    {
        // Strassen's multiplication count is 7^log₂n to the digit: 343 at n = 8, 823,543 at
        // n = 128, against the naive n³ of 512 and 2,097,152. The exponent log₂7 ≈ 2.807 is not
        // an asymptotic approximation here — it is the count.
        var a = Frontier.RandomMatrix(n, 1);
        var b = Frontier.RandomMatrix(n, 2);
        Assert.Equal(cubic, Cost(counter => Frontier.MultiplyNaive(a, b, counter))
            .Get("multiplications"));
        Assert.Equal(strassen, Cost(counter => Frontier.MultiplyStrassen(a, b, 1, counter))
            .Get("multiplications"));
        Assert.Equal(strassen, (int)Math.Pow(7, Math.Log2(n)));
        Assert.Equal((long)Math.Pow(n, 3), cubic);
        Assert.Equal(2.807, Math.Log2(7), 3);
    }

    [Fact]
    public void AndItLosesAnywayUntilN32BecauseTheAdditionsEatTheWin()
    {
        // The measurement that makes "asymptotically faster" worth distrusting. Counting
        // everything, pure Strassen at n = 16 costs 15,271 operations against the naive product's
        // 7,936 — nearly twice as much — because it trades 1,695 multiplications for 9,030 extra
        // additions. The exponent is correct and the algorithm is slower.
        var a = Frontier.RandomMatrix(16, 1);
        var b = Frontier.RandomMatrix(16, 2);
        Assert.Equal(7936, Cost(counter => Frontier.MultiplyNaive(a, b, counter)).Total());
        Assert.Equal(15_271, Cost(counter => Frontier.MultiplyStrassen(a, b, 1, counter)).Total());
        Assert.Equal(1695, 4096 - 2401);
        Assert.Equal(9030, 15_271 - 7936 + 1695);
    }

    [Theory]
    [InlineData(8, 8, 960, 960, 1.000)]
    [InlineData(16, 8, 7872, 7936, 0.992)]
    [InlineData(32, 8, 59_712, 64_512, 0.926)]
    [InlineData(64, 8, 436_416, 520_192, 0.839)]
    [InlineData(128, 8, 3_128_640, 4_177_920, 0.749)]
    public void AndTheBestCutoffIsAlwaysEightNeverOneAndNeverTheLargest(
        int n, int bestCutoff, long least, long naive, double ratio)
    {
        // Falling back to the naive product on small blocks is what every real implementation
        // does, and at every size tried the best cutoff is 8 — not 1, and not the largest
        // available. Even tuned, Strassen does not beat the definition until n = 32, and then by
        // 7%. At 128 it is 25% better. An exponent of 2.807 against 3 promises more than that,
        // and would deliver it — at a size this measurement cannot reach.
        var a = Frontier.RandomMatrix(n, 1);
        var b = Frontier.RandomMatrix(n, 2);
        var best = 0;
        var cheapest = long.MaxValue;
        foreach (var cutoff in (int[])[1, 2, 4, 8, 16, 32, 64])
        {
            if (cutoff > n) continue;
            var total = Cost(counter => Frontier.MultiplyStrassen(a, b, cutoff, counter)).Total();
            if (total < cheapest)
            {
                cheapest = total;
                best = cutoff;
            }
        }
        Assert.Equal(bestCutoff, best);
        Assert.Equal(least, cheapest);
        Assert.Equal(naive, Cost(counter => Frontier.MultiplyNaive(a, b, counter)).Total());
        Assert.Equal(ratio, cheapest / (double)naive, 3);
    }

    [Theory]
    [InlineData(2)]
    [InlineData(4)]
    [InlineData(8)]
    [InlineData(16)]
    public void AndItGetsTheRightAnswerWhichIsThePartWorthCheckingFirst(int n)
    {
        var a = Frontier.RandomMatrix(n, 3);
        var b = Frontier.RandomMatrix(n, 4);
        var expected = Frontier.MultiplyNaive(a, b);
        foreach (var cutoff in (int[])[1, 2, 4, 8])
        {
            if (cutoff > n) continue;
            Assert.True(Frontier.SameMatrix(Frontier.MultiplyStrassen(a, b, cutoff), expected));
        }
        Assert.True(Frontier.SameMatrix(Frontier.MultiplyStrassen(a, Frontier.Identity(n), 1), a));
        Assert.True(Frontier.SameMatrix(Frontier.MultiplyNaive(a, Frontier.Identity(n)), a));
    }

    [Fact]
    public void AndTheProductsThemselvesAreIdenticalAcrossTheTwoLanguages()
    {
        // The seeded matrices are the same matrices in both languages, so the products are the
        // same products — which is the strongest form the port's claim takes anywhere.
        Assert.Equal([63, 21], Frontier.MultiplyNaive(
            Frontier.RandomMatrix(2, 3), Frontier.RandomMatrix(2, 4))[0]);
        Assert.Equal([87, 45, 42, 12], Frontier.MultiplyNaive(
            Frontier.RandomMatrix(4, 3), Frontier.RandomMatrix(4, 4))[0]);
        Assert.Equal([166, 78, 111, 130, 146, 125, 44, 180], Frontier.MultiplyNaive(
            Frontier.RandomMatrix(8, 3), Frontier.RandomMatrix(8, 4))[0]);
    }

    [Fact]
    public void AndItRefusesWhatItCannotMultiply()
    {
        Assert.Throws<FrontierException>(() =>
            Frontier.MultiplyStrassen(Frontier.RandomMatrix(3), Frontier.RandomMatrix(3)));
        Assert.Throws<FrontierException>(() =>
            Frontier.MultiplyNaive(Frontier.RandomMatrix(2), Frontier.RandomMatrix(4)));
        Assert.Throws<FrontierException>(() => Frontier.MultiplyNaive([], []));
    }

    // ---------------------------------------------------------------------
    // The exponent ladder, which is mostly not about running anything
    // ---------------------------------------------------------------------

    [Fact]
    public void ItIsWorthSixPerCentAcrossThirtySixYearsOfIt()
    {
        // From Coppersmith–Winograd's 2.3755 in 1990 to 2.371177 in 2026, at a million by a
        // million: 1.791×10¹⁴ operations down to 1.687×10¹⁴. Six per cent, for nine published
        // improvements. The interest in those papers is not the saving; it is that each one is
        // evidence about whether ω = 2, which is the actual question.
        var at1990 = Frontier.OperationsAt(1_000_000, 2.3755);
        var at2026 = Frontier.OperationsAt(1_000_000, 2.371177);
        Assert.Equal("1.791E+014", at1990.ToString("E3", Invariant));
        Assert.Equal("1.687E+014", at2026.ToString("E3", Invariant));
        Assert.Equal(1.06, at1990 / at2026, 2);
        Assert.Equal(0.0580, (at1990 - at2026) / at1990, 4);

        // And the gap that *is* worth something is the first one: cubic to Strassen is a factor
        // of 14.3 at a million, before any of the rest of the ladder is reached.
        Assert.Equal(14.3, Frontier.OperationsAt(1_000_000, 3)
            / Frontier.OperationsAt(1_000_000, 2.8074), 1);
        Assert.Equal(5928, Frontier.OperationsAt(1_000_000, 3) / at2026, 0.5);

        // Exactly two entries on the ladder have constants small enough to run.
        Assert.Equal(["Strassen", "Pan"],
            Frontier.OmegaBounds.Where(entry => entry.Run).Select(entry => entry.Who).ToArray());
        Assert.Equal(10, Frontier.OmegaBounds.Count(entry => !entry.Run));
    }

    [Fact]
    public void AndTheBoundsAreRecordedInTheOrderTheFieldRecordsThem()
    {
        // Monotone decreasing, which is the only internal check such a table admits.
        for (var i = 1; i < Frontier.OmegaBounds.Count; i += 1)
        {
            Assert.True(Frontier.OmegaBounds[i].Bound < Frontier.OmegaBounds[i - 1].Bound);
            Assert.True(Frontier.OmegaBounds[i].Year >= Frontier.OmegaBounds[i - 1].Year);
        }
        Assert.Equal(new OmegaBound(1969, 2.8074, "Strassen", true), Frontier.OmegaBounds[0]);
        Assert.Equal(2026, Frontier.OmegaBounds[^1].Year);
        Assert.Equal(2.371177, Frontier.OmegaBounds[^1].Bound);
        // Every bound is above the trivial lower bound of 2, which is where the open question lives.
        Assert.All(Frontier.OmegaBounds, entry => Assert.True(entry.Bound > 2));
    }

    // ---------------------------------------------------------------------
    // Shortest paths, where the barrier was on the method and not the problem
    // ---------------------------------------------------------------------

    [Theory]
    [InlineData(1000, 3921, 18_495, 3993, 0.825)]
    [InlineData(10_000, 39_173, 267_849, 39_997, 0.872)]
    public void ItSpends82To87PerCentOfItsWorkKeepingTheHeapInOrder(
        int nodes, int relaxations, int heap, int edges, double share)
    {
        // Dijkstra's running time is not really about distances. On a graph of 10,000 nodes and
        // 39,997 edges it performs 39,173 relaxations — one per edge — and 267,849 heap
        // comparisons, which is 87% of everything it does. The O(m + n log n) bound is the price
        // of the ordering, and that is the bound the 2025 result went after. The heap share rises
        // with n, because each heap operation costs log n and each relaxation costs one: 82.5% at
        // a thousand nodes against 87.2% at ten thousand. Which is the sentence "the sorting
        // dominates" turned into two numbers.
        var graph = Frontier.RandomWeighted(nodes, 4, 10, 5);
        Assert.Equal(edges, graph.Edges.Sum(list => list.Count));
        var counter = Cost(c => Frontier.DijkstraHeap(graph, 0, c));
        Assert.Equal(relaxations, counter.Get("relaxations"));
        Assert.Equal(heap, counter.Get("heap"));
        Assert.Equal(share, counter.Get("heap") / (double)counter.Total(), 3);
    }

    [Theory]
    [InlineData(1, 14_716, 4922, 0.334)]
    [InlineData(10, 22_416, 13_922, 0.621)]
    [InlineData(100, 24_120, 103_922, 4.309)]
    [InlineData(1000, 24_462, 1_003_922, 41.040)]
    public void AndABucketQueueBeatsItOutrightWhenTheWeightsAreSmall(
        int maxWeight, long heap, long bucket, double ratio)
    {
        // Dial's algorithm: no comparisons, no log, buckets indexed by distance. On the same
        // graphs it returns exactly the same distances and costs a third of the work at C = 1 and
        // two thirds at C = 10 — then loses by 4.3× at C = 100 and 41× at C = 1,000.
        var graph = Frontier.RandomWeighted(1000, 4, maxWeight, 5);
        Assert.Equal(heap, Cost(c => Frontier.DijkstraHeap(graph, 0, c)).Total());
        Assert.Equal(bucket, Cost(c => Frontier.DijkstraBuckets(graph, 0, maxWeight, c)).Total());
        Assert.Equal(ratio, bucket / (double)heap, 3);
        Assert.Equal(Frontier.DijkstraHeap(graph, 0), Frontier.DijkstraBuckets(graph, 0, maxWeight));
    }

    [Fact]
    public void AndItRefusesAWeightBoundItCannotBucket()
    {
        Assert.Throws<FrontierException>(() =>
            Frontier.DijkstraBuckets(Frontier.RandomWeighted(10, 2, 5), 0, 0));
        Assert.Throws<FrontierException>(() => Frontier.RandomWeighted(10, 2, 0));
    }

    [Theory]
    [InlineData(1000, 15, 0.816, true)]
    [InlineData(1000, 20, 1.034, false)]
    [InlineData(5000, 25, 0.979, true)]
    [InlineData(5000, 30, 1.142, false)]
    public void AndTheCrossoverMovesToTheRightAsTheGraphGrows(
        int nodes, int maxWeight, double ratio, bool bucketsWin)
    {
        // The finding that makes the comparison worth making. At 1,000 nodes the buckets stop
        // winning somewhere between C = 15 and C = 20; at 5,000 nodes, between C = 25 and C = 30.
        // A larger graph gives the bucket queue *more* room, because what it is avoiding is the
        // log n that every heap operation pays. The barrier being broken is a barrier of
        // comparison-based ordering, and this is what stepping outside it looks like on a graph
        // you can print.
        var graph = Frontier.RandomWeighted(nodes, 4, maxWeight, 5);
        var measured = Cost(c => Frontier.DijkstraBuckets(graph, 0, maxWeight, c)).Total()
            / (double)Cost(c => Frontier.DijkstraHeap(graph, 0, c)).Total();
        Assert.Equal(ratio, measured, 3);
        Assert.Equal(bucketsWin, measured < 1);
    }

    [Fact]
    public void AndTheResultsQuotedAreQuotedNotImplemented()
    {
        // None of the frontier algorithms is implemented here, and the table says so. Writing a
        // plausible-looking O(m log^(2/3) n) in a teaching page would be a worse lie than a
        // citation.
        Assert.Equal([1959, 1987, 2025, 2026],
            Frontier.SsspResults.Select(entry => entry.Year).ToArray());
        Assert.Equal("O(m log^(2/3) n)", Frontier.SsspResults[2].Bound);
        Assert.Equal("Duan, Mao, Mao, Shu, Yin", Frontier.SsspResults[2].Who);
        Assert.Equal("arXiv 2504.17033", Frontier.SsspResults[2].Reference);
        Assert.Contains("log log log", Frontier.SsspResults[3].Bound);
        Assert.Equal("arXiv 2611.34911", Frontier.SsspResults[3].Reference);
        Assert.All(Frontier.SsspResults, entry =>
        {
            Assert.NotEmpty(entry.Reference);
            Assert.NotEmpty(entry.Note);
        });
    }
}

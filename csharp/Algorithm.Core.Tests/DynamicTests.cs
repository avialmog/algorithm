using Xunit;

namespace Algorithm.Tests;

/// <summary>
/// Dynamic programming and greedy choice, ported — including the tie-break the result depends on.
/// </summary>
/// <remarks>
/// Every number here is identical to the TypeScript, which for this module is a stronger claim
/// than usual: the scheduling results depend on how ties are broken, and the knapsack's
/// ratio-greedy depends on how equal ratios are ordered. Both ports use a stable sort —
/// <c>OrderBy</c> here, <c>Array.prototype.sort</c> there — and this is the module where the
/// sorting lesson's finding about <c>Array.Sort</c> stops being a curiosity: reaching for the
/// obvious .NET sort would have changed the counterexamples and the failure rates with them.
/// </remarks>
public class DynamicTests
{
    [Fact]
    public void TheEditDistanceTableCostsTheSameTimeAndAHundredTimesTheSpace()
    {
        // 67,200 cells either way, and 67,721 numbers against 562: the recurrence only ever reads
        // the row above, so the rest of the table is kept for the reconstruction and nothing else.
        // "Dynamic programming is expensive" is usually a claim about memory wearing a claim about
        // time's clothes.
        var a = string.Concat(Enumerable.Repeat("kitten", 40));
        var b = string.Concat(Enumerable.Repeat("sitting", 40));
        var full = Dynamic.EditDistance(a, b);
        var rows = Dynamic.EditDistanceRows(a, b);

        Assert.Equal(120, full.Distance);
        Assert.Equal(120, rows.Distance);
        Assert.Equal(full.Cells, rows.Cells);
        Assert.Equal(67_200, full.Cells);
        Assert.Equal(67_721, full.Memory);
        Assert.Equal(562, rows.Memory);
        Assert.Equal(120.5, (double)full.Memory / rows.Memory, 1);
    }

    [Fact]
    public void AndTheTextbookExampleIsTheTextbookAnswer()
    {
        var result = Dynamic.EditDistance("kitten", "sitting");
        Assert.Equal(3, result.Distance);
        Assert.Equal(42, result.Cells);
        Assert.Equal(56, result.Memory);
        Assert.Equal([6, 6, 5, 4, 3, 3, 2, 3], Dynamic.EditDistanceMatrix("kitten", "sitting")[^1]);

        var lcs = Dynamic.LongestCommonSubsequence("algorithm", "logarithm");
        Assert.Equal(7, lcs.Length);
        Assert.Equal("lgrithm", lcs.Text);
        Assert.Equal(81, lcs.Cells);
    }

    [Theory]
    // Every circulating currency's coins are at the top, and greedy is optimal on all of them up
    // to 200 — which is not luck. Currencies are designed so the obvious method works.
    [InlineData(new[] { 1, 2, 5, 10, 20, 50, 100, 200 }, 0, 0, 0)]
    [InlineData(new[] { 1, 5, 10, 25 }, 0, 0, 0)]
    [InlineData(new[] { 5, 10, 25 }, 0, 0, 0)]
    // And these are coin sets nobody mints, where it is not.
    [InlineData(new[] { 1, 3, 4 }, 49, 1, 0)]
    [InlineData(new[] { 1, 7, 10 }, 57, 3, 0)]
    [InlineData(new[] { 3, 4 }, 97, 0, 97)]
    public void WhetherGreedyMakesChangeOptimallyIsAPropertyOfTheCoins(
        int[] coins, int gapCount, int maxExcess, int greedyUndefined)
    {
        var gaps = Dynamic.CoinGaps(coins, 200);
        Assert.Equal(gapCount, gaps.Count);
        var excess = gaps.Where(g => g.Greedy is not null && g.Optimal is not null)
            .Select(g => g.Greedy!.Value - g.Optimal!.Value).ToList();
        Assert.Equal(maxExcess, excess.Count > 0 ? excess.Max() : 0);
        Assert.Equal(greedyUndefined, gaps.Count(g => g.Greedy is null));
    }

    [Fact]
    public void AndOnTheCoinsThreeAndFourGreedyReportsThatASolvableProblemHasNoSolution()
    {
        // The failure worth printing. Six can be made — two threes — and greedy takes a four,
        // cannot make two from threes, and gives up. Not a worse answer: no answer, to a question
        // that has one. All 97 of its gaps on this coin set are of that kind.
        Assert.Null(Dynamic.GreedyCoins([3, 4], 6));
        Assert.Equal([3, 3], Dynamic.FewestCoins([3, 4], 6));

        var gaps = Dynamic.CoinGaps([3, 4], 200);
        Assert.Equal(97, gaps.Count);
        Assert.All(gaps, gap => Assert.Null(gap.Greedy));
        Assert.Equal(6, gaps[0].Amount);
        Assert.Equal(2, gaps[0].Optimal);
    }

    [Fact]
    public void AndWhereGreedyIsRightItIsAlsoAHundredAndSeventyTimesCheaper()
    {
        // 198p in British coins: the table computes 1,205 cells to reach the answer and greedy
        // makes 7 choices. When the greedy bet is sound, taking it is not a small saving.
        var table = new Counter();
        Dynamic.FewestCoins([1, 2, 5, 10, 20, 50, 100, 200], 198, table);
        var greedy = new Counter();
        var coins = Dynamic.GreedyCoins([1, 2, 5, 10, 20, 50, 100, 200], 198, greedy);

        Assert.Equal(1205, table.Total());
        Assert.Equal(7, greedy.Total());
        Assert.Equal(7, coins!.Count);
        Assert.Equal(198, coins.Sum());
        Assert.Throws<DynamicException>(() => Dynamic.GreedyCoins([], 10));
        Assert.Throws<DynamicException>(() => Dynamic.GreedyCoins([0], 10));
        Assert.Throws<DynamicException>(() => Dynamic.GreedyCoins([1], -1));
    }

    [Fact]
    public void TheRatioRuleCanBeWrongByAFactorOfAHundred()
    {
        // Two items and a capacity of 100: a light one worth 10 per unit weight and a heavy one
        // worth 10 per unit weight that fills the sack. Equal ratios, and greedy takes the light
        // one first and then cannot fit the other. 10 against 1,000.
        var trap = Dynamic.RatioTrap(100);
        Assert.Equal(10, Dynamic.KnapsackGreedy(trap, 100).Value);
        Assert.Equal(1000, Dynamic.KnapsackTable(trap, 100).Packing.Value);

        // And the same rule on the fractional problem is exactly optimal, which is the whole point:
        // nothing about the rule changed, only whether the last choice can be taken in part.
        Assert.Equal(1000, Dynamic.KnapsackFractional(trap, 100));
        Assert.Throws<DynamicException>(() => Dynamic.RatioTrap(1));
    }

    [Fact]
    public void AndOnRandomItemsItLosesTwiceInFiveAndNeverByMuch()
    {
        // 83 losses in 200 instances, and the worst is 22% below optimal. That is the honest shape
        // of the ratio rule: it is wrong often and mildly on ordinary input, and catastrophically
        // on input built to break it — so measuring it on random instances alone would give a
        // reassuring and useless answer.
        var losses = 0;
        var worst = 1.0;
        for (uint seed = 1; seed <= 200; seed += 1)
        {
            var items = Dynamic.RandomItems(12, seed);
            var greedy = Dynamic.KnapsackGreedy(items, 60).Value;
            var optimal = Dynamic.KnapsackTable(items, 60).Packing.Value;
            Assert.True(greedy <= optimal);
            if (greedy < optimal)
            {
                losses += 1;
                worst = Math.Max(worst, optimal / greedy);
            }
        }
        Assert.Equal(83, losses);
        Assert.Equal(1.219, worst, 3);
    }

    [Fact]
    public void AndMemoisedRecursionComputesOnlyWhatTheChoicesCanReach()
    {
        // The table computes every (item, capacity) pair; the memo computes the reachable ones.
        // At capacity 1,000 that is 3,296 against 20,020, and at 5,000 it is the same 3,296
        // against 100,020 — the reachable set is fixed by the weights, so raising the capacity
        // costs the table everything and the memo nothing.
        var items = Dynamic.RandomItems(20, 7);
        var visited = new List<int>();
        var cells = new List<long>();
        foreach (var capacity in new[] { 100, 1000, 5000 })
        {
            var memo = new Counter();
            var run = Dynamic.KnapsackMemo(items, capacity, memo);
            visited.Add(run.Visited);
            var table = new Counter();
            var exact = Dynamic.KnapsackTable(items, capacity, table);
            cells.Add(table.Get("cells"));
            Assert.Equal(exact.Packing.Value, run.Packing.Value);
        }
        Assert.Equal([1266, 3296, 3296], visited);
        Assert.Equal([2020, 20_020, 100_020], cells);

        // Which is the difference between pseudo-polynomial and exponential in practice: the
        // table's size is driven by the numbers in the input and the memo's by the combinatorics.
        // The table's count is exactly items × (capacity + 1) — 20 × 5001 at the largest — so it
        // grows with the magnitude of a number written in the input, not with the input's length.
        Assert.Equal([2020, 20_020, 100_020], new[] { 100, 1000, 5000 }.Select(c => 20L * (c + 1)).ToArray());
        Assert.Equal(visited[1], visited[2]);
    }

    [Theory]
    [InlineData("earliest finish", 1648, 0)]
    [InlineData("earliest start", 1404, 150)]
    [InlineData("shortest", 1624, 23)]
    [InlineData("fewest conflicts", 1647, 1)]
    public void FourPlausibleSchedulingRulesRankedByHowBadlyEachIsWrong(string rule, int total, int shortfalls)
    {
        // Earliest-finish is optimal and the proof is two lines. The others are the rules a
        // reasonable person proposes: earliest-start loses on three instances in four and by a
        // lot, shortest-first loses on one in nine and by a little, and fewest-conflicts loses on
        // exactly one of 200 — which is the most dangerous of the three, because a rule that is
        // almost always right is a rule nobody checks.
        var got = 0;
        var missed = 0;
        for (uint seed = 1; seed <= 200; seed += 1)
        {
            var intervals = Dynamic.RandomIntervals(20, 100, seed);
            var best = Dynamic.Schedule(intervals, "earliest finish").Count;
            var mine = Dynamic.Schedule(intervals, rule).Count;
            Assert.True(mine <= best);
            got += mine;
            if (mine < best) missed += 1;
        }
        Assert.Equal(total, got);
        Assert.Equal(shortfalls, missed);
    }

    [Fact]
    public void AndTheScheduleItReturnsIsActuallyASchedule()
    {
        var intervals = Dynamic.RandomIntervals(20, 100, 1);
        foreach (var rule in Dynamic.ScheduleRules)
        {
            var taken = Dynamic.Schedule(intervals, rule);
            for (var i = 1; i < taken.Count; i += 1) Assert.True(taken[i - 1].End <= taken[i].Start);
        }
        Assert.Throws<DynamicException>(() => Dynamic.Schedule([new Interval(5, 1)]));
        Assert.Throws<DynamicException>(() => Dynamic.Schedule(intervals, "latest finish"));
    }

    [Fact]
    public void AndIntervalsAreComparedByIdentityWhichTheConflictCountDependsOn()
    {
        // The fewest-conflicts rule counts how many other intervals overlap each one, excluding
        // itself — and "itself" is reference identity in both ports. Two intervals with the same
        // endpoints are two intervals, each conflicting with the other. Had Interval been a record
        // here, value equality would have excluded a duplicate from its twin's tally as well as
        // its own, and the conflict order would differ from the TypeScript's on exactly the inputs
        // the random generator produces, which do contain duplicates.
        var twins = new List<Interval> { new(0, 10), new(0, 10), new(20, 30) };
        Assert.NotSame(twins[0], twins[1]);
        Assert.Equal(2, Dynamic.Schedule(twins, "fewest conflicts").Count);
        Assert.Equal(2, Dynamic.Schedule(twins, "earliest finish").Count);

        // And the generator does produce them, which is what makes this more than pedantry: 15 of
        // the 200 seeds the scheduling test uses contain a repeated interval, and at 50 intervals
        // in a span of 100 there are three. Seed 1 is not one of them, which is how this
        // assertion came to be written against the wrong seed and had to be measured instead.
        var withDuplicates = 0;
        for (uint seed = 1; seed <= 200; seed += 1)
        {
            var generated = Dynamic.RandomIntervals(20, 100, seed);
            if (generated.Count != generated.Select(i => (i.Start, i.End)).Distinct().Count()) withDuplicates += 1;
        }
        Assert.Equal(15, withDuplicates);
        var fifty = Dynamic.RandomIntervals(50, 100, 1);
        Assert.Equal(3, fifty.Count - fifty.Select(i => (i.Start, i.End)).Distinct().Count());
    }

    [Fact]
    public void TheQuadraticLongestIncreasingSubsequenceDoesOneHundredSeventyTimesTheWork()
    {
        // 1,999,000 comparisons against 11,459 for the same answer on 2,000 values. The binary
        // version is not a tuned version of the first — it is a different idea about what to
        // remember, and the table version has no route to it.
        var values = Dynamic.RandomValues(2000);
        var quadratic = new Counter();
        var slow = Dynamic.LongestIncreasingQuadratic(values, quadratic);
        var binary = new Counter();
        var fast = Dynamic.LongestIncreasingBinary(values, binary);

        Assert.Equal(85, slow.Length);
        Assert.Equal(85, fast.Length);
        Assert.Equal(1_999_000, quadratic.Total());
        Assert.Equal(11_459, binary.Total());
        Assert.Equal(174.4, (double)quadratic.Total() / binary.Total(), 1);
    }

    [Fact]
    public void AndTheTwoAgreeOnTheLengthWhileReportingDifferentSubsequences()
    {
        // Both are correct: there is more than one longest increasing subsequence, and the two
        // algorithms reconstruct different ones. A test that compared the sequences rather than
        // their lengths would fail for no reason — the quadratic one finds [3,4,5,9] and the
        // binary one [1,2,3,5], both of length four.
        int[] values = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5];
        var quadratic = Dynamic.LongestIncreasingQuadratic(values);
        var binary = Dynamic.LongestIncreasingBinary(values);
        Assert.Equal(4, quadratic.Length);
        Assert.Equal(4, binary.Length);
        Assert.Equal([3, 4, 5, 9], quadratic.Sequence);
        Assert.Equal([1, 2, 3, 5], binary.Sequence);

        // Both sequences are genuinely increasing and genuinely drawn from the input.
        foreach (var sequence in new[] { quadratic.Sequence, binary.Sequence })
        {
            for (var i = 1; i < sequence.Count; i += 1) Assert.True(sequence[i - 1] < sequence[i]);
            Assert.All(sequence, value => Assert.Contains(value, values));
        }

        Assert.Equal(0, Dynamic.LongestIncreasingQuadratic([]).Length);
        Assert.Equal(0, Dynamic.LongestIncreasingBinary([]).Length);
    }
}

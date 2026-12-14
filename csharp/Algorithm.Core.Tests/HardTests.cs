using Xunit;

namespace Algorithm.Tests;

/// <summary>
/// The problems with no fast algorithm, ported — every count identical, one printed digit not.
/// </summary>
/// <remarks>
/// <para>
/// The whole probe diffed clean except one line, and that line is worth the paragraph. The greedy
/// trap at k = 16 takes 34 vertices against an optimum of 16; 34/16 is exactly 2.125, and
/// JavaScript's <c>toFixed(2)</c> prints 2.13 while .NET's <c>F2</c> prints 2.12. Same count, same
/// ratio, different digit — because .NET rounds a midpoint to even and JavaScript rounds it away
/// from zero. This is the second time that difference has shown up in the port (the first was
/// <c>Math.round</c> in the graph generator), and it is the kind that survives every test until
/// the one input that lands exactly on a half.
/// </para>
/// <para>
/// Three orderings had to be preserved by hand, because <c>Map</c> and <c>Set</c> iterate in
/// insertion order by specification and <c>Dictionary</c> and <c>HashSet</c> promise nothing: the
/// greedy cover's degree tally, the random formula's literals, and the clause order DPLL branches
/// on. Getting any of them wrong would have changed some node counts and left most of them alone.
/// </para>
/// </remarks>
public class HardTests
{
    [Fact]
    public void DpllBeatsTheTruthTableByAFactorOfFourteenHundred()
    {
        // At 20 variables brute force checks a million assignments and DPLL makes 12 decisions.
        // The decisions are the whole story: unit propagation deduced the other eight variables,
        // and a deduction is not a branch. This is why an industrial solver handles a million
        // variables that a truth table cannot reach at thirty.
        var small = Hard.RandomFormula(10, 40);
        var brute = new Counter();
        var dpll = new Counter();
        Assert.True(Hard.SatBruteForce(small, brute).Satisfiable);
        Assert.True(Hard.SatDpll(small, dpll).Satisfiable);
        Assert.Equal(936, brute.Total());
        Assert.Equal(336, dpll.Total());
        Assert.Equal(8, dpll.Get("nodes"));
        Assert.Equal(7, dpll.Get("decisions"));
        Assert.Equal(15, dpll.Get("propagations"));

        var bigger = Hard.RandomFormula(20, 80);
        var bruteBig = new Counter();
        var dpllBig = new Counter();
        Assert.True(Hard.SatBruteForce(bigger, bruteBig).Satisfiable);
        var found = Hard.SatDpll(bigger, dpllBig);
        Assert.True(found.Satisfiable);
        Assert.Equal(1_763_989, bruteBig.Total());
        Assert.Equal(1275, dpllBig.Total());
        Assert.Equal(13, dpllBig.Get("nodes"));
        Assert.Equal(12, dpllBig.Get("decisions"));
        Assert.Equal(28, dpllBig.Get("propagations"));
        Assert.Equal(1383.5, (double)bruteBig.Total() / dpllBig.Total(), 1);

        // And the assignment it returns is checked rather than trusted.
        Assert.True(Hard.Satisfies(bigger, found.Assignment!));
        Assert.Throws<HardException>(() => Hard.SatBruteForce(Hard.RandomFormula(25, 100)));
        Assert.Throws<HardException>(() => Hard.RandomFormula(2, 4));
    }

    [Theory]
    [InlineData(2.0, 1.00, 16.1)]
    [InlineData(4.0, 0.84, 43.7)]
    [InlineData(4.26, 0.64, 59.2)]
    [InlineData(4.5, 0.52, 58.7)]
    [InlineData(6.0, 0.00, 37.3)]
    public void AndTheHardestInstancesAreAtTheCliffEdgeRatherThanBeyondIt(
        double ratio, double satisfiable, double meanNodes)
    {
        // The phase transition, measured: the satisfiable fraction falls from 1.00 to 0.00 across a
        // clause-to-variable ratio of 2 to 6, and the search cost peaks *in the middle* — 59.2
        // nodes at 4.26 against 37.3 at 6.0, where every instance is unsatisfiable and a solver
        // proves it quickly. More constraints make a problem harder until they make it easy, and
        // the peak sits where the answer is least predictable.
        var sat = 0;
        long nodes = 0;
        for (uint seed = 1; seed <= 50; seed += 1)
        {
            var formula = Hard.RandomFormula(30, (int)Math.Floor(30 * ratio + 0.5), seed);
            var counter = new Counter();
            if (Hard.SatDpll(formula, counter).Satisfiable) sat += 1;
            nodes += counter.Get("nodes");
        }
        Assert.Equal(satisfiable, sat / 50.0, 2);
        Assert.Equal(meanNodes, nodes / 50.0, 1);
    }

    [Fact]
    public void AGraphColouringIsSolvedByAProgramThatHasNeverHeardOfGraphs()
    {
        // The reduction, performed. K4 needs four colours, and the SAT solver — which knows only
        // about variables and clauses — says so: 12 variables and 34 clauses for the three-colour
        // question, unsatisfiable, and the four-colour question satisfiable with an assignment
        // that reads back as a proper colouring.
        var k4 = Hard.CompleteGraph(4);
        var three = Hard.ColouringAsSat(k4, 3);
        Assert.Equal(12, three.Variables);
        Assert.Equal(34, three.Clauses.Count);
        Assert.False(Hard.SatDpll(three).Satisfiable);

        var four = Hard.SatDpll(Hard.ColouringAsSat(k4, 4));
        Assert.True(four.Satisfiable);
        Assert.True(Hard.IsProperColouring(k4, Hard.ColouringFrom(four.Assignment!, 4, 4)));
        Assert.Throws<HardException>(() => Hard.ColouringAsSat(k4, 0));
    }

    [Theory]
    [InlineData(3, false)]
    [InlineData(4, true)]
    [InlineData(5, false)]
    [InlineData(6, true)]
    [InlineData(7, false)]
    public void AndTheParityOfACycleComesOutOfTheSameMachinery(int nodes, bool twoColourable)
    {
        // A cycle is two-colourable exactly when its length is even. Nothing in the solver knows
        // that; it falls out of the clauses. Which is the point of a reduction: the theorem about
        // odd cycles is not needed, only the translation.
        Assert.Equal(twoColourable, Hard.SatDpll(Hard.ColouringAsSat(Hard.CycleGraph(nodes), 2)).Satisfiable);
    }

    [Fact]
    public void TheTwoApproximationIsWorseThanTheRuleWithNoGuaranteeAtAll()
    {
        // On a graph of 18 nodes and 34 edges: the exact answer is 8, the provable
        // 2-approximation returns 14, and greedy-by-degree — which guarantees nothing — returns 8.
        // The algorithm with the theorem is the one that does badly, because the theorem is about
        // the worst case and this is not it.
        var graph = Hard.RandomSimpleGraph(18, 0.2);
        var exactCounter = new Counter();
        var matchingCounter = new Counter();
        var greedyCounter = new Counter();
        var exact = Hard.VertexCoverExact(graph, exactCounter);
        var matching = Hard.VertexCoverMatching(graph, matchingCounter);
        var greedy = Hard.VertexCoverGreedy(graph, greedyCounter);

        Assert.Equal(34, graph.Edges.Count);
        Assert.Equal(8, exact.Count);
        Assert.Equal(14, matching.Count);
        Assert.Equal(8, greedy.Count);
        Assert.True(Hard.IsCover(graph, exact));
        Assert.True(Hard.IsCover(graph, matching));
        Assert.True(Hard.IsCover(graph, greedy));

        // And the cost of the exact answer: 98,632 subsets examined against 34 edge inspections
        // and 115. Knowing the answer costs three orders of magnitude more than approximating it.
        Assert.Equal(98_632, exactCounter.Total());
        Assert.Equal(34, matchingCounter.Total());
        Assert.Equal(115, greedyCounter.Total());
        Assert.Throws<HardException>(() => Hard.VertexCoverExact(Hard.CompleteGraph(23)));
    }

    [Fact]
    public void AndTheGuaranteeIsTightWhileTheGuaranteelessRuleStaysWithinSeventeenPercent()
    {
        // Over 30 random graphs the matching cover hits exactly 2.000 — the bound is attained, not
        // merely respected — and greedy never exceeds 1.167. Both facts matter: the proof is not
        // pessimism, and it is also not a ranking.
        var worstMatching = 0.0;
        var worstGreedy = 0.0;
        for (uint seed = 1; seed <= 30; seed += 1)
        {
            var graph = Hard.RandomSimpleGraph(14, 0.25, seed);
            var exact = Math.Max(Hard.VertexCoverExact(graph).Count, 1);
            worstMatching = Math.Max(worstMatching, (double)Hard.VertexCoverMatching(graph).Count / exact);
            worstGreedy = Math.Max(worstGreedy, (double)Hard.VertexCoverGreedy(graph).Count / exact);
        }
        Assert.Equal(2.000, worstMatching, 3);
        Assert.Equal(1.167, worstGreedy, 3);
    }

    [Theory]
    [InlineData(2, 1)]
    [InlineData(4, 4)]
    [InlineData(6, 8)]
    [InlineData(8, 12)]
    [InlineData(10, 17)]
    [InlineData(12, 23)]
    [InlineData(16, 34)]
    [InlineData(20, 46)]
    public void ButGreedyCanBeMadeToLoseByAsMuchAsYouLike(int k, int greedySize)
    {
        // The instance built for it. The k left-hand vertices cover every edge — that is the
        // construction, so the optimum is known without searching — and greedy prefers the
        // high-degree right-hand groups one after another. The ratio climbs 0.50, 1.00, 1.33,
        // 1.50, 1.70, 1.92, 2.12, 2.30: the harmonic series, which has no bound.
        var graph = Hard.GreedyTrap(k);
        var cover = Hard.VertexCoverGreedy(graph);
        Assert.Equal(greedySize, cover.Count);
        Assert.True(Hard.IsCover(graph, cover));
        Assert.True(Hard.IsCover(graph, [.. Enumerable.Range(0, k)]));
        Assert.Throws<HardException>(() => Hard.GreedyTrap(1));
    }

    [Fact]
    public void AndAtKSixteenTheRatioIsExactlyTwoPointOneTwoFiveWhichTheTwoLanguagesPrintDifferently()
    {
        // The one line of the probe that did not diff clean, and it is not about algorithms at all.
        // 34/16 is exactly 2.125. JavaScript's toFixed(2) gives "2.13" and .NET's F2 gives "2.12",
        // because .NET rounds a midpoint to even and JavaScript rounds it away from zero. The
        // count is the same, the ratio is the same, and only the rendering differs — which is the
        // sort of difference that survives every test until an input lands exactly on a half.
        var cover = Hard.VertexCoverGreedy(Hard.GreedyTrap(16));
        Assert.Equal(34, cover.Count);
        Assert.Equal(2.125, cover.Count / 16.0);
        var ratio = cover.Count / 16.0;
        var invariant = System.Globalization.CultureInfo.InvariantCulture;
        Assert.Equal("2.12", ratio.ToString("F2", invariant));

        // And this is the rounding JavaScript applied, reproduced explicitly, which is how the
        // two digits are shown to come from one number rather than from two measurements.
        Assert.Equal("2.13", Math.Round(ratio, 2, MidpointRounding.AwayFromZero).ToString("F2", invariant));
        Assert.Equal(2, Math.Round(2.5, MidpointRounding.ToEven));
        Assert.Equal(3, Math.Round(2.5, MidpointRounding.AwayFromZero));
    }

    [Fact]
    public void TheWorstArmedTspHeuristicIsTheBestOne()
    {
        // Ten cities, 362,880 tours enumerated for the exact answer of 290.6. Nearest-neighbour —
        // which has a guarantee — comes in 7.1% over. 2-opt, which guarantees nothing beyond
        // "cannot be improved by reversing a segment", finds the optimum exactly.
        var points = Hard.RandomPoints(10);
        var counter = new Counter();
        var exact = Hard.TourExact(points, counter);
        var nearest = Hard.TourNearest(points);
        var twoOpt = Hard.TourTwoOpt(points);

        Assert.Equal(362_880, counter.Total());
        Assert.Equal(290.6, Hard.TourLength(points, exact), 1);
        Assert.Equal(311.2, Hard.TourLength(points, nearest), 1);
        Assert.Equal(Hard.TourLength(points, exact), Hard.TourLength(points, twoOpt), 6);
        Assert.Equal(7.1, (Hard.TourLength(points, nearest) / Hard.TourLength(points, exact) - 1) * 100, 1);
        Assert.Throws<HardException>(() => Hard.TourExact(Hard.RandomPoints(12)));
    }

    [Fact]
    public void AndTheStartingTourMattersInTheDirectionNobodyExpects()
    {
        // 60 cities. Started from the nearest-neighbour tour, 2-opt reaches 680.7; started from the
        // cities in arbitrary order — 0, 1, 2, … — it reaches 646.7, which is 5% *shorter*. The
        // better starting point gives the worse answer, because a good tour is already in a deep
        // local basin and 2-opt cannot climb out of it.
        var points = Hard.RandomPoints(60, 3);
        var fromNearest = Hard.TourLength(points, Hard.TourTwoOpt(points));
        var fromArbitrary = Hard.TourLength(points, Hard.TourTwoOpt(points, [.. Enumerable.Range(0, 60)]));

        Assert.Equal(680.7, fromNearest, 1);
        Assert.Equal(646.7, fromArbitrary, 1);
        Assert.True(fromArbitrary < fromNearest);
        Assert.Equal(-5.0, (fromArbitrary / fromNearest - 1) * 100, 1);
    }

    [Theory]
    [InlineData(6, 4, 46_656, 894)]
    [InlineData(7, 40, 823_543, 3584)]
    [InlineData(8, 92, 16_777_216, 15_720)]
    public void PruningChangesTheBaseAndNotTheExponent(int n, long solutions, long brute, long backtracking)
    {
        // Eight queens: 16,777,216 placements unpruned — n to the n, exactly, because the unpruned
        // search tries every square in every row — against 15,720 when a placement is rejected the
        // moment it conflicts. A factor of 1,067, and both are still exponential.
        var bruteCounter = new Counter();
        var smartCounter = new Counter();
        Assert.Equal(solutions, Hard.QueensBruteForce(n, bruteCounter));
        Assert.Equal(solutions, Hard.QueensBacktracking(n, smartCounter));
        Assert.Equal(brute, bruteCounter.Total());
        Assert.Equal((long)Math.Pow(n, n), bruteCounter.Total());
        Assert.Equal(backtracking, smartCounter.Total());
        Assert.Throws<HardException>(() => Hard.QueensBruteForce(9));
    }

    [Fact]
    public void AndTheExponentIsStillThereFourSizesLater()
    {
        // 72,378 placements at n = 9 and 10,103,868 at n = 12: a factor of 140 for three more
        // queens. Pruning bought a smaller base, which buys sizes, not the problem.
        var counts = new[] { 9, 10, 11, 12 }.Select(n =>
        {
            var counter = new Counter();
            Hard.QueensBacktracking(n, counter);
            return counter.Total();
        }).ToArray();

        Assert.Equal([72_378, 348_150, 1_806_706, 10_103_868], counts);
        Assert.Equal(139.6, (double)counts[3] / counts[0], 1);

        // And what the unpruned search would have cost at 12, for scale: 12^12 is 8,916,100,448,256,
        // which is 882,444 times the pruned count.
        Assert.Equal(8_916_100_448_256, (long)Math.Pow(12, 12));
        Assert.Equal(882_444, (long)Math.Round(Math.Pow(12, 12) / counts[3]));
    }
}

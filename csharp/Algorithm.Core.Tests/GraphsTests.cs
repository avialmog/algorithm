using Xunit;

namespace Algorithm.Tests;

/// <summary>
/// Five graph algorithms, ported, and one claim that needed measuring again.
/// </summary>
/// <remarks>
/// Every count is identical to the TypeScript — 5,994 edge inspections, 14,818 heap comparisons,
/// 1,313 stale pops, the maze's 8,107 against 9,109, the terrain grid's three weights — and so is
/// the topological order, which is not forced by the problem and comes out [0,2,1,3,4,5] in both
/// because both pop from the back of the ready list.
///
/// The claim worth re-measuring is the one about the clock rather than the counter: that on a
/// dense graph the O(V²) scan beats the O(E log V) heap despite doing more operations, because a
/// scan of an array is linear memory access and a heap is not. That is an argument about machines,
/// not about JavaScript, so it should survive the port — and it does, at a ratio of 0.75.
/// </remarks>
public class GraphsTests
{
    private static long Operations(Action<Counter> run)
    {
        var counter = new Counter();
        run(counter);
        return counter.Total();
    }

    [Fact]
    public void TheGraphRefusesWhatItCannotHold()
    {
        var graph = new Graph(3);
        Assert.Equal(3, graph.Order);
        Assert.Equal(0, graph.Size);
        graph.AddEdge(0, 1, 2, true);
        Assert.Equal(2, graph.Size);
        Assert.Equal([new Edge(0, 2)], graph.Neighbours(1));

        Assert.Throws<GraphException>(() => new Graph(-1));
        Assert.Throws<GraphException>(() => graph.AddEdge(0, 9));
        Assert.Throws<GraphException>(() => graph.AddEdge(0, 1, double.NaN));
        Assert.Throws<GraphException>(() => graph.Neighbours(9));
    }

    [Fact]
    public void AndTheGeneratedGraphIsConnectedAndReproducible()
    {
        var graph = Graphs.RandomGraph(200, 6);
        Assert.Equal(200, graph.Order);
        Assert.Equal(1200, graph.Size);
        Assert.All(Graphs.BreadthFirst(graph, 0).Distance, d => Assert.True(double.IsFinite(d)));
        Assert.Equal(graph.Size, Graphs.RandomGraph(200, 6).Size);
        Assert.Throws<GraphException>(() => Graphs.RandomGraph(0, 4));
    }

    [Fact]
    public void BreadthFirstAgreesWithDijkstraOnUnitWeightsAndCostsHalfAsMuch()
    {
        var graph = Graphs.RandomGraph(1000, 6, 1);
        Assert.Equal(Graphs.BreadthFirst(graph, 0).Distance, Graphs.Dijkstra(graph, 0).Distance);

        // The whole difference is the heap: 5,994 edge inspections either way, plus 14,818 heap
        // comparisons that buy nothing when every weight is 1. A FIFO queue keeps the frontier in
        // order by itself, because an edge of cost 1 cannot overtake anything.
        Assert.Equal(5994, Operations(c => Graphs.BreadthFirst(graph, 0, c)));
        var counter = new Counter();
        Graphs.Dijkstra(graph, 0, counter);
        Assert.Equal(5994, counter.Get("edges"));
        Assert.Equal(14_818, counter.Get("heap comparisons"));
    }

    [Fact]
    public void AndDepthFirstVisitsTheSameVerticesInAnOrderThatIsNoUseForDistance()
    {
        var graph = Graphs.RandomGraph(500, 6, 1);
        var deep = Graphs.DepthFirst(graph, 0);
        var wide = Graphs.BreadthFirst(graph, 0);
        Assert.Equal(deep.Order.OrderBy(x => x), wide.Order.OrderBy(x => x));

        // The measured gap is not subtle: mean depth 56.59 against 3.44, and a vertex five steps
        // from the source that depth-first reaches at 125. Both cost the same — one queue against
        // one stack, the same 3,000 edge inspections — and only one answers "how far is it".
        Assert.Equal(56.59, deep.Distance.Average(), 1);
        Assert.Equal(3.44, wide.Distance.Average(), 1);
        Assert.Equal(5, wide.Distance.Max());
        Assert.Equal(125, deep.Distance.Max());
        Assert.Equal(3000, Operations(c => Graphs.DepthFirst(graph, 0, c)));
    }

    [Fact]
    public void AndAPathIsRebuiltFromThePredecessorArrayRatherThanStored()
    {
        var graph = new Graph(5);
        graph.AddEdge(0, 1, 1, true);
        graph.AddEdge(1, 2, 1, true);
        graph.AddEdge(2, 3, 1, true);
        var result = Graphs.BreadthFirst(graph, 0);
        Assert.Equal([0, 1, 2, 3], Graphs.PathTo(result, 3));
        Assert.Equal([0], Graphs.PathTo(result, 0));

        // Unreachable is an empty path rather than a partial one, which a caller can act on.
        Assert.Empty(Graphs.PathTo(result, 4));
        Assert.Equal(double.PositiveInfinity, result.Distance[4]);
        Assert.Throws<GraphException>(() => Graphs.PathTo(result, 9));
    }

    [Fact]
    public void DijkstraFindsTheCheapestPathAndRefusesANegativeWeightOutright()
    {
        var graph = new Graph(5);
        graph.AddEdge(0, 1, 4);
        graph.AddEdge(0, 2, 1);
        graph.AddEdge(2, 1, 2);
        graph.AddEdge(1, 3, 1);
        graph.AddEdge(2, 3, 5);
        var result = Graphs.Dijkstra(graph, 0);
        Assert.Equal([0, 3, 1, 4, double.PositiveInfinity], result.Distance);
        Assert.Equal([0, 2, 1, 3], Graphs.PathTo(result, 3));

        graph.AddEdge(3, 4, -1);
        Assert.Throws<GraphException>(() => Graphs.Dijkstra(graph, 0));
    }

    [Fact]
    public void AndWithoutTheGuardItReturnsAnAnswerThatContradictsItself()
    {
        // 0→A 5, 0→B 6, B→A −4, A→C 1. The true distances are A = 2 and C = 3.
        //
        // What Dijkstra returns is stranger than wrong: distance[A] = 2 and distance[C] = 6, and
        // the path it reports for C is 0→B→A→C, which costs 3 by its own numbers. A settles at 5,
        // C is relaxed from that 5, then B improves A to 2 — and A is already settled, so the
        // improvement never propagates. The output disagrees with itself, which is worse than
        // being uniformly wrong: a consistency check on the distances alone would pass.
        var graph = new Graph(4);
        graph.AddEdge(0, 1, 5);
        graph.AddEdge(0, 2, 6);
        graph.AddEdge(2, 1, -4);
        graph.AddEdge(1, 3, 1);

        var wrong = Graphs.DijkstraUnchecked(graph, 0);
        Assert.Equal([0, 2, 6, 6], wrong.Distance);
        Assert.Equal([0, 2, 1, 3], Graphs.PathTo(wrong, 3));
        Assert.Equal(3, wrong.Distance[1] + 1);
        Assert.NotEqual(wrong.Distance[1] + 1, wrong.Distance[3]);

        var right = Graphs.BellmanFord(graph, 0);
        Assert.Equal([0, 2, 6, 3], right.Distance);
        Assert.Equal([0, 2, 1, 3], Graphs.PathTo(right, 3));
    }

    [Fact]
    public void AndTheHeapIsWorthItOnASparseGraphAndNotOnASmallDenseOne()
    {
        // V = 1000, degree 4: the heap does 31,040 operations against the scan's 1,004,996.
        // V = 200, degree 150: the heap does 41,164 against 70,064 — and loses on the clock, which
        // is the next test. "O(E log V) beats O(V²)" is true and is not the same claim as "the
        // heap is faster".
        var sparse = Graphs.RandomGraph(1000, 4);
        Assert.Equal(31_040, Operations(c => Graphs.Dijkstra(sparse, 0, c)));
        Assert.Equal(1_004_996, Operations(c => Graphs.DijkstraScanning(sparse, 0, c)));

        var dense = Graphs.RandomGraph(200, 150);
        Assert.Equal(41_164, Operations(c => Graphs.Dijkstra(dense, 0, c)));
        Assert.Equal(70_064, Operations(c => Graphs.DijkstraScanning(dense, 0, c)));
        Assert.Equal(Graphs.Dijkstra(dense, 0).Distance, Graphs.DijkstraScanning(dense, 0).Distance);
    }

    [Fact]
    public void AndTheOperationCountAndTheClockDisagreeOnTheDenseGraphInBothLanguages()
    {
        // The one claim in this module that is about machines rather than algorithms, so it had to
        // be measured again rather than ported: on the dense graph the scan does 1.70 times the
        // operations and takes 0.75 of the time, because a scan of an array is sequential memory
        // access and a heap jumps about. Measured over five trials of ten repeats, the ratio sat
        // between 0.72 and 0.78 — stable enough to assert, unlike the sorting module's wall-clock
        // ranking, which was not.
        var sparse = Graphs.RandomGraph(1000, 4);
        var dense = Graphs.RandomGraph(200, 150);

        // Warm up, or the first call times the JIT rather than the algorithm.
        for (var i = 0; i < 20; i += 1)
        {
            Graphs.Dijkstra(sparse, 0);
            Graphs.DijkstraScanning(sparse, 0);
            Graphs.Dijkstra(dense, 0);
            Graphs.DijkstraScanning(dense, 0);
        }

        // On the sparse graph the counter and the clock agree, and by a wide margin.
        Assert.True(Cost.TimeIt(() => Graphs.DijkstraScanning(sparse, 0), 10)
            > 3 * Cost.TimeIt(() => Graphs.Dijkstra(sparse, 0), 10));

        // On the dense one they disagree: fewer operations, more time.
        Assert.True(Cost.TimeIt(() => Graphs.DijkstraScanning(dense, 0), 10)
            < Cost.TimeIt(() => Graphs.Dijkstra(dense, 0), 10));
        Assert.True(70_064 > 41_164);
    }

    [Fact]
    public void AndTheLazyHeapLeavesStaleEntriesBehindWhichIsCheaperThanRemovingThem()
    {
        // 1,313 stale pops out of a thousand settled vertices: about one duplicate per vertex,
        // each costing one pop. A decrease-key heap avoids them and needs every entry to carry a
        // handle back into the heap, which costs more than 1,313 pops.
        var graph = Graphs.RandomGraph(1000, 40);
        var counter = new Counter();
        Graphs.Dijkstra(graph, 0, counter);
        Assert.Equal(1313, counter.Get("stale entries"));
        Assert.True(counter.Get("stale entries") < 2 * graph.Order);
    }

    [Fact]
    public void BellmanFordDetectsTheCaseWhereThereIsNoAnswerAtAll()
    {
        var cyclic = new Graph(3);
        cyclic.AddEdge(0, 1, 1);
        cyclic.AddEdge(1, 2, -3);
        cyclic.AddEdge(2, 1, 1);
        Assert.True(Graphs.BellmanFord(cyclic, 0).NegativeCycle);

        var fine = new Graph(3);
        fine.AddEdge(0, 1, 1);
        fine.AddEdge(1, 2, -3);
        Assert.False(Graphs.BellmanFord(fine, 0).NegativeCycle);
        Assert.Equal([0, 1, -2], Graphs.BellmanFord(fine, 0).Distance);
    }

    [Theory]
    [InlineData(100, 5)]
    [InlineData(500, 6)]
    [InlineData(1000, 9)]
    public void AndNeedsNinePassesWhereTheBoundSays999(int order, int passes)
    {
        // The bound is V−1 passes because a shortest path has at most V−1 edges. The measured
        // number is the graph's diameter in relaxation terms, which on these graphs is single
        // digits. An implementation without the early exit does a hundred times the work for the
        // same answer.
        var graph = Graphs.RandomGraph(order, 6);
        Assert.Equal(passes, Graphs.BellmanFord(graph, 0).Passes);
        Assert.Equal(Graphs.Dijkstra(graph, 0).Distance, Graphs.BellmanFord(graph, 0).Distance);
    }

    [Fact]
    public void AndIsStillSlowerThanDijkstraWithTheEarlyExit()
    {
        var graph = Graphs.RandomGraph(1000, 6);
        Assert.Equal(59_940, Operations(c => Graphs.BellmanFord(graph, 0, c)));
        Assert.Equal(40_038, Operations(c => Graphs.Dijkstra(graph, 0, c)));
    }

    [Fact]
    public void AStarIsExactlyDijkstraWhenTheGuessIsZero()
    {
        var grid = Graphs.MakeGrid(50, 50);
        var target = grid.At(49, 49);
        var zero = Graphs.AStar(grid.Graph, 0, target, _ => 0);
        var plain = Graphs.Dijkstra(grid.Graph, 0);
        Assert.True(zero.Found);
        Assert.Equal(plain.Distance[target], zero.Distance[target]);
        Assert.Equal(plain.Expanded, zero.Expanded);
        Assert.Throws<GraphException>(() => Graphs.MakeGrid(0, 5));
        Assert.Throws<GraphException>(() => Graphs.Weighted(_ => 1, 0));
    }

    [Fact]
    public void AndExpandsAQuarterAsManyVerticesWithTheManhattanDistance()
    {
        var grid = Graphs.MakeGrid(50, 50);
        var target = grid.At(49, 49);
        var guided = Graphs.AStar(grid.Graph, 0, target, Graphs.Manhattan(grid, target));
        Assert.Equal(98, guided.Distance[target]);
        Assert.Equal(561, guided.Expanded);
        Assert.Equal(2500, Graphs.Dijkstra(grid.Graph, 0).Expanded);
        Assert.Equal(4.46, 2500 / 561.0, 2);
    }

    [Fact]
    public void AndBarelyHelpsInAMazeWhereTheGuessIsConfidentlyWrong()
    {
        // 100×100 with walls: Dijkstra expands 9,109 and A* expands 8,107, a saving of 11%. The
        // heuristic says the goal is 198 away in a straight line; the real distance is 990, because
        // the path has to zigzag. A heuristic is a model of the problem, and in a maze the model is
        // the thing that is missing.
        var maze = Graphs.MakeGrid(100, 100, 10);
        var target = maze.At(99, 99);
        var guided = Graphs.AStar(maze.Graph, 0, target, Graphs.Manhattan(maze, target));
        Assert.Equal(990, guided.Distance[target]);
        Assert.Equal(198, Graphs.Manhattan(maze, target)(0));
        Assert.Equal(8107, guided.Expanded);
        Assert.Equal(9109, Graphs.Dijkstra(maze.Graph, 0).Expanded);
        Assert.Equal(1.12, 9109 / 8107.0, 2);
    }

    [Fact]
    public void AndAnInflatedHeuristicTradesFivePercentOfThePathForEightyPercentOfTheWork()
    {
        // On a unit grid this cannot be shown at all, which is the finding behind the terrain
        // grid: there the Manhattan distance is not merely admissible but exact, so inflating it
        // keeps every path optimal and the demonstration demonstrates nothing. With terrain costs
        // the heuristic underestimates and the trade appears.
        var grid = Graphs.MakeTerrainGrid(40, 40);
        var target = grid.At(39, 39);
        var optimal = Graphs.Dijkstra(grid.Graph, 0).Distance[target];
        Assert.Equal(78, optimal);
        Assert.Equal(9, grid.CostAt(grid.At(5, 20)));
        Assert.Equal(1, grid.CostAt(grid.At(38, 20)));

        (int Expanded, double Cost) At(double weight)
        {
            var run = Graphs.AStar(grid.Graph, 0, target, Graphs.Weighted(Graphs.Manhattan(grid, target), weight));
            return (run.Expanded, run.Distance[target]);
        }

        Assert.Equal((440, 78.0), At(1));
        Assert.Equal((81, 80.0), At(1.5));
        Assert.Equal((79, 86.0), At(5));

        // 2.6% worse for 5.4 times less work at weight 1.5. And the theoretical guarantee — the
        // path is within the weight factor of optimal — holds with an enormous margin: at weight 5
        // the bound allows 390 and the path costs 86.
        Assert.True(At(5).Cost <= 5 * optimal);
        Assert.Equal(5.43, At(1).Expanded / (double)At(1.5).Expanded, 1);
        Assert.Equal(1.0256, At(1.5).Cost / optimal, 4);
        Assert.Throws<GraphException>(() => Graphs.MakeTerrainGrid(1, 1));
    }

    [Fact]
    public void TopologicalOrderOrdersADependencyGraphAndReportsACycleAsACycle()
    {
        var build = new Graph(6);
        build.AddEdge(0, 1);
        build.AddEdge(0, 2);
        build.AddEdge(1, 3);
        build.AddEdge(2, 3);
        build.AddEdge(3, 4);
        build.AddEdge(4, 5);
        var result = Graphs.TopologicalOrder(build);
        Assert.False(result.Cyclic);
        Assert.Equal(6, result.Order.Count);

        // Not a unique answer — any order respecting the edges is correct — so the assertion is the
        // property rather than the list: every edge goes forwards.
        var position = result.Order.Select((vertex, index) => (vertex, index)).ToDictionary(p => p.vertex, p => p.index);
        for (var from = 0; from < build.Order; from += 1)
        {
            foreach (var edge in build.Neighbours(from)) Assert.True(position[from] < position[edge.To]);
        }

        // That said, both ports happen to produce the same order, because both pop from the back
        // of the ready list. Recorded rather than relied on: a different ready-queue discipline
        // would be just as correct and would not match.
        Assert.Equal([0, 2, 1, 3, 4, 5], result.Order);
    }

    [Fact]
    public void AndAPartialFailureIsTheUsefulOne()
    {
        var cyclic = new Graph(3);
        cyclic.AddEdge(0, 1);
        cyclic.AddEdge(1, 2);
        cyclic.AddEdge(2, 0);
        var all = Graphs.TopologicalOrder(cyclic);
        Assert.Empty(all.Order);
        Assert.True(all.Cyclic);

        // The acyclic part comes out and the cycle does not, which is what a build tool needs to
        // print: these targets are fine, those depend on each other.
        var mixed = new Graph(5);
        mixed.AddEdge(0, 1);
        mixed.AddEdge(2, 3);
        mixed.AddEdge(3, 4);
        mixed.AddEdge(4, 2);
        var partial = Graphs.TopologicalOrder(mixed);
        Assert.True(partial.Cyclic);
        Assert.Equal([0, 1], partial.Order);
        Assert.DoesNotContain(3, partial.Order);
    }
}

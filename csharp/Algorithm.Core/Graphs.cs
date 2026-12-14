namespace Algorithm;

/// <summary>
/// Graphs: the data structure most real problems turn out to be.
/// </summary>
/// <remarks>
/// <para>
/// A road network, a dependency tree, a social network, a state space, a set of exchange rates, a
/// pipeline of jobs — all of them are vertices and edges, and the reason graph algorithms are
/// worth learning once is that they then apply to all of those at once.
/// </para>
/// <para>
/// Everything here takes an explicit priority queue or scan so that the cost is visible. A
/// Dijkstra built on <c>PriorityQueue&lt;TElement, TPriority&gt;</c> — which .NET has and
/// JavaScript does not — would be shorter and would have no measurable cost at all, which is the
/// reason this port writes the heap out as the TypeScript does. Using the library type is the
/// right choice in production and the wrong one in a lesson about what the heap costs.
/// </para>
/// </remarks>
public class GraphException : Exception
{
    public GraphException(string message) : base(message) { }
}

/// <summary>One edge: where it goes and what it costs.</summary>
public readonly record struct Edge(int To, double Weight);

/// <summary>
/// A graph as an adjacency list: one list of edges per vertex.
/// </summary>
/// <remarks>
/// The other representation is a matrix, and the choice is the first performance decision in any
/// graph program: a list costs O(V + E) space and makes "every neighbour of v" instant, a matrix
/// costs O(V²) and makes "is there an edge from u to v" instant. A road network has about four
/// edges per junction, so a matrix for a city of a million junctions would be a trillion entries
/// of which four million are used.
/// </remarks>
public sealed class Graph
{
    public Graph(int order)
    {
        if (order < 0) throw new GraphException($"{order} is not a vertex count");
        Order = order;
        Adjacency = new List<Edge>[order];
        for (var i = 0; i < order; i += 1) Adjacency[i] = [];
    }

    public int Order { get; }
    public List<Edge>[] Adjacency { get; }

    public Graph AddEdge(int from, int to, double weight = 1, bool both = false)
    {
        foreach (var vertex in new[] { from, to })
        {
            if (vertex < 0 || vertex >= Order) throw new GraphException($"no vertex {vertex} in a graph of {Order}");
        }
        if (!double.IsFinite(weight)) throw new GraphException($"{weight} is not a weight");
        Adjacency[from].Add(new Edge(to, weight));
        if (both) Adjacency[to].Add(new Edge(from, weight));
        return this;
    }

    public int Size => Adjacency.Sum(edges => edges.Count);

    public IReadOnlyList<Edge> Neighbours(int vertex)
    {
        if (vertex < 0 || vertex >= Order) throw new GraphException($"no vertex {vertex}");
        return Adjacency[vertex];
    }
}

/// <summary>What a search found.</summary>
/// <param name="Distance">Cost to each vertex, infinity where unreachable.</param>
/// <param name="From">The vertex each one was reached from, −1 for the source and the unreachable.</param>
/// <param name="Order">The order vertices were settled in, which is what distinguishes these algorithms.</param>
/// <param name="Expanded">How many vertices were taken off the frontier and expanded.</param>
public record SearchResult(double[] Distance, int[] From, List<int> Order, int Expanded);

/// <summary>A search that was looking for something in particular.</summary>
public sealed record TargetedResult(double[] Distance, int[] From, List<int> Order, int Expanded, bool Found)
    : SearchResult(Distance, From, Order, Expanded);

/// <summary>Bellman–Ford also reports what Dijkstra cannot.</summary>
/// <param name="NegativeCycle">True if a cycle of negative total weight is reachable, in which case there is no answer.</param>
/// <param name="Passes">How many passes it took before nothing changed, which is usually far below V−1.</param>
public sealed record BellmanFordResult(
    double[] Distance, int[] From, List<int> Order, int Expanded, bool NegativeCycle, int Passes)
    : SearchResult(Distance, From, Order, Expanded);

/// <summary>A binary heap, written out because Dijkstra's cost is mostly this.</summary>
public sealed class MinHeap
{
    private readonly List<(double Key, int Value)> items = [];
    private readonly Counter? counter;

    public MinHeap(Counter? counter = null) => this.counter = counter;

    public int Length => items.Count;

    public void Push(int value, double key)
    {
        items.Add((key, value));
        var child = items.Count - 1;
        while (child > 0)
        {
            var parent = (child - 1) >> 1;
            counter?.Count("heap comparisons");
            if (items[parent].Key <= items[child].Key) break;
            (items[parent], items[child]) = (items[child], items[parent]);
            child = parent;
        }
    }

    public (double Key, int Value)? Pop()
    {
        if (items.Count == 0) return null;
        var top = items[0];
        var last = items[^1];
        items.RemoveAt(items.Count - 1);
        if (items.Count > 0)
        {
            items[0] = last;
            var parent = 0;
            while (true)
            {
                var left = 2 * parent + 1;
                if (left >= items.Count) break;
                var right = left + 1;
                counter?.Count("heap comparisons");
                var smallest = left;
                if (right < items.Count)
                {
                    counter?.Count("heap comparisons");
                    if (items[right].Key < items[left].Key) smallest = right;
                }
                counter?.Count("heap comparisons");
                if (items[parent].Key <= items[smallest].Key) break;
                (items[parent], items[smallest]) = (items[smallest], items[parent]);
                parent = smallest;
            }
        }
        return top;
    }
}

/// <summary>A grid as a graph, which is how a map becomes a shortest-path problem.</summary>
public class Grid
{
    public required int Width { get; init; }
    public required int Height { get; init; }
    public required Graph Graph { get; init; }
    public required Func<int, int, bool> Blocked { get; init; }

    /// <summary>Vertex index of a cell.</summary>
    public int At(int x, int y) => y * Width + x;

    /// <summary>Cell of a vertex index.</summary>
    public (int X, int Y) Cell(int vertex) => (vertex % Width, vertex / Width);
}

/// <summary>A grid whose cells cost different amounts to enter.</summary>
public sealed class TerrainGrid : Grid
{
    public required Func<int, double> CostAt { get; init; }
}

public static class Graphs
{
    /// <summary>Rebuild a path from the From array, which is the only output anybody actually wants.</summary>
    public static List<int> PathTo(SearchResult result, int target)
    {
        if (target < 0 || target >= result.Distance.Length) throw new GraphException($"no vertex {target}");
        if (!double.IsFinite(result.Distance[target])) return [];
        var path = new List<int> { target };
        var cursor = target;
        while (result.From[cursor] != -1)
        {
            cursor = result.From[cursor];
            path.Add(cursor);
        }
        path.Reverse();
        return path;
    }

    private static (double[] Distance, int[] From) Blank(int order)
    {
        var distance = new double[order];
        Array.Fill(distance, double.PositiveInfinity);
        var from = new int[order];
        Array.Fill(from, -1);
        return (distance, from);
    }

    /// <summary>
    /// Breadth-first search: the fewest edges, which is not the cheapest path.
    /// </summary>
    /// <remarks>
    /// Linear in V + E and it needs no priority queue at all — a plain FIFO queue suffices,
    /// because every edge costs the same and so the frontier is always already in order. That is
    /// the whole difference between this and Dijkstra, and it is worth a factor of log V plus a
    /// large constant.
    /// </remarks>
    public static SearchResult BreadthFirst(Graph graph, int source, Counter? counter = null)
    {
        var (distance, from) = Blank(graph.Order);
        var order = new List<int>();
        distance[source] = 0;
        var queue = new List<int> { source };
        var head = 0;

        while (head < queue.Count)
        {
            var vertex = queue[head++];
            order.Add(vertex);
            foreach (var edge in graph.Neighbours(vertex))
            {
                counter?.Count("edges");
                if (double.IsPositiveInfinity(distance[edge.To]))
                {
                    distance[edge.To] = distance[vertex] + 1;
                    from[edge.To] = vertex;
                    queue.Add(edge.To);
                }
            }
        }
        return new SearchResult(distance, from, order, order.Count);
    }

    /// <summary>Depth-first search, iterative, so the recursion depth is not the stack's problem.</summary>
    public static SearchResult DepthFirst(Graph graph, int source, Counter? counter = null)
    {
        var (distance, from) = Blank(graph.Order);
        var order = new List<int>();
        var stack = new List<int> { source };
        distance[source] = 0;

        while (stack.Count > 0)
        {
            var vertex = stack[^1];
            stack.RemoveAt(stack.Count - 1);
            if (order.Contains(vertex)) continue;
            order.Add(vertex);
            foreach (var edge in graph.Neighbours(vertex))
            {
                counter?.Count("edges");
                if (double.IsPositiveInfinity(distance[edge.To]))
                {
                    distance[edge.To] = distance[vertex] + 1;
                    from[edge.To] = vertex;
                    stack.Add(edge.To);
                }
            }
        }
        return new SearchResult(distance, from, order, order.Count);
    }

    /// <summary>
    /// Dijkstra's algorithm, 1956, with a binary heap.
    /// </summary>
    /// <remarks>
    /// The lazy variant: a vertex can be pushed more than once and stale entries are discarded
    /// when they come off the top. That is what every practical implementation does, because a
    /// decrease-key operation needs the heap to hold handles to its own entries and the
    /// bookkeeping costs more than the duplicates do.
    ///
    /// It requires non-negative weights, and the requirement is not a technicality: with a
    /// negative edge the algorithm returns a wrong answer rather than failing, because it settles
    /// each vertex permanently on first removal. <see cref="DijkstraUnchecked"/> is kept beside it
    /// so the wrong answer can be seen rather than described.
    /// </remarks>
    public static SearchResult Dijkstra(Graph graph, int source, Counter? counter = null)
    {
        foreach (var edges in graph.Adjacency)
        {
            foreach (var edge in edges)
            {
                if (edge.Weight < 0) throw new GraphException($"Dijkstra cannot take the negative edge of weight {edge.Weight}");
            }
        }
        return DijkstraUnchecked(graph, source, counter);
    }

    /// <summary>The same without the guard, so the wrong answer on a negative edge can be measured.</summary>
    public static SearchResult DijkstraUnchecked(Graph graph, int source, Counter? counter = null)
    {
        var (distance, from) = Blank(graph.Order);
        var settled = new bool[graph.Order];
        var order = new List<int>();
        var heap = new MinHeap(counter);

        distance[source] = 0;
        heap.Push(source, 0);

        while (heap.Length > 0)
        {
            var top = heap.Pop()!.Value;
            if (settled[top.Value])
            {
                counter?.Count("stale entries");
                continue;
            }
            settled[top.Value] = true;
            order.Add(top.Value);
            foreach (var edge in graph.Neighbours(top.Value))
            {
                counter?.Count("edges");
                var candidate = distance[top.Value] + edge.Weight;
                if (candidate < distance[edge.To])
                {
                    distance[edge.To] = candidate;
                    from[edge.To] = top.Value;
                    heap.Push(edge.To, candidate);
                }
            }
        }
        return new SearchResult(distance, from, order, order.Count);
    }

    /// <summary>
    /// The same algorithm with a linear scan instead of a heap: O(V²) rather than O(E log V).
    /// </summary>
    /// <remarks>
    /// Kept because the comparison is the point. On a dense graph the scan is faster — there are
    /// enough edges that the heap's log factor is paid V times for nothing — and the crossover is
    /// measurable rather than a matter of opinion.
    /// </remarks>
    public static SearchResult DijkstraScanning(Graph graph, int source, Counter? counter = null)
    {
        var (distance, from) = Blank(graph.Order);
        var settled = new bool[graph.Order];
        var order = new List<int>();
        distance[source] = 0;

        while (true)
        {
            var next = -1;
            for (var vertex = 0; vertex < graph.Order; vertex += 1)
            {
                counter?.Count("scan steps");
                if (!settled[vertex] && distance[vertex] < (next == -1 ? double.PositiveInfinity : distance[next]))
                {
                    next = vertex;
                }
            }
            if (next == -1) break;
            settled[next] = true;
            order.Add(next);
            foreach (var edge in graph.Neighbours(next))
            {
                counter?.Count("edges");
                var candidate = distance[next] + edge.Weight;
                if (candidate < distance[edge.To])
                {
                    distance[edge.To] = candidate;
                    from[edge.To] = next;
                }
            }
        }
        return new SearchResult(distance, from, order, order.Count);
    }

    /// <summary>
    /// Bellman–Ford: shortest paths with negative edges, in V−1 passes over every edge.
    /// </summary>
    /// <remarks>
    /// Slower than Dijkstra by a factor of about V/log V, and it buys two things worth having —
    /// negative weights, and the detection of a negative cycle, which is the case where the
    /// question has no answer at all. The early exit matters in practice: the bound is V−1 passes
    /// and the measured number is usually a handful.
    /// </remarks>
    public static BellmanFordResult BellmanFord(Graph graph, int source, Counter? counter = null)
    {
        var (distance, from) = Blank(graph.Order);
        distance[source] = 0;
        var passes = 0;

        for (var pass = 0; pass < graph.Order - 1; pass += 1)
        {
            passes += 1;
            var changed = false;
            for (var vertex = 0; vertex < graph.Order; vertex += 1)
            {
                if (!double.IsFinite(distance[vertex])) continue;
                foreach (var edge in graph.Neighbours(vertex))
                {
                    counter?.Count("relaxations");
                    var candidate = distance[vertex] + edge.Weight;
                    if (candidate < distance[edge.To])
                    {
                        distance[edge.To] = candidate;
                        from[edge.To] = vertex;
                        changed = true;
                    }
                }
            }
            if (!changed) break;
        }

        // One more pass: anything that still improves is reachable from a negative cycle.
        var negativeCycle = false;
        for (var vertex = 0; vertex < graph.Order && !negativeCycle; vertex += 1)
        {
            if (!double.IsFinite(distance[vertex])) continue;
            foreach (var edge in graph.Neighbours(vertex))
            {
                counter?.Count("relaxations");
                if (distance[vertex] + edge.Weight < distance[edge.To]) negativeCycle = true;
            }
        }

        // Sorted by distance, with ties in vertex order: Array.prototype.sort is stable and
        // OrderBy is stable, so the two agree. Array.Sort would not, and the order of equally
        // distant vertices is exactly what a reader compares between the two ports.
        var order = distance
            .Select((value, vertex) => (value, vertex))
            .Where(entry => double.IsFinite(entry.value))
            .OrderBy(entry => entry.value)
            .Select(entry => entry.vertex)
            .ToList();

        return new BellmanFordResult(distance, from, order, order.Count, negativeCycle, passes);
    }

    /// <summary>
    /// A*: Dijkstra with a guess about how far is left.
    /// </summary>
    /// <remarks>
    /// The guess — the heuristic — has to be admissible, meaning it never overestimates, or the
    /// answer can be wrong. With a heuristic that returns zero it is Dijkstra, which is the
    /// cleanest way to see what the guess is worth: same code, same graph, and the number of
    /// expanded vertices falls by whatever the guess knows.
    /// </remarks>
    public static TargetedResult AStar(
        Graph graph, int source, int target, Func<int, double> heuristic, Counter? counter = null)
    {
        var (distance, from) = Blank(graph.Order);
        var settled = new bool[graph.Order];
        var order = new List<int>();
        var heap = new MinHeap(counter);

        distance[source] = 0;
        heap.Push(source, heuristic(source));

        while (heap.Length > 0)
        {
            var top = heap.Pop()!.Value;
            if (settled[top.Value])
            {
                counter?.Count("stale entries");
                continue;
            }
            settled[top.Value] = true;
            order.Add(top.Value);
            if (top.Value == target) return new TargetedResult(distance, from, order, order.Count, true);
            foreach (var edge in graph.Neighbours(top.Value))
            {
                counter?.Count("edges");
                var candidate = distance[top.Value] + edge.Weight;
                if (candidate < distance[edge.To])
                {
                    distance[edge.To] = candidate;
                    from[edge.To] = top.Value;
                    heap.Push(edge.To, candidate + heuristic(edge.To));
                }
            }
        }
        return new TargetedResult(distance, from, order, order.Count, false);
    }

    /// <summary>
    /// Kahn's topological sort, whose most valuable output is the failure.
    /// </summary>
    /// <remarks>
    /// A build system, a spreadsheet, a package manager and a task scheduler all run this, and in
    /// all four the interesting case is the cycle: "these things depend on each other" is the
    /// message the user needs, and an algorithm that returned an arbitrary order instead would
    /// produce a build that is wrong rather than an error that is clear.
    /// </remarks>
    public static (List<int> Order, bool Cyclic) TopologicalOrder(Graph graph, Counter? counter = null)
    {
        var incoming = new int[graph.Order];
        foreach (var edges in graph.Adjacency)
        {
            foreach (var edge in edges) incoming[edge.To] += 1;
        }

        var ready = new List<int>();
        for (var vertex = 0; vertex < graph.Order; vertex += 1)
        {
            if (incoming[vertex] == 0) ready.Add(vertex);
        }

        var order = new List<int>();
        while (ready.Count > 0)
        {
            var vertex = ready[^1];
            ready.RemoveAt(ready.Count - 1);
            order.Add(vertex);
            foreach (var edge in graph.Neighbours(vertex))
            {
                counter?.Count("edges");
                incoming[edge.To] -= 1;
                if (incoming[edge.To] == 0) ready.Add(edge.To);
            }
        }

        return (order, order.Count != graph.Order);
    }

    /// <summary>
    /// A grid with walls, four-way movement, and unit edges.
    /// </summary>
    /// <remarks>
    /// <paramref name="wallEvery"/> puts a vertical wall with a gap every few columns — the
    /// standard obstacle for showing what A* does and does not help with. A heuristic is a guess
    /// about open space, and a maze is the case where the guess is confidently wrong.
    /// </remarks>
    public static Grid MakeGrid(int width, int height, int wallEvery = 0)
    {
        if (width < 1 || height < 1) throw new GraphException($"a grid of {width}×{height} is not a grid");

        bool Blocked(int x, int y)
        {
            if (wallEvery <= 0) return false;
            if (x % wallEvery != 0 || x == 0) return false;
            // One gap per wall, alternating between the top and the bottom, so a path has to zigzag.
            var gap = x / wallEvery % 2 == 0 ? 0 : height - 1;
            return y != gap;
        }

        var graph = new Graph(width * height);
        int At(int x, int y) => y * width + x;
        for (var y = 0; y < height; y += 1)
        {
            for (var x = 0; x < width; x += 1)
            {
                if (Blocked(x, y)) continue;
                foreach (var (dx, dy) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) })
                {
                    var nx = x + dx;
                    var ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    if (Blocked(nx, ny)) continue;
                    graph.AddEdge(At(x, y), At(nx, ny), 1);
                }
            }
        }
        return new Grid { Width = width, Height = height, Graph = graph, Blocked = Blocked };
    }

    /// <summary>The Manhattan distance: admissible for four-way movement with unit cost, and exactly so.</summary>
    public static Func<int, double> Manhattan(Grid grid, int target)
    {
        var goal = grid.Cell(target);
        return vertex =>
        {
            var here = grid.Cell(vertex);
            return Math.Abs(here.X - goal.X) + Math.Abs(here.Y - goal.Y);
        };
    }

    /// <summary>
    /// The same heuristic multiplied by a weight, which is the usual way to make one inadmissible.
    /// </summary>
    /// <remarks>
    /// Weighted A* is a real technique and not a mistake — a weight above 1 trades optimality for
    /// speed, and the path it returns is guaranteed within that factor of the best one.
    /// </remarks>
    public static Func<int, double> Weighted(Func<int, double> heuristic, double weight)
    {
        if (!(weight > 0)) throw new GraphException($"a heuristic weight of {weight} is not positive");
        return vertex => weight * heuristic(vertex);
    }

    /// <summary>
    /// A grid whose cells cost different amounts to enter: the case where a heuristic has to guess.
    /// </summary>
    /// <remarks>
    /// Added because of a measurement. On a grid of unit cost the Manhattan distance is not merely
    /// admissible, it is exact — it equals the true remaining distance — so inflating it by any
    /// factor still produces an optimal path, and the demonstration that an inadmissible heuristic
    /// costs you optimality fails to demonstrate anything. With terrain costs the heuristic
    /// underestimates, and weighting it then does what the theory says it does.
    /// </remarks>
    public static TerrainGrid MakeTerrainGrid(int width, int height, double expensive = 9)
    {
        if (width < 2 || height < 2) throw new GraphException($"a terrain grid of {width}×{height} is not a grid");
        var band = height / 2;

        double CostAt(int vertex)
        {
            var x = vertex % width;
            var y = vertex / width;
            // The band is expensive except for a gate near the right edge, so the cheap path is a detour.
            if (y != band) return 1;
            return x == width - 2 ? 1 : expensive;
        }

        var graph = new Graph(width * height);
        int At(int x, int y) => y * width + x;
        for (var y = 0; y < height; y += 1)
        {
            for (var x = 0; x < width; x += 1)
            {
                foreach (var (dx, dy) in new[] { (1, 0), (-1, 0), (0, 1), (0, -1) })
                {
                    var nx = x + dx;
                    var ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                    // The weight of an edge is the cost of entering the cell it leads to.
                    graph.AddEdge(At(x, y), At(nx, ny), CostAt(At(nx, ny)));
                }
            }
        }
        return new TerrainGrid
        {
            Width = width, Height = height, Graph = graph, Blocked = (_, _) => false, CostAt = CostAt,
        };
    }

    /// <summary>A random-ish graph with a fixed shape, so a count quoted on a page is reproducible.</summary>
    public static Graph RandomGraph(int order, double averageDegree, int maxWeight = 10)
    {
        if (order < 1) throw new GraphException("a graph needs at least one vertex");
        var graph = new Graph(order);
        var random = new Mulberry32(0x2545f491);

        // A ring first, so the graph is always connected and a shortest path always exists.
        for (var vertex = 0; vertex < order; vertex += 1)
        {
            graph.AddEdge(vertex, (vertex + 1) % order, 1 + random.NextBelow(maxWeight), true);
        }
        // Math.Round is not Math.round. .NET rounds a half to the nearest even number by default,
        // JavaScript rounds a half up, and the two disagree on exactly the inputs nobody tests:
        // Math.Round(0.5) is 0 here and 1 there. The TypeScript's floor(x + 0.5) is written out so
        // the edge produces the same edge count in both ports rather than a count that happens to
        // agree for the degrees the tests use.
        var extra = Math.Max(0, Math.Floor((averageDegree - 2) * order + 0.5) / 2);
        for (var i = 0; i < extra; i += 1)
        {
            var from = random.NextBelow(order);
            var to = random.NextBelow(order);
            if (from != to) graph.AddEdge(from, to, 1 + random.NextBelow(maxWeight), true);
        }
        return graph;
    }
}

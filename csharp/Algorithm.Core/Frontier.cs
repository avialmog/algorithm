namespace Algorithm.Core;

/// <summary>
/// Where the subject is now, and the distance between a bound and a program.
/// </summary>
/// <remarks>
/// <para>
/// Two results carry this page, chosen because each is a frontier of a different kind. Matrix
/// multiplication is the problem with the longest ladder of improvements and the widest gap
/// between theory and practice: fifty-seven years of falling exponents, exactly one of which
/// anybody runs. Single-source shortest paths is the opposite — a textbook-settled problem that
/// turned out not to be settled at all, where the barrier broken in 2025 was not a bound on the
/// problem but a bound on the <em>method</em>.
/// </para>
/// <para>
/// What can be measured here is not the frontier itself — nobody implements a laser-method
/// algorithm — but the thing that makes the frontier interesting: the gap. Strassen is
/// implemented and measured against the naive product, because it is the only sub-cubic matrix
/// algorithm ever used and its crossover is far later than its exponent suggests. And Dijkstra's
/// heap work is measured against a bucket queue, because the sorting barrier is a fact about
/// comparisons, and stepping outside comparisons steps outside the barrier.
/// </para>
/// <para>
/// The port's one hazard is the unreached distance. TypeScript fills the distance array with
/// <c>Number.POSITIVE_INFINITY</c>, and a <c>number</c> holds that as happily as it holds 7; C#
/// needs the array to be <c>double</c> for <see cref="double.PositiveInfinity"/> to fit, even
/// though every finite distance here is a whole number. Keeping it a double is what makes the two
/// implementations comparable cell for cell.
/// </para>
/// </remarks>
public class FrontierException : Exception
{
    public FrontierException(string message) : base(message) { }
}

/// <summary>A weighted graph, where <c>Edges[from]</c> lists <c>(to, weight)</c>.</summary>
public sealed record WeightedGraph(int Nodes, IReadOnlyList<List<(int To, int Weight)>> Edges);

/// <summary>One row of the published bounds on the matrix multiplication exponent.</summary>
public readonly record struct OmegaBound(int Year, double Bound, string Who, bool Run);

/// <summary>One of the shortest-path results, recorded rather than implemented.</summary>
public readonly record struct SsspResult(int Year, string Bound, string Who, string Note, string Reference);

public static class Frontier
{
    // -----------------------------------------------------------------------
    // Matrix multiplication: the one sub-cubic algorithm anybody runs
    // -----------------------------------------------------------------------

    public static int[][] RandomMatrix(int n, uint seed = 1)
    {
        var random = new Mulberry32(seed);
        return [.. Enumerable.Range(0, n).Select(_ =>
            Enumerable.Range(0, n).Select(_ => (int)Math.Floor(random.Next() * 10)).ToArray())];
    }

    public static int[][] Identity(int n) =>
        [.. Enumerable.Range(0, n).Select(i =>
            Enumerable.Range(0, n).Select(j => i == j ? 1 : 0).ToArray())];

    public static bool SameMatrix(int[][] a, int[][] b) =>
        a.Length == b.Length && a.Select((row, i) =>
            row.Length == b[i].Length && row.SequenceEqual(b[i])).All(same => same);

    /// <summary>The definition: n³ multiplications and n³ − n² additions, and no surprises.</summary>
    public static int[][] MultiplyNaive(int[][] a, int[][] b, Counter? counter = null)
    {
        CheckSquare(a, b);
        var n = a.Length;
        var output = NewMatrix(n);
        for (var i = 0; i < n; i += 1)
            for (var j = 0; j < n; j += 1)
            {
                var sum = 0;
                for (var k = 0; k < n; k += 1)
                {
                    counter?.Count("multiplications");
                    sum += a[i][k] * b[k][j];
                    if (k > 0) counter?.Count("additions");
                }
                output[i][j] = sum;
            }
        return output;
    }

    /// <summary>
    /// Strassen, 1969: seven multiplications of half-size blocks instead of eight.
    /// </summary>
    /// <remarks>
    /// The exponent is log₂7 ≈ 2.807, and the reason it is worth implementing where the rest of
    /// the ladder is not is that log₂7 is reached with a handful of additions rather than with a
    /// construction whose constant is astronomical. Below <paramref name="cutoff"/> it falls back
    /// to the naive product, which every real implementation does: the additions dominate on
    /// small blocks, and the crossover is the measurement this file exists to make.
    /// </remarks>
    public static int[][] MultiplyStrassen(int[][] a, int[][] b, int cutoff = 1, Counter? counter = null)
    {
        CheckSquare(a, b);
        var n = a.Length;
        if ((n & (n - 1)) != 0) throw new FrontierException("Strassen here needs a power-of-two size");
        if (n <= cutoff) return MultiplyNaive(a, b, counter);
        if (n == 1)
        {
            counter?.Count("multiplications");
            return [[a[0][0] * b[0][0]]];
        }

        var half = n / 2;
        var (a11, a12, a21, a22) = Split(a, half);
        var (b11, b12, b21, b22) = Split(b, half);

        var m1 = MultiplyStrassen(Add(a11, a22, counter), Add(b11, b22, counter), cutoff, counter);
        var m2 = MultiplyStrassen(Add(a21, a22, counter), b11, cutoff, counter);
        var m3 = MultiplyStrassen(a11, Subtract(b12, b22, counter), cutoff, counter);
        var m4 = MultiplyStrassen(a22, Subtract(b21, b11, counter), cutoff, counter);
        var m5 = MultiplyStrassen(Add(a11, a12, counter), b22, cutoff, counter);
        var m6 = MultiplyStrassen(Subtract(a21, a11, counter), Add(b11, b12, counter), cutoff, counter);
        var m7 = MultiplyStrassen(Subtract(a12, a22, counter), Add(b21, b22, counter), cutoff, counter);

        var c11 = Add(Subtract(Add(m1, m4, counter), m5, counter), m7, counter);
        var c12 = Add(m3, m5, counter);
        var c21 = Add(m2, m4, counter);
        var c22 = Add(Subtract(Add(m1, m3, counter), m2, counter), m6, counter);

        var output = NewMatrix(n);
        for (var i = 0; i < half; i += 1)
            for (var j = 0; j < half; j += 1)
            {
                output[i][j] = c11[i][j];
                output[i][j + half] = c12[i][j];
                output[i + half][j] = c21[i][j];
                output[i + half][j + half] = c22[i][j];
            }
        return output;
    }

    private static int[][] NewMatrix(int n) => [.. Enumerable.Range(0, n).Select(_ => new int[n])];

    private static (int[][], int[][], int[][], int[][]) Split(int[][] m, int half)
    {
        int[][] Block(int row, int column) =>
            [.. Enumerable.Range(0, half).Select(i =>
                Enumerable.Range(0, half).Select(j => m[row + i][column + j]).ToArray())];
        return (Block(0, 0), Block(0, half), Block(half, 0), Block(half, half));
    }

    private static int[][] Add(int[][] a, int[][] b, Counter? counter)
    {
        var output = NewMatrix(a.Length);
        for (var i = 0; i < a.Length; i += 1)
            for (var j = 0; j < a.Length; j += 1)
            {
                counter?.Count("additions");
                output[i][j] = a[i][j] + b[i][j];
            }
        return output;
    }

    private static int[][] Subtract(int[][] a, int[][] b, Counter? counter)
    {
        var output = NewMatrix(a.Length);
        for (var i = 0; i < a.Length; i += 1)
            for (var j = 0; j < a.Length; j += 1)
            {
                counter?.Count("additions");
                output[i][j] = a[i][j] - b[i][j];
            }
        return output;
    }

    private static void CheckSquare(int[][] a, int[][] b)
    {
        if (a.Length == 0 || a.Length != b.Length)
            throw new FrontierException("both matrices must be n×n");
        foreach (var row in a.Concat(b))
            if (row.Length != a.Length) throw new FrontierException("not square");
    }

    /// <summary>Operations a cubic algorithm needs at size n, and what an exponent of ω would need.</summary>
    public static double OperationsAt(double n, double exponent) => Math.Pow(n, exponent);

    /// <summary>
    /// The published upper bounds on the matrix multiplication exponent, as the field records them.
    /// </summary>
    /// <remarks>
    /// Every row below 2.8074 is a bound on an algorithm nobody has ever run. The constants hidden
    /// in the laser method are large enough that the crossover size exceeds the number of atoms
    /// available to store the matrix, which is what "galactic" names. Strassen and Pan are the
    /// only entries with constants small enough to be feasible.
    /// </remarks>
    public static readonly IReadOnlyList<OmegaBound> OmegaBounds =
    [
        new(1969, 2.8074, "Strassen", true),
        new(1978, 2.796, "Pan", true),
        new(1981, 2.496, "Coppersmith, Winograd", false),
        new(1990, 2.3755, "Coppersmith, Winograd", false),
        new(2010, 2.3737, "Stothers", false),
        new(2012, 2.3729, "Williams", false),
        new(2014, 2.3728639, "Le Gall", false),
        new(2020, 2.3728596, "Alman, Williams", false),
        new(2022, 2.371866, "Duan, Wu, Zhou", false),
        new(2024, 2.371552, "Williams, Xu, Xu, Zhou", false),
        new(2024, 2.371339, "Alman, Duan, Williams, Xu, Xu, Zhou", false),
        new(2026, 2.371177, "Dupont et al., with AlphaEvolve", false),
    ];

    // -----------------------------------------------------------------------
    // Shortest paths: the barrier was on the method, not on the problem
    // -----------------------------------------------------------------------

    public static WeightedGraph RandomWeighted(int nodes, int degree, int maxWeight, uint seed = 1)
    {
        if (maxWeight < 1) throw new FrontierException("weights start at 1");
        var random = new Mulberry32(seed);
        var edges = Enumerable.Range(0, nodes).Select(_ => new List<(int, int)>()).ToList();
        for (var from = 0; from < nodes; from += 1)
            for (var k = 0; k < degree; k += 1)
            {
                var to = random.NextBelow(nodes);
                if (to != from) edges[from].Add((to, 1 + random.NextBelow(maxWeight)));
            }
        return new WeightedGraph(nodes, edges);
    }

    /// <summary>
    /// Dijkstra with a binary heap, instrumented to separate the two kinds of work it does.
    /// </summary>
    /// <remarks>
    /// The point of counting heap work separately from relaxations is that Dijkstra's running
    /// time is not really about shortest paths at all: it is about keeping a priority queue in
    /// order, and O(m + n log n) is the cost of that order rather than the cost of the distances.
    /// Which is what the 2025 result exploits — the algorithm does not need a fully sorted
    /// frontier, only a frontier sorted enough, and the difference between those is where the log
    /// went.
    /// </remarks>
    public static double[] DijkstraHeap(WeightedGraph graph, int source, Counter? counter = null)
    {
        var distance = new double[graph.Nodes];
        Array.Fill(distance, double.PositiveInfinity);
        distance[source] = 0;
        var heap = new List<(double Key, int Node)> { (0, source) };
        var done = new bool[graph.Nodes];

        void Up(int start)
        {
            var i = start;
            while (i > 0)
            {
                var parent = (i - 1) >> 1;
                counter?.Count("heap");
                if (heap[parent].Key <= heap[i].Key) break;
                (heap[parent], heap[i]) = (heap[i], heap[parent]);
                i = parent;
            }
        }

        void Down()
        {
            var i = 0;
            while (true)
            {
                var smallest = i;
                foreach (var child in (int[])[2 * i + 1, 2 * i + 2])
                {
                    if (child >= heap.Count) continue;
                    counter?.Count("heap");
                    if (heap[child].Key < heap[smallest].Key) smallest = child;
                }
                if (smallest == i) break;
                (heap[smallest], heap[i]) = (heap[i], heap[smallest]);
                i = smallest;
            }
        }

        while (heap.Count > 0)
        {
            var top = heap[0];
            var last = heap[^1];
            heap.RemoveAt(heap.Count - 1);
            if (heap.Count > 0)
            {
                heap[0] = last;
                Down();
            }
            var (d, node) = top;
            if (done[node]) continue;
            done[node] = true;
            foreach (var (to, weight) in graph.Edges[node])
            {
                counter?.Count("relaxations");
                if (d + weight < distance[to])
                {
                    distance[to] = d + weight;
                    heap.Add((d + weight, to));
                    Up(heap.Count - 1);
                }
            }
        }
        return distance;
    }

    /// <summary>
    /// Dial's algorithm: the same answer from buckets instead of a heap.
    /// </summary>
    /// <remarks>
    /// With integer weights bounded by C, every tentative distance in play lies within C of the
    /// current one, so an array of buckets holds the whole frontier and the next vertex is found
    /// by walking forward. No comparisons, no log, O(m + nC) — which is better than Dijkstra when
    /// C is small and catastrophically worse when C is large. It is the cleanest demonstration
    /// that the sorting barrier is a statement about comparison-based ordering and not about the
    /// problem.
    /// </remarks>
    public static double[] DijkstraBuckets(
        WeightedGraph graph, int source, int maxWeight, Counter? counter = null)
    {
        if (maxWeight < 1) throw new FrontierException("buckets need a whole weight bound");
        var distance = new double[graph.Nodes];
        Array.Fill(distance, double.PositiveInfinity);
        distance[source] = 0;
        var span = maxWeight * graph.Nodes + 1;
        var buckets = Enumerable.Range(0, span).Select(_ => new List<int>()).ToArray();
        buckets[0].Add(source);
        var found = 0;

        for (var d = 0; d < span && found < graph.Nodes; d += 1)
        {
            counter?.Count("bucket steps");
            var bucket = buckets[d];
            while (bucket.Count > 0)
            {
                var node = bucket[^1];
                bucket.RemoveAt(bucket.Count - 1);
                if (distance[node] != d) continue;
                found += 1;
                foreach (var (to, weight) in graph.Edges[node])
                {
                    counter?.Count("relaxations");
                    var candidate = d + weight;
                    if (candidate < distance[to])
                    {
                        distance[to] = candidate;
                        buckets[candidate].Add(to);
                    }
                }
            }
        }
        return distance;
    }

    /// <summary>
    /// The 2025 and 2026 results, recorded so the page can quote them without inventing them.
    /// </summary>
    /// <remarks>
    /// <c>Bound</c> is the paper's own statement of its running time; <c>Note</c> says what kind
    /// of claim it is. None of these is implemented here — a frontier algorithm in a teaching page
    /// would be a worse lie than citing it — and the page says so plainly.
    /// </remarks>
    public static readonly IReadOnlyList<SsspResult> SsspResults =
    [
        new(1959, "O(n²)", "Dijkstra", "as published, without a priority queue",
            "Numerische Mathematik 1, 269–271"),
        new(1987, "O(m + n log n)", "Fredman, Tarjan",
            "Fibonacci heaps; the textbook bound for 38 years", "JACM 34(3)"),
        new(2025, "O(m log^(2/3) n)", "Duan, Mao, Mao, Shu, Yin",
            "deterministic, directed, real weights; STOC 2025 best paper", "arXiv 2504.17033"),
        new(2026, "O(m + n log log log n), expected", "Gholami, Hajiaghayi, Mittal",
            "undirected, real weights, comparison–addition; submitted 25 November 2026",
            "arXiv 2611.34911"),
    ];
}

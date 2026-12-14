namespace Algorithm;

/// <summary>
/// The problems where nobody knows a fast algorithm, and what is done about it anyway.
/// </summary>
/// <remarks>
/// <para>
/// "NP-complete" is routinely used to mean "hard", which drains it of the only content it has.
/// What it actually claims is stranger and more useful: that thousands of unrelated-looking
/// problems are the same problem wearing different clothes. This file demonstrates that rather
/// than repeating it — a graph colouring is solved here by translating it into a satisfiability
/// problem and running the SAT solver.
/// </para>
/// <para>
/// Three places in this port had to preserve an ordering that JavaScript gives away for free.
/// <c>Map</c> and <c>Set</c> iterate in insertion order by specification; <c>Dictionary</c> and
/// <c>HashSet</c> promise nothing at all. Where an algorithm's output depends on that order — the
/// greedy cover's tie-break, the random formula's literal order, the matching cover's set — the
/// insertion order is kept explicitly and said so. A port that reached for <c>Dictionary</c> here
/// would produce different answers on some inputs and the same answers on most, which is the worst
/// kind of difference to have.
/// </para>
/// </remarks>
public class HardException : Exception
{
    public HardException(string message) : base(message) { }
}

/// <summary>A formula in conjunctive normal form: a literal is ±variable, and 0 is not a variable.</summary>
public sealed record Formula(int Variables, IReadOnlyList<int[]> Clauses);

/// <summary>Whether a formula is satisfiable, and an assignment indexed from 1 where it is.</summary>
public sealed record SatResult(bool Satisfiable, bool[]? Assignment);

/// <summary>A graph as a node count and a list of pairs.</summary>
public sealed record SimpleGraph(int Nodes, IReadOnlyList<(int From, int To)> Edges);

/// <summary>A point in the plane, for the travelling salesman.</summary>
public readonly record struct Point2(double X, double Y);

public static class Hard
{
    // -----------------------------------------------------------------------
    // Satisfiability: the problem everything else reduces to
    // -----------------------------------------------------------------------

    private static void CheckFormula(Formula formula)
    {
        if (formula.Variables < 0) throw new HardException("a formula has a whole number of variables");
        foreach (var clause in formula.Clauses)
        {
            foreach (var literal in clause)
            {
                if (literal == 0) throw new HardException("0 is not a variable");
                if (Math.Abs(literal) > formula.Variables) throw new HardException("a literal names no variable");
            }
        }
    }

    /// <summary>Every assignment, in order, until one works. The thing an exponential bound looks like.</summary>
    public static SatResult SatBruteForce(Formula formula, Counter? counter = null)
    {
        CheckFormula(formula);
        if (formula.Variables > 24) throw new HardException("brute force past 24 variables is not a plan");
        var total = 1L << formula.Variables;

        for (long mask = 0; mask < total; mask += 1)
        {
            counter?.Count("assignments");
            var assignment = new bool[formula.Variables + 1];
            for (var i = 1; i <= formula.Variables; i += 1) assignment[i] = (mask >> (i - 1) & 1) == 1;
            var satisfied = true;
            foreach (var clause in formula.Clauses)
            {
                counter?.Count("clause checks");
                if (!clause.Any(literal => assignment[Math.Abs(literal)] == literal > 0))
                {
                    satisfied = false;
                    break;
                }
            }
            if (satisfied) return new SatResult(true, assignment);
        }
        return new SatResult(false, null);
    }

    /// <summary>
    /// DPLL: the same search, with two observations that make it a different algorithm.
    /// </summary>
    /// <remarks>
    /// A clause with one literal left forces that literal, and both that and the pure-literal rule
    /// are deductions rather than guesses. The measurements show them doing most of the work: the
    /// count of decisions is far below the count of variables, which is the whole reason an
    /// industrial SAT solver handles a million variables that a truth table could not reach at 30.
    /// </remarks>
    public static SatResult SatDpll(Formula formula, Counter? counter = null)
    {
        CheckFormula(formula);
        var assignment = new bool?[formula.Variables + 1];

        bool Solve(IReadOnlyList<int[]> clauses)
        {
            counter?.Count("nodes");
            var current = clauses;

            while (true)
            {
                var unit = current.FirstOrDefault(clause => clause.Length == 1);
                if (unit is null) break;
                counter?.Count("propagations");
                var forced = unit[0];
                assignment[Math.Abs(forced)] = forced > 0;
                var next = Simplify(current, forced, counter);
                if (next is null) return false;
                current = next;
            }

            if (current.Count == 0)
            {
                for (var i = 1; i <= formula.Variables; i += 1) assignment[i] ??= false;
                return true;
            }

            var literal = current[0][0];
            foreach (var value in new[] { literal, -literal })
            {
                counter?.Count("decisions");
                assignment[Math.Abs(value)] = value > 0;
                var next = Simplify(current, value, counter);
                if (next is not null && Solve(next)) return true;
            }
            assignment[Math.Abs(literal)] = null;
            return false;
        }

        var satisfiable = Solve(formula.Clauses);
        return satisfiable
            ? new SatResult(true, [.. assignment.Select(value => value ?? false)])
            : new SatResult(false, null);
    }

    /// <summary>Remove the clauses this literal satisfies and the literal's negation from the rest.</summary>
    public static List<int[]>? Simplify(IReadOnlyList<int[]> clauses, int literal, Counter? counter = null)
    {
        var next = new List<int[]>();
        foreach (var clause in clauses)
        {
            counter?.Count("clause checks");
            if (clause.Contains(literal)) continue;
            if (!clause.Contains(-literal))
            {
                next.Add(clause);
                continue;
            }
            var shortened = clause.Where(other => other != -literal).ToArray();
            if (shortened.Length == 0) return null;
            next.Add(shortened);
        }
        return next;
    }

    public static bool Satisfies(Formula formula, IReadOnlyList<bool> assignment) =>
        formula.Clauses.All(clause => clause.Any(literal => assignment[Math.Abs(literal)] == literal > 0));

    /// <summary>
    /// Random 3-SAT with the given variable and clause counts.
    /// </summary>
    /// <remarks>
    /// The standard generator, because the standard generator is where the phase transition lives:
    /// at a clause-to-variable ratio near 4.26 the probability of being satisfiable falls off a
    /// cliff, and the hardest instances are the ones at the cliff edge rather than the ones with
    /// the most clauses.
    ///
    /// The three variables of a clause are collected in the order they were first drawn, matching
    /// a JavaScript <c>Set</c>, because the clause's literal order decides which literal DPLL
    /// branches on and therefore every node count below.
    /// </remarks>
    public static Formula RandomFormula(int variables, int clauses, uint seed = 1)
    {
        if (variables < 3) throw new HardException("3-SAT needs at least three variables");
        var random = new Mulberry32(seed);
        var built = new List<int[]>();
        for (var i = 0; i < clauses; i += 1)
        {
            var chosen = new List<int>();
            while (chosen.Count < 3)
            {
                var variable = 1 + random.NextBelow(variables);
                if (!chosen.Contains(variable)) chosen.Add(variable);
            }
            built.Add([.. chosen.Select(variable => random.Next() < 0.5 ? -variable : variable)]);
        }
        return new Formula(variables, built);
    }

    // -----------------------------------------------------------------------
    // A reduction, performed rather than described
    // -----------------------------------------------------------------------

    /// <summary>
    /// Turn "can this graph be coloured with k colours" into "is this formula satisfiable".
    /// </summary>
    /// <remarks>
    /// One variable per (node, colour) pair; one clause saying each node gets at least one colour,
    /// one per pair of colours saying it gets at most one, and one per edge per colour saying its
    /// ends differ. That is the entire reduction, and it is what the word NP-complete is about:
    /// after it, a colouring question is answered by a program that has never heard of graphs.
    /// </remarks>
    public static Formula ColouringAsSat(SimpleGraph graph, int colours)
    {
        if (colours < 1) throw new HardException("a colouring needs at least one colour");
        int Variable(int node, int colour) => node * colours + colour + 1;
        var clauses = new List<int[]>();

        for (var node = 0; node < graph.Nodes; node += 1)
        {
            clauses.Add([.. Enumerable.Range(0, colours).Select(colour => Variable(node, colour))]);
            for (var a = 0; a < colours; a += 1)
            {
                for (var b = a + 1; b < colours; b += 1) clauses.Add([-Variable(node, a), -Variable(node, b)]);
            }
        }
        foreach (var (from, to) in graph.Edges)
        {
            for (var colour = 0; colour < colours; colour += 1)
            {
                clauses.Add([-Variable(from, colour), -Variable(to, colour)]);
            }
        }

        return new Formula(graph.Nodes * colours, clauses);
    }

    /// <summary>Read a colouring back out of a satisfying assignment.</summary>
    public static int[] ColouringFrom(IReadOnlyList<bool> assignment, int nodes, int colours)
    {
        var result = new int[nodes];
        for (var node = 0; node < nodes; node += 1)
        {
            result[node] = -1;
            for (var colour = 0; colour < colours; colour += 1)
            {
                if (assignment[node * colours + colour + 1])
                {
                    result[node] = colour;
                    break;
                }
            }
        }
        return result;
    }

    public static bool IsProperColouring(SimpleGraph graph, IReadOnlyList<int> colouring) =>
        colouring.All(colour => colour >= 0)
        && graph.Edges.All(edge => colouring[edge.From] != colouring[edge.To]);

    /// <summary>The complete graph on n nodes: needs exactly n colours, and is the reduction's unit test.</summary>
    public static SimpleGraph CompleteGraph(int nodes)
    {
        var edges = new List<(int, int)>();
        for (var a = 0; a < nodes; a += 1)
        {
            for (var b = a + 1; b < nodes; b += 1) edges.Add((a, b));
        }
        return new SimpleGraph(nodes, edges);
    }

    /// <summary>An odd cycle: two-colourable only when its length is even.</summary>
    public static SimpleGraph CycleGraph(int nodes) =>
        new(nodes, [.. Enumerable.Range(0, nodes).Select(i => (i, (i + 1) % nodes))]);

    public static SimpleGraph RandomSimpleGraph(int nodes, double probability, uint seed = 1)
    {
        var random = new Mulberry32(seed);
        var edges = new List<(int, int)>();
        for (var a = 0; a < nodes; a += 1)
        {
            for (var b = a + 1; b < nodes; b += 1)
            {
                if (random.Next() < probability) edges.Add((a, b));
            }
        }
        return new SimpleGraph(nodes, edges);
    }

    // -----------------------------------------------------------------------
    // Vertex cover
    // -----------------------------------------------------------------------

    /// <summary>
    /// Take both ends of any uncovered edge. Never worse than twice the optimum, provably.
    /// </summary>
    /// <remarks>
    /// The proof is the reason to like it: the edges picked share no endpoint, so any cover must
    /// take at least one end of each, so the optimum is at least half of what this took. Note what
    /// it does not do — it does not look at degrees, it does not prefer anything, and it takes
    /// vertices it can plainly see are useless. That is the price of the proof.
    /// </remarks>
    public static List<int> VertexCoverMatching(SimpleGraph graph, Counter? counter = null)
    {
        var covered = new HashSet<int>();
        foreach (var (from, to) in graph.Edges)
        {
            counter?.Count("edges examined");
            if (covered.Contains(from) || covered.Contains(to)) continue;
            covered.Add(from);
            covered.Add(to);
        }
        return [.. covered.OrderBy(node => node)];
    }

    /// <summary>
    /// Repeatedly take the highest-degree vertex. Obviously better, and provably nothing.
    /// </summary>
    /// <remarks>
    /// The degree tally is kept with an explicit insertion order, because the tie-break reads the
    /// node that is currently best and a JavaScript <c>Map</c> iterates in insertion order while a
    /// <c>Dictionary</c> does not. On a graph with ties — which the trap below is made of — the
    /// order decides which vertex is taken and so the size of the answer.
    /// </remarks>
    public static List<int> VertexCoverGreedy(SimpleGraph graph, Counter? counter = null)
    {
        var remaining = new HashSet<int>(Enumerable.Range(0, graph.Edges.Count));
        var chosen = new List<int>();
        while (remaining.Count > 0)
        {
            var degree = new Dictionary<int, int>();
            var insertionOrder = new List<int>();
            foreach (var index in Enumerable.Range(0, graph.Edges.Count).Where(remaining.Contains))
            {
                var (from, to) = graph.Edges[index];
                counter?.Count("edges examined");
                foreach (var node in new[] { from, to })
                {
                    if (!degree.ContainsKey(node))
                    {
                        degree[node] = 0;
                        insertionOrder.Add(node);
                    }
                    degree[node] += 1;
                }
            }

            var best = -1;
            var bestDegree = -1;
            foreach (var node in insertionOrder)
            {
                var count = degree[node];
                if (count > bestDegree || (count == bestDegree && node < best))
                {
                    best = node;
                    bestDegree = count;
                }
            }
            chosen.Add(best);

            // Collected first and deleted after, as in the TypeScript: deleting from a set during
            // its own iteration is defined in both languages and is not something a reader should
            // have to know.
            var done = new List<int>();
            foreach (var index in remaining)
            {
                var (from, to) = graph.Edges[index];
                if (from == best || to == best) done.Add(index);
            }
            foreach (var index in done) remaining.Remove(index);
        }
        chosen.Sort();
        return chosen;
    }

    public static bool IsCover(SimpleGraph graph, IReadOnlyList<int> cover)
    {
        var set = cover.ToHashSet();
        return graph.Edges.All(edge => set.Contains(edge.From) || set.Contains(edge.To));
    }

    /// <summary>The exact answer by exhaustive search over subset sizes.</summary>
    public static List<int> VertexCoverExact(SimpleGraph graph, Counter? counter = null)
    {
        if (graph.Nodes > 22) throw new HardException("exact cover past 22 nodes is not a plan");
        for (var size = 0; size <= graph.Nodes; size += 1)
        {
            var found = ChooseCover(graph, size, [], 0, counter);
            if (found is not null) return found;
        }
        return [];
    }

    private static List<int>? ChooseCover(
        SimpleGraph graph, int size, List<int> chosen, int next, Counter? counter)
    {
        if (chosen.Count == size)
        {
            counter?.Count("subsets");
            return IsCover(graph, chosen) ? [.. chosen] : null;
        }
        for (var node = next; node < graph.Nodes; node += 1)
        {
            chosen.Add(node);
            var found = ChooseCover(graph, size, chosen, node + 1, counter);
            chosen.RemoveAt(chosen.Count - 1);
            if (found is not null) return found;
        }
        return null;
    }

    /// <summary>
    /// The instance greedy-by-degree is built to lose on.
    /// </summary>
    /// <remarks>
    /// One side of k vertices; on the other, for each i from 2 to k, a group of ⌊k/i⌋ vertices
    /// each joined to i of the left side. Greedy prefers the high-degree right-hand groups one
    /// after another and ends up taking almost all of them, where the left side alone covers
    /// everything. The gap grows like the harmonic series, which is to say without bound.
    /// </remarks>
    public static SimpleGraph GreedyTrap(int k)
    {
        if (k < 2) throw new HardException("the trap needs at least two left-hand vertices");
        var edges = new List<(int, int)>();
        var next = k;
        for (var i = 2; i <= k; i += 1)
        {
            for (var group = 0; group < k / i; group += 1)
            {
                var right = next;
                next += 1;
                for (var j = 0; j < i; j += 1) edges.Add(((group * i + j) % k, right));
            }
        }
        return new SimpleGraph(next, edges);
    }

    // -----------------------------------------------------------------------
    // The travelling salesman
    // -----------------------------------------------------------------------

    public static List<Point2> RandomPoints(int count, uint seed = 1)
    {
        var random = new Mulberry32(seed);
        var points = new List<Point2>();
        for (var i = 0; i < count; i += 1) points.Add(new Point2(random.Next() * 100, random.Next() * 100));
        return points;
    }

    /// <summary>
    /// The length of a closed tour.
    /// </summary>
    /// <remarks>
    /// <c>double.Hypot</c> rather than <c>Sqrt(dx*dx + dy*dy)</c>, to match the TypeScript's
    /// <c>Math.hypot</c>. The two differ in the last bits, and tour lengths here are compared
    /// against each other with a 1e-9 threshold, so the difference is not purely cosmetic.
    /// </remarks>
    public static double TourLength(IReadOnlyList<Point2> points, IReadOnlyList<int> order)
    {
        double total = 0;
        for (var i = 0; i < order.Count; i += 1)
        {
            var from = points[order[i]];
            var to = points[order[(i + 1) % order.Count]];
            total += double.Hypot(from.X - to.X, from.Y - to.Y);
        }
        return total;
    }

    /// <summary>Every permutation, with the first city pinned. Correct, and useless past a dozen cities.</summary>
    public static List<int> TourExact(IReadOnlyList<Point2> points, Counter? counter = null)
    {
        if (points.Count > 11) throw new HardException("exhaustive tours past 11 cities are not a plan");
        var rest = Enumerable.Range(1, points.Count - 1).ToList();
        var best = new List<int> { 0 };
        best.AddRange(rest);
        var bestLength = TourLength(points, best);

        void Permute(List<int> prefix, List<int> remaining)
        {
            if (remaining.Count == 0)
            {
                counter?.Count("tours");
                var length = TourLength(points, prefix);
                if (length < bestLength)
                {
                    bestLength = length;
                    best = [.. prefix];
                }
                return;
            }
            for (var i = 0; i < remaining.Count; i += 1)
            {
                prefix.Add(remaining[i]);
                var without = new List<int>(remaining);
                without.RemoveAt(i);
                Permute(prefix, without);
                prefix.RemoveAt(prefix.Count - 1);
            }
        }

        Permute([0], rest);
        return best;
    }

    /// <summary>Always go to the nearest city not yet visited.</summary>
    public static List<int> TourNearest(IReadOnlyList<Point2> points, Counter? counter = null)
    {
        var visited = new HashSet<int> { 0 };
        var order = new List<int> { 0 };
        while (order.Count < points.Count)
        {
            var from = points[order[^1]];
            var best = -1;
            var bestDistance = double.PositiveInfinity;
            for (var i = 0; i < points.Count; i += 1)
            {
                if (visited.Contains(i)) continue;
                counter?.Count("comparisons");
                var distance = double.Hypot(from.X - points[i].X, from.Y - points[i].Y);
                if (distance < bestDistance)
                {
                    bestDistance = distance;
                    best = i;
                }
            }
            visited.Add(best);
            order.Add(best);
        }
        return order;
    }

    /// <summary>
    /// 2-opt: reverse any segment that shortens the tour, until none does.
    /// </summary>
    /// <remarks>
    /// Local search, with no guarantee whatsoever about the answer — only that it cannot be
    /// improved by this particular move. It is the worst-armed of the three and in practice the
    /// best, which is the measurement the lesson is built on.
    /// </remarks>
    public static List<int> TourTwoOpt(
        IReadOnlyList<Point2> points, IReadOnlyList<int>? start = null, Counter? counter = null)
    {
        var order = start is not null ? new List<int>(start) : TourNearest(points);
        var improved = true;
        while (improved)
        {
            improved = false;
            for (var i = 1; i < order.Count - 1 && !improved; i += 1)
            {
                for (var j = i + 1; j < order.Count; j += 1)
                {
                    counter?.Count("moves considered");
                    var candidate = new List<int>(order[..i]);
                    var middle = new List<int>(order[i..(j + 1)]);
                    middle.Reverse();
                    candidate.AddRange(middle);
                    candidate.AddRange(order[(j + 1)..]);
                    if (TourLength(points, candidate) < TourLength(points, order) - 1e-9)
                    {
                        order = candidate;
                        counter?.Count("moves taken");
                        improved = true;
                        break;
                    }
                }
            }
        }
        return order;
    }

    // -----------------------------------------------------------------------
    // Backtracking
    // -----------------------------------------------------------------------

    /// <summary>All ways of placing n non-attacking queens, by trying every square in every row.</summary>
    public static long QueensBruteForce(int n, Counter? counter = null)
    {
        if (n > 8) throw new HardException("unpruned queens past 8 is not a plan");
        long solutions = 0;
        var columns = new List<int>();

        void Place(int row)
        {
            if (row == n)
            {
                counter?.Count("placements");
                if (Legal(columns)) solutions += 1;
                return;
            }
            for (var column = 0; column < n; column += 1)
            {
                columns.Add(column);
                Place(row + 1);
                columns.RemoveAt(columns.Count - 1);
            }
        }

        Place(0);
        return solutions;
    }

    /// <summary>The same count, rejecting a placement the moment it conflicts.</summary>
    public static long QueensBacktracking(int n, Counter? counter = null)
    {
        long solutions = 0;
        var columns = new List<int>();

        void Place(int row)
        {
            if (row == n)
            {
                solutions += 1;
                return;
            }
            for (var column = 0; column < n; column += 1)
            {
                counter?.Count("placements");
                if (!Safe(columns, column)) continue;
                columns.Add(column);
                Place(row + 1);
                columns.RemoveAt(columns.Count - 1);
            }
        }

        Place(0);
        return solutions;
    }

    private static bool Safe(IReadOnlyList<int> columns, int column)
    {
        var row = columns.Count;
        for (var i = 0; i < row; i += 1)
        {
            if (columns[i] == column) return false;
            if (row - i == Math.Abs(column - columns[i])) return false;
        }
        return true;
    }

    private static bool Legal(IReadOnlyList<int> columns)
    {
        for (var i = 0; i < columns.Count; i += 1)
        {
            for (var j = i + 1; j < columns.Count; j += 1)
            {
                if (columns[i] == columns[j]) return false;
                if (j - i == Math.Abs(columns[j] - columns[i])) return false;
            }
        }
        return true;
    }
}

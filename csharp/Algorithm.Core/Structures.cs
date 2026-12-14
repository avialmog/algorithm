namespace Algorithm;

/// <summary>
/// The four structures that make the fast algorithms possible, instrumented.
/// </summary>
/// <remarks>
/// <para>
/// An algorithm's cost is usually the cost of the structure underneath it: Dijkstra is a heap with
/// a loop round it, and a hash table is what turns "is this in the set" from a search into a
/// lookup. The four here are the ones whose behaviour is worth measuring directly.
/// </para>
/// <para>
/// Two of the TypeScript module's hard-won lessons cannot be relearned here, and that is the
/// finding. The mixing hash there needed <c>&gt;&gt;&gt; 0</c> after every xor because
/// JavaScript's <c>^</c> yields a signed 32-bit result, and omitting one turned the hash negative
/// half the time; written over <c>uint</c>, the bug is unrepresentable. And the recursive tree
/// height there throws a catchable <c>RangeError</c> on a degenerate tree, which is how that
/// module demonstrates the overflow; a .NET <c>StackOverflowException</c> cannot be caught at all,
/// so the same demonstration would end the test run. See <see cref="TreeHeightRecursive"/>.
/// </para>
/// </remarks>
public class StructureException : Exception
{
    public StructureException(string message) : base(message) { }
}

public static class Structures
{
    /* ------------------------------------------------------------------ hashing */

    /// <summary>The hash every tutorial writes: the key modulo the table size.</summary>
    public static int ModHash(long key, int slots) => (int)(((key % slots) + slots) % slots);

    /// <summary>
    /// A mixing hash, in the Fibonacci style: multiply by 2³²/φ and take the high bits.
    /// </summary>
    /// <remarks>
    /// <para>
    /// The difference from the modulo hash is what it does with structured keys. Real keys are
    /// almost never random — identifiers, timestamps, multiples of a page size, offsets in a grid
    /// — and the modulo hash maps any key pattern sharing a factor with the table size onto a
    /// fraction of the slots. Multiplying first spreads the pattern out.
    /// </para>
    /// <para>
    /// The TypeScript version of this function carries a long comment about needing
    /// <c>&gt;&gt;&gt; 0</c> after every xor and not only after the multiplications, because a
    /// missing one made the hash negative and indexed a slot that did not exist. Over <c>uint</c>
    /// there is nothing to remember: xor of two unsigned values is unsigned, and the bug has no
    /// form it could take. A whole class of defect is removed by the type rather than by care.
    /// </para>
    /// </remarks>
    public static int MixHash(long key, int slots)
    {
        unchecked
        {
            var x = (uint)((int)key * (int)0x9e3779b1);
            x ^= x >> 15;
            x = (uint)((int)x * (int)0x85ebca6b);
            x ^= x >> 13;
            return (int)(x % (uint)slots);
        }
    }

    /// <summary>What one filled hash table looks like.</summary>
    /// <param name="Longest">The longest chain, which is what the worst lookup costs.</param>
    /// <param name="MeanChain">The mean chain length over non-empty slots.</param>
    /// <param name="LookupCost">Total comparisons to look every stored key up once.</param>
    public sealed record TableReport(
        int Slots, int Stored, double Load, int Longest, double MeanChain, int Empty, long LookupCost);

    /// <summary>
    /// A hash table with chaining, reported on rather than used.
    /// </summary>
    /// <remarks>
    /// Chaining rather than open addressing because the failure mode is easier to see: a chain is
    /// a number, and a cluster in an open-addressed table is a thing you have to go looking for.
    /// </remarks>
    public static TableReport ChainedTable(
        IReadOnlyList<long> keys, int slots, Func<long, int, int> hash, Counter? counter = null)
    {
        if (slots < 1) throw new StructureException($"{slots} is not a table size");
        var chains = new List<long>[slots];
        for (var i = 0; i < slots; i += 1) chains[i] = [];
        foreach (var key in keys)
        {
            counter?.Count("hashes");
            chains[hash(key, slots)].Add(key);
        }

        long lookupCost = 0;
        foreach (var key in keys)
        {
            foreach (var candidate in chains[hash(key, slots)])
            {
                lookupCost += 1;
                counter?.Count("comparisons");
                if (candidate == key) break;
            }
        }

        var lengths = chains.Select(chain => chain.Count).ToArray();
        var used = lengths.Where(length => length > 0).ToArray();
        return new TableReport(
            slots,
            keys.Count,
            (double)keys.Count / slots,
            lengths.Length == 0 ? 0 : Math.Max(0, lengths.Max()),
            used.Length == 0 ? 0 : used.Average(),
            lengths.Count(length => length == 0),
            lookupCost);
    }

    /// <summary>
    /// Open addressing with linear probing, which is where load factor stops being an abstraction.
    /// </summary>
    /// <remarks>
    /// Knuth's analysis says the expected probes for an unsuccessful search is ½(1 + 1/(1−α)²) —
    /// 2.5 probes at a load factor of 0.5 and 50.5 at 0.9. The curve is not gentle: the last tenth
    /// of the table costs twenty times what the first half did, which is why every real
    /// implementation grows at about 0.7 and never fills up.
    /// </remarks>
    public static (long Probes, int Longest, double FailedProbes) LinearProbing(
        IReadOnlyList<long> keys, int slots, Func<long, int, int> hash, Counter? counter = null)
    {
        if (keys.Count > slots) throw new StructureException("open addressing cannot store more than it has slots");
        var table = new long?[slots];
        long probes = 0;
        var longest = 0;

        foreach (var key in keys)
        {
            var index = hash(key, slots);
            var used = 1;
            while (table[index] is not null)
            {
                index = (index + 1) % slots;
                used += 1;
                counter?.Count("probes");
            }
            table[index] = key;
            probes += used;
            if (used > longest) longest = used;
        }

        // The unsuccessful search, which is the case the formula is about and the case a lookup of
        // a missing key actually takes.
        long failedProbes = 0;
        for (var i = 0; i < slots; i += 1)
        {
            var index = hash(1_000_000 + i, slots);
            var used = 1;
            while (table[index] is not null)
            {
                index = (index + 1) % slots;
                used += 1;
            }
            failedProbes += used;
        }

        return (probes, longest, (double)failedProbes / slots);
    }

    /// <summary>Knuth's expected probe count for an unsuccessful search in a linearly probed table.</summary>
    public static double ExpectedFailedProbes(double load)
    {
        if (load < 0 || load >= 1) throw new StructureException($"a load factor of {load} is not in [0, 1)");
        return 0.5 * (1 + 1 / ((1 - load) * (1 - load)));
    }

    /// <summary>
    /// The birthday problem, which is why hash collisions start much earlier than people expect.
    /// </summary>
    /// <remarks>
    /// With k keys in n slots the chance of a collision passes a half at about 1.177√n — 23 keys
    /// in 365 slots. A table 6% full is already more likely than not to have a collision, so
    /// "collisions are rare" is false at every useful load factor.
    /// </remarks>
    public static double CollisionChance(int keys, int slots)
    {
        if (keys > slots) return 1;
        double noCollision = 1;
        for (var i = 0; i < keys; i += 1) noCollision *= (double)(slots - i) / slots;
        return 1 - noCollision;
    }

    /* ----------------------------------------------------------- growable array */

    /// <summary>What n appends cost.</summary>
    /// <param name="Copied">Elements copied across all the reallocations.</param>
    /// <param name="PerAppend">Copies per append: the amortised cost, which is the number that matters.</param>
    /// <param name="WorstCopy">The largest single copy, which is the latency spike a user sees.</param>
    public sealed record GrowthReport(
        int Appended, long Copied, int Reallocations, double PerAppend, int WorstCopy);

    /// <summary>
    /// Appending n times to an array that grows by a factor, counting every element ever copied.
    /// </summary>
    /// <remarks>
    /// Amortised analysis made concrete. Doubling copies about n elements in total for n appends —
    /// two per append, by the geometric series — so the per-append cost is constant even though
    /// one append in log n is expensive. Growing by a fixed amount copies n²/(2k) elements, and
    /// quadratic is what "it got slow once the list got big" is.
    /// </remarks>
    public static GrowthReport GrowByFactor(int appends, double factor, Counter? counter = null)
    {
        if (factor <= 1) throw new StructureException($"growing by {factor} never grows");
        var capacity = 1;
        long copied = 0;
        var reallocations = 0;
        var worstCopy = 0;

        for (var size = 0; size < appends; size += 1)
        {
            if (size == capacity)
            {
                var next = Math.Max(capacity + 1, (int)Math.Floor(capacity * factor));
                copied += size;
                counter?.Count("copies", size);
                if (size > worstCopy) worstCopy = size;
                reallocations += 1;
                capacity = next;
            }
            counter?.Count("appends");
        }

        return new GrowthReport(appends, copied, reallocations, appends == 0 ? 0 : (double)copied / appends, worstCopy);
    }

    /// <summary>The same with a fixed growth step, which is the version that is quietly quadratic.</summary>
    public static GrowthReport GrowByStep(int appends, int step, Counter? counter = null)
    {
        if (step < 1) throw new StructureException($"a step of {step} is not a step");
        var capacity = step;
        long copied = 0;
        var reallocations = 0;
        var worstCopy = 0;

        for (var size = 0; size < appends; size += 1)
        {
            if (size == capacity)
            {
                copied += size;
                counter?.Count("copies", size);
                if (size > worstCopy) worstCopy = size;
                reallocations += 1;
                capacity += step;
            }
            counter?.Count("appends");
        }

        return new GrowthReport(appends, copied, reallocations, appends == 0 ? 0 : (double)copied / appends, worstCopy);
    }

    /* --------------------------------------------------------------- union–find */

    /// <summary>The worst case without the optimisations: union everything into a chain.</summary>
    public static UnionFind ChainUnions(int size, bool compress, bool byRank, Counter? counter = null)
    {
        var structure = new UnionFind(size, compress, byRank, counter);
        for (var i = 1; i < size; i += 1) structure.Union(i - 1, i);
        // Then ask about every element, which is where the shape of the tree is paid for.
        for (var i = 0; i < size; i += 1) structure.Find(i);
        return structure;
    }

    /* ------------------------------------------------------------- search trees */

    /// <summary>An unbalanced binary search tree: the structure whose cost its input order decides.</summary>
    public static TreeNode? InsertAll(IReadOnlyList<int> keys, Counter? counter = null)
    {
        TreeNode? root = null;
        foreach (var key in keys)
        {
            if (root is null)
            {
                root = new TreeNode(key);
                continue;
            }
            var cursor = root;
            while (true)
            {
                counter?.Count("comparisons");
                if (key < cursor.Key)
                {
                    if (cursor.Left is null)
                    {
                        cursor.Left = new TreeNode(key);
                        break;
                    }
                    cursor = cursor.Left;
                }
                else
                {
                    if (cursor.Right is null)
                    {
                        cursor.Right = new TreeNode(key);
                        break;
                    }
                    cursor = cursor.Right;
                }
            }
        }
        return root;
    }

    /// <summary>The height of a tree, measured with an explicit stack.</summary>
    public static int TreeHeight(TreeNode? node)
    {
        var height = 0;
        var stack = new Stack<(TreeNode Node, int Depth)>();
        if (node is not null) stack.Push((node, 1));
        while (stack.Count > 0)
        {
            var (current, depth) = stack.Pop();
            if (depth > height) height = depth;
            if (current.Left is not null) stack.Push((current.Left, depth + 1));
            if (current.Right is not null) stack.Push((current.Right, depth + 1));
        }
        return height;
    }

    /// <summary>
    /// The same in the obvious form, which cannot measure the tree this module is about.
    /// </summary>
    /// <remarks>
    /// On a tree built from sorted input — the degenerate case the module exists to show — this
    /// recurses once per element. In TypeScript that raises a catchable <c>RangeError</c>, and the
    /// sibling test demonstrates the overflow and carries on. .NET throws
    /// <c>StackOverflowException</c>, which since .NET 2.0 cannot be caught and terminates the
    /// process — so the same demonstration would take the whole test run with it. The function is
    /// kept, and the tests use it only where the tree is shallow; the depth at which it is still
    /// safe is measured rather than guessed.
    /// </remarks>
    public static int TreeHeightRecursive(TreeNode? node)
    {
        if (node is null) return 0;
        return 1 + Math.Max(TreeHeightRecursive(node.Left), TreeHeightRecursive(node.Right));
    }

    /// <summary>
    /// The same recursion, asking before each descent whether there is stack left to descend into.
    /// </summary>
    /// <remarks>
    /// The port's answer to a problem the TypeScript does not have. There, a runaway recursion
    /// raises <c>RangeError</c> and the test catches it, so the degenerate tree can be
    /// demonstrated. Here the equivalent failure is uncatchable, so the demonstration has to be
    /// made before the stack is gone rather than after:
    /// <c>RuntimeHelpers.EnsureSufficientExecutionStack</c> throws
    /// <see cref="InsufficientExecutionStackException"/>, which is an ordinary catchable
    /// exception, while there is still room to unwind.
    ///
    /// Which makes this the better-behaved of the two, and for a reason worth generalising: a
    /// check that runs before the dangerous step beats a handler that runs after it, and C# needs
    /// that discipline precisely because its failure is unrecoverable.
    /// </remarks>
    public static int TreeHeightGuarded(TreeNode? node)
    {
        if (node is null) return 0;
        System.Runtime.CompilerServices.RuntimeHelpers.EnsureSufficientExecutionStack();
        return 1 + Math.Max(TreeHeightGuarded(node.Left), TreeHeightGuarded(node.Right));
    }

    /// <summary>The cost of looking every key up: the number the user actually experiences.</summary>
    public static long SearchAll(TreeNode? root, IReadOnlyList<int> keys, Counter? counter = null)
    {
        long total = 0;
        foreach (var key in keys)
        {
            var cursor = root;
            while (cursor is not null)
            {
                total += 1;
                counter?.Count("comparisons");
                if (key == cursor.Key) break;
                cursor = key < cursor.Key ? cursor.Left : cursor.Right;
            }
        }
        return total;
    }

    /// <summary>A deterministic shuffle, so every count on the page is the count a reader sees.</summary>
    public static int[] Shuffled(int n, uint seed = Mulberry32.DefaultSeed)
    {
        var values = Enumerable.Range(0, n).ToArray();
        var random = new Mulberry32(seed);
        for (var i = values.Length - 1; i > 0; i -= 1)
        {
            var j = random.NextBelow(i + 1);
            (values[i], values[j]) = (values[j], values[i]);
        }
        return values;
    }
}

/// <summary>A node of an unbalanced binary search tree.</summary>
public sealed class TreeNode
{
    public TreeNode(int key) => Key = key;

    public int Key { get; }
    public TreeNode? Left { get; set; }
    public TreeNode? Right { get; set; }
}

/// <summary>
/// Union–find: the structure behind Kruskal's algorithm and every "already in the same group"
/// question.
/// </summary>
/// <remarks>
/// Two optimisations, both one line, measured separately because the combination is the famous
/// result: with both, m operations cost O(m α(n)), where α is the inverse Ackermann function — a
/// function below 5 for every n that will ever be stored in a computer, and therefore constant in
/// every sense except the mathematical one.
/// </remarks>
public sealed class UnionFind
{
    private readonly int[] parent;
    private readonly int[] rank;
    private readonly bool compress;
    private readonly bool byRank;
    private readonly Counter? counter;

    public UnionFind(int size, bool compress = true, bool byRank = true, Counter? counter = null)
    {
        if (size < 1) throw new StructureException($"{size} is not a size");
        Size = size;
        parent = Enumerable.Range(0, size).ToArray();
        rank = new int[size];
        this.compress = compress;
        this.byRank = byRank;
        this.counter = counter;
    }

    public int Size { get; }

    public int Find(int item)
    {
        if (item < 0 || item >= Size) throw new StructureException($"no item {item} in a structure of {Size}");
        var root = item;
        while (parent[root] != root)
        {
            counter?.Count("hops");
            root = parent[root];
        }
        if (compress)
        {
            var cursor = item;
            while (parent[cursor] != root)
            {
                var next = parent[cursor];
                parent[cursor] = root;
                counter?.Count("rewrites");
                cursor = next;
            }
        }
        return root;
    }

    public bool Union(int a, int b)
    {
        var rootA = Find(a);
        var rootB = Find(b);
        if (rootA == rootB) return false;
        if (!byRank)
        {
            parent[rootA] = rootB;
            return true;
        }
        if (rank[rootA] < rank[rootB]) parent[rootA] = rootB;
        else if (rank[rootA] > rank[rootB]) parent[rootB] = rootA;
        else
        {
            parent[rootB] = rootA;
            rank[rootA] += 1;
        }
        return true;
    }

    public bool Connected(int a, int b) => Find(a) == Find(b);

    /// <summary>The deepest chain still in the structure, which is what the next Find might cost.</summary>
    public int Depth()
    {
        var deepest = 0;
        for (var item = 0; item < Size; item += 1)
        {
            var depth = 0;
            var cursor = item;
            while (parent[cursor] != cursor)
            {
                cursor = parent[cursor];
                depth += 1;
            }
            if (depth > deepest) deepest = depth;
        }
        return deepest;
    }
}

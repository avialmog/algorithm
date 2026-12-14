namespace Algorithm;

/// <summary>
/// Dynamic programming and greedy choice: the two ways of not solving the same problem twice.
/// </summary>
/// <remarks>
/// <para>
/// Both start from the same observation — that a big problem is made of smaller ones — and then
/// part company over one question: can you tell, at each step, which smaller problem to keep? A
/// greedy algorithm bets that you can. Dynamic programming assumes you cannot, and so keeps every
/// answer it might later need.
/// </para>
/// <para>
/// Two things in this port are load-bearing and would be easy to get wrong. Every sort here is
/// <c>OrderBy</c>, never <c>Array.Sort</c> or <c>List&lt;T&gt;.Sort</c>, because
/// <c>Array.prototype.sort</c> is stable and the scheduling result depends on how ties are broken
/// — this is the module where the sorting lesson's finding stops being a curiosity. And
/// <see cref="Interval"/> is a class rather than a record, so that two intervals with the same
/// endpoints are different intervals: the conflict count compares with <c>!==</c> in TypeScript,
/// which is reference identity, and a value-equal struct would quietly exclude duplicates from
/// each other's tally.
/// </para>
/// </remarks>
public class DynamicException : Exception
{
    public DynamicException(string message) : base(message) { }
}

/// <summary>What a table-filling run cost.</summary>
/// <param name="Cells">Table entries computed: the running time, in the only unit the algorithm has.</param>
/// <param name="Memory">Numbers held at once: the running space, which is the part the recurrence hides.</param>
public readonly record struct TableResult(int Distance, long Cells, long Memory);

/// <summary>One thing that can go in the knapsack.</summary>
public sealed record Item(string Name, double Value, int Weight);

/// <summary>What came out of it.</summary>
public sealed record Packing(double Value, int Weight, List<string> Chosen);

/// <summary>
/// An interval, as a class so that identical endpoints are still two different intervals.
/// </summary>
/// <remarks>
/// The fewest-conflicts rule counts, for each interval, how many others overlap it, excluding
/// itself — and in TypeScript "itself" means <c>other !== one</c>, which is reference identity.
/// A record or struct would compare by value, so a duplicated interval would be excluded from its
/// twin's count as well as its own, and the conflict numbers would differ from the TypeScript's
/// for exactly the inputs that generate duplicates. Which the random generator does.
/// </remarks>
public sealed class Interval
{
    public Interval(int start, int end)
    {
        Start = start;
        End = end;
    }

    public int Start { get; }
    public int End { get; }

    public override string ToString() => $"[{Start},{End})";
}

/// <summary>An amount where the greedy choice was not the best one.</summary>
/// <param name="Greedy">How many coins greedy used, or null where greedy found no solution at all.</param>
/// <param name="Optimal">How many the table used, or null where the amount genuinely cannot be made.</param>
public readonly record struct CoinGap(int Amount, int? Greedy, int? Optimal);

public static class Dynamic
{
    // -----------------------------------------------------------------------
    // Edit distance: the table everyone draws
    // -----------------------------------------------------------------------

    /// <summary>
    /// Levenshtein distance with the whole (n+1)(m+1) table kept.
    /// </summary>
    /// <remarks>
    /// Keeping the table is what lets the edits themselves be read back afterwards, which is why a
    /// diff tool keeps it and a spell checker does not.
    /// </remarks>
    public static TableResult EditDistance(string a, string b, Counter? counter = null)
    {
        var rows = a.Length + 1;
        var columns = b.Length + 1;
        var table = new int[rows][];
        for (var i = 0; i < rows; i += 1) table[i] = new int[columns];
        for (var i = 0; i < rows; i += 1) table[i][0] = i;
        for (var j = 0; j < columns; j += 1) table[0][j] = j;

        long cells = 0;
        for (var i = 1; i < rows; i += 1)
        {
            for (var j = 1; j < columns; j += 1)
            {
                counter?.Count("comparisons");
                var substitution = table[i - 1][j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1);
                var deletion = table[i - 1][j] + 1;
                var insertion = table[i][j - 1] + 1;
                table[i][j] = Math.Min(substitution, Math.Min(deletion, insertion));
                counter?.Count("cells");
                cells += 1;
            }
        }
        return new TableResult(table[rows - 1][columns - 1], cells, (long)rows * columns);
    }

    /// <summary>The same table, returned whole, so a page can show the thing the prose describes.</summary>
    public static int[][] EditDistanceMatrix(string a, string b)
    {
        var table = new int[a.Length + 1][];
        for (var i = 0; i <= a.Length; i += 1) table[i] = new int[b.Length + 1];
        for (var i = 0; i <= a.Length; i += 1) table[i][0] = i;
        for (var j = 0; j <= b.Length; j += 1) table[0][j] = j;
        for (var i = 1; i <= a.Length; i += 1)
        {
            for (var j = 1; j <= b.Length; j += 1)
            {
                table[i][j] = Math.Min(
                    table[i - 1][j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1),
                    Math.Min(table[i - 1][j] + 1, table[i][j - 1] + 1));
            }
        }
        return table;
    }

    /// <summary>
    /// The same distance from two rows.
    /// </summary>
    /// <remarks>
    /// The recurrence only ever reads the row above, so the rest of the table is being kept for
    /// the reconstruction and nothing else. Dropping it changes the space from O(nm) to O(m) and
    /// the time not at all — the cell count is identical, which is the point worth measuring.
    /// "Dynamic programming is expensive" is usually a claim about memory wearing a claim about
    /// time's clothes.
    /// </remarks>
    public static TableResult EditDistanceRows(string a, string b, Counter? counter = null)
    {
        var columns = b.Length + 1;
        var previous = Enumerable.Range(0, columns).ToArray();
        var current = new int[columns];

        long cells = 0;
        for (var i = 1; i <= a.Length; i += 1)
        {
            current[0] = i;
            for (var j = 1; j < columns; j += 1)
            {
                counter?.Count("comparisons");
                current[j] = Math.Min(
                    previous[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1),
                    Math.Min(previous[j] + 1, current[j - 1] + 1));
                counter?.Count("cells");
                cells += 1;
            }
            (previous, current) = (current, previous);
        }
        return new TableResult(previous[columns - 1], cells, 2L * columns);
    }

    /// <summary>The longest subsequence common to both strings, with the subsequence read back.</summary>
    public static (int Length, string Text, long Cells) LongestCommonSubsequence(
        string a, string b, Counter? counter = null)
    {
        var rows = a.Length + 1;
        var columns = b.Length + 1;
        var table = new int[rows][];
        for (var i = 0; i < rows; i += 1) table[i] = new int[columns];

        long cells = 0;
        for (var i = 1; i < rows; i += 1)
        {
            for (var j = 1; j < columns; j += 1)
            {
                counter?.Count("comparisons");
                table[i][j] = a[i - 1] == b[j - 1]
                    ? table[i - 1][j - 1] + 1
                    : Math.Max(table[i - 1][j], table[i][j - 1]);
                counter?.Count("cells");
                cells += 1;
            }
        }

        var x = a.Length;
        var y = b.Length;
        var letters = new List<char>();
        while (x > 0 && y > 0)
        {
            if (a[x - 1] == b[y - 1])
            {
                letters.Add(a[x - 1]);
                x -= 1;
                y -= 1;
            }
            else if (table[x - 1][y] >= table[x][y - 1]) x -= 1;
            else y -= 1;
        }
        letters.Reverse();
        return (table[rows - 1][columns - 1], new string([.. letters]), cells);
    }

    // -----------------------------------------------------------------------
    // Making change: where the greedy bet is a property of the coins
    // -----------------------------------------------------------------------

    private static void CheckCoins(IReadOnlyList<int> coins, int amount)
    {
        if (coins.Count == 0) throw new DynamicException("there is nothing to make change with");
        if (coins.Any(coin => coin <= 0)) throw new DynamicException("a coin is a positive whole number");
        if (amount < 0) throw new DynamicException("an amount is a whole number of units");
    }

    /// <summary>
    /// Take the largest coin that fits, repeatedly.
    /// </summary>
    /// <remarks>
    /// This is how every human makes change, and on the coins of every circulating currency it is
    /// also optimal — not a coincidence, because currencies are designed so that it is. On other
    /// coin sets it is wrong, and on some it fails to find a solution that exists.
    /// </remarks>
    public static List<int>? GreedyCoins(IReadOnlyList<int> coins, int amount, Counter? counter = null)
    {
        CheckCoins(coins, amount);
        var sorted = coins.OrderByDescending(c => c).ToList();
        var used = new List<int>();
        var left = amount;
        foreach (var coin in sorted)
        {
            while (coin <= left)
            {
                counter?.Count("choices");
                used.Add(coin);
                left -= coin;
            }
        }
        return left == 0 ? used : null;
    }

    /// <summary>The fewest coins, by filling a table of every amount up to the one asked for.</summary>
    public static List<int>? FewestCoins(IReadOnlyList<int> coins, int amount, Counter? counter = null)
    {
        CheckCoins(coins, amount);
        var best = new double[amount + 1];
        Array.Fill(best, double.PositiveInfinity);
        var first = new int[amount + 1];
        Array.Fill(first, -1);
        best[0] = 0;
        for (var value = 1; value <= amount; value += 1)
        {
            foreach (var coin in coins)
            {
                if (coin > value) continue;
                counter?.Count("cells");
                if (best[value - coin] + 1 < best[value])
                {
                    best[value] = best[value - coin] + 1;
                    first[value] = coin;
                }
            }
        }
        if (!double.IsFinite(best[amount])) return null;

        var used = new List<int>();
        var left = amount;
        while (left > 0)
        {
            used.Add(first[left]);
            left -= first[left];
        }
        return used;
    }

    /// <summary>
    /// Every amount up to <paramref name="upTo"/> where the greedy choice is not the best one.
    /// </summary>
    /// <remarks>
    /// The honest way to state "greedy works for these coins": not an argument, a search.
    /// </remarks>
    public static List<CoinGap> CoinGaps(IReadOnlyList<int> coins, int upTo)
    {
        var gaps = new List<CoinGap>();
        for (var amount = 1; amount <= upTo; amount += 1)
        {
            var greedy = GreedyCoins(coins, amount)?.Count;
            var optimal = FewestCoins(coins, amount)?.Count;
            if (greedy != optimal) gaps.Add(new CoinGap(amount, greedy, optimal));
        }
        return gaps;
    }

    // -----------------------------------------------------------------------
    // The knapsack, and the ratio that nearly works
    // -----------------------------------------------------------------------

    private static void CheckCapacity(int capacity)
    {
        if (capacity < 0) throw new DynamicException("a capacity is a whole number of units");
    }

    /// <summary>The table over (items × capacity): the pseudo-polynomial one, exact and often enormous.</summary>
    public static (Packing Packing, long Cells) KnapsackTable(
        IReadOnlyList<Item> items, int capacity, Counter? counter = null)
    {
        CheckCapacity(capacity);
        var rows = items.Count + 1;
        var table = new double[rows][];
        for (var i = 0; i < rows; i += 1) table[i] = new double[capacity + 1];

        long cells = 0;
        for (var i = 1; i < rows; i += 1)
        {
            var item = items[i - 1];
            for (var room = 0; room <= capacity; room += 1)
            {
                counter?.Count("cells");
                cells += 1;
                table[i][room] = item.Weight > room
                    ? table[i - 1][room]
                    : Math.Max(table[i - 1][room], table[i - 1][room - item.Weight] + item.Value);
            }
        }

        var chosen = new List<string>();
        var left = capacity;
        var weight = 0;
        for (var i = items.Count; i > 0; i -= 1)
        {
            if (table[i][left] != table[i - 1][left])
            {
                var item = items[i - 1];
                chosen.Add(item.Name);
                weight += item.Weight;
                left -= item.Weight;
            }
        }
        chosen.Reverse();
        return (new Packing(table[items.Count][capacity], weight, chosen), cells);
    }

    /// <summary>
    /// The same answer from recursion with a memo, which visits only the subproblems it can reach.
    /// </summary>
    /// <remarks>
    /// The table computes every (item, capacity) pair whether or not any sequence of choices can
    /// arrive at it. Memoised recursion computes exactly the reachable ones, and when the weights
    /// are coarse most pairs are unreachable and the saving is most of the table. The two are the
    /// same algorithm with different ideas about who decides what gets computed.
    /// </remarks>
    public static (Packing Packing, int Visited) KnapsackMemo(
        IReadOnlyList<Item> items, int capacity, Counter? counter = null)
    {
        CheckCapacity(capacity);
        var memo = new Dictionary<long, double>();

        double Best(int index, int room)
        {
            if (index == items.Count) return 0;
            var key = (long)index * (capacity + 1) + room;
            if (memo.TryGetValue(key, out var seen))
            {
                counter?.Count("memo hits");
                return seen;
            }
            counter?.Count("cells");
            var item = items[index];
            var without = Best(index + 1, room);
            var answer = item.Weight > room
                ? without
                : Math.Max(without, Best(index + 1, room - item.Weight) + item.Value);
            memo[key] = answer;
            return answer;
        }

        var value = Best(0, capacity);

        var chosen = new List<string>();
        var left = capacity;
        var weight = 0;
        for (var index = 0; index < items.Count; index += 1)
        {
            var item = items[index];
            if (item.Weight <= left && Best(index + 1, left - item.Weight) + item.Value == Best(index, left))
            {
                chosen.Add(item.Name);
                weight += item.Weight;
                left -= item.Weight;
            }
        }
        return (new Packing(value, weight, chosen), memo.Count);
    }

    /// <summary>Take whole items by value per unit weight, best ratio first. Fast, simple, not optimal.</summary>
    public static Packing KnapsackGreedy(IReadOnlyList<Item> items, int capacity, Counter? counter = null)
    {
        CheckCapacity(capacity);
        var order = items.OrderByDescending(item => item.Value / item.Weight).ToList();
        var chosen = new List<string>();
        double value = 0;
        var weight = 0;
        foreach (var item in order)
        {
            counter?.Count("choices");
            if (weight + item.Weight <= capacity)
            {
                chosen.Add(item.Name);
                value += item.Value;
                weight += item.Weight;
            }
        }
        return new Packing(value, weight, chosen);
    }

    /// <summary>
    /// The same ratio rule where items may be cut, which is optimal — provably, by exchange.
    /// </summary>
    /// <remarks>
    /// The identical greedy rule is exactly right on the fractional problem and can be arbitrarily
    /// wrong on the whole-item one. Nothing about the rule changed; what changed is whether the
    /// last choice can be taken in part. It is also an upper bound on the whole-item optimum, and
    /// therefore the bound every branch-and-bound solver prunes with.
    /// </remarks>
    public static double KnapsackFractional(IReadOnlyList<Item> items, int capacity)
    {
        CheckCapacity(capacity);
        var order = items.OrderByDescending(item => item.Value / item.Weight).ToList();
        double value = 0;
        var room = capacity;
        foreach (var item in order)
        {
            if (item.Weight <= room)
            {
                value += item.Value;
                room -= item.Weight;
            }
            else
            {
                value += item.Value * room / item.Weight;
                break;
            }
        }
        return value;
    }

    /// <summary>The two-item instance that breaks the ratio rule, scaled to a capacity.</summary>
    public static List<Item> RatioTrap(int capacity)
    {
        CheckCapacity(capacity);
        if (capacity < 2) throw new DynamicException("the trap needs room for both items");
        return [new Item("light", 10, 1), new Item("heavy", 10.0 * capacity, capacity)];
    }

    public static List<Item> RandomItems(int count, uint seed = Mulberry32.DefaultSeed)
    {
        var random = new Mulberry32(seed);
        return [.. Enumerable.Range(0, count).Select(i =>
            new Item($"item {i + 1}", 1 + random.NextBelow(100), 1 + random.NextBelow(40)))];
    }

    // -----------------------------------------------------------------------
    // Interval scheduling: four plausible greedy rules, one of them right
    // -----------------------------------------------------------------------

    public static readonly string[] ScheduleRules =
        ["earliest finish", "earliest start", "shortest", "fewest conflicts"];

    private static bool Overlaps(Interval one, Interval other) =>
        one.Start < other.End && other.Start < one.End;

    /// <summary>
    /// Fit as many non-overlapping intervals as possible, by one of four rules.
    /// </summary>
    /// <remarks>
    /// <para>
    /// Only the first is optimal, and the proof is two lines: whatever an optimal schedule does
    /// first, swapping in the earliest-finishing interval leaves at least as much room, so by
    /// induction the greedy schedule is at least as large. The other three are the rules a
    /// reasonable person proposes, and the measurements rank them by how badly each is wrong
    /// rather than by whether it is.
    /// </para>
    /// <para>
    /// Which makes the tie-break load-bearing, so it is stated rather than left to the sort. Ties
    /// are broken by arrival order — <c>OrderBy</c> is stable, as
    /// <c>Array.prototype.sort</c> is — and every counterexample to fewest-conflicts that the
    /// sibling project's search found is a tie broken the wrong way. Had this port reached for
    /// <c>List&lt;T&gt;.Sort</c>, which is not stable, the counterexamples would have changed and
    /// the rule's failure rate with them.
    /// </para>
    /// </remarks>
    public static List<Interval> Schedule(
        IReadOnlyList<Interval> intervals, string rule = "earliest finish", Counter? counter = null)
    {
        foreach (var interval in intervals)
        {
            if (interval.End < interval.Start) throw new DynamicException("an interval ends after it starts");
        }

        List<Interval> order;
        if (rule == "earliest finish") order = [.. intervals.OrderBy(x => x.End)];
        else if (rule == "earliest start") order = [.. intervals.OrderBy(x => x.Start)];
        else if (rule == "shortest") order = [.. intervals.OrderBy(x => x.End - x.Start)];
        else if (rule == "fewest conflicts")
        {
            int Conflicts(Interval one) =>
                intervals.Count(other => !ReferenceEquals(other, one) && Overlaps(one, other));
            order = [.. intervals.OrderBy(Conflicts)];
        }
        else throw new DynamicException($"no scheduling rule called {rule}");

        var taken = new List<Interval>();
        foreach (var interval in order)
        {
            counter?.Count("choices");
            if (taken.All(other => !Overlaps(interval, other))) taken.Add(interval);
        }
        return [.. taken.OrderBy(x => x.Start)];
    }

    public static List<Interval> RandomIntervals(int count, int span = 100, uint seed = Mulberry32.DefaultSeed)
    {
        var random = new Mulberry32(seed);
        var intervals = new List<Interval>();
        for (var i = 0; i < count; i += 1)
        {
            var start = random.NextBelow(span);
            intervals.Add(new Interval(start, start + 1 + random.NextBelow(span / 5)));
        }
        return intervals;
    }

    // -----------------------------------------------------------------------
    // Longest increasing subsequence
    // -----------------------------------------------------------------------

    /// <summary>The quadratic recurrence: for each element, the best subsequence ending there.</summary>
    public static (int Length, List<int> Sequence) LongestIncreasingQuadratic(
        IReadOnlyList<int> values, Counter? counter = null)
    {
        var best = new int[values.Count];
        Array.Fill(best, 1);
        var from = new int[values.Count];
        Array.Fill(from, -1);
        var endsAt = 0;
        for (var i = 0; i < values.Count; i += 1)
        {
            for (var j = 0; j < i; j += 1)
            {
                counter?.Count("comparisons");
                if (values[j] < values[i] && best[j] + 1 > best[i])
                {
                    best[i] = best[j] + 1;
                    from[i] = j;
                }
            }
            if (best[i] > best[endsAt]) endsAt = i;
        }

        var sequence = new List<int>();
        for (var at = values.Count == 0 ? -1 : endsAt; at >= 0; at = from[at]) sequence.Add(values[at]);
        sequence.Reverse();
        return (values.Count == 0 ? 0 : best[endsAt], sequence);
    }

    /// <summary>
    /// The same length in n log n, by binary search over the tails.
    /// </summary>
    /// <remarks>
    /// tails[k] is the smallest value any increasing subsequence of length k+1 can end on; a new
    /// value replaces the first tail it is not greater than. The array of tails is not itself a
    /// subsequence of the input — it is a set of promises about what is still achievable — which
    /// is why the reconstruction needs its own chain of predecessors.
    /// </remarks>
    public static (int Length, List<int> Sequence) LongestIncreasingBinary(
        IReadOnlyList<int> values, Counter? counter = null)
    {
        var tails = new List<int>();
        var tailIndex = new List<int>();
        var from = new int[values.Count];
        Array.Fill(from, -1);

        for (var i = 0; i < values.Count; i += 1)
        {
            var low = 0;
            var high = tails.Count;
            while (low < high)
            {
                var middle = (int)((uint)(low + high) >> 1);
                counter?.Count("comparisons");
                if (tails[middle] < values[i]) low = middle + 1;
                else high = middle;
            }
            if (low > 0) from[i] = tailIndex[low - 1];
            if (low == tails.Count)
            {
                tails.Add(values[i]);
                tailIndex.Add(i);
            }
            else
            {
                tails[low] = values[i];
                tailIndex[low] = i;
            }
        }

        var sequence = new List<int>();
        for (var at = tails.Count == 0 ? -1 : tailIndex[tails.Count - 1]; at >= 0; at = from[at])
            sequence.Add(values[at]);
        sequence.Reverse();
        return (tails.Count, sequence);
    }

    public static List<int> RandomValues(int count, uint seed = Mulberry32.DefaultSeed)
    {
        var random = new Mulberry32(seed);
        return [.. Enumerable.Range(0, count).Select(_ => random.NextBelow(1_000_000))];
    }
}

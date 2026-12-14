namespace Algorithm;

/// <summary>
/// Sorting, which is where asymptotics were invented and where they mislead most often.
/// </summary>
/// <remarks>
/// <para>
/// A transliteration of the TypeScript module, down to the order of the comparisons, because the
/// question this port asks is whether an operation count is a property of an algorithm or of a
/// language. A comparison count that changes between the two would mean one of the ports is not
/// the algorithm the other one is.
/// </para>
/// <para>
/// What C# adds is a standard library with opinions. <c>Array.prototype.sort</c> is TimSort and is
/// stable by specification; <c>Array.Sort</c> is an introsort and is stable by nothing at all, and
/// <c>OrderBy</c> is stable because LINQ promises it. Three built-in sorts, three different
/// answers to the stability question, and the tests measure all three rather than repeating what
/// the documentation says.
/// </para>
/// </remarks>
public class SortException : Exception
{
    public SortException(string message) : base(message) { }
}

/// <summary>A sorter, with an optional key.</summary>
/// <remarks>
/// The key exists for one reason: stability cannot be tested without it. A stability test needs
/// elements that are equal to the sort and distinguishable to the test, and if the sorter compares
/// the whole number then encoding a tag into it makes the elements unequal and every algorithm
/// passes. For every other use the key is the identity and the counts are unchanged.
/// </remarks>
public delegate int[] Sorter(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null);

public static class Sorting
{
    private static int Identity(int value) => value;

    /// <summary>A comparison that reports itself. Everything here goes through it.</summary>
    private static bool Less(int a, int b, Counter? counter, Func<int, int>? keyOf)
    {
        counter?.Count("comparisons");
        var key = keyOf ?? Identity;
        return key(a) < key(b);
    }

    /// <summary>
    /// Insertion sort: quadratic, and the one every library falls back to for small inputs.
    /// </summary>
    /// <remarks>
    /// Adaptive — on nearly sorted input the inner loop does not run, so it costs n−1 comparisons
    /// and no moves at all. That property keeps it in production libraries half a century after it
    /// was superseded asymptotically, and it is invisible in the O(n²).
    /// </remarks>
    public static int[] InsertionSort(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null)
    {
        var items = values.ToArray();
        for (var i = 1; i < items.Length; i += 1)
        {
            var current = items[i];
            var j = i - 1;
            while (j >= 0 && Less(current, items[j], counter, keyOf))
            {
                items[j + 1] = items[j];
                counter?.Count("moves");
                j -= 1;
            }
            if (j + 1 != i) counter?.Count("moves");
            items[j + 1] = current;
        }
        return items;
    }

    /// <summary>
    /// Selection sort: always exactly n(n−1)/2 comparisons, and never more than n−1 swaps.
    /// </summary>
    /// <remarks>
    /// The comparison count does not depend on the input at all, which makes it the one algorithm
    /// here with no best case. In exchange it makes the fewest moves of anything in this module,
    /// and that is a real reason to choose it: moves are what cost when the elements are large.
    /// </remarks>
    public static int[] SelectionSort(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null)
    {
        var items = values.ToArray();
        for (var i = 0; i < items.Length; i += 1)
        {
            var smallest = i;
            for (var j = i + 1; j < items.Length; j += 1)
            {
                if (Less(items[j], items[smallest], counter, keyOf)) smallest = j;
            }
            if (smallest != i)
            {
                (items[i], items[smallest]) = (items[smallest], items[i]);
                counter?.Count("moves", 2);
            }
        }
        return items;
    }

    /// <summary>Bubble sort with the early exit, which makes it adaptive and does not make it good.</summary>
    public static int[] BubbleSort(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null)
    {
        var items = values.ToArray();
        for (var pass = 0; pass < items.Length; pass += 1)
        {
            var swapped = false;
            for (var j = 0; j + 1 < items.Length - pass; j += 1)
            {
                if (Less(items[j + 1], items[j], counter, keyOf))
                {
                    (items[j], items[j + 1]) = (items[j + 1], items[j]);
                    counter?.Count("moves", 2);
                    swapped = true;
                }
            }
            if (!swapped) break;
        }
        return items;
    }

    /// <summary>Merge sort: n log n always, stable always, and it allocates a second array.</summary>
    public static int[] MergeSort(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null)
    {
        var items = values.ToArray();
        if (items.Length < 2) return items;
        var buffer = new int[items.Length];

        void Merge(int low, int middle, int high)
        {
            for (var i = low; i <= high; i += 1) buffer[i] = items[i];
            var left = low;
            var right = middle + 1;
            for (var i = low; i <= high; i += 1)
            {
                if (left > middle) items[i] = buffer[right++];
                else if (right > high) items[i] = buffer[left++];
                else if (Less(buffer[right], buffer[left], counter, keyOf)) items[i] = buffer[right++];
                else items[i] = buffer[left++];
                counter?.Count("moves");
            }
        }

        void Sort(int low, int high)
        {
            if (low >= high) return;
            var middle = low + ((high - low) >> 1);
            Sort(low, middle);
            Sort(middle + 1, high);
            // The check that makes merge sort adaptive to a sorted input: if the last of the left
            // run is already below the first of the right, the merge is a copy. One comparison,
            // and it turns n log n into n on data that was already in order.
            if (Less(items[middle + 1], items[middle], counter, keyOf)) Merge(low, middle, high);
        }

        Sort(0, items.Length - 1);
        return items;
    }

    /// <summary>Heap sort: n log n, in place, and it makes a mess of the cache.</summary>
    public static int[] HeapSort(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null)
    {
        var items = values.ToArray();
        var n = items.Length;

        void Sift(int start, int end)
        {
            var root = start;
            while (true)
            {
                var child = 2 * root + 1;
                if (child > end) return;
                var swap = root;
                if (Less(items[swap], items[child], counter, keyOf)) swap = child;
                if (child + 1 <= end && Less(items[swap], items[child + 1], counter, keyOf)) swap = child + 1;
                if (swap == root) return;
                (items[root], items[swap]) = (items[swap], items[root]);
                counter?.Count("moves", 2);
                root = swap;
            }
        }

        for (var start = (n - 2) >> 1; start >= 0; start -= 1) Sift(start, n - 1);
        for (var end = n - 1; end > 0; end -= 1)
        {
            (items[0], items[end]) = (items[end], items[0]);
            counter?.Count("moves", 2);
            Sift(0, end - 1);
        }
        return items;
    }

    /// <summary>Quicksort with the median of three as the pivot: the usual choice, and the reason why.</summary>
    public static int[] QuickSort(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null) =>
        QuicksortWith(values, "median of three", counter, keyOf);

    /// <summary>Quicksort with the last element as the pivot: the textbook version, and a trap.</summary>
    public static int[] QuickSortLastPivot(IReadOnlyList<int> values, Counter? counter = null, Func<int, int>? keyOf = null) =>
        QuicksortWith(values, "last", counter, keyOf);

    private static int[] QuicksortWith(IReadOnlyList<int> values, string pivot, Counter? counter, Func<int, int>? keyOf)
    {
        var items = values.ToArray();

        void Swap(int i, int j)
        {
            if (i == j) return;
            (items[i], items[j]) = (items[j], items[i]);
            counter?.Count("moves", 2);
        }

        void Choose(int low, int high)
        {
            if (pivot == "last") return;
            // Median of three, moved to the end: the cheapest defence there is against sorted
            // input, and it turns the quadratic case from "the commonest input" into "an input
            // somebody built on purpose".
            var middle = low + ((high - low) >> 1);
            if (Less(items[middle], items[low], counter, keyOf)) Swap(low, middle);
            if (Less(items[high], items[low], counter, keyOf)) Swap(low, high);
            if (Less(items[high], items[middle], counter, keyOf)) Swap(middle, high);
            Swap(middle, high);
        }

        void Sort(int low, int high)
        {
            if (low >= high) return;
            Choose(low, high);
            var value = items[high];
            var store = low;
            for (var i = low; i < high; i += 1)
            {
                if (Less(items[i], value, counter, keyOf))
                {
                    Swap(i, store);
                    store += 1;
                }
            }
            Swap(store, high);
            Sort(low, store - 1);
            Sort(store + 1, high);
        }

        // Recursion depth is the one thing a counter does not catch and a stack overflow does: the
        // last-pivot form on sorted input recurses n deep. The guard is a real limit of the
        // implementation and is reported as one rather than left to crash. It matters more here
        // than in TypeScript — a .NET StackOverflowException cannot be caught at all, so the
        // process simply dies, and a test that trips it takes the whole run with it.
        if (items.Length > 20_000 && pivot == "last")
        {
            throw new SortException("the last-pivot form recurses once per element and will overflow here");
        }
        Sort(0, items.Length - 1);
        return items;
    }

    /// <summary>
    /// Counting sort: linear, and it never compares two elements.
    /// </summary>
    /// <remarks>
    /// Here because of what it does to the lower bound. log₂(n!) is a proof about comparison
    /// sorts, so an algorithm that looks at the values themselves is not bound by it. The price is
    /// in the signature: it needs to know the range in advance and allocates proportionally to it.
    /// </remarks>
    public static int[] CountingSort(IReadOnlyList<int> values, int low, int high, Counter? counter = null)
    {
        if (high < low) throw new SortException($"a counting sort needs an integer range, not {low}..{high}");
        var width = high - low + 1;
        if (width > 5_000_000) throw new SortException($"a range of {width} would allocate more than it sorts");

        var tally = new int[width];
        foreach (var value in values)
        {
            if (value < low || value > high) throw new SortException($"{value} is outside the declared range");
            tally[value - low] += 1;
            counter?.Count("tallies");
        }

        var out_ = new List<int>();
        for (var i = 0; i < width; i += 1)
        {
            for (var k = 0; k < tally[i]; k += 1)
            {
                out_.Add(i + low);
                counter?.Count("moves");
            }
        }
        return [.. out_];
    }

    /// <summary>
    /// The information-theoretic lower bound: log₂(n!) comparisons, exactly.
    /// </summary>
    /// <remarks>
    /// A comparison sort is a decision tree whose leaves are the n! possible orderings, and a
    /// binary tree with n! leaves has depth at least log₂(n!). Computed through logarithms so it
    /// stays finite past n = 170, where n! itself overflows a double.
    /// </remarks>
    public static double LowerBound(long n)
    {
        if (n < 0) throw new SortException($"the bound is for a count, not {n}");
        if (n < 2) return 0;
        double total = 0;
        for (long k = 2; k <= Math.Min(n, 1000); k += 1) total += Math.Log2(k);
        if (n <= 1000) return total;
        // Stirling for the rest, in bits: ln n! ≈ n ln n − n + ½ln(2πn).
        var ln = n * Math.Log(n) - n + 0.5 * Math.Log(2 * Math.PI * n) + 1.0 / (12 * n);
        return ln / Math.Log(2);
    }

    /// <summary>What one sorter spent on one input.</summary>
    public sealed record SortRun(string Algorithm, double Comparisons, double Moves, double OfOptimal, bool Sorted);

    public static readonly IReadOnlyDictionary<string, Sorter> Sorters =
        new Dictionary<string, Sorter>
        {
            ["insertion"] = InsertionSort,
            ["selection"] = SelectionSort,
            ["bubble"] = BubbleSort,
            ["merge"] = MergeSort,
            ["heap"] = HeapSort,
            ["quick"] = QuickSort,
            ["quick (last pivot)"] = QuickSortLastPivot,
        };

    /// <summary>The order the TypeScript object literal has, which the dictionary above does not promise.</summary>
    public static readonly string[] SorterOrder =
        ["insertion", "selection", "bubble", "merge", "heap", "quick", "quick (last pivot)"];

    /// <summary>Check a result rather than trust it: every sorter here is verified on every run.</summary>
    public static bool IsSorted(IReadOnlyList<int> values)
    {
        for (var i = 1; i < values.Count; i += 1)
        {
            if (values[i] < values[i - 1]) return false;
        }
        return true;
    }

    /// <summary>Run every sorter on one input and report what each spent.</summary>
    public static List<SortRun> CompareSorters(IReadOnlyList<int> input, IReadOnlyList<string>? only = null)
    {
        var bound = LowerBound(input.Count);
        var chosen = SorterOrder.Where(name => only is null || only.Contains(name)).ToList();
        if (chosen.Count == 0) throw new SortException($"no sorter matches {string.Join(", ", only ?? [])}");
        return [.. chosen.Select(algorithm =>
        {
            var counter = new Counter();
            int[] sorted;
            try
            {
                sorted = Sorters[algorithm](input, counter, null);
            }
            catch (SortException)
            {
                return new SortRun(algorithm, double.NaN, double.NaN, double.NaN, false);
            }
            var comparisons = counter.Get("comparisons");
            return new SortRun(
                algorithm,
                comparisons,
                counter.Get("moves"),
                bound == 0 ? 1 : comparisons / bound,
                IsSorted(sorted));
        })];
    }

    /// <summary>The shapes of input that make the best, worst and average case visible.</summary>
    public static int[] InputOf(string kind, int n)
    {
        if (n < 0) throw new SortException("an input needs a whole size");
        var sorted = Enumerable.Range(0, n).ToArray();
        if (kind == "sorted") return sorted;
        if (kind == "reversed") return [.. sorted.Reverse()];
        if (kind == "few unique") return [.. sorted.Select(i => i % 5)];
        if (kind != "shuffled") throw new SortException($"no input shape called {kind}");

        // The same fixed shuffle as the TypeScript, drawing from the same generator, so a count
        // quoted in the prose is the count a reader sees in either language.
        var random = new Mulberry32();
        for (var i = sorted.Length - 1; i > 0; i -= 1)
        {
            var j = random.NextBelow(i + 1);
            (sorted[i], sorted[j]) = (sorted[j], sorted[i]);
        }
        return sorted;
    }

    /// <summary>
    /// Whether a sort kept equal keys in their original order.
    /// </summary>
    /// <remarks>
    /// (key, tag) encoded in one number: the key is the thousands and the tag is the remainder.
    /// The sorter is told to compare the key only, so the tags are genuinely equal as far as it is
    /// concerned, and a tag out of order within one key is a reordering of equal elements.
    /// Encoding the tag into the compared value instead makes every element distinct, so there are
    /// no equal elements to reorder and every algorithm passes.
    /// </remarks>
    public static bool KeepsOrderOfEquals(Sorter sort, int n = 40)
    {
        var encoded = Enumerable.Range(0, n).Select(i => i % 3 * 1000 + i).ToArray();
        var sorted = sort(encoded, null, value => value / 1000);
        for (var i = 1; i < sorted.Length; i += 1)
        {
            var previous = sorted[i - 1];
            var current = sorted[i];
            if (previous / 1000 == current / 1000 && current < previous) return false;
        }
        return true;
    }

    /// <summary>
    /// The same stability question asked of the three sorts the standard library ships.
    /// </summary>
    /// <remarks>
    /// <c>Array.Sort</c> is an introsort and promises nothing; <c>List&lt;T&gt;.Sort</c> is the
    /// same algorithm; <c>OrderBy</c> is documented as stable. The TypeScript side has one
    /// built-in sort, and since ES2019 it is required to be stable, so the comparison is between a
    /// language with one guaranteed answer and a language with three different ones.
    /// </remarks>
    public static bool BuiltInKeepsOrderOfEquals(string which, int n = 40)
    {
        var encoded = Enumerable.Range(0, n).Select(i => i % 3 * 1000 + i).ToArray();
        int[] sorted;
        switch (which)
        {
            case "Array.Sort":
                sorted = encoded.ToArray();
                Array.Sort(sorted, (a, b) => (a / 1000).CompareTo(b / 1000));
                break;
            case "List.Sort":
                var list = encoded.ToList();
                list.Sort((a, b) => (a / 1000).CompareTo(b / 1000));
                sorted = [.. list];
                break;
            case "OrderBy":
                sorted = [.. encoded.OrderBy(value => value / 1000)];
                break;
            default:
                throw new SortException($"no built-in sort called {which}");
        }
        for (var i = 1; i < sorted.Length; i += 1)
        {
            if (sorted[i - 1] / 1000 == sorted[i] / 1000 && sorted[i] < sorted[i - 1]) return false;
        }
        return true;
    }
}

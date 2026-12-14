using Xunit;

namespace Algorithm.Tests;

/// <summary>
/// Seven sorters, ported, and the question of whether a count is a property of the algorithm.
/// </summary>
/// <remarks>
/// The answer, measured rather than assumed: it is. Twenty-eight (comparisons, moves) pairs across
/// seven algorithms and four input shapes, twelve ratios to the information-theoretic bound, and
/// eight values of the bound itself to sixteen significant digits, all identical between the two
/// ports. The counts in the lessons are therefore about sorting and not about JavaScript.
///
/// The divergence is elsewhere, and it is not in the algorithms at all: it is in what each
/// language's standard library promises about stability. See the last test in the file.
/// </remarks>
public class SortingTests
{
    private static long ComparisonsOf(Sorter sort, IReadOnlyList<int> input)
    {
        var counter = new Counter();
        sort(input, counter, null);
        return counter.Get("comparisons");
    }

    private static long MovesOf(Sorter sort, IReadOnlyList<int> input)
    {
        var counter = new Counter();
        sort(input, counter, null);
        return counter.Get("moves");
    }

    [Fact]
    public void AllOfThemSortWhichIsTheAssertionEveryOtherOneRestsOn()
    {
        foreach (var kind in new[] { "sorted", "reversed", "shuffled", "few unique" })
        {
            foreach (var n in new[] { 0, 1, 2, 3, 17, 500 })
            {
                var input = Sorting.InputOf(kind, n);
                var expected = input.OrderBy(x => x).ToArray();
                foreach (var name in Sorting.SorterOrder)
                {
                    Assert.Equal(expected, Sorting.Sorters[name](input, null, null));
                }
                Assert.Equal(expected, Sorting.CountingSort(input, 0, Math.Max(n, 1)));
            }
        }
        Assert.True(Sorting.IsSorted([1, 2, 2, 3]));
        Assert.False(Sorting.IsSorted([1, 3, 2]));
        Assert.Throws<SortException>(() => Sorting.InputOf("sorted", -1));
    }

    [Fact]
    public void AndTheShuffleIsTheSameShuffleInBothLanguages()
    {
        // Not merely "a fixed shuffle" but the same permutation, which is what makes every count
        // below comparable across the two ports rather than merely similar.
        Assert.Equal([1, 7, 3, 6, 5, 4, 0, 2], Sorting.InputOf("shuffled", 8));
        Assert.Equal(Sorting.InputOf("shuffled", 8), Sorting.InputOf("shuffled", 8));
        Assert.NotEqual(Sorting.InputOf("shuffled", 8), Sorting.InputOf("sorted", 8));
    }

    [Theory]
    // Measured on both sides and diffed; every row is identical in TypeScript. The table is the
    // claim this whole file exists to make, so it is asserted in full rather than sampled.
    [InlineData("insertion", "sorted", 999, 0)]
    [InlineData("insertion", "reversed", 499_500, 500_499)]
    [InlineData("insertion", "shuffled", 260_005, 260_005)]
    [InlineData("insertion", "few unique", 199_999, 199_796)]
    [InlineData("selection", "sorted", 499_500, 0)]
    [InlineData("selection", "reversed", 499_500, 1000)]
    [InlineData("selection", "shuffled", 499_500, 1980)]
    [InlineData("selection", "few unique", 499_500, 1598)]
    [InlineData("bubble", "sorted", 999, 0)]
    [InlineData("bubble", "reversed", 499_500, 999_000)]
    [InlineData("bubble", "shuffled", 499_065, 518_024)]
    [InlineData("bubble", "few unique", 478_997, 398_000)]
    [InlineData("merge", "sorted", 999, 0)]
    [InlineData("merge", "reversed", 5931, 9976)]
    [InlineData("merge", "shuffled", 9360, 9286)]
    [InlineData("merge", "few unique", 8659, 8800)]
    [InlineData("heap", "sorted", 17_583, 19_416)]
    [InlineData("heap", "reversed", 15_965, 16_632)]
    [InlineData("heap", "shuffled", 16_837, 18_116)]
    [InlineData("heap", "few unique", 14_352, 14_716)]
    [InlineData("quick", "sorted", 9520, 2044)]
    [InlineData("quick", "reversed", 15_849, 13_940)]
    [InlineData("quick", "shuffled", 10_998, 11_908)]
    [InlineData("quick", "few unique", 104_485, 7960)]
    [InlineData("quick (last pivot)", "sorted", 499_500, 0)]
    [InlineData("quick (last pivot)", "reversed", 499_500, 1000)]
    [InlineData("quick (last pivot)", "shuffled", 10_591, 9188)]
    [InlineData("quick (last pivot)", "few unique", 101_500, 5970)]
    public void EveryCountIsTheCountTheTypeScriptGets(string name, string kind, long comparisons, long moves)
    {
        var input = Sorting.InputOf(kind, 1000);
        var counter = new Counter();
        var sorted = Sorting.Sorters[name](input, counter, null);
        Assert.Equal(comparisons, counter.Get("comparisons"));
        Assert.Equal(moves, counter.Get("moves"));
        Assert.True(Sorting.IsSorted(sorted));
    }

    [Fact]
    public void TheInputDecidesMoreThanTheAlgorithmDoes()
    {
        // A factor of 500 between the best and worst case of one algorithm on inputs of the same
        // size. "Insertion sort is O(n²)" describes one of those three columns.
        Assert.Equal(999, ComparisonsOf(Sorting.InsertionSort, Sorting.InputOf("sorted", 1000)));
        Assert.Equal(0, MovesOf(Sorting.InsertionSort, Sorting.InputOf("sorted", 1000)));
        Assert.Equal(499_500, ComparisonsOf(Sorting.InsertionSort, Sorting.InputOf("reversed", 1000)));
        Assert.Equal(500, 499_500.0 / 999, 0);

        // And selection sort has no best case at all: the inner loop has no exit, so the count is
        // the same on every input of the same size.
        foreach (var kind in new[] { "sorted", "reversed", "shuffled", "few unique" })
        {
            Assert.Equal(499_500, ComparisonsOf(Sorting.SelectionSort, Sorting.InputOf(kind, 1000)));
        }

        // The compensation, and the reason it survives: at most n−1 swaps, the fewest of anything
        // here. Where a move means writing a row to disk, selection sort wins outright.
        Assert.True(MovesOf(Sorting.SelectionSort, Sorting.InputOf("shuffled", 1000))
            < MovesOf(Sorting.MergeSort, Sorting.InputOf("shuffled", 1000)) / 4);
    }

    [Fact]
    public void TheLowerBoundIsLog2OfNFactorialAndStaysFinitePastWhereNFactorialDoesNot()
    {
        Assert.Equal(0, Sorting.LowerBound(0));
        Assert.Equal(0, Sorting.LowerBound(1));
        Assert.Equal(1, Sorting.LowerBound(2), 12);
        Assert.Equal(Math.Log2(6), Sorting.LowerBound(3), 12);

        // To the last digit of the double in both languages, which is less obvious than it looks:
        // the sum below 1000 is a thousand Math.Log2 calls added in the same order, and Math.Log2
        // is not required by either language to be correctly rounded. It agrees anyway, because
        // both sit on the same platform library.
        Assert.Equal(524.7649932900597, Sorting.LowerBound(100));
        Assert.Equal(8529.398004204777, Sorting.LowerBound(1000));
        Assert.Equal(18488884.81996768, Sorting.LowerBound(1_000_000));
        Assert.Equal(28454657829.371723, Sorting.LowerBound(1_000_000_000));

        // 1,000,000! has 5,565,709 digits and overflows a double enormously; the number of
        // comparisons needed to sort a million things is an ordinary 18.5 million. The bound has
        // to be computed through logarithms or it cannot be computed at all.
        Assert.True(double.IsFinite(Sorting.LowerBound(1_000_000_000)));
        Assert.Throws<SortException>(() => Sorting.LowerBound(-1));
    }

    [Fact]
    public void MergeSortClosesOnTheBoundAndHeapsortSitsAtTwiceIt()
    {
        // Measured at four sizes, identical in both ports to six decimal places. Merge sort
        // approaches the bound from above as n grows; heapsort approaches 2 from below, and that
        // is a fact about the sift-down rather than about n — each sift compares twice per level.
        double[] merge = [1.160519, 1.097381, 1.067660, 1.051687];
        double[] heap = [1.941822, 1.973996, 1.987234, 1.991052];
        double[] quick = [1.333930, 1.289423, 1.253709, 1.290462];

        foreach (var (name, expected) in new[] { ("merge", merge), ("heap", heap), ("quick", quick) })
        {
            var sizes = new[] { 100, 1000, 10_000, 100_000 };
            var measured = sizes
                .Select(n => ComparisonsOf(Sorting.Sorters[name], Sorting.InputOf("shuffled", n)) / Sorting.LowerBound(n))
                .ToArray();
            for (var i = 0; i < sizes.Length; i += 1) Assert.Equal(expected[i], measured[i], 6);
        }

        // Both sequences are monotone, in opposite directions, which is the shape worth seeing:
        // one algorithm is converging on the theoretical minimum and the other on twice it.
        Assert.Equal(merge, merge.OrderByDescending(x => x).ToArray());
        Assert.Equal(heap, heap.OrderBy(x => x).ToArray());
    }

    [Fact]
    public void AndCountingSortGoesUnderTheBoundBecauseTheBoundIsAboutComparisons()
    {
        // 2n operations and not one comparison. The theorem is not violated: it constrains
        // algorithms that learn about their input only by comparing elements, and this one reads
        // the values.
        foreach (var n in new[] { 1000, 100_000 })
        {
            var counter = new Counter();
            var sorted = Sorting.CountingSort(Sorting.InputOf("shuffled", n), 0, n - 1, counter);
            Assert.True(Sorting.IsSorted(sorted));
            Assert.Equal(2 * n, counter.Total());
            Assert.Equal(0, counter.Get("comparisons"));
            Assert.True(counter.Total() < Sorting.LowerBound(n));
        }

        // And the price, which the operation counter cannot see: three numbers spread over four
        // million cost six operations and a four-million-slot array. A page that counted only
        // operations would call this the cheapest sort on the site.
        var wide = new Counter();
        Assert.Equal([1, 500_000, 4_000_000], Sorting.CountingSort([1, 500_000, 4_000_000], 0, 4_000_000, wide));
        Assert.Equal(6, wide.Total());

        Assert.Throws<SortException>(() => Sorting.CountingSort([1], 0, 9_000_000));
        Assert.Throws<SortException>(() => Sorting.CountingSort([99], 0, 10));
        Assert.Throws<SortException>(() => Sorting.CountingSort([1], 10, 0));
    }

    [Theory]
    [InlineData("insertion", true)]
    [InlineData("selection", false)]
    [InlineData("bubble", true)]
    [InlineData("merge", true)]
    [InlineData("heap", false)]
    [InlineData("quick", false)]
    [InlineData("quick (last pivot)", false)]
    public void StabilityPortsUnchangedToo(string name, bool stable)
    {
        Assert.Equal(stable, Sorting.KeepsOrderOfEquals(Sorting.Sorters[name]));
    }

    [Fact]
    public void ButTheStandardLibraryIsWhereTheTwoLanguagesActuallyDiffer()
    {
        // The finding of this module, and it is not about any algorithm written here.
        //
        // TypeScript has one built-in sort and, since ES2019, the specification requires it to be
        // stable: there is one answer and it is yes. C# ships three, and they do not agree.
        // Array.Sort and List<T>.Sort are introsort — quicksort with a heapsort fallback — and
        // reorder equal keys; OrderBy is documented stable and does not.
        Assert.False(Sorting.BuiltInKeepsOrderOfEquals("Array.Sort"));
        Assert.False(Sorting.BuiltInKeepsOrderOfEquals("List.Sort"));
        Assert.True(Sorting.BuiltInKeepsOrderOfEquals("OrderBy"));

        // Which makes "is the library sort stable?" a question with a language-dependent answer,
        // and one that cannot be settled by reasoning about sorting at all. Note what it costs to
        // be wrong: the two unstable ones are the two that look like the default choice, and the
        // reordering they do is invisible in the sorted keys — exactly the failure the
        // KeepsOrderOfEquals helper exists to make visible.
        Assert.Equal(2, new[] { "Array.Sort", "List.Sort", "OrderBy" }
            .Count(which => !Sorting.BuiltInKeepsOrderOfEquals(which)));
    }
}

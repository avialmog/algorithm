using System.Numerics;
using System.Runtime.CompilerServices;

namespace Algorithm.Core;

/// <summary>
/// The same algorithm twice, from the other side.
/// </summary>
/// <remarks>
/// <para>
/// The TypeScript module of this name reports what the port found. This one is the port reporting
/// on itself, and it exists because the two halves can show different things. Of the six
/// divergences, TypeScript can reproduce two — half-to-even rounding is a short function and a
/// 32-bit wraparound is one <c>&gt;&gt;&gt; 0</c> — and has to cite the other four by test name,
/// because an unstable introsort, a checked overflow, an unordered dictionary and an uncatchable
/// stack failure have no form in JavaScript at all.
/// </para>
/// <para>
/// From here, four of those four are ordinary code. <see cref="ArraySort"/> and
/// <see cref="ListSort"/> reorder equal keys because introsort does; <see cref="FibonacciChecked"/>
/// reaches fourteen terms further than a double and then throws rather than lying;
/// <see cref="DictionaryOrder"/> walks a dictionary whose order nothing promises. So C# shows five
/// of the six and TypeScript shows two, and the intersection is the two that are arithmetic. That
/// asymmetry is the finding of this file: which divergences a language can demonstrate is itself a
/// property of the language, and the half that has more of them to show is the half with more ways
/// to be wrong.
/// </para>
/// <para>
/// The sixth is the uncatchable one, and it stays uncatchable. A .NET
/// <c>StackOverflowException</c> ends the process, so the depth measured here is the depth at
/// which <c>EnsureSufficientExecutionStack</c> refuses — a guard asked before the descent, not a
/// failure handled after it. That is a different number from the one TypeScript prints, measuring
/// a different event, and the lesson says so rather than putting them in one column.
/// </para>
/// </remarks>
public class PortsException : Exception
{
    public PortsException(string message) : base(message) { }
}

/// <summary>A key to sort on and a tag to notice reordering by.</summary>
public readonly record struct Tagged(int Key, int Tag);

/// <summary>One of the midpoints the port met, with the place it turned up.</summary>
public readonly record struct RoundingCase(string Fraction, double Value, int Digits, string Where);

/// <summary>Where a number type stops being exact, and by how much it is wrong when it does.</summary>
public readonly record struct Ceiling(
    int LastExact,
    double LastExactValue,
    int FirstWrong,
    double Said,
    BigInteger ShouldHaveSaid,
    BigInteger ShortBy);

/// <summary>One run of the Bloom filter, with the position sum widened or wrapped.</summary>
public readonly record struct BloomRun(double Load, int FalsePositives, double Rate, long LargestSum);

/// <summary>What kind of thing differed, which is never the algorithm.</summary>
public enum Cause { None, Library, Rounding, Type, Machine, Arithmetic }

/// <summary>One of the eleven modules, as the port left it.</summary>
public readonly record struct PortModule(string Id, Cause Cause, bool PrintedDifferently, string Note);

/// <summary>
/// One of the six divergences, and which half of the port can demonstrate it.
/// </summary>
/// <remarks>
/// "Shown" means the side can run <em>both</em> behaviours and put them in two columns, not merely
/// exhibit its own. The TypeScript module's table asks a narrower question — whether what C# does
/// can be imitated in JavaScript — and under that question only two qualify. Both tables are
/// right; they are not the same table.
/// </remarks>
/// <param name="ShowsBothInCSharp">Whether this side can run the contrast rather than cite it.</param>
/// <param name="ShowsBothInTypeScript">Whether the other side can.</param>
/// <param name="Test">The test that measures it, in whichever suite can.</param>
public readonly record struct Divergence(
    string Id,
    bool ShowsBothInCSharp,
    bool ShowsBothInTypeScript,
    string Test);

public static class Ports
{
    // -----------------------------------------------------------------------
    // The library sort, where this language has three answers
    // -----------------------------------------------------------------------

    /// <summary>
    /// Eight items over three distinct keys, tagged with the order they arrived in.
    /// </summary>
    /// <remarks>
    /// The tag is kept outside the compared value on purpose. The first stability test written for
    /// the sorting module folded the tag into the key, which made every element distinct and
    /// reported that all seven algorithms were stable — heapsort included. A stability test that
    /// cannot fail is the easiest test in this subject to write by accident.
    /// </remarks>
    public static Tagged[] TaggedInput() =>
    [
        new(2, 0), new(1, 1), new(2, 2), new(3, 3),
        new(1, 4), new(2, 5), new(3, 6), new(1, 7),
    ];

    /// <summary>
    /// The same shape at any length: <paramref name="count"/> items over three keys, tagged with
    /// arrival order.
    /// </summary>
    public static Tagged[] TaggedRun(int count) =>
        [.. Enumerable.Range(0, count).Select(i => new Tagged(i % 3, i))];

    /// <summary>Whether a sort left equal keys in the order it was given them.</summary>
    public static bool KeepsOrderOfEquals(Func<Tagged[], Tagged[]> sort) =>
        KeepsOrderOfEquals(sort, TaggedInput());

    /// <summary>The same question asked of a particular input, because the answer depends on it.</summary>
    public static bool KeepsOrderOfEquals(Func<Tagged[], Tagged[]> sort, Tagged[] input)
    {
        var sorted = sort(input);
        for (var i = 1; i < sorted.Length; i++)
        {
            if (sorted[i - 1].Key > sorted[i].Key) throw new PortsException("that sort does not sort");
            if (sorted[i - 1].Key == sorted[i].Key && sorted[i - 1].Tag > sorted[i].Tag) return false;
        }
        return true;
    }

    /// <summary>The array sort: introsort, and not stable.</summary>
    public static Tagged[] ArraySort(Tagged[] values)
    {
        var copy = (Tagged[])values.Clone();
        Array.Sort(copy, (a, b) => a.Key.CompareTo(b.Key));
        return copy;
    }

    /// <summary>The list sort: the same introsort, and not stable either.</summary>
    public static Tagged[] ListSort(Tagged[] values)
    {
        var copy = new List<Tagged>(values);
        copy.Sort((a, b) => a.Key.CompareTo(b.Key));
        return [.. copy];
    }

    /// <summary>The LINQ sort, which is documented stable and is.</summary>
    public static Tagged[] OrderBySort(Tagged[] values) => [.. values.OrderBy(item => item.Key)];

    /// <summary>
    /// The shortest input at which a sort is caught reordering equal keys.
    /// </summary>
    /// <remarks>
    /// <para>
    /// This function exists because the probe caught the lesson out. The eight-item input above is
    /// the one the TypeScript side uses, and on it all three C# sorts keep the order of equals —
    /// including the two the sorting module's tests report as unstable. Nothing disagrees: that
    /// module asks the question at forty items, this file asked it at eight, and introsort
    /// insertion-sorts a span below its threshold. Insertion sort is stable.
    /// </para>
    /// <para>
    /// So "is <c>Array.Sort</c> stable?" has an answer that depends on how much you give it, which
    /// is strictly worse than an answer of no. A sort that reorders equal keys always would be
    /// caught by the first test anybody wrote. One that reorders them only above sixteen elements
    /// passes every small test and fails in production, and the port's eight-item input would have
    /// published the claim that C# has three stable sorts.
    /// </para>
    /// </remarks>
    public static int FirstUnstableLength(Func<Tagged[], Tagged[]> sort, int limit = 256)
    {
        for (var n = 1; n <= limit; n++)
            if (!KeepsOrderOfEquals(sort, TaggedRun(n))) return n;
        return 0;
    }

    /// <summary>The three, in the order the lesson lists them.</summary>
    public static IReadOnlyList<(string Run, Func<Tagged[], Tagged[]> Sort)> Sorts { get; } =
    [
        ("Array.Sort(keys)", ArraySort),
        ("list.Sort(byKey)", ListSort),
        ("items.OrderBy(byKey)", OrderBySort),
    ];

    // -----------------------------------------------------------------------
    // Rounding, which appeared four times in one port
    // -----------------------------------------------------------------------

    /// <summary>
    /// Round half away from zero, which is what JavaScript's <c>Math.round</c> does and C# does
    /// not — so here it has to be written out.
    /// </summary>
    /// <remarks>
    /// This is also the repair. Where a count has to match across the port, neither language's
    /// default is used and the rule is spelt as <c>floor(x + 0.5)</c>, which is what this is.
    /// </remarks>
    public static double RoundHalfUp(double value, int digits = 0)
    {
        var scale = Math.Pow(10, digits);
        var scaled = value * scale;
        return (scaled < 0 ? -Math.Floor(-scaled + 0.5) : Math.Floor(scaled + 0.5)) / scale;
    }

    /// <summary>Round half to even: this language's own default, used directly.</summary>
    public static double RoundHalfEven(double value, int digits = 0) => Math.Round(value, digits);

    /// <summary>
    /// The four places a midpoint reached a rounding rule during the port.
    /// </summary>
    /// <remarks>
    /// Every value here is exactly representable in binary and lands exactly halfway at the number
    /// of digits asked for, which is the only condition under which the two rules differ at all.
    /// That is why this difference survives a test suite: the inputs that expose it are a
    /// measure-zero set, and three of these four were found by a diff rather than by a failure.
    /// </remarks>
    public static IReadOnlyList<RoundingCase> RoundingCases { get; } =
    [
        new("5/2", 2.5, 0, "the graph generator's edge count"),
        new("17/8", 2.125, 2, "the greedy cover's ratio at k = 16"),
        new("9/16", 0.5625, 3, "the best compression ratio at 16 bits"),
        new("65/16", 4.0625, 3, "the worst compression ratio at 16 bits"),
    ];

    // -----------------------------------------------------------------------
    // The integer ceiling, which this side has two of
    // -----------------------------------------------------------------------

    /// <summary>The iterative Fibonacci in doubles: the only number type JavaScript offers.</summary>
    public static double FibonacciDouble(int n)
    {
        if (n < 0) throw new PortsException("Fibonacci starts at zero");
        double previous = 0, current = 1;
        for (var i = 0; i < n; i++) (previous, current) = (current, previous + current);
        return previous;
    }

    /// <summary>
    /// The same loop in a checked 64-bit integer, which is the type JavaScript has no equivalent of.
    /// </summary>
    /// <remarks>
    /// <para>
    /// <c>checked</c> is what turns this from fourteen more terms into fourteen more terms and then
    /// a loud failure. Without it the addition wraps silently and the loop returns a negative
    /// Fibonacci number, which is a worse answer than the double's.
    /// </para>
    /// <para>
    /// This is a literal transcription of the TypeScript loop, lookahead and all: it keeps
    /// <c>current</c> one term ahead of what it returns, so asking for F(n) computes F(n+1) on the
    /// way out. In a double that costs nothing — the extra term is simply a wrong number nobody
    /// reads. In a checked integer it moves the ceiling one term earlier than the type's, and the
    /// probe caught exactly that: this throws at n = 92 although F(92) fits in a <c>long</c> with
    /// room to spare. <see cref="FibonacciCheckedTight"/> is the same recurrence without the
    /// lookahead, and it is the one that reports the type's real reach.
    /// </para>
    /// </remarks>
    public static long FibonacciChecked(int n)
    {
        if (n < 0) throw new PortsException("Fibonacci starts at zero");
        long previous = 0, current = 1;
        checked
        {
            for (var i = 0; i < n; i++) (previous, current) = (current, previous + current);
        }
        return previous;
    }

    /// <summary>The same recurrence, computing no term past the one asked for.</summary>
    public static long FibonacciCheckedTight(int n)
    {
        if (n < 0) throw new PortsException("Fibonacci starts at zero");
        if (n < 2) return n;
        long previous = 0, current = 1;
        checked
        {
            for (var i = 2; i <= n; i++) (previous, current) = (current, previous + current);
        }
        return current;
    }

    /// <summary>The same loop with no ceiling at all, for deciding where the others stop.</summary>
    public static BigInteger FibonacciExact(int n)
    {
        if (n < 0) throw new PortsException("Fibonacci starts at zero");
        BigInteger previous = 0, current = 1;
        for (var i = 0; i < n; i++) (previous, current) = (current, previous + current);
        return previous;
    }

    /// <summary>
    /// Where the double stops being exact, found by comparing against the exact loop.
    /// </summary>
    /// <remarks>
    /// Comparing two doubles cannot find this, which is how the sorting module's first version of
    /// this test was wrong: <c>F(n) == F(n-1) + F(n-2)</c> compares two roundings of the same
    /// number and holds long after both are wrong.
    /// </remarks>
    public static Ceiling DoubleCeiling()
    {
        for (var n = 1; n < 200; n++)
        {
            var exact = FibonacciExact(n);
            var said = FibonacciDouble(n);
            if (new BigInteger(said) != exact)
            {
                return new Ceiling(n - 1, FibonacciDouble(n - 1), n, said, exact,
                    exact - new BigInteger(said));
            }
        }
        throw new PortsException("a double cannot be exact that far");
    }

    /// <summary>
    /// The last index a checked long reaches, and the first that throws, for either loop shape.
    /// </summary>
    /// <remarks>
    /// Two answers, and the difference between them is the lookahead rather than the type: the
    /// transcribed loop stops a term early because it computes one term too many. Both report the
    /// ceiling by raising <c>OverflowException</c>, which is the half of this divergence that
    /// matters — the double returns a wrong number and says nothing.
    /// </remarks>
    public static (int LastExact, long LastExactValue, int FirstWrong) LongCeiling(bool tight = true)
    {
        var last = 0;
        long value = 0;
        for (var n = 0; n < 200; n++)
        {
            try { value = tight ? FibonacciCheckedTight(n) : FibonacciChecked(n); }
            catch (OverflowException) { return (last, value, n); }
            last = n;
        }
        throw new PortsException("a long cannot be exact that far");
    }

    // -----------------------------------------------------------------------
    // The stack, which here is asked about rather than hit
    // -----------------------------------------------------------------------

    /// <summary>
    /// How deep plain recursion goes before the guard refuses, which is not the same event
    /// TypeScript measures.
    /// </summary>
    /// <remarks>
    /// <para>
    /// The TypeScript side counts frames until V8 raises <c>RangeError</c> — the real limit,
    /// arriving as an ordinary exception that a <c>catch</c> handles and the function returns from.
    /// There is no equivalent here. <c>StackOverflowException</c> cannot be caught since .NET 2.0;
    /// it ends the process, and a test that provoked it would take the whole run with it.
    /// </para>
    /// <para>
    /// So this counts something else: frames until
    /// <see cref="RuntimeHelpers.EnsureSufficientExecutionStack"/> says there is not enough left,
    /// which it does while there is still room to unwind. The number is therefore smaller than the
    /// true limit by whatever margin the guard keeps, and both numbers depend on the thread's stack
    /// size and on the size of a frame. The lesson reports them side by side and labels them as
    /// two different measurements, because averaging them or calling either "the limit" would be
    /// the kind of claim this whole module exists to avoid.
    /// </para>
    /// </remarks>
    public static int GuardedRecursionDepth()
    {
        var depth = 0;
        try
        {
            Descend(ref depth);
        }
        catch (InsufficientExecutionStackException)
        {
            // Which is the point: this one is catchable, and the function returns a number.
        }
        return depth;
    }

    private static void Descend(ref int depth)
    {
        RuntimeHelpers.EnsureSufficientExecutionStack();
        depth++;
        Descend(ref depth);
    }

    // -----------------------------------------------------------------------
    // The Bloom sum that left 32 bits
    // -----------------------------------------------------------------------

    /// <summary>
    /// The filter from the randomness lesson, with the position sum either widened or wrapped.
    /// </summary>
    /// <remarks>
    /// <c>h1 + i·h2 + i²</c> is the standard Kirsch–Mitzenmacher combination. Each hash is a
    /// <c>uint</c>; the combination is not bounded by one, and in JavaScript it does not need to be,
    /// because a double holds it exactly. Written over <c>uint</c> here it wraps at 2³² and builds a
    /// different filter — not a broken one, a different one, which is worse, because every test of
    /// a Bloom filter's guarantee still passes. This is the port's one repaired divergence, and
    /// <c>wrap: true</c> is the bug kept runnable so the lesson can show both columns.
    /// </remarks>
    public static BloomRun RunBloom(bool wrap, int size = 10_000, int hashes = 7, int items = 1000)
    {
        var bits = new byte[size];
        long largestSum = 0;

        int[] Positions(string value)
        {
            var h1 = 0x811c9dc5u;
            var h2 = 0x01000193u;
            foreach (var character in value)
            {
                h1 = (h1 ^ character) * 0x01000193u;
                h2 = (h2 + character) * 0x85ebca6bu;
            }
            var found = new int[hashes];
            for (var i = 0; i < hashes; i++)
            {
                var widened = (long)h1 + (long)i * h2 + (long)i * i;
                if (widened > largestSum) largestSum = widened;
                found[i] = (int)((wrap ? unchecked((uint)widened) : widened) % size);
            }
            return found;
        }

        for (var i = 0; i < items; i++)
            foreach (var at in Positions($"item-{i}")) bits[at] = 1;

        var set = bits.Count(bit => bit == 1);

        var falsePositives = 0;
        for (var i = 0; i < 10_000; i++)
            if (Positions($"absent-{i}").All(at => bits[at] == 1)) falsePositives++;

        return new BloomRun((double)set / size, falsePositives, falsePositives / 10_000.0, largestSum);
    }

    // -----------------------------------------------------------------------
    // The iteration order nothing promises
    // -----------------------------------------------------------------------

    /// <summary>
    /// The keys of a dictionary in the order it hands them back, against the order they went in.
    /// </summary>
    /// <remarks>
    /// JavaScript's <c>Map</c> and <c>Set</c> are insertion-ordered by specification, so there is
    /// nothing to measure there. <c>Dictionary&lt;TKey, TValue&gt;</c> and <c>HashSet&lt;T&gt;</c>
    /// promise no order whatsoever; the documentation says so explicitly, and the order they
    /// happen to produce depends on the bucket layout and on what has been removed. A port that
    /// iterates one and expects the other's order gets an answer that is right until a key is
    /// deleted.
    /// </remarks>
    public static (int[] Inserted, int[] Walked, bool Same) DictionaryOrder(int count = 16)
    {
        var inserted = Enumerable.Range(0, count)
            .Select(i => (int)(unchecked((uint)i * 2_654_435_761u) % 1_000_003u))
            .ToArray();
        var dictionary = new Dictionary<int, int>();
        foreach (var key in inserted) dictionary[key] = key;

        // The removal is what makes this honest. Without it a freshly filled dictionary usually
        // walks in insertion order and a test would conclude, wrongly, that the order is kept.
        // Deleting one key frees a slot that the next insertion reuses, and the sequence moves.
        dictionary.Remove(inserted[count / 2]);
        dictionary[9_999_991] = 0;

        var walked = dictionary.Keys.ToArray();
        var expected = inserted.Where(key => key != inserted[count / 2]).Append(9_999_991).ToArray();
        return (expected, walked, expected.SequenceEqual(walked));
    }

    // -----------------------------------------------------------------------
    // The port itself, as a table
    // -----------------------------------------------------------------------

    /// <summary>
    /// The eleven modules, in the order they were ported.
    /// </summary>
    /// <remarks>
    /// <c>Cause.None</c> does not mean nothing had to be decided. The dynamic module is the clean
    /// case that most depended on a decision: every one of its sorts had to be <c>OrderBy</c>,
    /// because the scheduling counterexamples turn on how ties are broken, and reaching for the
    /// obvious <c>List&lt;T&gt;.Sort</c> would have changed the failure rates rather than failed a
    /// test.
    /// </remarks>
    public static IReadOnlyList<PortModule> Modules { get; } =
    [
        new("cost", Cause.None, false, "the generator's stream, asserted by its IEEE-754 bits"),
        new("sorting", Cause.Library, false, "one stable library sort against three that disagree"),
        new("definition", Cause.Type, false, "F(78) in a double against F(92) in a checked long"),
        new("structures", Cause.Machine, false, "the same recursion dies below 10,000 frames and survives 14,834"),
        new("graphs", Cause.Rounding, false, "Math.round against Math.Round, in the edge-count rule"),
        new("strings", Cause.None, false, "the same 19,999 characters and the same 172 occurrences of \"the\""),
        new("dynamic", Cause.None, false, "all 24 lines, and only because every sort is OrderBy"),
        new("hard", Cause.Rounding, true, "2.125 printed as 2.13 and as 2.12; three orderings kept by hand"),
        new("random", Cause.Arithmetic, false, "a position sum that wraps at 2³² where a double held it exactly"),
        new("limits", Cause.Rounding, true, "9/16 and 65/16 printed two ways; 45 of 47 lines identical"),
        new("frontier", Cause.None, false, "forty-three lines, forty-three matches"),
    ];

    /// <summary>
    /// The six divergences, and which half of the port can demonstrate each.
    /// </summary>
    /// <remarks>
    /// Citing is not a weaker claim than showing, as long as the citation is checkable: every name
    /// below is a test in this repository, each asserts the number the lessons quote for it, and
    /// both suites are run before every publish. What a citation cannot do is let a reader move a
    /// slider — which is why the two lessons differ in what they compute and agree in what they
    /// claim.
    /// </remarks>
    public static IReadOnlyList<Divergence> Divergences { get; } =
    [
        new("sort", true, false, "ButTheStandardLibraryIsWhereTheTwoLanguagesActuallyDiffer"),
        new("rounding", true, true, "AndTheWorstCaseIsFourTimesLongerWhichIsThePriceOfTheBestBeingHalf"),
        new("bloom", true, true, "AndItsRealFalsePositiveRateIsNearlyThreeTimesWhatTheFormulaPromises"),
        new("order", true, false, "TheTwoApproximationIsWorseThanTheRuleWithNoGuaranteeAtAll"),
        new("integer", true, false, "ButTheCheckedLongGetsFourteenMoreTermsAndThenSaysSo"),
        new("stack", false, false, "AndTheRecursiveHeightSurvivesInCSharpTheTreeThatBreaksItInTypeScript"),
    ];
}

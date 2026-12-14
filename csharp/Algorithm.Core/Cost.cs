namespace Algorithm;

/// <summary>
/// What an algorithm costs, counted rather than argued.
/// </summary>
/// <remarks>
/// <para>
/// The TypeScript module this ports has one job: make every number in the prose a measurement.
/// The port has a second job, which is to find out which of those measurements were about
/// algorithms and which were about JavaScript. An operation count should port unchanged — a
/// comparison is a comparison — and where it does not, the difference is the finding.
/// </para>
/// <para>
/// The generator below is the load-bearing piece. Every count on the site that depends on random
/// input depends on <see cref="Mulberry32"/> producing the same stream here as there, so it is
/// written as the same 32-bit integer arithmetic rather than as the nearest idiomatic C#. That it
/// can be written that way at all is the point: <c>Math.imul</c> exists in JavaScript because
/// JavaScript has no 32-bit integers, and C# has them, so the port is the simpler of the two.
/// </para>
/// </remarks>
public class CostException : Exception
{
    public CostException(string message) : base(message) { }
}

/// <summary>A tally of named operations: comparisons, swaps, reads, probes, expansions.</summary>
public sealed class Counter
{
    private readonly Dictionary<string, long> counts = [];

    public void Count(string kind, long amount = 1)
    {
        counts[kind] = counts.GetValueOrDefault(kind) + amount;
    }

    public long Get(string kind) => counts.GetValueOrDefault(kind);

    /// <summary>
    /// Every counted operation, added up.
    /// </summary>
    /// <remarks>
    /// Worth one caution, the same one the TypeScript carries: a total over several kinds adds a
    /// comparison to a swap as though they cost the same, and they do not. The total is a size,
    /// not a time. Where a lesson needs a time it measures one.
    /// </remarks>
    public long Total()
    {
        long total = 0;
        foreach (var value in counts.Values) total += value;
        return total;
    }

    /// <summary>
    /// The counts by kind, in a fixed order.
    /// </summary>
    /// <remarks>
    /// The TypeScript sorts with <c>localeCompare</c>; this sorts with
    /// <see cref="StringComparer.Ordinal"/>. For the keys this project uses — lower-case ASCII
    /// words like "comparisons" and "hash comparisons" — the two orders agree, and ordinal is the
    /// one that does not change with the machine's culture.
    /// </remarks>
    public SortedDictionary<string, long> Snapshot() => new(counts, StringComparer.Ordinal);

    public void Reset() => counts.Clear();
}

/// <summary>What one instrumented run did.</summary>
/// <typeparam name="T">Whatever the algorithm returns.</typeparam>
public sealed record Measurement<T>(int N, SortedDictionary<string, long> Counts, long Operations, T Result);

/// <summary>A size and a count, which is all a growth curve is made of.</summary>
public readonly record struct Point(double N, double Operations);

public static class Cost
{
    /// <summary>Run an instrumented algorithm at one size and collect what it did.</summary>
    public static Measurement<T> Measure<T>(int n, Func<Counter, T> run)
    {
        var counter = new Counter();
        var result = run(counter);
        return new Measurement<T>(n, counter.Snapshot(), counter.Total(), result);
    }

    /// <summary>The same at a list of sizes, which is what a growth curve is.</summary>
    public static List<Measurement<T>> Sweep<T>(IReadOnlyList<int> sizes, Func<int, Counter, T> run)
    {
        if (sizes.Count == 0) throw new CostException("a sweep needs at least one size");
        return [.. sizes.Select(n => Measure(n, counter => run(n, counter)))];
    }

    /// <summary>
    /// The exponent of a power law fitted to measured counts: least squares on log n against log ops.
    /// </summary>
    public static double FitExponent(IReadOnlyList<Point> points)
    {
        var usable = points.Where(p => p.N > 0 && p.Operations > 0).ToList();
        if (usable.Count < 2) throw new CostException("a slope needs at least two positive points");

        var xs = usable.Select(p => Math.Log(p.N)).ToList();
        var ys = usable.Select(p => Math.Log(p.Operations)).ToList();
        var meanX = xs.Average();
        var meanY = ys.Average();

        double top = 0;
        double bottom = 0;
        for (var i = 0; i < xs.Count; i += 1)
        {
            top += (xs[i] - meanX) * (ys[i] - meanY);
            bottom += (xs[i] - meanX) * (xs[i] - meanX);
        }
        if (bottom == 0) throw new CostException("every measurement is at the same size");
        return top / bottom;
    }

    /// <summary>How well the power law fits: R² on the log-log points, 1 being exact.</summary>
    public static double FitQuality(IReadOnlyList<Point> points)
    {
        var usable = points.Where(p => p.N > 0 && p.Operations > 0).ToList();
        if (usable.Count < 3) throw new CostException("a fit quality needs at least three points");

        var slope = FitExponent(usable);
        var xs = usable.Select(p => Math.Log(p.N)).ToList();
        var ys = usable.Select(p => Math.Log(p.Operations)).ToList();
        var meanX = xs.Average();
        var meanY = ys.Average();
        var intercept = meanY - slope * meanX;

        double residual = 0;
        double spread = 0;
        for (var i = 0; i < xs.Count; i += 1)
        {
            var error = ys[i] - (intercept + slope * xs[i]);
            residual += error * error;
            spread += (ys[i] - meanY) * (ys[i] - meanY);
        }
        if (spread == 0) return 1;
        return 1 - residual / spread;
    }

    /// <summary>The slope between two neighbouring sizes, which is what a single pair of runs can support.</summary>
    public static double LocalExponent(Point a, Point b)
    {
        if (a.N <= 0 || b.N <= 0 || a.Operations <= 0 || b.Operations <= 0)
        {
            throw new CostException("a local slope needs two positive points");
        }
        if (a.N == b.N) throw new CostException("two measurements at the same size have no slope");
        return Math.Log(b.Operations / a.Operations) / Math.Log(b.N / a.N);
    }

    public static readonly string[] Classes =
    [
        "constant", "logarithmic", "linear", "linearithmic", "quadratic", "cubic",
        "worse than cubic",
    ];

    /// <summary>A guess at the complexity class from the measurements alone, here to be shown failing.</summary>
    public static (string Class, double Slope) Classify(IReadOnlyList<Point> points)
    {
        var slope = FitExponent(points);
        var cls = slope switch
        {
            < 0.15 => "constant",
            < 0.55 => "logarithmic",
            < 1.04 => "linear",
            < 1.45 => "linearithmic",
            < 2.4 => "quadratic",
            < 3.4 => "cubic",
            _ => "worse than cubic",
        };
        return (cls, slope);
    }

    /// <summary>
    /// The size at which one cost curve overtakes another, found by scanning rather than by algebra.
    /// </summary>
    /// <returns>
    /// The first size where <paramref name="better"/> is below <paramref name="worse"/> and stays
    /// below for the rest of the list, or null. The "stays below" part is not pedantry: two
    /// measured curves on real input cross, re-cross and cross again around the crossover.
    /// </returns>
    public static int? Crossover(IReadOnlyList<int> sizes, Func<int, double> worse, Func<int, double> better)
    {
        for (var i = 0; i < sizes.Count; i += 1)
        {
            if (sizes.Skip(i).All(n => better(n) < worse(n))) return sizes[i];
        }
        return null;
    }

    /// <summary>
    /// Wall-clock milliseconds for a repeated run, with the fastest repeat reported.
    /// </summary>
    /// <remarks>
    /// The minimum rather than the mean: the things that make one repeat slower than another — a
    /// garbage collection, the scheduler, another process — only ever add time. The fastest repeat
    /// estimates the algorithm; the mean estimates the machine's mood.
    /// </remarks>
    public static double TimeIt(Action run, int repeats = 5)
    {
        if (repeats < 1) throw new CostException("a timing needs at least one repeat");
        var best = double.PositiveInfinity;
        for (var i = 0; i < repeats; i += 1)
        {
            var started = System.Diagnostics.Stopwatch.GetTimestamp();
            run();
            var elapsed = System.Diagnostics.Stopwatch.GetElapsedTime(started).TotalMilliseconds;
            if (elapsed < best) best = elapsed;
        }
        return best;
    }

    /// <summary>The textbook curves, for comparing a measurement against the shape it should have.</summary>
    public static readonly IReadOnlyDictionary<string, Func<double, double>> Shapes =
        new Dictionary<string, Func<double, double>>
        {
            ["constant"] = _ => 1,
            ["logarithmic"] = n => Math.Log2(Math.Max(n, 2)),
            ["linear"] = n => n,
            ["linearithmic"] = n => n * Math.Log2(Math.Max(n, 2)),
            ["quadratic"] = n => n * n,
            ["cubic"] = n => n * n * n,
            ["exponential"] = n => Math.Pow(2, n),
            ["factorial"] = n =>
            {
                double product = 1;
                for (var i = 2; i <= n; i += 1) product *= i;
                return product;
            },
        };

    /// <summary>Scale a textbook curve so it passes through a measured point, for drawing the two together.</summary>
    public static Func<double, double> ScaleShapeTo(Func<double, double> shape, Point anchor)
    {
        var at = shape(anchor.N);
        if (at == 0) throw new CostException("cannot scale a curve that is zero at the anchor");
        var factor = anchor.Operations / at;
        return n => factor * shape(n);
    }
}

/// <summary>
/// mulberry32: a seeded generator, so every number quoted on a page is the number a reader sees.
/// </summary>
/// <remarks>
/// <para>
/// This is a transliteration, not a reimplementation, and deliberately so. The TypeScript writes
/// <c>| 0</c> to force a 32-bit wrap, <c>&gt;&gt;&gt;</c> to shift without sign extension, and
/// <c>Math.imul</c> to multiply two 32-bit integers without going through a double. Each has an
/// exact C# counterpart: <c>unchecked</c> arithmetic on <c>int</c>, a shift on <c>uint</c>, and
/// plain <c>*</c>. The port is shorter because C# has the integers JavaScript lacks.
/// </para>
/// <para>
/// The last line is the one to watch. <c>((t ^ (t >>> 14)) >>> 0) / 4294967296</c> divides an
/// unsigned 32-bit integer by 2^32, and 2^32 is exactly representable, so the quotient is exact in
/// both languages: the same 32 bits go in and the same double comes out. The tests assert that
/// across the whole stream rather than trusting the paragraph.
/// </para>
/// </remarks>
public sealed class Mulberry32
{
    public const uint DefaultSeed = 0x9e3779b9;

    private int state;

    public Mulberry32(uint seed = DefaultSeed)
    {
        state = unchecked((int)seed);
    }

    /// <summary>The next value in [0, 1), bit for bit the one the TypeScript generator gives.</summary>
    public double Next()
    {
        unchecked
        {
            state += 0x6d2b79f5;
            var s = (uint)state;
            var t = (uint)((int)(s ^ (s >> 15)) * (int)(1 | s));
            t = (t + (uint)((int)(t ^ (t >> 7)) * (int)(61 | t))) ^ t;
            return (t ^ (t >> 14)) / 4294967296.0;
        }
    }

    /// <summary>An integer in [0, bound), the way every shuffle and sample on the site draws one.</summary>
    public int NextBelow(int bound)
    {
        if (bound <= 0) throw new CostException("a bound must be positive");
        return (int)(Next() * bound);
    }
}

using System.Numerics;

namespace Algorithm;

/// <summary>
/// What an algorithm is, using the oldest one that is still in use.
/// </summary>
/// <remarks>
/// <para>
/// Euclid's method for the greatest common divisor is about 2,300 years old and is still the
/// algorithm your language's rational-number library uses. It is a good specimen for the
/// definition because it has all five of the properties Knuth lists, and because each can be made
/// to fail by a small change to it.
/// </para>
/// <para>
/// The port adds one thing the TypeScript cannot have: an integer type. The iterative Fibonacci
/// there adds doubles because that is all JavaScript offers, and it goes quietly wrong past
/// 2^53. Here the same loop can be written in <c>long</c>, and under <c>checked</c> it fails
/// loudly at a known place instead. Both ceilings are measured below, and they are not the same
/// number — which is the whole argument for having the integer type.
/// </para>
/// </remarks>
public class AlgorithmException : Exception
{
    public AlgorithmException(string message) : base(message) { }
}

public static class Definition
{
    /// <summary>
    /// Euclid's algorithm, in the form he wrote it: repeated subtraction.
    /// </summary>
    /// <remarks>
    /// The original, and not the one in your library, for a reason the counts show: the remainder
    /// form replaces a run of subtractions with one division, and a run of subtractions can be a
    /// million long.
    /// </remarks>
    public static long SubtractiveGcd(long a, long b, Counter? counter = null)
    {
        if (a <= 0 || b <= 0) throw new AlgorithmException($"the gcd here is of positive integers, not {a} and {b}");
        var x = a;
        var y = b;
        while (x != y)
        {
            counter?.Count("subtractions");
            if (x > y) x -= y;
            else y -= x;
        }
        return x;
    }

    /// <summary>The same with division: the form every library uses.</summary>
    public static long EuclidGcd(long a, long b, Counter? counter = null)
    {
        if (a <= 0 || b <= 0) throw new AlgorithmException($"the gcd here is of positive integers, not {a} and {b}");
        var x = a;
        var y = b;
        while (y != 0)
        {
            counter?.Count("divisions");
            var remainder = x % y;
            x = y;
            y = remainder;
        }
        return x;
    }

    /// <summary>
    /// Lamé's bound, 1844: the division steps are at most five times the digits of the smaller number.
    /// </summary>
    /// <remarks>
    /// The first running-time analysis of an algorithm in the history of mathematics, and sharp in
    /// the sense that consecutive Fibonacci numbers come close to it. It is also the first
    /// appearance of the idea that cost is a function of the size of the input rather than of the
    /// input.
    /// </remarks>
    public static int LameBound(long smaller)
    {
        if (smaller < 1) throw new AlgorithmException("the bound is for a positive number");
        return 5 * smaller.ToString(System.Globalization.CultureInfo.InvariantCulture).Length;
    }

    /// <summary>The worst inputs for Euclid at a given size: two consecutive Fibonacci numbers.</summary>
    public static (long A, long B) FibonacciPair(int k)
    {
        if (k < 2) throw new AlgorithmException("the pair starts at k = 2");
        long previous = 1;
        long current = 1;
        for (var i = 2; i <= k; i += 1)
        {
            var next = previous + current;
            previous = current;
            current = next;
        }
        return (current, previous);
    }

    /// <summary>Where a greatest common divisor is actually used: a fraction in lowest terms.</summary>
    public static (long Numerator, long Denominator) ReduceFraction(long numerator, long denominator)
    {
        if (denominator == 0) throw new AlgorithmException("a fraction with a zero denominator");
        var sign = denominator < 0 ? -1 : 1;
        var top = Math.Abs(numerator);
        var bottom = Math.Abs(denominator);
        if (top == 0) return (0, 1);
        var divisor = EuclidGcd(top, bottom);
        return (sign * Math.Sign(numerator) * top / divisor, bottom / divisor);
    }

    /// <summary>What one Collatz run did.</summary>
    /// <param name="ReachedOne">False if the cap was hit first: the procedure was stopped rather than finished.</param>
    public sealed record CollatzRun(long Start, int Steps, long Peak, bool ReachedOne);

    /// <summary>
    /// The Collatz procedure: halve an even number, triple an odd one and add one, repeat.
    /// </summary>
    /// <remarks>
    /// <para>
    /// Every start ever tried reaches 1. Nobody has proved that every start does, and the problem
    /// is open after ninety years. The verification has been pushed past 2.95 × 10²⁰ by
    /// distributed computation, which is evidence and is not a proof.
    /// </para>
    /// <para>
    /// It is here because of what it does to the definition. Finiteness is one of the five
    /// requirements, and for this procedure finiteness is an open conjecture. So either it is not
    /// an algorithm, or "algorithm" in ordinary use does not require a proof of finiteness, only
    /// the absence of a known counterexample. The second is how the word is really used.
    /// </para>
    /// <para>
    /// The cap is the honest part of the signature: a procedure that might not terminate cannot be
    /// called without one, and returning <c>ReachedOne: false</c> reports what it knows rather
    /// than hanging.
    /// </para>
    /// </remarks>
    public static CollatzRun Collatz(long start, int cap = 10_000)
    {
        if (start < 1) throw new AlgorithmException($"Collatz starts from a positive integer, not {start}");
        var value = start;
        var peak = start;
        var steps = 0;
        while (value != 1 && steps < cap)
        {
            // The TypeScript checks Number.isSafeInteger here, because a double stops being an
            // exact integer at 2^53 and says nothing about it. A long overflows at 2^63 instead,
            // and `checked` turns that into an exception — so the guard is the arithmetic itself.
            checked
            {
                value = value % 2 == 0 ? value / 2 : 3 * value + 1;
            }
            if (value > peak) peak = value;
            steps += 1;
        }
        return new CollatzRun(start, steps, peak, value == 1);
    }

    /// <summary>The start below a limit that takes the most steps, and the one that climbs highest.</summary>
    public static (CollatzRun Longest, CollatzRun Highest) CollatzRecords(long limit)
    {
        if (limit < 1) throw new AlgorithmException("the limit is a positive integer");
        var longest = Collatz(1);
        var highest = longest;
        for (long start = 2; start <= limit; start += 1)
        {
            var run = Collatz(start);
            if (run.Steps > longest.Steps) longest = run;
            if (run.Peak > highest.Peak) highest = run;
        }
        return (longest, highest);
    }

    /// <summary>
    /// Fibonacci by the definition, which is the most expensive correct program in this repository.
    /// </summary>
    /// <remarks>
    /// Exponential, and not in a way that waiting fixes: each call makes two more, so the number
    /// of calls is itself about a Fibonacci number. No processor you can buy closes a gap that
    /// multiplies by 1.6 for every step of n.
    /// </remarks>
    public static long FibonacciNaive(int n, Counter? counter = null)
    {
        if (n < 0) throw new AlgorithmException("Fibonacci of a non-negative integer");
        counter?.Count("calls");
        if (n < 2) return n;
        return FibonacciNaive(n - 1, counter) + FibonacciNaive(n - 2, counter);
    }

    /// <summary>The same recursion with the answers remembered: exponential becomes linear by adding a map.</summary>
    public static long FibonacciMemo(int n, Counter? counter = null)
    {
        if (n < 0) throw new AlgorithmException("Fibonacci of a non-negative integer");
        var known = new Dictionary<int, long>();

        long Go(int k)
        {
            counter?.Count("calls");
            if (k < 2) return k;
            if (known.TryGetValue(k, out var cached))
            {
                counter?.Count("hits");
                return cached;
            }
            var value = Go(k - 1) + Go(k - 2);
            known[k] = value;
            return value;
        }

        return Go(n);
    }

    /// <summary>
    /// The same again with no recursion and no map: two variables and a loop, in doubles.
    /// </summary>
    /// <remarks>
    /// In doubles on purpose, matching the TypeScript exactly, so the two ports can be compared at
    /// all. <see cref="FibonacciExact"/> is the same loop in <c>long</c>, and the pair of them is
    /// the measurement this module exists to make.
    /// </remarks>
    public static double FibonacciIterative(int n, Counter? counter = null)
    {
        if (n < 0) throw new AlgorithmException("Fibonacci of a non-negative integer");
        double previous = 0;
        double current = 1;
        if (n == 0) return 0;
        for (var i = 1; i < n; i += 1)
        {
            counter?.Count("additions");
            var next = previous + current;
            previous = current;
            current = next;
        }
        return current;
    }

    /// <summary>The same loop in a checked long: exact further than the double, and loud where it stops.</summary>
    public static long FibonacciExact(int n, Counter? counter = null)
    {
        if (n < 0) throw new AlgorithmException("Fibonacci of a non-negative integer");
        long previous = 0;
        long current = 1;
        if (n == 0) return 0;
        for (var i = 1; i < n; i += 1)
        {
            counter?.Count("additions");
            checked
            {
                var next = previous + current;
                previous = current;
                current = next;
            }
        }
        return current;
    }

    /// <summary>
    /// Fast doubling: Fibonacci in O(log n) arithmetic operations, exactly.
    /// </summary>
    /// <remarks>
    /// From F(2k) = F(k)·(2F(k+1) − F(k)) and F(2k+1) = F(k+1)² + F(k)². Here because it breaks
    /// the assumption the first three invite — that the iterative version is the end of the story.
    /// </remarks>
    public static BigInteger FibonacciFast(int n, Counter? counter = null)
    {
        if (n < 0) throw new AlgorithmException("Fibonacci of a non-negative integer");

        (BigInteger, BigInteger) Go(int k)
        {
            counter?.Count("calls");
            if (k == 0) return (0, 1);
            var (a, b) = Go(k / 2);
            counter?.Count("multiplications", 3);
            var c = a * (2 * b - a);
            var d = a * a + b * b;
            return k % 2 == 0 ? (c, d) : (d, c + d);
        }

        return Go(n).Item1;
    }

    /// <summary>
    /// The largest Fibonacci number a double holds exactly, found rather than quoted.
    /// </summary>
    /// <remarks>
    /// The comparison has to be done in BigInteger: converting the exact value to a double and
    /// comparing doubles compares two roundings of the same number and reports agreement that is
    /// not there.
    /// </remarks>
    public static (int Index, BigInteger Value) LargestExactFibonacci()
    {
        for (var n = 1; n < 400; n += 1)
        {
            var exact = FibonacciFast(n);
            var asDouble = FibonacciIterative(n);
            if (Math.Abs(asDouble) > 9007199254740991d || new BigInteger(asDouble) != exact)
            {
                var index = n - 1;
                return (index, FibonacciFast(index));
            }
        }
        throw new AlgorithmException("every Fibonacci number up to 400 was exact, which cannot be");
    }

    /// <summary>The largest Fibonacci number a checked long holds, found the same way.</summary>
    public static (int Index, long Value) LargestLongFibonacci()
    {
        for (var n = 1; n < 400; n += 1)
        {
            try
            {
                FibonacciExact(n);
            }
            catch (OverflowException)
            {
                return (n - 1, FibonacciExact(n - 1));
            }
        }
        throw new AlgorithmException("every Fibonacci number up to 400 fitted in a long, which cannot be");
    }

    /// <summary>One row of the four-algorithm comparison.</summary>
    public sealed record FibonacciRow(string Algorithm, double Operations, string Value, bool Skipped);

    /// <summary>
    /// The four Fibonacci algorithms at one n, side by side.
    /// </summary>
    /// <remarks>
    /// The naive one is left out above n = 30 deliberately: at n = 40 it is about 300 million
    /// calls. Refusing is better behaviour than an apparent hang, and the refusal is itself the
    /// measurement.
    /// </remarks>
    public static List<FibonacciRow> CompareFibonacci(int n, int naiveLimit = 30)
    {
        var rows = new List<FibonacciRow>();

        void Run(string algorithm, Func<Counter, object> go)
        {
            var counter = new Counter();
            var value = go(counter);
            rows.Add(new FibonacciRow(algorithm, counter.Total(), $"{value}", false));
        }

        if (n <= naiveLimit) Run("naive", counter => FibonacciNaive(n, counter));
        else rows.Add(new FibonacciRow("naive", double.NaN, "—", true));

        Run("memo", counter => FibonacciMemo(n, counter));
        Run("iterative", counter => FibonacciIterative(n, counter));
        Run("fast doubling", counter => FibonacciFast(n, counter));
        return rows;
    }

    /// <summary>
    /// A procedure that is definite, finite and useless: it computes nothing you asked for.
    /// </summary>
    /// <remarks>
    /// Here to complete the definition from the other side. Knuth's five properties are necessary
    /// and nowhere near sufficient — this satisfies all five and is not an algorithm for anything,
    /// because no output of it answers a question. "Algorithm" is a word about a problem and a
    /// procedure together, which is why the lessons are organised by problem.
    /// </remarks>
    public static long PointlessButValid(IReadOnlyList<long> input)
    {
        long total = 0;
        foreach (var value in input) total += value * 0;
        return total;
    }
}

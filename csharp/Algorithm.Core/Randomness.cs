using System.Numerics;

namespace Algorithm;

/// <summary>
/// Algorithms that use chance, and algorithms that must answer before they have seen the data.
/// </summary>
/// <remarks>
/// <para>
/// Randomness buys two different things. A Las Vegas algorithm is always right and sometimes slow
/// — randomised quicksort cannot be given a worst case by an adversary who knows the code, because
/// the adversary does not know the coin flips. A Monte Carlo algorithm is always fast and
/// sometimes wrong, and the useful ones are wrong in a controlled direction: a Bloom filter never
/// says "absent" about something present.
/// </para>
/// <para>
/// The port's hazards here are all in the bit operations. <c>Math.clz32</c> becomes
/// <c>BitOperations.LeadingZeroCount</c>, which agrees with it including at zero, where both
/// answer 32. <c>Math.imul</c> becomes plain multiplication on <c>int</c> under <c>unchecked</c>.
/// And <c>Math.round</c> appears once more, in the optimal-hash-count formula, where .NET's
/// banker's rounding would differ from JavaScript's on any exact half — so it is written as
/// <c>floor(x + 0.5)</c> for the third time in this port.
/// </para>
/// </remarks>
public class RandomException : Exception
{
    public RandomException(string message) : base(message) { }
}

/// <summary>What the majority vote found.</summary>
/// <param name="Candidate">The only possible majority element — which may not be a majority at all.</param>
/// <param name="Confirmed">Whether a second pass confirmed it.</param>
public readonly record struct MajorityResult(int? Candidate, bool Confirmed, int Count);

/// <summary>A Bloom filter: k hashes into m bits, and "absent" is the only answer it is sure of.</summary>
/// <remarks>
/// What makes it worth the trouble is the shape of the error rather than its size. It never
/// reports absent for something present, so a cache that uses it never misses a stored entry, and
/// the only cost of a false "maybe" is a wasted lookup. An error that can only waste time is a
/// different kind of object from an error that can produce a wrong answer, and the distinction
/// does not survive being summarised as "1% error rate".
/// </remarks>
public sealed class BloomFilter
{
    private readonly byte[] bits;

    public BloomFilter(int size, int hashes)
    {
        if (size < 1 || hashes < 1) throw new RandomException("a filter needs bits and hash functions");
        bits = new byte[size];
        Size = size;
        Hashes = hashes;
    }

    public int Size { get; }
    public int Hashes { get; }

    /// <summary>
    /// The k positions for a value.
    /// </summary>
    /// <remarks>
    /// Two independent hashes combined into k, which is the standard Kirsch–Mitzenmacher trick:
    /// h(i) = h1 + i·h2 behaves well enough and costs two hashes instead of k.
    /// </remarks>
    private int[] Positions(string value)
    {
        unchecked
        {
            var h1 = 0x811c9dc5u;
            var h2 = 0x01000193u;
            foreach (var character in value)
            {
                h1 = (uint)((int)(h1 ^ character) * 0x01000193);
                h2 = (uint)((int)(h2 + character) * (int)0x85ebca6b);
            }
            var positions = new int[Hashes];
            for (var i = 0; i < Hashes; i += 1)
            {
                // The sum is deliberately widened. In the TypeScript original each hash is
                // forced back to uint32 with `>>> 0`, but the combination `h1 + i*h2 + i*i`
                // is not: JavaScript numbers are doubles, so it reaches about 3e10 and stays
                // exact. Doing it in `uint` here would wrap mod 2^32 and build a different
                // filter — measurably so: 206 false positives instead of 240.
                positions[i] = (int)(((long)h1 + (long)i * h2 + (long)i * i) % Size);
            }
            return positions;
        }
    }

    public void Add(string value)
    {
        foreach (var position in Positions(value)) bits[position] = 1;
    }

    public bool MayContain(string value) => Positions(value).All(position => bits[position] == 1);

    public double Load() => bits.Count(bit => bit == 1) / (double)Size;
}

public static class Randomness
{
    // -----------------------------------------------------------------------
    // Las Vegas: always right, sometimes slow
    // -----------------------------------------------------------------------

    /// <summary>Quicksort taking the first element as pivot: fast on shuffled input, quadratic on sorted.</summary>
    public static int[] QuicksortFixed(IReadOnlyList<int> values, Counter? counter = null)
    {
        var array = values.ToArray();

        void Sort(int low, int high)
        {
            if (low >= high) return;
            var pivot = array[low];
            var i = low;
            for (var j = low + 1; j <= high; j += 1)
            {
                counter?.Count("comparisons");
                if (array[j] < pivot)
                {
                    i += 1;
                    (array[i], array[j]) = (array[j], array[i]);
                }
            }
            (array[low], array[i]) = (array[i], array[low]);
            Sort(low, i - 1);
            Sort(i + 1, high);
        }

        Sort(0, array.Length - 1);
        return array;
    }

    /// <summary>
    /// The same sort, choosing the pivot at random.
    /// </summary>
    /// <remarks>
    /// The important part is not that it is faster on average — it is not, by much — but that the
    /// input no longer decides. The worst case still exists and is still quadratic; what changed
    /// is that nobody can hand it to you on purpose, because reaching it requires knowing the
    /// generator's output rather than the program's source.
    /// </remarks>
    public static int[] QuicksortRandom(IReadOnlyList<int> values, uint seed = 1, Counter? counter = null)
    {
        var array = values.ToArray();
        var random = new Mulberry32(seed);

        void Sort(int low, int high)
        {
            if (low >= high) return;
            var chosen = low + random.NextBelow(high - low + 1);
            (array[low], array[chosen]) = (array[chosen], array[low]);
            var pivot = array[low];
            var i = low;
            for (var j = low + 1; j <= high; j += 1)
            {
                counter?.Count("comparisons");
                if (array[j] < pivot)
                {
                    i += 1;
                    (array[i], array[j]) = (array[j], array[i]);
                }
            }
            (array[low], array[i]) = (array[i], array[low]);
            Sort(low, i - 1);
            Sort(i + 1, high);
        }

        Sort(0, array.Length - 1);
        return array;
    }

    // -----------------------------------------------------------------------
    // Reservoir sampling
    // -----------------------------------------------------------------------

    /// <summary>
    /// Keep k items from a stream whose length is not known in advance, each equally likely.
    /// </summary>
    /// <remarks>
    /// The i-th item replaces a held one with probability k/i, and the result is a uniform sample
    /// without ever storing more than k items or being told how many there are. The proof is a
    /// one-line induction and the claim is exactly the kind that should be tested empirically.
    /// </remarks>
    public static List<int> ReservoirSample(
        IReadOnlyList<int> stream, int k, uint seed = 1, Counter? counter = null)
    {
        if (k < 1) throw new RandomException("a sample keeps at least one item");
        var random = new Mulberry32(seed);
        var kept = new List<int>();
        for (var i = 0; i < stream.Count; i += 1)
        {
            counter?.Count("items seen");
            if (i < k)
            {
                kept.Add(stream[i]);
                continue;
            }
            var index = random.NextBelow(i + 1);
            if (index < k)
            {
                counter?.Count("replacements");
                kept[index] = stream[i];
            }
        }
        return kept;
    }

    // -----------------------------------------------------------------------
    // Monte Carlo
    // -----------------------------------------------------------------------

    /// <summary>The textbook false-positive rate for n items in m bits with k hashes.</summary>
    public static double BloomFalseRate(double bits, int hashes, double items) =>
        Math.Pow(1 - Math.Exp(-hashes * items / bits), hashes);

    /// <summary>
    /// The k that minimises that rate, which is (m/n)·ln2 rounded.
    /// </summary>
    /// <remarks>
    /// floor(x + 0.5) rather than <c>Math.Round</c>: .NET rounds a half to even and JavaScript
    /// rounds it up, and (m/n)·ln2 lands on an exact half for some perfectly ordinary m and n.
    /// </remarks>
    public static int BloomBestHashes(double bits, double items) =>
        Math.Max(1, (int)Math.Floor(bits / items * Math.Log(2) + 0.5));

    // -----------------------------------------------------------------------
    // Counting distinct things in one pass
    // -----------------------------------------------------------------------

    /// <summary>
    /// Count distinct values by remembering only the largest number of leading zeros seen.
    /// </summary>
    /// <remarks>
    /// The idea behind HyperLogLog in its simplest form: if hashes are uniform, a hash with r
    /// leading zeros suggests about 2^r distinct values have gone past. One register is a terrible
    /// estimator, and the fix is to average many of them.
    /// </remarks>
    public static double CountDistinctSingle(IEnumerable<string> values, Counter? counter = null)
    {
        var maxZeros = 0;
        foreach (var value in values)
        {
            counter?.Count("values");
            maxZeros = Math.Max(maxZeros, BitOperations.LeadingZeroCount(Hash32(value)));
        }
        return Math.Pow(2, maxZeros);
    }

    /// <summary>The same estimate over 2^bits buckets, combined by harmonic mean: HyperLogLog proper.</summary>
    public static double CountDistinct(IEnumerable<string> values, int bits = 10, Counter? counter = null)
    {
        if (bits < 4 || bits > 16) throw new RandomException("between 4 and 16 bits of bucket index");
        var buckets = 1 << bits;
        var registers = new byte[buckets];
        foreach (var value in values)
        {
            counter?.Count("values");
            var hash = Hash32(value);
            var index = (int)(hash >> (32 - bits));
            var remaining = hash << bits;
            registers[index] = (byte)Math.Max(registers[index], BitOperations.LeadingZeroCount(remaining) + 1);
        }

        double sum = 0;
        var empty = 0;
        foreach (var register in registers)
        {
            sum += Math.Pow(2, -register);
            if (register == 0) empty += 1;
        }

        var alpha = buckets switch
        {
            16 => 0.673,
            32 => 0.697,
            64 => 0.709,
            _ => 0.7213 / (1 + 1.079 / buckets),
        };
        var estimate = alpha * buckets * buckets / sum;

        // The small-range correction. Without it the estimate is badly wrong for small sets, which
        // the tests measure rather than take on trust.
        if (estimate <= 2.5 * buckets && empty > 0) return buckets * Math.Log((double)buckets / empty);
        return estimate;
    }

    /// <summary>
    /// A 32-bit hash: FNV-1a with a finalising avalanche.
    /// </summary>
    /// <remarks>
    /// <c>BitOperations.LeadingZeroCount</c> agrees with <c>Math.clz32</c> everywhere, including
    /// at zero where both answer 32 — which matters, because an all-zero hash is exactly the case
    /// the distinct-count estimators treat as evidence of a huge set.
    /// </remarks>
    public static uint Hash32(string value)
    {
        unchecked
        {
            var hash = 0x811c9dc5u;
            foreach (var character in value) hash = (uint)((int)(hash ^ character) * 0x01000193);
            hash ^= hash >> 16;
            hash = (uint)((int)hash * (int)0x85ebca6b);
            hash ^= hash >> 13;
            return hash;
        }
    }

    /// <summary>Distinct strings, deterministically, for feeding the estimators.</summary>
    public static string[] DistinctStrings(int count, string prefix = "item") =>
        [.. Enumerable.Range(0, count).Select(i => $"{prefix}-{i}")];

    // -----------------------------------------------------------------------
    // The majority element
    // -----------------------------------------------------------------------

    /// <summary>
    /// Boyer–Moore majority vote: one candidate, one counter, one pass.
    /// </summary>
    /// <remarks>
    /// The algorithm is four lines and its correctness is genuinely surprising. The part usually
    /// left out is that it does not decide whether a majority exists — it finds the only value that
    /// could be one, and a second pass is needed to find out. Without that second pass it returns
    /// a confident wrong answer on input with no majority.
    /// </remarks>
    public static MajorityResult MajorityVote(IReadOnlyList<int> values, Counter? counter = null)
    {
        int? candidate = null;
        var count = 0;
        foreach (var value in values)
        {
            counter?.Count("votes");
            if (count == 0)
            {
                candidate = value;
                count = 1;
            }
            else if (value == candidate) count += 1;
            else count -= 1;
        }
        if (candidate is null) return new MajorityResult(null, false, 0);

        var occurrences = 0;
        foreach (var value in values)
        {
            counter?.Count("verification");
            if (value == candidate) occurrences += 1;
        }
        return new MajorityResult(candidate, occurrences * 2 > values.Count, occurrences);
    }

    // -----------------------------------------------------------------------
    // Primality
    // -----------------------------------------------------------------------

    private static readonly int[] SmallPrimes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];

    /// <summary>
    /// Miller–Rabin: composite with certainty, prime with a probability you set.
    /// </summary>
    /// <remarks>
    /// Each round that passes leaves at most a 1/4 chance that a composite slipped through, so k
    /// rounds leave at most 4^-k. "Prime after forty rounds" is a number small enough to ignore
    /// and not zero, and the distinction matters to exactly nobody except when it does.
    /// </remarks>
    public static bool IsProbablyPrime(long n, int rounds = 8, uint seed = 1)
    {
        if (n < 0) throw new RandomException("primality is for whole numbers");
        if (n < 2) return false;
        foreach (var small in SmallPrimes)
        {
            if (n == small) return true;
            if (n % small == 0) return false;
        }

        var d = n - 1;
        var r = 0;
        while (d % 2 == 0)
        {
            d /= 2;
            r += 1;
        }

        var random = new Mulberry32(seed);
        for (var round = 0; round < rounds; round += 1)
        {
            var a = 2 + (long)(random.Next() * (n - 3));
            var x = ModPow(a, d, n);
            if (x == 1 || x == n - 1) continue;
            var composite = true;
            for (var i = 1; i < r; i += 1)
            {
                x = ModMul(x, x, n);
                if (x == n - 1)
                {
                    composite = false;
                    break;
                }
            }
            if (composite) return false;
        }
        return true;
    }

    /// <summary>One round against one chosen base, which is how a liar is found.</summary>
    public static bool PassesBase(long n, long baseValue)
    {
        if (n < 3 || n % 2 == 0) return n == 2;
        var d = n - 1;
        var r = 0;
        while (d % 2 == 0)
        {
            d /= 2;
            r += 1;
        }
        var x = ModPow(baseValue, d, n);
        if (x == 1 || x == n - 1) return true;
        for (var i = 1; i < r; i += 1)
        {
            x = ModMul(x, x, n);
            if (x == n - 1) return true;
        }
        return false;
    }

    /// <summary>Trial division: the certain answer, for checking the probabilistic one against.</summary>
    public static bool IsPrime(long n)
    {
        if (n < 2) return false;
        if (n % 2 == 0) return n == 2;
        for (long d = 3; d * d <= n; d += 2)
        {
            if (n % d == 0) return false;
        }
        return true;
    }

    /// <summary>
    /// Modular multiplication through BigInteger.
    /// </summary>
    /// <remarks>
    /// The TypeScript routes this through BigInt because products here exceed 2⁵³ and a double
    /// would quietly lose bits. A <c>long</c> would hold more of them and still overflow, and
    /// overflow in a modular multiply is silent rather than loud, so the port keeps the same
    /// detour: correctness here is worth more than the allocation.
    /// </remarks>
    public static long ModMul(long a, long b, long m) => (long)((BigInteger)a * b % m);

    public static long ModPow(long baseValue, long exponent, long modulus)
    {
        long result = 1;
        var b = baseValue % modulus;
        var e = exponent;
        while (e > 0)
        {
            if (e % 2 == 1) result = ModMul(result, b, modulus);
            b = ModMul(b, b, modulus);
            e /= 2;
        }
        return result;
    }

    // -----------------------------------------------------------------------
    // Shuffling, and the one-line mistake that ruins it
    // -----------------------------------------------------------------------

    /// <summary>Fisher–Yates: swap each position with a uniformly chosen one at or before it.</summary>
    public static int[] Shuffle(IReadOnlyList<int> values, uint seed = 1)
    {
        var array = values.ToArray();
        var random = new Mulberry32(seed);
        for (var i = array.Length - 1; i > 0; i -= 1)
        {
            var j = random.NextBelow(i + 1);
            (array[i], array[j]) = (array[j], array[i]);
        }
        return array;
    }

    /// <summary>
    /// The same loop choosing from the whole array instead of the prefix. Not a uniform shuffle.
    /// </summary>
    /// <remarks>
    /// The single most common shuffling bug there is. It looks identical to the correct version,
    /// and no test of the form "is it a permutation" can detect it. The only way to see it is to
    /// run it many times and count how often each item lands in each position.
    /// </remarks>
    public static int[] ShuffleBiased(IReadOnlyList<int> values, uint seed = 1)
    {
        var array = values.ToArray();
        var random = new Mulberry32(seed);
        for (var i = array.Length - 1; i > 0; i -= 1)
        {
            var j = random.NextBelow(array.Length);
            (array[i], array[j]) = (array[j], array[i]);
        }
        return array;
    }

    /// <summary>How often each value lands in each position, over many seeds.</summary>
    public static int[][] PositionCounts(Func<IReadOnlyList<int>, uint, int[]> shuffleWith, int n, int trials)
    {
        var values = Enumerable.Range(0, n).ToArray();
        var counts = new int[n][];
        for (var i = 0; i < n; i += 1) counts[i] = new int[n];
        for (uint seed = 1; seed <= trials; seed += 1)
        {
            var result = shuffleWith(values, seed);
            for (var position = 0; position < n; position += 1) counts[result[position]][position] += 1;
        }
        return counts;
    }

    /// <summary>The chi-squared statistic of a position table against perfect uniformity.</summary>
    public static double ChiSquared(IReadOnlyList<int[]> counts, int trials)
    {
        var n = counts.Count;
        var expected = (double)trials / n;
        double total = 0;
        foreach (var row in counts)
        {
            foreach (var observed in row) total += (observed - expected) * (observed - expected) / expected;
        }
        return total;
    }
}

using System.Text;

namespace Algorithm.Core;

/// <summary>
/// The things no algorithm can do, and what can be measured about them anyway.
/// </summary>
/// <remarks>
/// <para>
/// An impossibility result sounds like the end of a conversation and is usually the start of one.
/// "No program can decide whether a program halts" does not mean nothing can be decided about
/// halting — it means no <em>single</em> program decides it for every input, and the interesting
/// work is in how far a particular program gets before it meets its limit.
/// </para>
/// <para>
/// That is measurable, and this file measures it. Every 2-state and 3-state Turing machine is
/// enumerated and run, which computes the first two values of a function known to be
/// uncomputable; a loop detector is pointed at the machines that do not halt, and the ones it
/// cannot settle are counted; and the counting argument that stops any compressor from shrinking
/// everything is run against an actual compressor on actual strings.
/// </para>
/// <para>
/// The port is almost free of hazards: the arithmetic is small integers and the tape is a byte
/// array in both languages. Two places needed care. The loop detector's configuration key is
/// built from a slice of the tape, which in TypeScript is <c>Array.join('')</c> and here is a
/// hand-rolled <see cref="StringBuilder"/>; and the census pads a binary number to a fixed width,
/// which is <c>toString(2).padStart(n, '0')</c> there and
/// <c>Convert.ToString(value, 2).PadLeft(n, '0')</c> here. Both produce the same strings, which
/// the probe checked rather than assumed.
/// </para>
/// </remarks>
public class LimitsException : Exception
{
    public LimitsException(string message) : base(message) { }
}

/// <summary>One transition: what to write, which way to move, and which state to enter (−1 halts).</summary>
public readonly record struct Transition(byte Write, int Move, int Next);

/// <summary>A machine is <c>table[state][symbol]</c>. States are 0…n−1; <c>Next == -1</c> halts.</summary>
public sealed class Machine
{
    private readonly Transition[][] table;

    public Machine(Transition[][] table) => this.table = table;

    public int States => table.Length;
    public Transition this[int state, int symbol] => table[state][symbol];

    /// <summary>A machine's own description, for comparing champions across languages.</summary>
    public override string ToString() => string.Join(" ", table.Select(row =>
        string.Join(",", row.Select(t => $"{t.Write}{(t.Move > 0 ? "R" : "L")}{t.Next}"))));
}

public readonly record struct RunResult(bool Halted, int Steps, int Ones, int Span, bool ProvedEndless);

public sealed record BeaverResult(
    int Steps, int Ones, int Machines, int Halted, int ProvedEndless, int Undecided, Machine? Champion);

public sealed record HaltingProfile(
    int Steps, int Ones, int Machines, int Halted, int ProvedEndless, int Undecided,
    Machine? Champion, int[] Histogram);

public readonly record struct CompressionCensus(
    int Total, int Shrunk, int Same, int Grew, double Best, double Worst, bool RoundTripped);

public static class Limits
{
    // -----------------------------------------------------------------------
    // A Turing machine, small enough to enumerate
    // -----------------------------------------------------------------------

    /// <summary>
    /// Run a machine on a blank tape until it halts, repeats itself, or runs out of patience.
    /// </summary>
    /// <remarks>
    /// Three outcomes, and the third is the one the whole subject is about: halted, proved
    /// endless, or <em>still going</em> — where "still going" is not an answer and no amount of
    /// further running turns it into one. The tape is a fixed array rather than a dictionary:
    /// the head moves at most one cell per step, so <paramref name="limit"/> steps cannot reach
    /// further than <paramref name="limit"/> cells either way.
    /// </remarks>
    public static RunResult Run(Machine machine, int limit = 1000, bool detectLoops = false)
    {
        if (machine.States == 0) throw new LimitsException("a machine needs at least one state");

        var width = 2 * limit + 3;
        var tape = new byte[width];
        var origin = limit + 1;
        var head = origin;
        var state = 0;
        var steps = 0;
        var low = origin;
        var high = origin;
        var ones = 0;
        var seen = detectLoops ? new HashSet<string>(StringComparer.Ordinal) : null;

        while (steps < limit)
        {
            if (state == -1) break;
            if (state < 0 || state >= machine.States)
                throw new LimitsException("a machine left its own states");

            if (seen is not null)
            {
                // A configuration is the state, the head's offset inside the written region, and
                // the region itself. Repeating one proves the machine never halts, because a
                // Turing machine is deterministic and nothing outside the region has been
                // touched. This decides *some* machines and not all of them, which is exactly as
                // good as such a procedure can be — and it costs a string per step, so it is off
                // unless asked for.
                var key = new StringBuilder();
                key.Append(state).Append('|').Append(head - low).Append('|');
                for (var cell = low; cell <= high; cell += 1) key.Append((char)('0' + tape[cell]));
                if (!seen.Add(key.ToString()))
                    return new RunResult(false, steps, ones, high - low + 1, true);
            }

            var symbol = tape[head];
            var transition = machine[state, symbol];
            if (transition.Write != symbol) ones += transition.Write == 1 ? 1 : -1;
            tape[head] = transition.Write;
            head += transition.Move;
            if (head < low) low = head;
            if (head > high) high = head;
            state = transition.Next;
            steps += 1;
        }

        return new RunResult(state == -1, steps, ones, high - low + 1, false);
    }

    /// <summary>
    /// Every n-state machine, in the normal form busy beaver searches use.
    /// </summary>
    /// <remarks>
    /// Two reductions, both standard and both worth stating because they are the only reason this
    /// terminates. The first transition is fixed to "write 1, move right, enter state 1": a
    /// machine whose first move writes 0 or goes left is equivalent to one of these under
    /// relabelling and mirroring, and one that halts immediately is not a contender. That leaves
    /// (4(n+1))^(2n−1) machines — 12³ = 1,728 at n = 2 and 16⁵ = 1,048,576 at n = 3.
    /// </remarks>
    public static IEnumerable<Machine> Machines(int states)
    {
        if (states < 1 || states > 3)
            throw new LimitsException("enumeration is only affordable up to 3 states");

        var options = new List<Transition>();
        foreach (byte write in (byte[])[0, 1])
            foreach (var move in (int[])[-1, 1])
            {
                options.Add(new Transition(write, move, -1));
                for (var next = 0; next < states; next += 1)
                    options.Add(new Transition(write, move, next));
            }

        var slots = 2 * states - 1;
        var total = (long)Math.Pow(options.Count, slots);
        for (long index = 0; index < total; index += 1)
        {
            var remaining = index;
            var chosen = new Transition[slots];
            for (var slot = 0; slot < slots; slot += 1)
            {
                chosen[slot] = options[(int)(remaining % options.Count)];
                remaining /= options.Count;
            }
            // A collection initializer cannot hold a collection expression — `{ [a, b] }` is
            // parsed as an indexer assignment — so the first row is added rather than listed.
            var table = new List<Transition[]>();
            table.Add([new Transition(1, 1, states > 1 ? 1 : -1), chosen[0]]);
            for (var state = 1; state < states; state += 1)
                table.Add([chosen[2 * state - 1], chosen[2 * state]]);
            yield return new Machine([.. table]);
        }
    }

    /// <summary>
    /// Search every n-state machine for the one that runs longest before halting.
    /// </summary>
    /// <remarks>
    /// This computes BB(n) for n = 2 and 3 — a function that is not merely hard to compute but
    /// provably uncomputable, because a program that computed it would decide halting. There is
    /// no contradiction: BB is uncomputable as a function of n, and any *particular* value of it
    /// is just a number, which can sometimes be found. What cannot exist is the method that keeps
    /// working.
    /// </remarks>
    public static BeaverResult BusyBeaver(int states, int limit = 200)
    {
        var steps = 0;
        var ones = 0;
        var count = 0;
        var halted = 0;
        var provedEndless = 0;
        var undecided = 0;
        Machine? champion = null;

        foreach (var machine in Machines(states))
        {
            count += 1;
            var result = Run(machine, limit);
            if (result.Halted)
            {
                halted += 1;
                if (result.Steps > steps)
                {
                    steps = result.Steps;
                    champion = machine;
                }
                ones = Math.Max(ones, result.Ones);
            }
            else if (result.ProvedEndless) provedEndless += 1;
            else undecided += 1;
        }

        return new BeaverResult(steps, ones, count, halted, provedEndless, undecided, champion);
    }

    /// <summary>The known values, for comparison with what the search above can reach.</summary>
    /// <remarks>
    /// BB(5) was settled in July 2024 by the Busy Beaver Challenge collaboration, in a proof
    /// formalised in Coq that decides all 181,385,789 five-state machines. It is the first new
    /// value in over forty years and the first to be formally verified. BB(6) is known to exceed
    /// 10↑↑15, which is not a number so much as a notation.
    /// </remarks>
    public static readonly IReadOnlyDictionary<int, (int Steps, int Ones)> KnownBeavers =
        new Dictionary<int, (int, int)>
        {
            [1] = (1, 1),
            [2] = (6, 4),
            [3] = (21, 6),
            [4] = (107, 13),
            [5] = (47_176_870, 4098),
        };

    // -----------------------------------------------------------------------
    // The diagonal argument, as a program that cannot exist
    // -----------------------------------------------------------------------

    /// <summary>
    /// Build the program that refutes any proposed halting decider.
    /// </summary>
    /// <remarks>
    /// Given an oracle claiming to decide halting, this asks the oracle about itself and then
    /// does the opposite. The oracle is wrong either way: if it says the contrarian halts, the
    /// contrarian loops, and if it says it loops, it returns. The argument is usually drawn as a
    /// table; here it is a function you can call, and the call returns the oracle's own answer
    /// paired with what actually happened.
    /// </remarks>
    public static (bool Claimed, bool Actual) Refute(Func<string, string, bool> oracle)
    {
        const string self = "contrarian";
        var claimed = oracle(self, self);
        // Written as a bounded loop rather than a true infinite one, because an unbounded loop in
        // a test suite is a worse demonstration of non-termination than anyone needs.
        bool actual;
        if (claimed)
        {
            var spins = 0;
            while (spins < long.MaxValue)
            {
                spins += 1;
                if (spins > 1_000_000) break; // stands in for "never returns"
            }
            actual = false;
        }
        else actual = true;
        return (claimed, actual);
    }

    // -----------------------------------------------------------------------
    // Compression: the counting argument, run against a real coder
    // -----------------------------------------------------------------------

    /// <summary>
    /// A run-length coder over bits, as a concrete thing to point the counting argument at.
    /// </summary>
    /// <remarks>
    /// Deliberately simple and deliberately lossless: each run is emitted as a length in 4 bits,
    /// so long runs shrink and alternating bits grow. Whether it is a <em>good</em> compressor is
    /// beside the point. Runs are emitted strictly alternating, with a zero-length run inserted
    /// wherever the next run is of the symbol just emitted — that is what makes a run longer than
    /// the 15 a 4-bit length can hold work. The first version capped the run and carried on with
    /// the same symbol, which desynchronised the decoder; it was caught by the round-trip check
    /// in the census, not by reading the code.
    /// </remarks>
    public static string Compress(string bits)
    {
        if (bits.Any(bit => bit != '0' && bit != '1'))
            throw new LimitsException("that is not a bit string");
        if (bits.Length == 0) return "";

        var output = new StringBuilder();
        output.Append(bits[0]);
        var expected = bits[0];
        var i = 0;
        while (i < bits.Length)
        {
            var runLength = 0;
            while (i < bits.Length && bits[i] == expected && runLength < 15)
            {
                runLength += 1;
                i += 1;
            }
            output.Append(Convert.ToString(runLength, 2).PadLeft(4, '0'));
            expected = expected == '0' ? '1' : '0';
        }
        return output.ToString();
    }

    public static string Decompress(string code)
    {
        if (code.Length == 0) return "";
        var symbol = code[0];
        var output = new StringBuilder();
        for (var i = 1; i + 4 <= code.Length; i += 4)
        {
            var length = Convert.ToInt32(code.Substring(i, 4), 2);
            output.Append(symbol, length);
            symbol = symbol == '0' ? '1' : '0';
        }
        return output.ToString();
    }

    /// <summary>
    /// Compress every bit string of a given length and count what happened to each.
    /// </summary>
    /// <remarks>
    /// The pigeonhole argument says at most 2^n − 1 of the 2^n strings can map to fewer than n
    /// bits, because there are only 2^n − 1 shorter strings to map them to. So a compressor that
    /// shrinks anything must grow something, and no amount of cleverness changes that — it is a
    /// statement about counting, not about compression. The census below is that argument,
    /// performed.
    /// </remarks>
    public static CompressionCensus CensusOf(int length)
    {
        if (length < 1 || length > 18)
            throw new LimitsException("a census of that size is not affordable");
        var shrunk = 0;
        var same = 0;
        var grew = 0;
        var best = double.PositiveInfinity;
        var worst = 0.0;
        var roundTripped = true;

        var total = 1 << length;
        for (var value = 0; value < total; value += 1)
        {
            var bits = Convert.ToString(value, 2).PadLeft(length, '0');
            var code = Compress(bits);
            if (Decompress(code) != bits) roundTripped = false;
            if (code.Length < bits.Length) shrunk += 1;
            else if (code.Length == bits.Length) same += 1;
            else grew += 1;
            best = Math.Min(best, code.Length / (double)bits.Length);
            worst = Math.Max(worst, code.Length / (double)bits.Length);
        }

        return new CompressionCensus(total, shrunk, same, grew, best, worst, roundTripped);
    }

    // -----------------------------------------------------------------------
    // One pass, every answer
    // -----------------------------------------------------------------------

    /// <summary>
    /// Everything the search can say, from one pass over the machines.
    /// </summary>
    /// <remarks>
    /// <see cref="BusyBeaver"/> answers one question at one step limit, and a page that wants the
    /// answer at seven limits would enumerate a million machines seven times. The histogram of
    /// halting steps answers all of them at once: the reported value at limit L is the largest
    /// halting step not above L, and the count halted by L is the running total. Same
    /// measurement, one seventh of the work — and the derived answers are checked against
    /// <see cref="BusyBeaver"/> in the tests rather than assumed equal.
    /// </remarks>
    public static HaltingProfile Profile(int states, int limit = 200)
    {
        var histogram = new int[limit + 1];
        var ones = 0;
        var count = 0;
        var halted = 0;
        var provedEndless = 0;
        var undecided = 0;
        var steps = 0;
        Machine? champion = null;

        foreach (var machine in Machines(states))
        {
            count += 1;
            var result = Run(machine, limit);
            if (result.Halted)
            {
                halted += 1;
                histogram[result.Steps] += 1;
                if (result.Steps > steps)
                {
                    steps = result.Steps;
                    champion = machine;
                }
                ones = Math.Max(ones, result.Ones);
            }
            else if (result.ProvedEndless) provedEndless += 1;
            else undecided += 1;
        }

        return new HaltingProfile(
            steps, ones, count, halted, provedEndless, undecided, champion, histogram);
    }

    /// <summary>
    /// What the search would report at a smaller step limit, read off the histogram.
    /// </summary>
    /// <remarks>
    /// The trap the lesson is about shows up in the histogram directly: for a three-state search,
    /// *every* step from 1 to 21 is the exact halting step of at least one machine, so the answer
    /// below the true value is always the limit itself.
    /// </remarks>
    public static (int Steps, int Halted) AnswerAtLimit(HaltingProfile profile, int limit)
    {
        var halted = 0;
        var steps = 0;
        for (var s = 0; s <= limit && s < profile.Histogram.Length; s += 1)
        {
            halted += profile.Histogram[s];
            if (profile.Histogram[s] > 0) steps = s;
        }
        return (steps, halted);
    }
}

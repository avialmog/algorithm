using System.Globalization;
using Algorithm.Core;
using Xunit;

namespace Algorithm.Core.Tests;

/// <summary>
/// The C# half of the limits module. Forty-seven probe lines were measured in both languages and
/// forty-five are identical, down to the champion machine's own transition table.
/// </summary>
/// <remarks>
/// The two that differ are not about Turing machines. They are the midpoint-rounding divergence
/// again — the fourth time in this port — and this time it is at its purest: the best compression
/// ratio at sixteen bits is 9/16 and the worst is 65/16, both exact in binary and both exactly
/// halfway at three decimal places. JavaScript's <c>toFixed(3)</c> rounds half away from zero and
/// prints 0.563 and 4.063; .NET's <c>F3</c> rounds half to even and prints 0.562 and 4.062. The
/// ratios are the same number. Only the printing differs, and the test below asserts the ratios
/// rather than their rendering.
/// </remarks>
public class LimitsTests
{
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;

    // ---------------------------------------------------------------------
    // The busy beaver, computed where it can be
    // ---------------------------------------------------------------------

    [Theory]
    [InlineData(1, 1, 1, 8, 8, 0)]
    [InlineData(2, 6, 4, 1728, 808, 920)]
    [InlineData(3, 21, 6, 1_048_576, 471_236, 577_340)]
    public void ItFindsBB1AndBB2AndBB3ByRunningEveryMachineThereIs(
        int states, int steps, int ones, int machines, int halted, int undecided)
    {
        // A function that is not merely hard to compute but provably uncomputable — and here are
        // its first three values, found by brute force. There is no contradiction: BB is
        // uncomputable as a function of n, while any particular value of it is just a number.
        // What cannot exist is the method that keeps working.
        var result = Limits.BusyBeaver(states, 200);
        Assert.Equal(steps, result.Steps);
        Assert.Equal(ones, result.Ones);
        Assert.Equal((steps, ones), Limits.KnownBeavers[states]);
        Assert.Equal(machines, result.Machines);
        Assert.Equal(halted, result.Halted);
        Assert.Equal(undecided, result.Undecided);
        // Without the loop detector asked for, nothing is ever *proved* endless — the search only
        // knows that a machine was still running when the patience ran out.
        Assert.Equal(0, result.ProvedEndless);
    }

    [Fact]
    public void AndTheLongestRunnerIsNotTheMachineThatLeavesTheMostOnes()
    {
        // The champion for steps halts with four ones on the tape, not six — and it is the same
        // champion in both languages, transition for transition, because the enumeration visits
        // the machines in the same order.
        var three = Limits.BusyBeaver(3, 200);
        Assert.Equal("1R1,0L-1 1L1,0R2 1L2,1L0", three.Champion!.ToString());
        var run = Limits.Run(three.Champion!, 200);
        Assert.True(run.Halted);
        Assert.Equal(21, run.Steps);
        Assert.Equal(4, run.Ones);
        Assert.Equal(5, run.Span);
    }

    [Theory]
    [InlineData(5, 5, 453_120)]
    [InlineData(10, 10, 470_708)]
    [InlineData(21, 21, 471_236)]
    [InlineData(50, 21, 471_236)]
    public void AndItCannotTellThatItHasTheRightAnswer(int limit, int steps, int halted)
    {
        // This is the whole lesson, in one table. With a step limit of 5 the search reports that
        // BB(3) is 5. With 10 it reports 10. With 21 it reports 21, and from there it never
        // changes again — but nothing in the search says which of those happened. At every limit
        // below the true value the answer *is* the limit, and the search is as confident at 5 as
        // at 21. The halt counts settle too, and settle early: 471,236 machines have halted by
        // step 21 and not one more halts in the next 479 steps. Which is strong evidence and not
        // a proof, and the difference between those two is the only reason BB(5) took until 2024.
        var result = Limits.BusyBeaver(3, limit);
        Assert.Equal(steps, result.Steps);
        Assert.Equal(halted, result.Halted);
    }

    [Fact]
    public void AndTheKnownValuesRunOutAlmostImmediately()
    {
        // 1, 6, 21, 107 — and then 47,176,870, which took the Busy Beaver Challenge until July
        // 2024 to settle, in a proof formalised in Coq that decides all 181,385,789 five-state
        // machines. It is the first new value in over forty years and the first ever formally
        // verified. BB(6) is known only to exceed 10↑↑15, which is a notation rather than a number.
        Assert.Equal([1, 2, 3, 4, 5], Limits.KnownBeavers.Keys.Order().ToArray());
        Assert.Equal(107, Limits.KnownBeavers[4].Steps);
        Assert.Equal(47_176_870, Limits.KnownBeavers[5].Steps);
        Assert.Equal(440_905, Limits.KnownBeavers[5].Steps / (double)Limits.KnownBeavers[4].Steps, 0.5);

        // The enumeration itself is why the search stops at three states: the machine count is
        // (4(n+1))^(2n−1), so each extra state multiplies the work by hundreds of thousands.
        Assert.Equal(8, Limits.Machines(1).Count());
        Assert.Equal(1728, Limits.Machines(2).Count());
        Assert.Equal(1728, (int)Math.Pow(12, 3));
        Assert.Equal(1_048_576, (int)Math.Pow(16, 5));
        Assert.Throws<LimitsException>(() => Limits.Machines(4).Count());
        Assert.Throws<LimitsException>(() => Limits.Machines(0).Count());
    }

    // ---------------------------------------------------------------------
    // The loop detector, which settles some of the open cases and not most
    // ---------------------------------------------------------------------

    [Theory]
    [InlineData(2, 808, 47, 873, 0.051)]
    [InlineData(3, 471_236, 40_998, 536_342, 0.071)]
    public void ItProves47OfThe920TwoStateMachinesEndlessAndGivesUpOn873(
        int states, int expectedHalted, int expectedEndless, int expectedUndecided, double share)
    {
        // A configuration repeat is a proof of non-termination, and it is the cheapest such proof
        // there is. Over every two-state machine it settles 47 of the 920 that do not halt: 5%.
        // The other 873 are not "probably endless" — they are undecided by this method, which is
        // a different thing, and for some of them no method will do. Note which way that number
        // moves with more states: three states gives 7.1%, so the fraction a cheap method can
        // settle does not grow.
        var halted = 0;
        var endless = 0;
        var undecided = 0;
        foreach (var machine in Limits.Machines(states))
        {
            var result = Limits.Run(machine, 50, true);
            if (result.Halted) halted += 1;
            else if (result.ProvedEndless) endless += 1;
            else undecided += 1;
        }
        Assert.Equal(expectedHalted, halted);
        Assert.Equal(expectedEndless, endless);
        Assert.Equal(expectedUndecided, undecided);
        Assert.Equal(share, endless / (double)(endless + undecided), 3);
    }

    [Fact]
    public void AndItKnowsTheDifferenceBetweenLoopingAndMerelyStillRunning()
    {
        // A machine that walks right forever never repeats a configuration — the tape behind it
        // keeps changing — so the detector cannot settle it even though a human sees it at once.
        // That is the gap between "proved endless" and "obviously endless", and it is where every
        // halting heuristic lives.
        var walker = new Machine([[new Transition(1, 1, 0), new Transition(1, 1, 0)]]);
        var walked = Limits.Run(walker, 500, true);
        Assert.False(walked.Halted);
        Assert.False(walked.ProvedEndless);
        Assert.Equal(500, walked.Steps);
        Assert.Equal(500, walked.Ones);

        // A machine that sits still and flips nothing does repeat, and is settled on the third
        // step.
        var stuck = new Machine([
            [new Transition(0, 1, 1), new Transition(0, 1, 1)],
            [new Transition(0, -1, 0), new Transition(0, -1, 0)]]);
        var settled = Limits.Run(stuck, 500, true);
        Assert.True(settled.ProvedEndless);
        Assert.Equal(3, settled.Steps);

        Assert.Throws<LimitsException>(() => Limits.Run(new Machine([]), 10));
        Assert.Throws<LimitsException>(() => Limits.Run(
            new Machine([[new Transition(1, 1, 5), new Transition(1, 1, 5)]]), 10));
    }

    // ---------------------------------------------------------------------
    // The diagonal argument, as a function you can call
    // ---------------------------------------------------------------------

    [Fact]
    public void ItBreaksEveryOracleOfferedToIt()
    {
        // Not a proof — the proof needs a real encoding of programs, which this is not. It is the
        // shape of the proof made executable: whatever the oracle claims, the contrarian does the
        // other thing, and the claim and the outcome are returned side by side so they can be
        // compared rather than described.
        Func<string, string, bool>[] oracles = [
            (_, _) => true,
            (_, _) => false,
            (program, _) => program.Length < 5,
            (program, _) => program.StartsWith('c'),
        ];
        Assert.All(oracles, oracle =>
        {
            var (claimed, actual) = Limits.Refute(oracle);
            Assert.NotEqual(claimed, actual);
        });
    }

    // ---------------------------------------------------------------------
    // Compression, where the counting argument is run rather than quoted
    // ---------------------------------------------------------------------

    [Theory]
    [InlineData(4, 16, 0, 16)]
    [InlineData(8, 256, 2, 254)]
    [InlineData(12, 4096, 24, 4072)]
    [InlineData(16, 65_536, 242, 65_294)]
    [InlineData(18, 262_144, 1662, 260_482)]
    public void ItShrinksAlmostNothingAndGrowsAlmostEverything(int n, int total, int shrunk, int grew)
    {
        // The pigeonhole bound says at most 2^n − 1 of the 2^n strings can map to something
        // shorter, because there are only that many shorter strings to map them to. The bound
        // therefore permits nearly everything to shrink. What actually happens to a fixed coder
        // is the opposite: of 65,536 sixteen-bit strings, 242 shrink and 65,294 grow. Not one
        // stays the same length, at any of the five sizes. The bound is the limit of what is
        // possible and nowhere near what occurs.
        var census = Limits.CensusOf(n);
        Assert.Equal(total, census.Total);
        Assert.Equal(shrunk, census.Shrunk);
        Assert.Equal(0, census.Same);
        Assert.Equal(grew, census.Grew);
        Assert.Equal(total, census.Shrunk + census.Same + census.Grew);
        Assert.True(census.Shrunk < Math.Pow(2, n) - 1);
        Assert.True(census.RoundTripped);
    }

    [Fact]
    public void AndTheWorstCaseIsFourTimesLongerWhichIsThePriceOfTheBestBeingHalf()
    {
        // Both ratios are exact in binary — 9/16 and 65/16 — which is why the two languages print
        // them differently and agree about them completely. Asserted as the fractions they are.
        var census = Limits.CensusOf(16);
        Assert.Equal(9 / 16.0, census.Best);
        Assert.Equal(65 / 16.0, census.Worst);
        Assert.Equal(0.0037, census.Shrunk / (double)census.Total, 4);
        // Printed with .NET's banker's rounding these read 0.562 and 4.062; JavaScript's
        // toFixed(3) rounds half away from zero and reads 0.563 and 4.063.
        Assert.Equal("0.562", census.Best.ToString("F3", Invariant));
        Assert.Equal("4.062", census.Worst.ToString("F3", Invariant));
        Assert.Equal("0.563", Math.Round(census.Best, 3, MidpointRounding.AwayFromZero)
            .ToString("F3", Invariant));
    }

    [Theory]
    [InlineData(16, '0', 13)]
    [InlineData(32, '0', 21)]
    [InlineData(45, '1', 21)]
    public void AndItRoundTripsTheRunThatFirstBrokeIt(int length, char bit, int coded)
    {
        // A run of sixteen is the case the first version of the coder got wrong: it capped the
        // run at fifteen and carried on with the same symbol, which left the decoder expecting
        // the other one. The census's round-trip check found it; reading the code had not.
        var bits = new string(bit, length);
        Assert.Equal(bits, Limits.Decompress(Limits.Compress(bits)));
        Assert.Equal(coded, Limits.Compress(bits).Length);
    }

    [Fact]
    public void AndItRoundTripsTheAwkwardShortOnesToo()
    {
        foreach (var bits in new[] { "0101010101010101", "0000111100001111", "1", "0", "" })
            Assert.Equal(bits, Limits.Decompress(Limits.Compress(bits)));
        Assert.Equal(65, Limits.Compress("0101010101010101").Length);
        Assert.Equal(17, Limits.Compress("0000111100001111").Length);
        Assert.Equal(5, Limits.Compress("1").Length);
        Assert.Equal(65 / 16.0, Limits.Compress("0101010101010101").Length / 16.0);

        Assert.Throws<LimitsException>(() => Limits.Compress("012"));
        Assert.Throws<LimitsException>(() => Limits.CensusOf(0));
        Assert.Throws<LimitsException>(() => Limits.CensusOf(25));
    }

    // ---------------------------------------------------------------------
    // The profile, which answers every step limit in one pass
    // ---------------------------------------------------------------------

    [Fact]
    public void ItAgreesWithRunningTheWholeSearchAgainAtEachLimit()
    {
        // The optimisation is only worth having if it is the same measurement, so it is checked
        // against the slow version rather than assumed equal to it.
        var profile = Limits.Profile(3, 200);
        Assert.Equal(21, profile.Steps);
        Assert.Equal(471_236, profile.Halted);
        Assert.Equal(1_048_576, profile.Machines);
        Assert.Equal(profile.Halted, profile.Histogram.Sum());

        foreach (var limit in (int[])[5, 10, 21, 50])
        {
            var derived = Limits.AnswerAtLimit(profile, limit);
            var direct = Limits.BusyBeaver(3, limit);
            Assert.Equal(direct.Steps, derived.Steps);
            Assert.Equal(direct.Halted, derived.Halted);
        }
    }

    [Fact]
    public void AndItShowsWhyTheAnswerBelowTheTrueValueIsAlwaysTheLimit()
    {
        // Every step from 2 to 21 is the exact halting step of at least one machine, so for every
        // limit in that range the search reports the limit back. That is what makes the trap
        // total rather than occasional: "the answer stopped moving" is the only signal available,
        // and it is not a proof of anything.
        var profile = Limits.Profile(3, 200);
        for (var step = 2; step <= 21; step += 1) Assert.True(profile.Histogram[step] > 0);
        for (var limit = 2; limit <= 21; limit += 1)
            Assert.Equal(limit, Limits.AnswerAtLimit(profile, limit).Steps);

        // Step 1 is the one exception, and it is an artefact of the normal form rather than a
        // fact about Turing machines: the enumeration fixes the first transition to write 1, move
        // right and enter state 1, so no machine it produces can halt on its first step.
        Assert.Equal(0, profile.Histogram[1]);
        Assert.Equal(0, Limits.AnswerAtLimit(profile, 1).Steps);
        for (var step = 22; step < profile.Histogram.Length; step += 1)
            Assert.Equal(0, profile.Histogram[step]);

        // Most machines that halt do so almost at once: 393,216 of 471,236 — 83% — within three
        // steps, and the tail is not monotone. More machines halt at step 17 (68) than at step 14
        // (32), which is a reminder that "the counts are settling" is a shape, not a trend.
        Assert.Equal(262_144, profile.Histogram[2]);
        Assert.Equal(393_216, profile.Histogram.Take(4).Sum());
        Assert.Equal(0.834, 393_216 / (double)profile.Halted, 3);
        Assert.Equal(68, profile.Histogram[17]);
        Assert.Equal(32, profile.Histogram[14]);
        Assert.True(profile.Histogram[17] > profile.Histogram[14]);
    }
}

using System.Globalization;
using System.Numerics;
using Algorithm.Core;
using Xunit;

namespace Algorithm.Core.Tests;

/// <summary>
/// The port reporting on itself, from the side that can show more of it.
/// </summary>
/// <remarks>
/// <para>
/// Three things in this file were written before they were measured and had to be rewritten after.
/// The first is the one worth the lesson: on the eight-item input the TypeScript side uses, all
/// three C# sorts keep the order of equal keys — including the two the sorting module reports as
/// unstable. Both results are right. Introsort insertion-sorts a span of sixteen or fewer, and
/// insertion sort is stable, so the first length at which <c>Array.Sort</c> is caught reordering
/// anything is seventeen. Had this file kept the eight-item input it would have published the
/// claim that C# ships three stable sorts, with a passing test under it.
/// </para>
/// <para>
/// The second: the checked <c>long</c> loop transcribed from TypeScript throws at n = 92, not 93,
/// because it keeps <c>current</c> one term ahead of what it returns and so computes F(93) while
/// being asked for F(92). The lookahead is free in a double and costs one term in a checked
/// integer. The third: the guarded recursion depth is stable within a run and moves between runs —
/// 22,176 and 22,188 on two consecutive runs of the same binary — so it is asserted as a range.
/// </para>
/// </remarks>
public class PortsTests
{
    private static readonly CultureInfo Invariant = CultureInfo.InvariantCulture;

    // ---------------------------------------------------------------------
    // The library sort, where this language has three answers
    // ---------------------------------------------------------------------

    [Fact]
    public void TheThreeLibrarySortsAgreeOnEightItemsAndDisagreeOnSeventeen()
    {
        // All three keep the order of equals on the eight-item input, which is the input the
        // TypeScript module uses and the reason this test exists. Nothing here contradicts
        // SortingTests: that file asks the question at forty items.
        foreach (var (_, sort) in Ports.Sorts) Assert.True(Ports.KeepsOrderOfEquals(sort));

        // Seventeen is where two of the three start reordering, and it is not a coincidence:
        // introsort insertion-sorts a span of sixteen or fewer, and insertion sort is stable. So
        // the threshold measured from the outside is the implementation's threshold seen through
        // its only observable consequence.
        Assert.Equal(17, Ports.FirstUnstableLength(Ports.ArraySort));
        Assert.Equal(17, Ports.FirstUnstableLength(Ports.ListSort));

        // OrderBy is never caught, at any length up to the limit, because it is documented stable
        // and is. Zero is this helper's way of saying "no such length".
        Assert.Equal(0, Ports.FirstUnstableLength(Ports.OrderBySort));

        // Which makes the honest summary of C#'s library sorts not "two are unstable" but
        // something worse: two of them are stable on every input small enough to put in a test and
        // unstable above it.
        Assert.False(Ports.KeepsOrderOfEquals(Ports.ArraySort, Ports.TaggedRun(40)));
        Assert.False(Ports.KeepsOrderOfEquals(Ports.ListSort, Ports.TaggedRun(40)));
        Assert.True(Ports.KeepsOrderOfEquals(Ports.OrderBySort, Ports.TaggedRun(40)));
    }

    [Fact]
    public void AndTheSortedKeysSayNothingAboutWhetherTheSortWasStable()
    {
        // 1,1,1,2,2,2,3,3 comes back from all three, and the tags come back 1,4,7,0,2,5,3,6 from
        // all three at this length. The whole difference, when there is one, lives in a field the
        // comparator never saw — which is what makes this the easiest property in the subject to
        // assert by accident and never test.
        foreach (var (_, sort) in Ports.Sorts)
        {
            var sorted = sort(Ports.TaggedInput());
            Assert.Equal("11122233", string.Concat(sorted.Select(item => item.Key)));
            Assert.Equal([1, 4, 7, 0, 2, 5, 3, 6], sorted.Select(item => item.Tag));
        }

        // A sort that does not sort is a different fault and is reported as one, so a stability
        // result can never be read off a wrong answer.
        Assert.Throws<PortsException>(() => Ports.KeepsOrderOfEquals(values => values));
    }

    // ---------------------------------------------------------------------
    // Rounding, which appeared four times in one port
    // ---------------------------------------------------------------------

    [Fact]
    public void RoundingDiffersOnExactlyHalfOfTheHalvesAndOnNothingElse()
    {
        // Away-from-zero and to-even disagree only at an exact midpoint, and there only half the
        // time: of the 1,001 halves from 0.5 to 1000.5 they differ on 501 and agree on 500. The
        // same two counts the TypeScript test measures, from the same loop — which is the point of
        // writing it twice.
        var differ = 0;
        var agree = 0;
        for (var i = 1; i <= 2001; i += 2)
        {
            if (Ports.RoundHalfUp(i / 2.0) == Ports.RoundHalfEven(i / 2.0)) agree++;
            else differ++;
        }
        Assert.Equal(501, differ);
        Assert.Equal(500, agree);
        Assert.Equal(1001, differ + agree);

        // Away from a midpoint they are the same function.
        foreach (var value in new[] { 2.4, 2.6, -2.4, 0.1, 99.99 })
            Assert.Equal(Ports.RoundHalfUp(value), Ports.RoundHalfEven(value));

        // And this is the language's own default, which is the half the TypeScript side has to
        // write out by hand: 2.5 rounds down, 3.5 rounds up, -2.5 rounds towards zero.
        Assert.Equal(2, Math.Round(2.5));
        Assert.Equal(4, Math.Round(3.5));
        Assert.Equal(4, Math.Round(4.5));
        Assert.Equal(-2, Math.Round(-2.5));
        Assert.Equal(3, Math.Round(2.5, MidpointRounding.AwayFromZero));
    }

    [Fact]
    public void AndEveryValueThePortMetIsAnExactMidpointThatPrintsTwoWays()
    {
        // 5/2, 17/8, 9/16 and 65/16: all exactly representable in binary, all exactly halfway at
        // the number of digits asked for. That condition is why the difference survives a test
        // suite — the inputs that expose it are a measure-zero set, and three of these four were
        // found by diffing printed output rather than by a failing assertion.
        Assert.Equal(4, Ports.RoundingCases.Count);
        foreach (var subject in Ports.RoundingCases)
        {
            var scaled = subject.Value * Math.Pow(10, subject.Digits);
            Assert.Equal(0.5, scaled - Math.Floor(scaled));
            Assert.NotEqual(
                Ports.RoundHalfUp(subject.Value, subject.Digits),
                Ports.RoundHalfEven(subject.Value, subject.Digits));
        }

        // The printed column, which is where the two probes actually diverged. "F2" and "F3" round
        // the way Math.Round does and not the way toFixed does, so these four strings are the two
        // printed digits that separated 45 identical lines from 47 in the limits module.
        Assert.Equal(["2", "2.12", "0.562", "4.062"], Ports.RoundingCases
            .Select(subject => subject.Value.ToString("F" + subject.Digits, Invariant)));

        // And what TypeScript prints for the same four, reproduced here through the rule written
        // out — so the comparison is computed on both sides rather than quoted on one.
        Assert.Equal(["3", "2.13", "0.563", "4.063"], Ports.RoundingCases
            .Select(subject => Ports.RoundHalfUp(subject.Value, subject.Digits)
                .ToString("F" + subject.Digits, Invariant)));
    }

    [Fact]
    public void AndFloorOfXPlusHalfIsWhatThePortWritesInsteadOfEitherDefault()
    {
        // The repair. Where a count has to match across the two languages, neither Math.round nor
        // Math.Round is used and the arithmetic is spelt out. It agrees with away-from-zero on all
        // four by construction, which is the point: the TypeScript side was there first, so the
        // port moves to meet it rather than the other way round.
        foreach (var subject in Ports.RoundingCases)
        {
            var scale = Math.Pow(10, subject.Digits);
            Assert.Equal(
                Math.Floor(subject.Value * scale + 0.5) / scale,
                Ports.RoundHalfUp(subject.Value, subject.Digits));
        }
    }

    // ---------------------------------------------------------------------
    // The integer ceiling, which this side has two of
    // ---------------------------------------------------------------------

    [Fact]
    public void TheDoubleStopsBeingExactAtF79OneShortAndSaysNothingAboutIt()
    {
        // The same ceiling as in TypeScript, because it is the same IEEE-754 double:
        // 8,944,394,323,791,464 is the last Fibonacci number held exactly, the next is
        // 14,472,334,024,676,221, and the double says ...220. Short by one, silently.
        var ceiling = Ports.DoubleCeiling();
        Assert.Equal(78, ceiling.LastExact);
        Assert.Equal(8_944_394_323_791_464d, ceiling.LastExactValue);
        Assert.Equal(79, ceiling.FirstWrong);
        Assert.Equal(14_472_334_024_676_220d, ceiling.Said);
        Assert.Equal(BigInteger.Parse("14472334024676221"), ceiling.ShouldHaveSaid);
        Assert.Equal(BigInteger.One, ceiling.ShortBy);

        // It is the 2^53 boundary and nothing about Fibonacci: F(78) is under it, F(79) is over.
        Assert.True(ceiling.LastExactValue < Math.Pow(2, 53));
        Assert.True(ceiling.Said > Math.Pow(2, 53));
    }

    [Fact]
    public void ButTheCheckedLongGetsFourteenMoreTermsAndThenSaysSo()
    {
        // Fourteen terms further and then a loud failure instead of a quiet one. F(92) is the
        // largest Fibonacci number that fits in a signed 64-bit integer; F(93) is the first that
        // does not, and asking for it raises OverflowException rather than returning a wrong
        // number. This is the divergence with no JavaScript side at all: there is no type there
        // that reaches further than the double and none that complains.
        var tight = Ports.LongCeiling();
        Assert.Equal(92, tight.LastExact);
        Assert.Equal(7_540_113_804_746_346_429L, tight.LastExactValue);
        Assert.Equal(93, tight.FirstWrong);
        Assert.Equal(14, tight.LastExact - Ports.DoubleCeiling().LastExact);
        Assert.Throws<OverflowException>(() => Ports.FibonacciCheckedTight(93));

        // Without `checked` it would be worse than the double rather than better: the addition
        // wraps and the loop returns a negative Fibonacci number.
        Assert.True(Ports.FibonacciExact(93) > BigInteger.Pow(2, 63));
    }

    [Fact]
    public void AndTheTranscribedLoopStopsOneTermEarlyBecauseOfItsLookahead()
    {
        // Written before it was measured, and wrong. The TypeScript loop keeps `current` one term
        // ahead of what it returns, so asking it for F(n) computes F(n+1) on the way. Transcribing
        // that shape literally moves the ceiling from 92 to 91 — not because the type reaches less
        // far, but because the loop asks it for one term more than the caller wanted.
        var loose = Ports.LongCeiling(false);
        Assert.Equal(91, loose.LastExact);
        Assert.Equal(4_660_046_610_375_530_309L, loose.LastExactValue);
        Assert.Equal(92, loose.FirstWrong);
        Assert.Throws<OverflowException>(() => Ports.FibonacciChecked(92));

        // Both loops compute the same numbers where both succeed, which is what makes the
        // difference a ceiling and not a bug in the recurrence.
        for (var n = 0; n <= 91; n++)
            Assert.Equal(Ports.FibonacciCheckedTight(n), Ports.FibonacciChecked(n));

        // The general lesson, and the reason it is in this file rather than the definition module:
        // a loop shape that is free in one number type is not free in another. Overshoot costs
        // nothing in a double, which answers every question wrongly and quietly, and one whole
        // term in a checked integer, which answers them loudly or not at all.
        Assert.Equal(1, tightMinusLoose());
        static int tightMinusLoose() => Ports.LongCeiling().LastExact - Ports.LongCeiling(false).LastExact;
    }

    [Fact]
    public void AndTheGapsAreTakenAgainstWhatTheDoubleHoldsNotWhatItPrints()
    {
        // 0, 1, 67 and 254 at F(78), F(79), F(92) and F(93) — the four the lesson's table shows,
        // each measured against the stored value. The same four the TypeScript test measures, and
        // the agreement is the useful part: a double is a double in both languages, and the error
        // at F(93) is 254 in each.
        var gaps = new[] { 78, 79, 92, 93 }
            .Select(n => BigInteger.Abs(new BigInteger(Ports.FibonacciDouble(n)) - Ports.FibonacciExact(n)))
            .ToArray();
        Assert.Equal([BigInteger.Zero, 1, 67, 254], gaps);

        // What does differ is the printing, and only the printing: JavaScript writes the stored
        // double as 12200160415121877000, the shortest decimal that round-trips to it, and C#'s
        // round-trip format writes the same bits as 1.2200160415121877E+19. Neither is the stored
        // value, which is ...876992, and subtracting printed forms is how the gap above was first
        // computed wrongly on the TypeScript side.
        Assert.Equal("1.2200160415121877E+19", Ports.FibonacciDouble(93).ToString("R", Invariant));
        Assert.Equal(
            BigInteger.Parse("12200160415121876992"),
            new BigInteger(Ports.FibonacciDouble(93)));

        Assert.Throws<PortsException>(() => Ports.FibonacciDouble(-1));
        Assert.Throws<PortsException>(() => Ports.FibonacciExact(-1));
    }

    // ---------------------------------------------------------------------
    // The stack, which here is asked about rather than hit
    // ---------------------------------------------------------------------

    [Fact]
    public void TheStackLimitArrivesAsAQuestionHereAndAsAnExceptionThere()
    {
        // 22,176 on one run and 22,188 on the next, from the same binary — stable within a run and
        // not across runs, because what is already on the stack when the count starts is not the
        // same twice. So it is asserted as a range. Every other measurement in this repository is
        // asserted exactly; this one cannot be, and saying which is which is the whole point of
        // measuring rather than quoting.
        var depth = Ports.GuardedRecursionDepth();
        Assert.InRange(depth, 20_000, 25_000);
        Assert.Equal(depth, Ports.GuardedRecursionDepth());

        // And it is not the number the TypeScript side prints, because it is not the same event.
        // There, V8 raises RangeError at the real limit and a catch block counts it. Here
        // StackOverflowException cannot be caught at all — it ends the process, and a test that
        // provoked it would take this run with it — so what is counted is the depth at which
        // EnsureSufficientExecutionStack refuses, which is short of the limit by whatever margin
        // the guard keeps. Two numbers, two events, and the lesson labels them as two.
        Assert.True(depth > 14_834);
    }

    // ---------------------------------------------------------------------
    // The Bloom sum that left 32 bits
    // ---------------------------------------------------------------------

    [Fact]
    public void AndItsRealFalsePositiveRateIsNearlyThreeTimesWhatTheFormulaPromises()
    {
        // The port's one repaired divergence, kept runnable both ways. h1 + i·h2 + i² with two
        // 32-bit hashes and i up to 6 reaches 30,054,792,386 — just under seven times 2^32, and far
        // under 2^53, so a JavaScript double holds every one of them exactly and nothing in the
        // TypeScript needs to know that. Written over `uint` here it wraps.
        var widened = Ports.RunBloom(false);
        var wrapped = Ports.RunBloom(true);
        Assert.Equal(30_054_792_386L, widened.LargestSum);
        Assert.Equal(6.998, widened.LargestSum / Math.Pow(2, 32), 3);

        // Both filters work. Both report every stored value present; both have a false-positive
        // rate about two and a half to three times the textbook formula. They are simply not the
        // same filter: 240 false positives against 206, and a load of 0.4893 against 0.4837.
        Assert.Equal(240, widened.FalsePositives);
        Assert.Equal(206, wrapped.FalsePositives);
        Assert.Equal(0.4893, widened.Load, 4);
        Assert.Equal(0.4837, wrapped.Load, 4);

        // Which is why this one had to be repaired rather than recorded. Every property a Bloom
        // filter guarantees holds in both, so no test of the guarantee could have caught it — only
        // a diff of the counts against the other language. The widened numbers are the TypeScript
        // numbers, to four places.
        var textbook = Randomness.BloomFalseRate(10_000, 7, 1000);
        Assert.Equal(2.93, widened.Rate / textbook, 2);
        Assert.Equal(2.51, wrapped.Rate / textbook, 2);
        Assert.True(widened.FalsePositives > wrapped.FalsePositives);
    }

    // ---------------------------------------------------------------------
    // The iteration order nothing promises
    // ---------------------------------------------------------------------

    [Fact]
    public void TheTwoApproximationIsWorseThanTheRuleWithNoGuaranteeAtAll()
    {
        // A dictionary walks its keys in whatever order its buckets happen to be in. Filled and
        // never touched it usually walks them in insertion order, which is the trap — a test
        // written against a fresh dictionary concludes the order is kept. Delete one key and the
        // next insertion reuses the freed slot, and the new key comes back ninth out of sixteen
        // instead of last.
        var order = Ports.DictionaryOrder();
        Assert.False(order.Same);
        Assert.Equal(16, order.Walked.Length);
        Assert.Equal(8, Enumerable.Range(0, order.Inserted.Length)
            .First(i => order.Inserted[i] != order.Walked[i]));
        Assert.Equal(9_999_991, order.Walked[8]);
        Assert.Equal(9_999_991, order.Inserted[^1]);

        // The same keys, in both cases — it is only the order that moved, which is exactly what
        // makes this survive a port. JavaScript's Map and Set are insertion-ordered by
        // specification, so the TypeScript side has nothing to measure and no way to show the
        // other behaviour; Dictionary and HashSet promise nothing, and their documentation says so.
        Assert.Equal([.. order.Inserted.Order()], [.. order.Walked.Order()]);
    }

    // ---------------------------------------------------------------------
    // The port itself, as a table
    // ---------------------------------------------------------------------

    [Fact]
    public void ThePortHasElevenModulesFourOfWhichTurnedNothingUpAtAll()
    {
        Assert.Equal(11, Ports.Modules.Count);
        Assert.Equal(4, Ports.Modules.Count(module => module.Cause == Cause.None));
        Assert.Contains(Ports.Modules, module => module.Id == "frontier");

        // Only two probes printed different lines, and both differences are the same rounding rule.
        var printed = Ports.Modules.Where(module => module.PrintedDifferently).ToArray();
        Assert.Equal(["hard", "limits"], printed.Select(module => module.Id));
        Assert.All(printed, module => Assert.Equal(Cause.Rounding, module.Cause));

        // The causes are the point of the table: not one of them is an algorithm. Every module
        // that diverged did so for one of five reasons that have nothing to do with what it
        // computes, and all six enum members are used.
        Assert.Equal(6, Ports.Modules.Select(module => module.Cause).Distinct().Count());
        Assert.Equal(3, Ports.Modules.Count(module => module.Cause == Cause.Rounding));
    }

    [Fact]
    public void AndThisHalfCanShowFiveOfTheSixWhereTheOtherCanShowTwo()
    {
        // The finding of this file, and it is about the languages rather than about either port.
        // A divergence is "shown" when a side can run both behaviours and put them in two columns.
        // C# can do that for five of the six: it has an unstable library sort and a stable one, a
        // double and a checked long, an unordered dictionary and an ordered walk, both rounding
        // rules, and both widths of the Bloom sum. TypeScript can do it for two, because an
        // unstable introsort, a checked overflow and an unordered map have no form there at all.
        Assert.Equal(6, Ports.Divergences.Count);
        Assert.Equal(5, Ports.Divergences.Count(divergence => divergence.ShowsBothInCSharp));
        Assert.Equal(2, Ports.Divergences.Count(divergence => divergence.ShowsBothInTypeScript));

        // The two that both sides can show are the two that are arithmetic, and the one neither
        // can is the stack: C# cannot catch its overflow and JavaScript cannot fail to.
        var both = Ports.Divergences
            .Where(divergence => divergence.ShowsBothInCSharp && divergence.ShowsBothInTypeScript)
            .Select(divergence => divergence.Id);
        Assert.Equal(["rounding", "bloom"], both);
        Assert.Single(Ports.Divergences, divergence =>
            !divergence.ShowsBothInCSharp && !divergence.ShowsBothInTypeScript);

        // Every cited test is named in full, so a reader can find it rather than take it on trust.
        Assert.All(Ports.Divergences, divergence => Assert.True(divergence.Test.Length > 20));
    }
}

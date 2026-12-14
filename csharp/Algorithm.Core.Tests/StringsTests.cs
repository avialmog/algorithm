using Xunit;

namespace Algorithm.Tests;

/// <summary>
/// Four search algorithms, ported, with every count identical to the TypeScript.
/// </summary>
/// <remarks>
/// Including the generated prose itself: the same 19,999 characters, the same 172 occurrences of
/// "the", and the same comparison counts for all four algorithms on both the prose and the
/// adversarial text. The two probes were diffed line for line and differed only in a trailing
/// newline.
///
/// The arithmetic worth having checked is the rolling hash. It computes
/// (windowHash − text[start]·high)·base, which for a modulus of 10⁹+7 reaches about 6.5 × 10¹³ —
/// exact in a JavaScript double only because that is below 2⁵³, with a margin of about 140, and
/// exact here for the ordinary reason. A larger modulus would break the TypeScript silently and
/// leave this port correct.
/// </remarks>
public class StringsTests
{
    private static string Prose => Strings.ProseOf(19_999);

    [Fact]
    public void AllFourAgreeWhichIsTheAssertionEveryCountRestsOn()
    {
        var prose = Prose;
        Assert.True(Strings.AllAgree(prose, "the"));
        Assert.True(Strings.AllAgree(prose, "algorithm"));
        Assert.True(Strings.AllAgree("aaaa", "aa"));
        Assert.True(Strings.AllAgree("abc", "abcd"));
        Assert.Equal([0, 1, 2], Strings.NaiveSearch("aaaa", "aa"));

        // A pattern longer than the text does not occur; it is not an error.
        Assert.Empty(Strings.NaiveSearch("abc", "abcd"));
        Assert.Empty(Strings.HorspoolSearch("abc", "abcd"));
        Assert.Empty(Strings.KmpSearch("abc", "abcd"));
        foreach (var name in Strings.SearchOrder)
        {
            Assert.Throws<TextException>(() => Strings.Searches[name]("abc", "", null));
        }
        Assert.Throws<TextException>(() => Strings.PrefixFunction(""));
    }

    [Fact]
    public void AndTheGeneratedProseIsTheSameProseInBothLanguages()
    {
        var prose = Prose;
        Assert.Equal(19_999, prose.Length);
        Assert.StartsWith("algorithm answer a that halts halts to given and it input re", prose);
        Assert.Equal(172, Strings.NaiveSearch(prose, "the").Count);
    }

    [Theory]
    [InlineData("naive", 22_726)]
    [InlineData("Knuth–Morris–Pratt", 22_031)]
    [InlineData("Rabin–Karp", 516)]
    [InlineData("Boyer–Moore–Horspool", 7960)]
    public void OnOrdinaryProseTheRankingIsNotTheAsymptoticRanking(string name, long comparisons)
    {
        // The naive loop is quadratic in the worst case and costs 22,726 comparisons here, which
        // is 1.14 per character — because English almost never repeats a prefix, so the inner loop
        // exits on the first character nearly every time. KMP's guarantee buys nothing on this
        // input and costs a prefix table.
        var counter = new Counter();
        var found = Strings.Searches[name](Prose, "the", counter);
        Assert.Equal(comparisons, counter.Get("comparisons"));
        Assert.Equal(172, found.Count);
    }

    [Fact]
    public void AndKmpIsBarelyCheaperThanNaiveOnProseAndTwentyFiveTimesCheaperOnAnAdversary()
    {
        var prose = Prose;
        var naiveProse = new Counter();
        Strings.NaiveSearch(prose, "the", naiveProse);
        var kmpProse = new Counter();
        Strings.KmpSearch(prose, "the", kmpProse);
        Assert.Equal(1.03, (double)naiveProse.Get("comparisons") / kmpProse.Get("comparisons"), 2);

        // Now the input somebody built on purpose: a thousand a's, and a pattern of 99 a's and a b.
        // Every position matches 99 characters and fails on the hundredth. 90,100 comparisons
        // against KMP's 2,098, and the ratio grows with the text.
        var (text, pattern) = Strings.AdversarialText(1000, 100);
        var naiveBad = new Counter();
        Strings.NaiveSearch(text, pattern, naiveBad);
        var kmpBad = new Counter();
        Strings.KmpSearch(text, pattern, kmpBad);
        Assert.Equal(90_100, naiveBad.Get("comparisons"));
        Assert.Equal(2098, kmpBad.Get("comparisons"));
        Assert.Equal(42.9, (double)naiveBad.Get("comparisons") / kmpBad.Get("comparisons"), 1);
    }

    [Theory]
    [InlineData(100, 20_098, 2.010)]
    [InlineData(1000, 20_998, 2.100)]
    [InlineData(5000, 24_998, 2.500)]
    public void AndKmpsGuaranteeOfTwoNIsAlmostExactlyTwoN(int patternLength, long comparisons, double ratio)
    {
        // The guarantee is 2n and the measurement is 2.01n, 2.10n, 2.50n — the excess is the
        // prefix table, which is paid once and is m comparisons, so it shows up as m/n. At a
        // pattern half the length of the text the "2n" is 2.5n, which is the bound still holding
        // and the constant no longer being 2. The bound is about the search; the table is extra.
        var (text, pattern) = Strings.AdversarialText(10_000, patternLength);
        var counter = new Counter();
        Strings.KmpSearch(text, pattern, counter);
        Assert.Equal(comparisons, counter.Get("comparisons"));
        Assert.Equal(ratio, (double)counter.Get("comparisons") / 10_000, 3);
    }

    [Fact]
    public void AndOnProseKmpIsWellUnderItsOwnGuarantee()
    {
        var prose = Prose;
        var counter = new Counter();
        Strings.KmpSearch(prose, "the", counter);
        Assert.Equal(1.102, (double)counter.Get("comparisons") / prose.Length, 3);
        Assert.True((double)counter.Get("comparisons") / prose.Length < 2);
    }

    [Theory]
    [InlineData(1, 19_999, 1.000)]
    [InlineData(3, 7960, 0.398)]
    [InlineData(8, 4712, 0.236)]
    [InlineData(20, 2361, 0.118)]
    public void HorspoolGoesSublinearAndASearchGetsFasterAsThePatternGetsLonger(
        int length, long comparisons, double perCharacter)
    {
        // The inversion no other algorithm here has. A one-character pattern costs exactly one
        // comparison per character; a twenty-character pattern costs 0.118 — it does not look at
        // seven characters in eight. A longer pattern means longer skips, so searching for more
        // is cheaper than searching for less, and no asymptotic statement can say that: every
        // bound here is a bound on n, and this is below n.
        var pattern = length switch
        {
            1 => "t",
            3 => "the",
            8 => "question",
            _ => "procedure that halts",
        };
        var counter = new Counter();
        Strings.HorspoolSearch(Prose, pattern, counter);
        Assert.Equal(length, pattern.Length);
        Assert.Equal(comparisons, counter.Get("comparisons"));
        Assert.Equal(perCharacter, (double)counter.Get("comparisons") / 19_999, 3);
    }

    [Fact]
    public void AndTheSkipIsWhyHorspoolBeatsKmpOnTheAdversarialTextToo()
    {
        // 901 comparisons against KMP's 2,098 on the input designed to break the naive loop — and
        // 100 times fewer than naive's 90,100. The b at the end of the pattern is never in the
        // text, so every mismatch shifts the whole pattern length.
        var (text, pattern) = Strings.AdversarialText(1000, 100);
        var counter = new Counter();
        Strings.HorspoolSearch(text, pattern, counter);
        Assert.Equal(901, counter.Get("comparisons"));
    }

    [Fact]
    public void RabinKarpPaysInHashesRatherThanComparisons()
    {
        // 516 character comparisons — fewer than any other algorithm here — and 19,997 hash
        // comparisons plus 19,996 rolls to get them, for 40,509 operations in total against
        // Horspool's 14,887. Counting only "comparisons" would make this the cheapest search on
        // the page, which is the clearest case on the site for naming what you count.
        var counter = new Counter();
        var result = Strings.RabinKarp(Prose, "the", counter: counter);
        Assert.Equal(172, result.Found.Count);
        Assert.Equal(516, counter.Get("comparisons"));
        Assert.Equal(19_997, counter.Get("hash comparisons"));
        Assert.Equal(19_996, counter.Get("rolls"));
        Assert.Equal(40_509, counter.Total());

        // And on the adversarial text it makes no character comparison at all: the pattern's hash
        // never matches a window's, because no window ends in b.
        var (text, pattern) = Strings.AdversarialText(1000, 100);
        var bad = new Counter();
        Strings.RabinKarp(text, pattern, counter: bad);
        Assert.Equal(0, bad.Get("comparisons"));
    }

    [Theory]
    [InlineData(1_000_000_007L, 172, 0, 172)]
    [InlineData(1009L, 172, 0, 172)]
    [InlineData(101L, 172, 0, 172)]
    [InlineData(13L, 2157, 1985, 2157)]
    public void AndAHashMatchIsNotAMatchWhichIsWhatVerificationIsFor(
        long modulus, int hashHits, int falsePositives, int unverifiedFound)
    {
        // With a sensible modulus there is not one collision in twenty thousand windows. With 13
        // there are 1,985: the verified search still returns the right 172 occurrences, and the
        // unverified one returns 2,157 — more than twelve times too many. The verification is not
        // a detail of the implementation, it is the difference between an algorithm that is
        // expected-linear and correct and one that is linear and wrong.
        var prose = Prose;
        var verified = Strings.RabinKarp(prose, "the", modulus);
        Assert.Equal(172, verified.Found.Count);
        Assert.Equal(hashHits, verified.HashHits);
        Assert.Equal(falsePositives, verified.FalsePositives);

        var unverified = Strings.RabinKarp(prose, "the", modulus, verify: false);
        Assert.Equal(unverifiedFound, unverified.Found.Count);
        Assert.Equal(hashHits, unverified.Found.Count);

        // A hash *miss* on a real match would be a bug in the rolling update rather than a
        // collision, so every true occurrence is among the hash hits at every modulus.
        foreach (var at in Strings.NaiveSearch(prose, "the")) Assert.Contains(at, unverified.Found);
        Assert.Throws<TextException>(() => Strings.RabinKarp(prose, "the", 1));
    }

    [Fact]
    public void ThePrefixFunctionIsAPropertyOfThePatternAlone()
    {
        // The table for "aabaabaaa": the 5 at index 7 says that having matched eight characters
        // and failed, five of them are still usable. That is the whole of KMP's advantage, and it
        // is computed before the text is looked at.
        Assert.Equal([0, 1, 0, 1, 2, 3, 4, 5, 2], Strings.PrefixFunction("aabaabaaa"));
        Assert.Equal([0, 0, 0, 1, 2, 3, 4, 5, 0], Strings.PrefixFunction("abcabcabd"));
        Assert.Equal([0], Strings.PrefixFunction("a"));

        // A pattern with no repeated prefix has a table of zeroes, and KMP then degenerates into
        // the naive loop — which is exactly the case where the naive loop was already fine.
        Assert.All(Strings.PrefixFunction("abcdefg"), value => Assert.Equal(0, value));
    }
}

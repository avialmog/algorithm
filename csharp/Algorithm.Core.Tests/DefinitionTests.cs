using System.Numerics;
using Xunit;

namespace Algorithm.Tests;

/// <summary>
/// What an algorithm is, ported — and the one place where having integers changes the answer.
/// </summary>
/// <remarks>
/// Every operation count in this module ports unchanged: Euclid's steps, Collatz's records, the
/// naive Fibonacci's 2,692,537 calls. The divergence is in the arithmetic the counts are done
/// over, and it is worth the module: the iterative Fibonacci in doubles is exact to F(78) and
/// silently wrong after, while the same loop in a checked long is exact to F(92) and throws at
/// F(93). Fourteen more terms and a loud failure instead of a quiet one.
/// </remarks>
public class DefinitionTests
{
    private static long Steps(Action<Counter> run)
    {
        var counter = new Counter();
        run(counter);
        return counter.Total();
    }

    [Fact]
    public void EuclidsMethodStillWorksAndTheTwoFormsAgreeOnTheAnswer()
    {
        Assert.Equal(21, Definition.EuclidGcd(1071, 462));
        Assert.Equal(21, Definition.SubtractiveGcd(1071, 462));
        Assert.Equal(1, Definition.EuclidGcd(17, 5));
        Assert.Equal(6, Definition.EuclidGcd(270, 192));
        Assert.Equal(7, Definition.EuclidGcd(7, 7));
        Assert.Throws<AlgorithmException>(() => Definition.EuclidGcd(0, 5));
        Assert.Throws<AlgorithmException>(() => Definition.SubtractiveGcd(-1, 5));
    }

    [Fact]
    public void AndTheDifferenceBetweenThemIsAFactorOfFiveHundredThousand()
    {
        // The same answer by two routes, at 11 steps and 3. That is the gap the division form
        // closes, and it is not a constant factor: the worst pair for subtraction is (1, n), where
        // the subtractive form takes n−1 steps and the division form takes two.
        Assert.Equal(11, Steps(c => Definition.SubtractiveGcd(1071, 462, c)));
        Assert.Equal(3, Steps(c => Definition.EuclidGcd(1071, 462, c)));
        Assert.Equal(999_999, Steps(c => Definition.SubtractiveGcd(1, 1_000_000, c)));
        Assert.Equal(2, Steps(c => Definition.EuclidGcd(1, 1_000_000, c)));
        Assert.Equal(499_999.5, 999_999 / 2.0);
    }

    [Fact]
    public void TheWorstInputsForEuclidAreConsecutiveFibonacciNumbers()
    {
        // Lamé, 1844, and the reason the pair is Fibonacci: each division step peels off exactly
        // one term, so k terms cost k−1 steps, which is the slowest the remainder can possibly
        // shrink. A pair of the same size that is not Fibonacci takes two steps.
        var pair = Definition.FibonacciPair(25);
        Assert.Equal(121_393, pair.A);
        Assert.Equal(24, Steps(c => Definition.EuclidGcd(pair.A, pair.B, c)));
        Assert.Equal(2, Steps(c => Definition.EuclidGcd(pair.A, pair.A / 3, c)));
        Assert.Equal(2, Steps(c => Definition.EuclidGcd(pair.A, pair.A / 2, c)));

        for (var k = 5; k <= 30; k += 1)
        {
            var p = Definition.FibonacciPair(k);
            Assert.Equal(k - 1, Steps(c => Definition.EuclidGcd(p.A, p.B, c)));
            Assert.Equal(1, Definition.EuclidGcd(p.A, p.B));
        }
        Assert.Throws<AlgorithmException>(() => Definition.FibonacciPair(1));
    }

    [Fact]
    public void AndLamesBoundHoldsForEveryPairUnderATenthousandWithThirteenEightAsTheTightest()
    {
        // All 1,999,000 ordered pairs below 2,000, with the larger first. The ordering is not a
        // convenience: with the smaller first the implementation spends one division discovering
        // that a % b is a and swapping them, and 271 pairs then exceed the bound — which is the
        // subject of the next test, and is a fact about the counter rather than about Lamé.
        var violations = 0;
        var tightest = 0.0;
        var tightestPair = "";
        for (long a = 2; a <= 2000; a += 1)
        {
            for (long b = 1; b < a; b += 1)
            {
                var steps = Steps(c => Definition.EuclidGcd(a, b, c));
                var ratio = (double)steps / Definition.LameBound(b);
                if (ratio > 1) violations += 1;
                if (ratio > tightest)
                {
                    tightest = ratio;
                    tightestPair = $"{a},{b}";
                }
            }
        }
        Assert.Equal(0, violations);
        Assert.Equal(1, tightest);
        Assert.Equal("13,8", tightestPair);

        Assert.Throws<AlgorithmException>(() => Definition.LameBound(0));
    }

    [Fact]
    public void AndTheBoundAppearsToBeBrokenByPassingTheArgumentsTheOtherWayRound()
    {
        // It is not broken, and this is the kind of thing only a measurement catches. gcd(8, 101)
        // counts six divisions where the bound is five — but the first of those six does nothing
        // except discover that 8 % 101 is 8 and swap the two. Ordered the other way it costs five.
        //
        // Lamé's theorem is about the algorithm; a counter is attached to an implementation. The
        // two differ by one wasted step, and anybody comparing a measured count against a
        // published bound without checking the convention will conclude the publication is wrong.
        // Writing the exhaustive test the other way round first is how it came up again here: 271
        // of the 1,999,000 pairs "violate" the bound, every one of them by exactly that step.
        Assert.Equal(6, Steps(c => Definition.EuclidGcd(8, 101, c)));
        Assert.Equal(5, Steps(c => Definition.EuclidGcd(101, 8, c)));
        Assert.Equal(5, Definition.LameBound(8));

        var wrongWayRound = 0;
        for (long a = 2; a <= 2000; a += 1)
        {
            for (long b = 1; b < a; b += 1)
            {
                if (Steps(c => Definition.EuclidGcd(b, a, c)) > Definition.LameBound(b)) wrongWayRound += 1;
            }
        }
        Assert.Equal(271, wrongWayRound);
    }

    [Fact]
    public void AndTheGcdIsForSomethingWhichIsPuttingAFractionInLowestTerms()
    {
        Assert.Equal((22L, 51L), Definition.ReduceFraction(462, 1071));
        Assert.Equal((2L, 3L), Definition.ReduceFraction(-4, -6));
        Assert.Equal((-2L, 3L), Definition.ReduceFraction(4, -6));
        Assert.Equal((0L, 1L), Definition.ReduceFraction(0, 5));
        Assert.Throws<AlgorithmException>(() => Definition.ReduceFraction(1, 0));
    }

    [Fact]
    public void CollatzIsDefiniteEffectiveAndNotKnownToBeFinite()
    {
        Assert.Equal(new Definition.CollatzRun(1, 0, 1, true), Definition.Collatz(1));
        Assert.Equal(8, Definition.Collatz(6).Steps);
        Assert.Equal(16, Definition.Collatz(7).Steps);

        // 27 is the famous one: 111 steps from a two-digit start, climbing to 9,232 on the way —
        // 342 times where it began. The peak is not bounded by the start, which is exactly why
        // finiteness is hard: there is no quantity that visibly decreases.
        Assert.Equal(111, Definition.Collatz(27).Steps);
        Assert.Equal(9232, Definition.Collatz(27).Peak);
        Assert.Equal(342, Definition.Collatz(27).Peak / 27.0, 0);

        // And 97 reaches the same peak by a different road, 118 steps long: the trajectories merge.
        Assert.Equal(9232, Definition.Collatz(97).Peak);
        Assert.Equal(118, Definition.Collatz(97).Steps);
    }

    [Fact]
    public void AndItsRecordsUnderATenthousandAreTheOnesInTheLiterature()
    {
        var under1000 = Definition.CollatzRecords(1000);
        Assert.Equal(871, under1000.Longest.Start);
        Assert.Equal(178, under1000.Longest.Steps);
        Assert.Equal(703, under1000.Highest.Start);
        Assert.Equal(250_504, under1000.Highest.Peak);

        var under10000 = Definition.CollatzRecords(10_000);
        Assert.Equal(6171, under10000.Longest.Start);
        Assert.Equal(261, under10000.Longest.Steps);
        Assert.Equal(9663, under10000.Highest.Start);
        Assert.Equal(27_114_424, under10000.Highest.Peak);

        // 9,663 climbs to 27 million — 2,806 times its start — and comes back. That number is the
        // reason the conjecture has resisted: nothing about 9,663 predicts it.
        Assert.Equal(2806, under10000.Highest.Peak / (double)under10000.Highest.Start, 0);
    }

    [Fact]
    public void AndTheCapIsReportedRatherThanHidden()
    {
        var stopped = Definition.Collatz(27, 10);
        Assert.False(stopped.ReachedOne);
        Assert.Equal(10, stopped.Steps);

        // A quadrillion and one still reaches 1, in 350 steps — the step count grows roughly with
        // the logarithm of the start, which is why the conjecture is checkable so far out.
        var big = Definition.Collatz(1_000_000_000_000_001, 2000);
        Assert.True(big.ReachedOne);
        Assert.Equal(350, big.Steps);
        Assert.Equal(3_000_000_000_000_004, big.Peak);
        Assert.Throws<AlgorithmException>(() => Definition.Collatz(0));
    }

    [Theory]
    [InlineData(10, 177)]
    [InlineData(20, 21_891)]
    [InlineData(25, 242_785)]
    [InlineData(30, 2_692_537)]
    public void TheNaiveFibonacciMakesACallCountThatIsItselfAboutAFibonacciNumber(int n, long calls)
    {
        Assert.Equal(calls, Steps(c => Definition.FibonacciNaive(n, c)));
    }

    [Fact]
    public void AndTheRatioBetweenItsSizesIsPhiToTheFifth()
    {
        // Five steps of n multiply the work by φ⁵ ≈ 11.09. That is the number that makes "wait for
        // a faster machine" the wrong answer: a processor ten times faster buys five more terms.
        var phi = (1 + Math.Sqrt(5)) / 2;
        Assert.Equal(Math.Pow(phi, 5), 242_785 / 21_891.0, 1);
        Assert.Equal(Math.Pow(phi, 5), 2_692_537 / 242_785.0, 1);
    }

    [Fact]
    public void OneFunctionAndFourAlgorithmsWithTheSameAnswerAndWildlyDifferentCosts()
    {
        var rows = Definition.CompareFibonacci(30);
        Assert.Equal([2_692_537, 86, 29, 21], rows.Select(r => r.Operations).ToArray());
        Assert.Single(rows.Select(r => r.Value).Distinct());
        Assert.Equal("832040", rows[0].Value);

        // Same problem, same answer, and 2,692,537 operations against 21. Nothing in the
        // specification of "Fibonacci" distinguishes them; the choice of algorithm does all of it.
        Assert.Equal(128_216, (int)(rows[0].Operations / rows[3].Operations));
    }

    [Fact]
    public void AndMemoisingTurnsExponentialIntoLinearByAddingAMap()
    {
        var sizes = new[] { 10, 20, 40, 80 };
        var counts = sizes.Select(n => Steps(c => Definition.FibonacciMemo(n, c))).ToArray();
        Assert.Equal([26, 56, 116, 236], counts);

        // Three calls per level and change: one for the value and two for the children, most of
        // which are hits. The fit is 1.06 — linear, from the same recursion that was exponential.
        var points = sizes.Select((n, i) => new Point(n, counts[i])).ToList();
        Assert.Equal(1.06, Cost.FitExponent(points), 2);
        Assert.Equal(2.95, counts[^1] / 80.0, 2);
    }

    [Fact]
    public void AndFastDoublingNeeds29OperationsWhereTheLoopNeeds89()
    {
        var rows = Definition.CompareFibonacci(90);
        Assert.True(rows[0].Skipped);
        Assert.Equal(["naive", "memo", "iterative", "fast doubling"], rows.Select(r => r.Algorithm).ToArray());
        Assert.Equal(89, rows[2].Operations);
        Assert.Equal(29, rows[3].Operations);

        // At n = 1,000 it is 41 operations for a 209-digit answer, which no amount of looping in
        // doubles — or in longs — can produce at all.
        var counter = new Counter();
        var value = Definition.FibonacciFast(1000, counter);
        Assert.Equal(41, counter.Total());
        Assert.Equal(11, counter.Get("calls"));
        Assert.Equal(209, value.ToString().Length);
        Assert.StartsWith("43466557686937456435", value.ToString());
    }

    [Fact]
    public void TheDoubleLoopPartsCompanyWithTheTruthAtF79Silently()
    {
        // F(78) = 8,944,394,323,791,464 is the largest Fibonacci number a double holds exactly.
        // From F(79) the loop keeps returning plausible, even-looking integers that are not
        // Fibonacci numbers: at n = 90 it is short by 120. Nothing throws and nothing warns.
        var exact = Definition.LargestExactFibonacci();
        Assert.Equal(78, exact.Index);
        Assert.Equal(BigInteger.Parse("8944394323791464"), exact.Value);
        Assert.Equal(8_944_394_323_791_464d, Definition.FibonacciIterative(78));

        Assert.Equal(2_880_067_194_370_816_000d, Definition.FibonacciIterative(90));
        Assert.Equal(BigInteger.Parse("2880067194370816120"), Definition.FibonacciFast(90));
        Assert.Equal(120, BigInteger.Parse("2880067194370816120") - new BigInteger(Definition.FibonacciIterative(90)));

        // The comparison has to be made in BigInteger. Converting the exact value to a double and
        // comparing doubles compares two roundings of the same number, and reports that F(90) is
        // right — the same trap the TypeScript test fell into on its first writing.
        Assert.Equal((double)BigInteger.Parse("2880067194370816120"), Definition.FibonacciIterative(90));
        Assert.NotEqual(BigInteger.Parse("2880067194370816120"), new BigInteger(Definition.FibonacciIterative(90)));
    }

    [Fact]
    public void ButTheCheckedLongGetsFourteenMoreTermsAndThenSaysSo()
    {
        // The finding of the port, and the one argument for an integer type that a counting
        // program can actually feel. Three ceilings for the same loop:
        //
        //   double, exact to F(78), then wrong without a word;
        //   long,   exact to F(92), then an OverflowException;
        //   BigInteger, exact as far as memory allows.
        //
        // The middle one is usually the one to want, and it is the one JavaScript cannot offer —
        // there the choice is between a number that goes quietly wrong and a BigInt.
        var longest = Definition.LargestLongFibonacci();
        Assert.Equal(92, longest.Index);
        Assert.Equal(7_540_113_804_746_346_429, longest.Value);
        Assert.Equal(78, Definition.LargestExactFibonacci().Index);
        Assert.Equal(14, longest.Index - Definition.LargestExactFibonacci().Index);

        // F(92) is exact in a long and already wrong in a double.
        Assert.Equal(BigInteger.Parse("7540113804746346429"), Definition.FibonacciFast(92));
        Assert.Equal(7_540_113_804_746_346_429, Definition.FibonacciExact(92));
        Assert.NotEqual(BigInteger.Parse("7540113804746346429"), new BigInteger(Definition.FibonacciIterative(92)));

        // And at F(93) the two failures are of different kinds, which is the whole point: one
        // throws, the other hands back a number.
        Assert.Throws<OverflowException>(() => Definition.FibonacciExact(93));
        Assert.Equal(1.2200160415121877e19, Definition.FibonacciIterative(93));
        Assert.Equal(BigInteger.Parse("12200160415121876738"), Definition.FibonacciFast(93));
    }

    [Fact]
    public void AndAProgramThatCannotAffordAnAlgorithmSaysSoRatherThanFreezing()
    {
        var rows = Definition.CompareFibonacci(40);
        Assert.Equal(new Definition.FibonacciRow("naive", double.NaN, "—", true), rows[0]);
        Assert.DoesNotContain(rows.Skip(1), row => row.Skipped);
        Assert.False(Definition.CompareFibonacci(32, 35)[0].Skipped);
    }

    [Fact]
    public void TheDefinitionIsSatisfiedByAProcedureThatAnswersNoQuestionAtAll()
    {
        // Finite, definite, takes input, produces output, every step effective — and it computes
        // nothing. The five properties are necessary and nowhere near sufficient: "algorithm"
        // names a procedure and the problem it solves together.
        Assert.Equal(0, Definition.PointlessButValid([1, 2, 3]));
        Assert.Equal(0, Definition.PointlessButValid([]));
    }
}

using Xunit;

namespace Algorithm.Tests;

/// <summary>
/// The core the rest of the port rests on: the counter and the generator.
/// </summary>
/// <remarks>
/// Every other module's claim to agree with the TypeScript is really a claim about this file. If
/// the generator diverges by one bit, a quicksort told to use it makes a different partition, and
/// every comparison count downstream is about a different array. So these tests assert the bits,
/// not the values: a <c>toBeCloseTo</c> here would let a real divergence through.
/// </remarks>
public class CostTests
{
    private static string Bits(double value) =>
        BitConverter.DoubleToUInt64Bits(value).ToString("x16");

    [Fact]
    public void TheGeneratorAgreesWithTheTypeScriptBitForBit()
    {
        // Measured by running the TypeScript mulberry32 and printing the IEEE-754 bits of each
        // value. Not the decimal digits: two doubles can print the same seventeen digits and still
        // differ, and the point of writing the generator in 32-bit integer arithmetic was that
        // they cannot differ at all.
        string[] expected =
        [
            "3fd6f80dae000000", "3fbb1c79e4000000", "3fe59bfac7800000", "3fed5fb84bc00000",
            "3fba00f5cb000000", "3fd343a1c4800000", "3f99971248000000", "3fddd93eff000000",
        ];

        var random = new Mulberry32();
        Assert.Equal(expected, expected.Select(_ => Bits(random.Next())).ToArray());
    }

    [Fact]
    public void AndSoDoesTheDefaultSeedItself()
    {
        // 0x9e3779b9 is the golden-ratio constant, and it exceeds int.MaxValue — so the seed goes
        // in as a uint and is reinterpreted, which is exactly what `let state = 0x9e3779b9` then
        // `state | 0` does on the other side. Were the port to clamp or saturate instead of
        // wrapping, the first value alone would catch it.
        Assert.Equal(0x9e3779b9u, Mulberry32.DefaultSeed);
        Assert.Equal("3fd6f80dae000000", Bits(new Mulberry32().Next()));
        Assert.Equal("3fd6f80dae000000", Bits(new Mulberry32(0x9e3779b9).Next()));

        // A different seed gives a different stream, which is the other half of the claim.
        string[] fromOne = ["3fe410fd5e600000", "3f66693920000000", "3fe0e0d89d600000", "3fef64c4ffa00000"];
        var random = new Mulberry32(1);
        Assert.Equal(fromOne, fromOne.Select(_ => Bits(random.Next())).ToArray());
    }

    [Fact]
    public void AMillionValuesAgreeToo()
    {
        // Eight values agreeing could be luck in the low bits; a million cannot. The xor folds
        // every bit of every value into one number, so a single flipped bit anywhere in the stream
        // changes it — unlike a sum, where a small error in one value can be absorbed by rounding
        // in the next. The sum is here as well, also by its bits: floating-point addition is not
        // associative, so an identical sum additionally says the two ran in the same order.
        ulong xor = 0;
        double sum = 0;
        var random = new Mulberry32();
        for (var i = 0; i < 1_000_000; i += 1)
        {
            var value = random.Next();
            sum += value;
            xor ^= BitConverter.DoubleToUInt64Bits(value);
        }

        Assert.Equal(0x1367c5079c00000ul, xor);
        Assert.Equal("411e7a1d135c3dcc", Bits(sum));
        Assert.Equal(499335.26890656049, sum);
    }

    [Fact]
    public void AndTheIntegerDrawEveryShuffleUsesAgrees()
    {
        // `Math.floor(r() * 100)` in TypeScript against a cast to int here. The cast truncates
        // towards zero rather than towards negative infinity, which differs from floor — but only
        // for negatives, and the generator cannot produce one. The agreement is real; the reason
        // it is real is narrower than it looks, so it is written down.
        int[] expected = [35, 10, 67, 91, 10, 30, 2, 46, 43, 54, 50, 30];
        var random = new Mulberry32();
        Assert.Equal(expected, expected.Select(_ => random.NextBelow(100)).ToArray());
    }

    [Fact]
    public void TheCounterTalliesByKindAndSumsAcrossThem()
    {
        var counter = new Counter();
        counter.Count("comparisons", 12);
        counter.Count("swaps");
        counter.Count("comparisons", 5);

        Assert.Equal(17, counter.Get("comparisons"));
        Assert.Equal(1, counter.Get("swaps"));
        Assert.Equal(0, counter.Get("probes"));
        Assert.Equal(18, counter.Total());
        Assert.Equal(new[] { "comparisons", "swaps" }, counter.Snapshot().Keys);

        counter.Reset();
        Assert.Equal(0, counter.Total());
        Assert.Empty(counter.Snapshot());
    }

    [Fact]
    public void TheCounterHoldsCountsTheTypeScriptOneCannot()
    {
        // The one real divergence in this file, and it favours C#. The TypeScript counter adds
        // into a double, which is exact only to 2^53; this one adds into a long, exact to 2^63.
        // No lesson here counts that high — the largest is 49,995,000 pointer hops — so nothing
        // the site says depends on it. It is recorded because the opposite finding would have
        // mattered a great deal, and the only way to know which way it went was to check.
        var counter = new Counter();
        counter.Count("hops", (long)1 << 54);
        counter.Count("hops", 1);
        Assert.Equal(18_014_398_509_481_985, counter.Get("hops"));

        // The same two additions in a double lose the 1 entirely.
        double asDouble = (double)((long)1 << 54);
        Assert.Equal(asDouble, asDouble + 1);
    }

    [Fact]
    public void MeasureAndSweepReportWhatTheRunDid()
    {
        var one = Cost.Measure(8, counter =>
        {
            for (var i = 0; i < 8; i += 1) counter.Count("reads");
            return 8 * 8;
        });
        Assert.Equal(8, one.N);
        Assert.Equal(8, one.Operations);
        Assert.Equal(64, one.Result);
        Assert.Equal(8, one.Counts["reads"]);

        var many = Cost.Sweep([1, 2, 4], (n, counter) =>
        {
            counter.Count("reads", n * n);
            return n;
        });
        Assert.Equal(new long[] { 1, 4, 16 }, many.Select(m => m.Operations).ToArray());
        Assert.Throws<CostException>(() => Cost.Sweep<int>([], (n, _) => n));
    }

    [Fact]
    public void TheFittedExponentRecoversAnExactPowerLaw()
    {
        var quadratic = new[] { 10, 20, 40, 80, 160 }
            .Select(n => new Point(n, (double)n * n)).ToList();
        Assert.Equal(2, Cost.FitExponent(quadratic), 12);
        Assert.Equal(1, Cost.FitQuality(quadratic), 12);
        Assert.Equal("quadratic", Cost.Classify(quadratic).Class);

        var linear = new[] { 10, 20, 40, 80, 160 }.Select(n => new Point(n, n)).ToList();
        Assert.Equal(1, Cost.FitExponent(linear), 12);
        Assert.Equal("linear", Cost.Classify(linear).Class);
    }

    [Fact]
    public void TheSameCurveIsClassifiedThreeDifferentWaysDependingOnWhereItIsMeasured()
    {
        // This test was written to say that n log n reads as linear over a short span. The
        // measurement said something better, and the measurement wins: one exact n log n curve,
        // measured over five bands of n, is classified quadratic, then linearithmic, then linear.
        // Nothing about the curve changes. Only the sizes do.
        //
        // The exponent falls because log n is the whole of the excess over linear, and log n grows
        // more slowly the further out you are: a doubling from 2 to 4 multiplies log₂ n by 2,
        // while a doubling from 10^12 to 2×10^12 multiplies it by 1.025. So the fit approaches 1
        // from above and arrives inside Classify's "linear" band — at a size where the gap between
        // n and n log n is a factor of forty.
        (double First, double Fit, string Class, double Quality)[] measured =
        [
            (2,     1.658496, "quadratic",     0.993602669),
            (10,    1.308531, "linearithmic",  0.999492883),
            (1e3,   1.126487, "linearithmic",  0.999980623),
            (1e6,   1.067417, "linearithmic",  0.999998258),
            (1e12,  1.034893, "linear",        0.999999867),
        ];

        foreach (var (first, fit, cls, quality) in measured)
        {
            var sizes = new[] { first, first * 2, first * 4, first * 8 };
            var curve = sizes.Select(n => new Point(n, n * Math.Log2(n))).ToList();
            Assert.Equal(fit, Cost.FitExponent(curve), 6);
            Assert.Equal(cls, Cost.Classify(curve).Class);
            Assert.Equal(quality, Cost.FitQuality(curve), 9);
        }

        // And the part that makes this worth a Finding rather than a footnote: R² rises
        // monotonically across the same five bands, 0.9936 to 0.9999999. Goodness of fit is at its
        // best exactly where the verdict is wrong, so it cannot be used to catch the error — the
        // power law fits beautifully; it is simply the wrong law.
        var qualities = measured.Select(m => m.Quality).ToArray();
        Assert.Equal(qualities, qualities.OrderBy(q => q).ToArray());
        Assert.True(qualities[^1] > qualities[0]);
    }

    [Fact]
    public void AndTheFitItselfAgreesWithTheTypeScriptToTheLastDigit()
    {
        // Worth one assertion on its own: least squares over logarithms is a different sequence of
        // floating-point operations in each language, and it could easily have agreed only to
        // twelve digits. It agrees to all seventeen, because both do the same additions in the
        // same order on the same doubles.
        var curve = new[] { 10, 20, 40, 80, 160 }.Select(n => new Point(n, n * Math.Log2(n))).ToList();
        Assert.Equal(1.2829095076470156, Cost.FitExponent(curve));
    }

    [Fact]
    public void TheLocalSlopeIsWhatOnePairOfRunsCanSupport()
    {
        Assert.Equal(2, Cost.LocalExponent(new Point(10, 100), new Point(20, 400)), 12);
        Assert.Equal(3, Cost.LocalExponent(new Point(10, 1000), new Point(20, 8000)), 12);
        Assert.Throws<CostException>(() => Cost.LocalExponent(new Point(10, 100), new Point(10, 400)));
        Assert.Throws<CostException>(() => Cost.LocalExponent(new Point(0, 100), new Point(20, 400)));
    }

    [Fact]
    public void CrossoverWantsTheCurveToStayBelowAndNotMerelyDipBelow()
    {
        var sizes = new[] { 1, 2, 4, 8, 16, 32, 64, 128 };

        // 100n against n², which cross for good at 128.
        Assert.Equal(128, Cost.Crossover(sizes, n => (double)n * n, n => 100.0 * n));

        // A curve that dips below once and comes back is not a crossover. Without the "stays
        // below" rule this would answer 4, and on measured data that answer is almost always noise.
        var worse = (int n) => 100.0;
        var better = (int n) => n == 4 ? 50.0 : 200.0;
        Assert.Null(Cost.Crossover(sizes, worse, better));
    }

    [Fact]
    public void AShapeScaledToAnAnchorPassesThroughIt()
    {
        var quadratic = Cost.Shapes["quadratic"];
        var scaled = Cost.ScaleShapeTo(quadratic, new Point(10, 250));
        Assert.Equal(250, scaled(10), 12);
        Assert.Equal(1000, scaled(20), 12);

        Assert.Throws<CostException>(() => Cost.ScaleShapeTo(Cost.Shapes["linear"], new Point(0, 1)));
        Assert.Equal(1024, Cost.Shapes["exponential"](10));
        Assert.Equal(3_628_800, Cost.Shapes["factorial"](10));
        Assert.Equal(1, Cost.Shapes["logarithmic"](1));
    }
}

namespace Algorithm;

/// <summary>
/// Searching text, which is the problem where a guarantee is worth more than a good average.
/// </summary>
/// <remarks>
/// <para>
/// Four algorithms for "where does this pattern occur in this text", all instrumented in the same
/// currency — character comparisons — which makes them comparable and makes one result possible
/// that no asymptotic statement can express: Horspool examines fewer characters than the text has.
/// </para>
/// <para>
/// One thing to watch in the port, and it turns out to be safe. The rolling hash in
/// <see cref="RabinKarp"/> computes <c>(windowHash − text[start]·high)·base</c>, which for a
/// modulus of 10⁹+7 reaches about 6.5 × 10¹³. JavaScript does that in a double, where every
/// integer below 2⁵³ ≈ 9 × 10¹⁵ is exact, so the arithmetic is exact there by a margin of about
/// 140 — and it is exact here in a <c>long</c> for the ordinary reason. The two agree, but only
/// because the margin happens to hold; a larger modulus would break the TypeScript silently and
/// leave this port correct.
/// </para>
/// </remarks>
public class TextException : Exception
{
    public TextException(string message) : base(message) { }
}

public delegate List<int> Search(string text, string pattern, Counter? counter = null);

public static class Strings
{
    private static void Check(string pattern)
    {
        if (pattern.Length == 0) throw new TextException("an empty pattern matches everywhere and nowhere");
        // A pattern longer than the text is not an error: it simply does not occur. Saying so once
        // here keeps every algorithm below free of the special case.
    }

    /// <summary>Try every starting position. The algorithm everybody writes first, and it is often right.</summary>
    public static List<int> NaiveSearch(string text, string pattern, Counter? counter = null)
    {
        Check(pattern);
        var found = new List<int>();
        for (var start = 0; start + pattern.Length <= text.Length; start += 1)
        {
            var i = 0;
            while (i < pattern.Length)
            {
                counter?.Count("comparisons");
                if (text[start + i] != pattern[i]) break;
                i += 1;
            }
            if (i == pattern.Length) found.Add(start);
        }
        return found;
    }

    /// <summary>
    /// The prefix function: for each position, the longest proper prefix that is also a suffix.
    /// </summary>
    /// <remarks>
    /// This is the whole of Knuth–Morris–Pratt; everything else is a loop that uses it. It encodes
    /// "if we matched k characters and the next one fails, how much of that k is still usable" —
    /// a property of the pattern alone, so it can be computed before the text is looked at.
    /// </remarks>
    public static int[] PrefixFunction(string pattern, Counter? counter = null)
    {
        if (pattern.Length == 0) throw new TextException("no prefix function of an empty pattern");
        var table = new int[pattern.Length];
        var length = 0;
        for (var i = 1; i < pattern.Length; i += 1)
        {
            while (length > 0 && pattern[i] != pattern[length])
            {
                counter?.Count("comparisons");
                length = table[length - 1];
            }
            counter?.Count("comparisons");
            if (pattern[i] == pattern[length])
            {
                length += 1;
                table[i] = length;
            }
        }
        return table;
    }

    /// <summary>
    /// Knuth–Morris–Pratt, 1977: at most 2n character comparisons, whatever text and pattern are.
    /// </summary>
    /// <remarks>
    /// The guarantee is the product. It is rarely the fastest on ordinary text — the naive loop
    /// beats it on English, because English almost never has long repeated prefixes — and it
    /// cannot be made slow by any input at all. That distinction matters whenever the input might
    /// be chosen by somebody who wants it to be slow.
    /// </remarks>
    public static List<int> KmpSearch(string text, string pattern, Counter? counter = null)
    {
        Check(pattern);
        var table = PrefixFunction(pattern, counter);
        var found = new List<int>();
        var matched = 0;

        for (var i = 0; i < text.Length; i += 1)
        {
            while (matched > 0 && text[i] != pattern[matched])
            {
                counter?.Count("comparisons");
                matched = table[matched - 1];
            }
            counter?.Count("comparisons");
            if (text[i] == pattern[matched]) matched += 1;
            if (matched == pattern.Length)
            {
                found.Add(i - pattern.Length + 1);
                matched = table[matched - 1];
            }
        }
        return found;
    }

    /// <summary>What a Rabin–Karp scan found, and what it nearly found.</summary>
    /// <param name="HashHits">Windows whose hash matched: the real matches plus the false ones.</param>
    /// <param name="FalsePositives">Hash matches that were not matches, which verification catches.</param>
    public sealed record RabinKarpResult(List<int> Found, int HashHits, int FalsePositives);

    /// <summary>
    /// Rabin–Karp: hash the window, slide the hash, compare numbers instead of strings.
    /// </summary>
    /// <remarks>
    /// The rolling hash is the idea worth keeping — updating the hash for the next window is O(1)
    /// rather than O(m), which is what makes the scan linear. The part usually glossed over is in
    /// the parameters: a hash match is not a match, and an implementation that skips the
    /// verification is fast and wrong. With a small modulus the unverified version reports matches
    /// that are not there, and the tests count them.
    /// </remarks>
    public static RabinKarpResult RabinKarp(
        string text, string pattern, long modulus = 1_000_000_007, bool verify = true, Counter? counter = null)
    {
        Check(pattern);
        if (modulus < 2) throw new TextException($"{modulus} is not a modulus");

        const long Base = 256;
        var m = pattern.Length;
        if (m > text.Length) return new RabinKarpResult([], 0, 0);

        // base^(m−1) mod modulus, for removing the leading character.
        long high = 1;
        for (var i = 1; i < m; i += 1) high = high * Base % modulus;

        long patternHash = 0;
        long windowHash = 0;
        for (var i = 0; i < m; i += 1)
        {
            patternHash = (patternHash * Base + pattern[i]) % modulus;
            windowHash = (windowHash * Base + text[i]) % modulus;
        }

        var found = new List<int>();
        var hashHits = 0;
        var falsePositives = 0;

        for (var start = 0; start + m <= text.Length; start += 1)
        {
            counter?.Count("hash comparisons");
            if (windowHash == patternHash)
            {
                hashHits += 1;
                var same = true;
                if (verify)
                {
                    for (var i = 0; i < m; i += 1)
                    {
                        counter?.Count("comparisons");
                        if (text[start + i] != pattern[i])
                        {
                            same = false;
                            break;
                        }
                    }
                }
                if (same) found.Add(start);
                else falsePositives += 1;
            }

            if (start + m < text.Length)
            {
                windowHash = ((windowHash - text[start] * high) * Base + text[start + m]) % modulus;
                if (windowHash < 0) windowHash += modulus;
                counter?.Count("rolls");
            }
        }

        return new RabinKarpResult(found, hashHits, falsePositives);
    }

    /// <summary>
    /// Boyer–Moore–Horspool: compare from the right, and skip on a mismatch.
    /// </summary>
    /// <remarks>
    /// The bad-character table says, for each character, how far the pattern can be shifted so
    /// that this character lines up with its last occurrence in the pattern. A character not in
    /// the pattern at all shifts the whole pattern length — which is why a long pattern is
    /// searched faster than a short one, an inversion no other algorithm here has.
    ///
    /// This is the one that goes sublinear: for a pattern of m characters it looks at roughly n/m
    /// of the text. The lower bound for search is Ω(n/m + occurrences), and Horspool is close to
    /// it in practice, which is why it is what grep is built on.
    /// </remarks>
    public static List<int> HorspoolSearch(string text, string pattern, Counter? counter = null)
    {
        Check(pattern);
        var m = pattern.Length;
        var found = new List<int>();
        if (m > text.Length) return found;

        var shift = new Dictionary<char, int>();
        for (var i = 0; i < m - 1; i += 1) shift[pattern[i]] = m - 1 - i;

        var start = 0;
        while (start + m <= text.Length)
        {
            var i = m - 1;
            while (i >= 0)
            {
                counter?.Count("comparisons");
                if (text[start + i] != pattern[i]) break;
                i -= 1;
            }
            if (i < 0)
            {
                found.Add(start);
                start += 1;
            }
            else
            {
                counter?.Count("shifts");
                start += shift.GetValueOrDefault(text[start + m - 1], m);
            }
        }
        return found;
    }

    public static readonly IReadOnlyDictionary<string, Search> Searches =
        new Dictionary<string, Search>
        {
            ["naive"] = NaiveSearch,
            ["Knuth–Morris–Pratt"] = KmpSearch,
            ["Rabin–Karp"] = (text, pattern, counter) => RabinKarp(text, pattern, counter: counter).Found,
            ["Boyer–Moore–Horspool"] = HorspoolSearch,
        };

    public static readonly string[] SearchOrder =
        ["naive", "Knuth–Morris–Pratt", "Rabin–Karp", "Boyer–Moore–Horspool"];

    /// <summary>English-like text, generated deterministically so the counts are reproducible.</summary>
    public static string ProseOf(int length)
    {
        string[] words =
        [
            "the", "algorithm", "is", "a", "procedure", "that", "halts", "and", "returns", "an",
            "answer", "to", "every", "question", "it", "was", "given", "about", "its", "input",
        ];
        var random = new Mulberry32(0x1234567);
        var parts = new List<string>();
        var size = 0;
        while (size < length)
        {
            var word = words[random.NextBelow(words.Length)];
            parts.Add(word);
            size += word.Length + 1;
        }
        return string.Join(" ", parts)[..length];
    }

    /// <summary>The worst case for the naive algorithm: a run of one character, with a different one at the end.</summary>
    public static (string Text, string Pattern) AdversarialText(int length, int patternLength)
    {
        if (patternLength > length) throw new TextException("a pattern longer than the text");
        return (new string('a', length), new string('a', patternLength - 1) + "b");
    }

    /// <summary>Where the four of them agree, which is the assertion every count rests on.</summary>
    public static bool AllAgree(string text, string pattern)
    {
        var results = SearchOrder.Select(name => string.Join(",", Searches[name](text, pattern, null))).ToHashSet();
        return results.Count == 1;
    }
}

import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter } from '../algorithms/cost'
import {
  SEARCHES,
  adversarialText,
  horspoolSearch,
  prefixFunction,
  proseOf,
  rabinKarp,
} from '../algorithms/strings'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'agreeHead'
  | 'agree1'
  | 'textLabel'
  | 'textProse'
  | 'textRun'
  | 'searchTable'
  | 'algorithmColumn'
  | 'comparisonsColumn'
  | 'otherColumn'
  | 'perCharColumn'
  | 'foundColumn'
  | 'agree2'
  | 'findingNaive'
  | 'findingNaiveBody'
  | 'kmpHead'
  | 'kmp1'
  | 'patternLabel'
  | 'prefixCaption'
  | 'indexRow'
  | 'characterRow'
  | 'borderRow'
  | 'kmp2'
  | 'kmpTable'
  | 'inputColumn'
  | 'lengthColumn'
  | 'kmpCostColumn'
  | 'ratioColumn'
  | 'naiveCostColumn'
  | 'kmp3'
  | 'findingKmp'
  | 'findingKmpBody'
  | 'horspoolHead'
  | 'horspool1'
  | 'lengthLabel'
  | 'readoutPattern'
  | 'readoutComparisons'
  | 'readoutPerChar'
  | 'readoutSkipped'
  | 'horspoolTitle'
  | 'horspoolSubtitle'
  | 'axisLength'
  | 'axisPerChar'
  | 'seriesHorspool'
  | 'seriesNaive'
  | 'horspool2'
  | 'findingHorspool'
  | 'findingHorspoolBody'
  | 'karpHead'
  | 'karp1'
  | 'modulusLabel'
  | 'readoutHits'
  | 'readoutFalse'
  | 'readoutVerified'
  | 'readoutUnverified'
  | 'karp2'
  | 'findingKarp'
  | 'findingKarpBody'
  | 'findingCurrency'
  | 'findingCurrencyBody'
  | 'closeHead'
  | 'close1'
  | 'close2'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'חיפוש מחרוזת בתוך מחרוזת הוא אולי הפעולה הנפוצה ביותר שמחשב מבצע: כל Ctrl+F, כל grep, כל שאילתה עם LIKE. הדרך המתבקשת לעשות את זה — להצמיד את התבנית לכל מקום אפשרי ולהשוות — עובדת מצוין על טקסט אמיתי, ונכשלת בגדול על קלט שמישהו אחר בחר.',
    intro2:
      'ארבעה אלגוריתמים כאן, וכל אחד מהם מגלם החלטה אחרת: לשלם מראש כדי לקבל הבטחה, לוותר על קריאת רוב הטקסט, או להחליף השוואות תווים באריתמטיקה — ולקבל תשובה שעלולה להיות שגויה.',
    agreeHead: 'קודם כול: כולם מסכימים',
    agree1:
      'לפני כל מדידה, ארבעת האלגוריתמים חייבים להחזיר בדיוק את אותן מופעים. בחרו טקסט וראו כמה זה עולה לכל אחד מהם.',
    textLabel: 'הטקסט',
    textProse: 'פרוזה (20 אלף תווים)',
    textRun: 'רצף של תו אחד (10 אלף)',
    searchTable: 'המחיר של אותה תשובה בדיוק',
    algorithmColumn: 'אלגוריתם',
    comparisonsColumn: 'השוואות תווים',
    otherColumn: 'פעולות אחרות',
    perCharColumn: 'השוואות לכל תו',
    foundColumn: 'מופעים',
    agree2:
      'עמודת המופעים זהה בכל השורות, ובלעדיה שאר הטבלה חסרת משמעות: אלגוריתם מהיר שמחזיר תשובה אחרת אינו אלגוריתם מהיר יותר.',
    findingNaive: 'החיפוש הנאיבי יקר פי 50 — ולא על קלט אקזוטי',
    findingNaiveBody:
      'על פרוזה החיפוש הנאיבי עולה 21,266 השוואות על פני 19,999 תווים — 1.06 לכל תו, כי באנגלית הלולאה הפנימית נכשלת כמעט תמיד בתו הראשון. על רצף של תו אחד באורך 10,000, עם תבנית באורך 100, הוא עולה 990,100 השוואות: 99 לכל תו. והקלט הזה אינו אקזוטי — הוא שדה מרופד באפסים, מסמך ריק, קובץ של רווחים. זו ההתנהגות הריבועית, והיא במרחק של העתק־הדבק אחד.',
    kmpHead: 'קנות׳–מוריס–פראט: המוצר הוא ההבטחה',
    kmp1:
      'קנות׳–מוריס–פראט מחשב מראש, לכל קידומת של התבנית, את אורך הקידומת הארוכה ביותר שהיא גם סיומת שלה. זו כל התובנה: כשהשוואה נכשלת, הטבלה אומרת כמה כבר ידוע ואיפה להמשיך — והמצביע בטקסט לעולם אינו חוזר אחורה.',
    patternLabel: 'התבנית',
    prefixCaption: 'פונקציית הקידומת',
    indexRow: 'מיקום',
    characterRow: 'תו',
    borderRow: 'קידומת שהיא גם סיומת',
    kmp2:
      'שימו לב ל־question: כולו אפסים. בתבנית שאין בה שום חזרה אין מה לנצל, וקנות׳–מוריס–פראט עליה מתנוון בדיוק לסריקה הנאיבית — וזה הדבר הנכון לעשות.',
    kmpTable: 'ההבטחה של 2n, נמדדת',
    inputColumn: 'קלט',
    lengthColumn: 'אורך התבנית',
    kmpCostColumn: 'השוואות (KMP)',
    ratioColumn: 'ביחס ל־n',
    naiveCostColumn: 'השוואות (נאיבי)',
    kmp3:
      'החסם הוא 2n, והמדידות נוחתות על 2.001n, 2.010n ו־2.100n. העודף מעל 2n הוא בדיוק ה־m השוואות של בניית הטבלה. על פרוזה היחס הוא 1.000n, כי טקסט בלי קידומות חוזרות לא מפעיל את הלולאה הפנימית בכלל.',
    findingKmp: 'על טקסט רגיל, קנות׳–מוריס–פראט כמעט ולא עדיף',
    findingKmpBody:
      'ציפיתי שהטבלה שמחושבת מראש תשתלם. על הפרוזה היא חוסכת 6 אחוזים — 20,006 השוואות מול 21,266 — ועל תבנית קצרה ונפוצה כמו the היא חוסכת 3 אחוזים. מה שקנות׳–מוריס–פראט קונה אינו מהירות במקרה הממוצע אלא היעדר מקרה גרוע, וההבדל בין השניים הוא פי 50 בדיוק כשמישהו אחר בוחר את הקלט. המקרה הממוצע כמעט ואינו מפריד בין השניים; המקרה הגרוע מפריד לחלוטין.',
    horspoolHead: 'בויר–מור–הורספול: לא קורא את רוב הטקסט',
    horspool1:
      'הורספול משווה מהסוף של התבנית אל ההתחלה, וכשהוא נכשל הוא מזיז את כל התבנית לפי התו שבו נכשל. אם התו הזה אינו מופיע בתבנית בכלל, אפשר לדלג על m תווים בבת אחת — בלי להסתכל עליהם.',
    lengthLabel: 'אורך התבנית',
    readoutPattern: 'התבנית',
    readoutComparisons: 'השוואות',
    readoutPerChar: 'לכל תו בטקסט',
    readoutSkipped: 'תווים שלא נקראו',
    horspoolTitle: 'השוואות לכל תו, לפי אורך התבנית',
    horspoolSubtitle: '50,000 תווים של פרוזה',
    axisLength: 'אורך התבנית',
    axisPerChar: 'השוואות לכל תו בטקסט',
    seriesHorspool: 'הורספול',
    seriesNaive: 'נאיבי',
    horspool2:
      'הקו היורד הוא התוצאה שאין דרך לנסח אותה בסימון אסימפטוטי. על 50,000 תווים, תבנית של 48 תווים עולה 4,754 השוואות — 0.095 לכל תו. האלגוריתם לא יכול היה להסתכל על רוב הטקסט, והוא עדיין נכון.',
    findingHorspool: 'תבנית ארוכה יותר נמצאת מהר יותר',
    findingHorspoolBody:
      'זה הפוך מכל אלגוריתם אחר בדף: ככל שהתבנית ארוכה יותר, הורספול עובד פחות. תו אחד עולה 1.000 השוואות לכל תו בטקסט, שניים עולים 0.535, שמונה עולים 0.236, ו־48 עולים 0.095. הסיבה היא שהתו שגורם לכישלון מזיז את התבנית רחוק יותר ככל שהתבנית ארוכה — וסיכוי גדול יותר שהוא כלל לא מופיע בה. מכאן גם הסיבה שהורספול חלש על אלפבית קטן: ברצף של תו אחד, כל תו מופיע בתבנית, ואין לאן לדלג.',
    karpHead: 'רבין–קארפ: מהיר, ויכול לטעות',
    karp1:
      'רבין–קארפ מגבב את החלון במקום להשוות אותו, ומעדכן את הגיבוב לחלון הבא בפעולה אחת. התוצאה היא פחות השוואות תווים מכל אלגוריתם אחר כאן — ותשובה שנכונה רק אם בודקים כל התאמת גיבוב תו־תו. בחרו מודולוס וראו מה קורה כשלא בודקים.',
    modulusLabel: 'המודולוס',
    readoutHits: 'התאמות גיבוב',
    readoutFalse: 'התאמות שגויות',
    readoutVerified: 'מדווח (עם בדיקה)',
    readoutUnverified: 'מדווח (בלי בדיקה)',
    karp2:
      'יש 182 מופעים אמיתיים. עם מודולוס של מיליארד ושבע, הגיבוב מתאים בדיוק 182 פעמים ואין בכלל התאמות שגויות; עם 1,009 הוא מתאים 230 פעמים; עם 13 הוא מתאים 1,704 פעמים, ו־1,522 מהן שגויות.',
    findingKarp: 'בלי בדיקה, רבין–קארפ מדווח 1,704 מופעים במקום 182',
    findingKarpBody:
      'הבדיקה תופסת כל אחת מההתאמות השגויות, ולכן היא דולקת כברירת מחדל. הגרסה בלי הבדיקה נשארה כאן כדי להראות מה המחיר של "זמן לינארי צפוי" כשהציפייה לא מתממשת. מימוש שמדלג על הבדיקה כי הגיבוב "מספיק טוב" הוא תוכנית נכונה בדיוק עד שמישהו בוחר את הקלט שלה. מה שכן נשמר הוא כיוון הטעות: התנגשות מוסיפה מופע שאינו קיים, והגיבוב המתגלגל לעולם אינו מפספס מופע קיים — פספוס כזה היה באג בעדכון, לא התנגשות.',
    findingCurrency: 'הספירה מחמיאה למי שמשלם במטבע השני',
    findingCurrencyBody:
      'זו המדידה שחושפת את כלי המדידה ולא את האלגוריתם. אם סופרים רק השוואות תווים, רבין–קארפ מנצח בגדול: 1,456 מול 21,266 של הנאיבי. אם סופרים את כל מה שהוא עושה, הוא מפסיד בגדול: 41,439 פעולות, כי כל אחד מ־19,991 החלונות עולה השוואת גיבוב ועדכון מתגלגל. שני המספרים נכונים ואף אחד מהם אינו התשובה. ספירה במטבע אחד מחמיאה לאלגוריתם שמשלם בשני, והדיווח ההוגן היחיד הוא שתי העמודות — ולכן הן שתיהן בטבלה למעלה.',
    closeHead: 'מה בעצם נבחר כאן',
    close1:
      'ארבעה אלגוריתמים, אותה תשובה, וארבע החלטות שונות לגמרי. הנאיבי אינו "גרוע": הוא הזול ביותר לכתוב, והוא מצוין עד שהקלט מגיע ממישהו אחר. קנות׳–מוריס–פראט קונה הבטחה ומשלם עליה גם כשאין בה צורך. הורספול הוא המהיר ביותר בפועל על טקסט אמיתי עם אלפבית גדול, ומאבד את היתרון בדיוק כשהאלפבית קטן. רבין–קארפ מחליף מטבע — ומרוויח יכולת שאין לאף אחד מהאחרים: אותו גיבוב מתגלגל מחפש אלף תבניות בו־זמנית במחיר של אחת.',
    close2:
      'ההחלטה אינה "מי הכי מהיר" אלא מי משלם במטבע שיש לכם, ומי נשבר על הקלט שאתם לא שולטים בו.',
  },
  en: {
    intro1:
      'Finding one string inside another may be the most-executed operation there is: every Ctrl+F, every grep, every LIKE query. The obvious way to do it — line the pattern up at each position and compare — is excellent on real text and catastrophic on input somebody else chose.',
    intro2:
      'Four algorithms here, each embodying a different decision: pay in advance for a guarantee, decline to read most of the text, or trade character comparisons for arithmetic and accept an answer that can be wrong.',
    agreeHead: 'First: they all agree',
    agree1:
      'Before any measurement, the four algorithms have to return exactly the same occurrences. Pick a text and see what that answer costs each of them.',
    textLabel: 'The text',
    textProse: 'Prose (20,000 characters)',
    textRun: 'A run of one character (10,000)',
    searchTable: 'The price of exactly the same answer',
    algorithmColumn: 'Algorithm',
    comparisonsColumn: 'Character comparisons',
    otherColumn: 'Other operations',
    perCharColumn: 'Comparisons per character',
    foundColumn: 'Occurrences',
    agree2:
      'The occurrences column is identical on every row, and without it the rest of the table means nothing: a fast algorithm that returns a different answer is not a faster algorithm.',
    findingNaive: 'The naive search costs 50 times as much — and not on exotic input',
    findingNaiveBody:
      'On prose the naive search costs 21,266 comparisons over 19,999 characters: 1.06 per character, because in English the inner loop almost always fails on the first character. On a 10,000-character run of one character, with a pattern of 100, it costs 990,100: 99 per character. And that input is not exotic — it is a zero-padded field, a blank document, a file of spaces. This is the quadratic behaviour, and it is one paste away.',
    kmpHead: 'Knuth–Morris–Pratt, whose product is a guarantee',
    kmp1:
      'Knuth–Morris–Pratt precomputes, for every prefix of the pattern, the length of the longest prefix that is also a suffix of it. That is the whole insight: when a comparison fails, the table says how much is already known and where to continue — and the pointer into the text never goes backwards.',
    patternLabel: 'The pattern',
    prefixCaption: 'The prefix function',
    indexRow: 'Position',
    characterRow: 'Character',
    borderRow: 'Prefix that is also a suffix',
    kmp2:
      'Look at "question": all zeroes. A pattern with no repetition in it has nothing to reuse, and Knuth–Morris–Pratt on it degenerates to exactly the naive scan — which is the right thing to do.',
    kmpTable: 'The 2n guarantee, measured',
    inputColumn: 'Input',
    lengthColumn: 'Pattern length',
    kmpCostColumn: 'Comparisons (KMP)',
    ratioColumn: 'Relative to n',
    naiveCostColumn: 'Comparisons (naive)',
    kmp3:
      'The bound is 2n, and the measurements land on 2.001n, 2.010n and 2.100n. The excess over 2n is exactly the m comparisons spent building the table. On prose the ratio is 1.000n, because a text without repeated prefixes never makes the inner loop run at all.',
    findingKmp: 'On ordinary text, Knuth–Morris–Pratt barely wins',
    findingKmpBody:
      'I expected the precomputed table to pay for itself. On the prose it saves 6 per cent — 20,006 comparisons against 21,266 — and on a short common pattern like "the" it saves 3 per cent. What Knuth–Morris–Pratt buys is not speed in the average case but the absence of a bad case, and the difference between the two is a factor of 50 exactly when somebody else chooses the input. The average case barely separates them; the worst case separates them completely.',
    horspoolHead: 'Boyer–Moore–Horspool, which does not read most of the text',
    horspool1:
      'Horspool compares from the end of the pattern backwards, and when it fails it shifts the whole pattern according to the character it failed on. If that character does not occur in the pattern at all, m characters can be skipped at once — without ever being looked at.',
    lengthLabel: 'Pattern length',
    readoutPattern: 'Pattern',
    readoutComparisons: 'Comparisons',
    readoutPerChar: 'Per text character',
    readoutSkipped: 'Characters never read',
    horspoolTitle: 'Comparisons per character, by pattern length',
    horspoolSubtitle: '50,000 characters of prose',
    axisLength: 'Pattern length',
    axisPerChar: 'Comparisons per text character',
    seriesHorspool: 'Horspool',
    seriesNaive: 'Naive',
    horspool2:
      'The falling line is the result no asymptotic statement can express. Over 50,000 characters, a 48-character pattern costs 4,754 comparisons — 0.095 per character. The algorithm cannot have looked at most of the text, and it is still correct.',
    findingHorspool: 'A longer pattern is found faster',
    findingHorspoolBody:
      'This is the opposite of every other algorithm on the page: the longer the pattern, the less work Horspool does. One character costs 1.000 comparisons per text character, two cost 0.535, eight cost 0.236, and 48 cost 0.095. The reason is that the character which caused the failure shifts the pattern further the longer the pattern is — and is likelier not to occur in it at all. That is also why Horspool is weak on a small alphabet: in a run of one character every character occurs in the pattern, and there is nowhere to skip to.',
    karpHead: 'Rabin–Karp, which is fast and can be wrong',
    karp1:
      'Rabin–Karp hashes the window instead of comparing it, and updates the hash for the next window in one operation. The result is fewer character comparisons than any other algorithm here — and an answer that is correct only if every hash match is then checked character by character. Pick a modulus and see what happens when it is not.',
    modulusLabel: 'The modulus',
    readoutHits: 'Hash matches',
    readoutFalse: 'False positives',
    readoutVerified: 'Reported (verified)',
    readoutUnverified: 'Reported (unverified)',
    karp2:
      'There are 182 real occurrences. With a modulus of 1,000,000,007 the hash matches exactly 182 times and there are no false positives at all; with 1,009 it matches 230 times; with 13 it matches 1,704 times, of which 1,522 are false.',
    findingKarp: 'Unverified, Rabin–Karp reports 1,704 occurrences where there are 182',
    findingKarpBody:
      'Verification catches every one of the false positives, which is why it is on by default. The version without it is kept here to show what "expected linear time" costs when the expectation fails. An implementation that skips the check because the hash is "good enough" is a correct program for exactly as long as nobody chooses its input. What does hold is the direction of the error: a collision adds an occurrence that is not there, and the rolling hash never misses one that is — a miss would be a bug in the update rather than a collision.',
    findingCurrency: 'A count in one currency flatters whoever pays in the other',
    findingCurrencyBody:
      'This is the measurement that exposes the instrument rather than the algorithm. Counting only character comparisons, Rabin–Karp wins outright: 1,456 against the naive loop’s 21,266. Counting everything it does, it loses outright: 41,439 operations, because every one of the 19,991 windows costs a hash comparison and a rolling update. Both numbers are right and neither is the answer. A count in one currency flatters the algorithm that spends the other one, and the only honest report is both columns — which is why both are in the table above.',
    closeHead: 'What is actually being chosen here',
    close1:
      'Four algorithms, one answer, four entirely different decisions. The naive one is not "bad": it is the cheapest to write, and it is excellent until the input comes from someone else. Knuth–Morris–Pratt buys a guarantee and pays for it even where none is needed. Horspool is the fastest in practice on real text over a large alphabet, and loses its advantage exactly when the alphabet is small. Rabin–Karp changes currency — and gains something none of the others has: the same rolling hash searches for a thousand patterns at once for the price of one.',
    close2:
      'The decision is not "which is fastest" but which one pays in the currency you have, and which one breaks on the input you do not control.',
  },
}

const PROSE = proseOf(20_000)
const LONG = proseOf(50_000)
const RUN = adversarialText(10_000, 100)

const PATTERNS = ['abcabcd', 'aaaa', 'ababcababd', 'question'] as const
type PatternChoice = (typeof PATTERNS)[number]

/** Kept as strings because the choice buttons are keyed by value; parsed back where used. */
const MODULI = ['1000000007', '1009', '101', '13'] as const
type Modulus = (typeof MODULI)[number]

/** Prefixes of one sentence of the generated prose, so a longer pattern is still a real one. */
const PHRASE = 'returns an answer to every question it was given'

const LENGTHS = [1, 2, 4, 8, 17, 28, 36, 48] as const

export default function StringsLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [which, setWhich] = useState<'prose' | 'run'>('prose')
  const [pattern, setPattern] = useState<PatternChoice>('ababcababd')
  const [length, setLength] = useState(8)
  const [modulus, setModulus] = useState<Modulus>('13')

  const rows = useMemo(() => {
    const text = which === 'prose' ? PROSE : RUN.text
    const needle = which === 'prose' ? 'question' : RUN.pattern
    return Object.entries(SEARCHES).map(([name, search]) => {
      const counter = new Counter()
      const found = search(text, needle, counter)
      const comparisons = counter.get('comparisons')
      return {
        name,
        comparisons,
        other: counter.total() - comparisons,
        perChar: comparisons / text.length,
        found: found.length,
      }
    })
  }, [which])

  const border = useMemo(() => prefixFunction(pattern), [pattern])

  const guarantee = useMemo(
    () =>
      [
        { label: 'aaa…b', ...adversarialText(10_000, 10) },
        { label: 'aaa…b', ...adversarialText(10_000, 100) },
        { label: 'aaa…b', ...adversarialText(10_000, 1000) },
        { label: 'prose', text: PROSE, pattern: 'question' },
      ].map((row) => {
        const kmpCounter = new Counter()
        const naiveCounter = new Counter()
        SEARCHES['Knuth–Morris–Pratt']!(row.text, row.pattern, kmpCounter)
        SEARCHES.naive!(row.text, row.pattern, naiveCounter)
        return {
          key: `${row.label}-${row.pattern.length}`,
          label: row.label,
          m: row.pattern.length,
          kmp: kmpCounter.total(),
          ratio: kmpCounter.total() / row.text.length,
          naive: naiveCounter.total(),
        }
      }),
    [],
  )

  const horspool = useMemo(() => {
    const needle = PHRASE.slice(0, length)
    const counter = new Counter()
    horspoolSearch(LONG, needle, counter)
    const comparisons = counter.get('comparisons')
    return {
      needle,
      comparisons,
      perChar: comparisons / LONG.length,
      skipped: LONG.length - comparisons,
    }
  }, [length])

  const horspoolCurve = useMemo(
    () =>
      LENGTHS.map((m) => {
        const counter = new Counter()
        horspoolSearch(LONG, PHRASE.slice(0, m), counter)
        return { m, perChar: counter.get('comparisons') / LONG.length }
      }),
    [],
  )

  const horspoolSeries: Series[] = [
    {
      name: copy.seriesHorspool,
      slot: 0,
      points: horspoolCurve.map((point) => ({ x: point.m, y: point.perChar })),
    },
    {
      name: copy.seriesNaive,
      slot: 1,
      points: horspoolCurve.map((point) => ({ x: point.m, y: 1 })),
    },
  ]

  const karp = useMemo(() => {
    const value = Number(modulus)
    const verified = rabinKarp(PROSE, 'question', { modulus: value })
    const unverified = rabinKarp(PROSE, 'question', { modulus: value, verify: false })
    return {
      hits: verified.hashHits,
      falsePositives: verified.falsePositives,
      verified: verified.found.length,
      unverified: unverified.found.length,
    }
  }, [modulus])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.agreeHead}</h2>
      <p>{copy.agree1}</p>

      <Controls>
        <Choices
          label={copy.textLabel}
          value={which}
          options={[
            { value: 'prose' as const, label: copy.textProse },
            { value: 'run' as const, label: copy.textRun },
          ]}
          onChange={setWhich}
        />
      </Controls>

      <DataTable
        caption={copy.searchTable}
        head={[
          copy.algorithmColumn,
          copy.comparisonsColumn,
          copy.otherColumn,
          copy.perCharColumn,
          copy.foundColumn,
        ]}
        rows={rows.map((row) => ({
          key: row.name,
          cells: [
            <Mono key="m">{row.name}</Mono>,
            row.comparisons.toLocaleString(locale),
            row.other.toLocaleString(locale),
            formatValue(row.perChar, 3, locale),
            row.found.toLocaleString(locale),
          ],
          numeric: [false, true, true, true, true],
        }))}
      />

      <p>{copy.agree2}</p>

      <Finding title={copy.findingNaive}>
        <p>{copy.findingNaiveBody}</p>
      </Finding>

      <h2>{copy.kmpHead}</h2>
      <p>{copy.kmp1}</p>

      <Controls>
        <Choices
          label={copy.patternLabel}
          value={pattern}
          options={PATTERNS.map((value) => ({ value, label: value }))}
          onChange={setPattern}
        />
      </Controls>

      <DataTable
        caption={copy.prefixCaption}
        head={[copy.indexRow, ...border.map((_, index) => index)]}
        rows={[
          {
            key: 'character',
            cells: [
              copy.characterRow,
              ...[...pattern].map((character, index) => <Mono key={index}>{character}</Mono>),
            ],
            numeric: [false, ...border.map(() => true)],
          },
          {
            key: 'border',
            cells: [copy.borderRow, ...border],
            numeric: [false, ...border.map(() => true)],
          },
        ]}
      />

      <p>{copy.kmp2}</p>

      <DataTable
        caption={copy.kmpTable}
        head={[
          copy.inputColumn,
          copy.lengthColumn,
          copy.kmpCostColumn,
          copy.ratioColumn,
          copy.naiveCostColumn,
        ]}
        rows={guarantee.map((row) => ({
          key: row.key,
          cells: [
            <Mono key="m">{row.label}</Mono>,
            row.m.toLocaleString(locale),
            row.kmp.toLocaleString(locale),
            formatValue(row.ratio, 3, locale),
            row.naive.toLocaleString(locale),
          ],
          numeric: [false, true, true, true, true],
        }))}
      />

      <p>{copy.kmp3}</p>

      <Finding title={copy.findingKmp}>
        <p>{copy.findingKmpBody}</p>
      </Finding>

      <h2>{copy.horspoolHead}</h2>
      <p>{copy.horspool1}</p>

      <Controls>
        <Slider
          label={copy.lengthLabel}
          value={length}
          min={1}
          max={PHRASE.length}
          step={1}
          onChange={setLength}
          display={String(length)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutPattern} value={horspool.needle} />
        <Readout label={copy.readoutComparisons} value={horspool.comparisons.toLocaleString(locale)} />
        <Readout label={copy.readoutPerChar} value={formatValue(horspool.perChar, 3, locale)} />
        <Readout label={copy.readoutSkipped} value={horspool.skipped.toLocaleString(locale)} />
      </Readouts>

      <LineChart
        title={copy.horspoolTitle}
        subtitle={copy.horspoolSubtitle}
        series={horspoolSeries}
        xLabel={copy.axisLength}
        yLabel={copy.axisPerChar}
        includeZero
        locale={locale}
        labels={labels}
      />

      <p>{copy.horspool2}</p>

      <Finding title={copy.findingHorspool}>
        <p>{copy.findingHorspoolBody}</p>
      </Finding>

      <h2>{copy.karpHead}</h2>
      <p>{copy.karp1}</p>

      <Controls>
        <Choices
          label={copy.modulusLabel}
          value={modulus}
          options={MODULI.map((value) => ({ value, label: Number(value).toLocaleString(locale) }))}
          onChange={setModulus}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutHits} value={karp.hits.toLocaleString(locale)} />
        <Readout label={copy.readoutFalse} value={karp.falsePositives.toLocaleString(locale)} />
        <Readout label={copy.readoutVerified} value={karp.verified.toLocaleString(locale)} />
        <Readout label={copy.readoutUnverified} value={karp.unverified.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.karp2}</p>

      <Finding title={copy.findingKarp}>
        <p>{copy.findingKarpBody}</p>
      </Finding>

      <Finding title={copy.findingCurrency}>
        <p>{copy.findingCurrencyBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
    </>
  )
}

import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter } from '../algorithms/cost'
import {
  OMEGA_BOUNDS,
  SSSP_RESULTS,
  dijkstraBuckets,
  dijkstraHeap,
  multiplyNaive,
  multiplyStrassen,
  operationsAt,
  randomMatrix,
  randomWeighted,
  sameMatrix,
} from '../algorithms/frontier'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'strassenHead'
  | 'strassen1'
  | 'sizeLabel'
  | 'cutoffLabel'
  | 'readoutNaive'
  | 'readoutStrassen'
  | 'readoutRatio'
  | 'readoutAgree'
  | 'yes'
  | 'no'
  | 'strassen2'
  | 'findingStrassen'
  | 'findingStrassenBody'
  | 'findingCutoff'
  | 'findingCutoffBody'
  | 'ladderHead'
  | 'ladder1'
  | 'ladderCaption'
  | 'yearColumn'
  | 'boundColumn'
  | 'whoColumn'
  | 'runColumn'
  | 'atMillionColumn'
  | 'ladder2'
  | 'findingLadder'
  | 'findingLadderBody'
  | 'findingClaim'
  | 'findingClaimBody'
  | 'ssspHead'
  | 'sssp1'
  | 'nodesLabel'
  | 'weightLabel'
  | 'readoutHeapOps'
  | 'readoutRelaxations'
  | 'readoutShare'
  | 'readoutBuckets'
  | 'sssp2'
  | 'crossTitle'
  | 'crossSubtitle'
  | 'axisWeight'
  | 'axisRatio'
  | 'seriesRatio'
  | 'seriesEven'
  | 'findingBuckets'
  | 'findingBucketsBody'
  | 'resultsHead'
  | 'results1'
  | 'resultsCaption'
  | 'resultBoundColumn'
  | 'noteColumn'
  | 'referenceColumn'
  | 'results2'
  | 'findingQuote'
  | 'findingQuoteBody'
  | 'closeHead'
  | 'close1'
  | 'close2'
  | 'close3'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'שתי תוצאות נושאות את הדף הזה, כל אחת חזית מסוג אחר. כפל מטריצות הוא הבעיה עם סולם השיפורים הארוך ביותר והפער הרחב ביותר בין תיאוריה למעשה: חמישים ושבע שנים של מעריכים יורדים, שמתוכם בדיוק אחד מישהו מריץ. מסלולים קצרים ביותר הם ההפך — בעיה שספרי הלימוד סגרו, שהתברר שאינה סגורה בכלל.',
    intro2:
      'מה שניתן למדוד כאן אינו החזית עצמה — איש אינו מממש אלגוריתם בשיטת הלייזר — אלא הדבר שהופך אותה למעניינת: הפער. שטראסן ממומש ונמדד מול הכפל הנאיבי, כי הוא היחיד שאי פעם הורץ. ועבודת הערמה של דייקסטרה נמדדת מול תור דליים, כי מחסום המיון הוא עובדה על השוואות, ולצאת מההשוואות זה לצאת מהמחסום.',
    strassenHead: 'שטראסן: שבעה כפלים במקום שמונה',
    strassen1:
      'שטראסן, 1969: מכפילים שתי מטריצות בגודל חצי שבע פעמים במקום שמונה, והמעריך יוצא log₂7 ≈ 2.807. הזיזו את הגודל ואת נקודת הנסיגה שבה האלגוריתם חוזר להגדרה.',
    sizeLabel: 'גודל המטריצה',
    cutoffLabel: 'נסיגה להגדרה מתחת ל־',
    readoutNaive: 'ההגדרה',
    readoutStrassen: 'שטראסן',
    readoutRatio: 'יחס',
    readoutAgree: 'אותה תשובה',
    yes: 'כן',
    no: 'לא',
    strassen2:
      'ספירת הכפלים של שטראסן היא 7^log₂n בדיוק — 343 ב־8, ו־823,543 ב־128, מול n³ של 512 ו־2,097,152. המעריך אינו קירוב אסימפטוטי כאן; הוא הספירה.',
    findingStrassen: 'המעריך נכון, והאלגוריתם איטי יותר עד n=32',
    findingStrassenBody:
      'זו המדידה שהופכת את "מהיר יותר אסימפטוטית" לביטוי שכדאי לחשוד בו. בספירת הכול, שטראסן טהור ב־n=16 עולה 15,271 פעולות מול 7,936 של ההגדרה — כמעט פי שניים — כי הוא מחליף 1,695 כפלים ב־9,030 חיבורים נוספים. גם מכוונן, הוא אינו מנצח את ההגדרה לפני n=32, ואז ב־7%. ב־128 הוא טוב ב־25%. מעריך של 2.807 מול 3 מבטיח יותר מזה — והיה מספק אותו, בגודל שהמדידה הזאת אינה מגיעה אליו.',
    findingCutoff: 'נקודת הנסיגה הטובה ביותר היא 8, בכל גודל שנמדד',
    findingCutoffBody:
      'לא 1, ולא הגדולה ביותר האפשרית. מתחת לגודל 8 החיבורים שהרקורסיה מוסיפה עולים יותר מהכפל שהיא חוסכת, ומעליו ההפך. כל מימוש אמיתי של שטראסן נסוג להגדרה בבלוקים קטנים מסיבה זו בדיוק — ושימו לב שהמספר 8 אינו נגזר כאן משום נוסחה, הוא פשוט נמדד.',
    ladderHead: 'סולם המעריכים, שרובו אינו עוסק בהרצת שום דבר',
    ladder1: 'כל שורה מתחת ל־2.8074 היא חסם על אלגוריתם שאיש מעולם לא הריץ.',
    ladderCaption: 'החסמים העליונים על ω, כפי שהתחום רושם אותם',
    yearColumn: 'שנה',
    boundColumn: 'ω מתחת ל־',
    whoColumn: 'מי',
    runColumn: 'ניתן להרצה',
    atMillionColumn: 'פעולות ב־n=10⁶',
    ladder2:
      'הקבועים החבויים בשיטת הלייזר גדולים מספיק כדי שגודל המעבר יעלה על מספר האטומים שאפשר לאחסן בהם את המטריצה. זה מה ש"גלקטי" מכנה.',
    findingLadder: 'שלושים ושש שנים של שיפורים שוות שישה אחוזים',
    findingLadderBody:
      'מ־2.3755 של קופרסמית׳–וינוגרד ב־1990 ל־2.371177 ב־2026, על מיליון כפול מיליון: 1.79×10¹⁴ פעולות יורדות ל־1.69×10¹⁴. שישה אחוזים, עבור תשעה שיפורים שפורסמו. העניין במאמרים האלה אינו החיסכון — הוא שכל אחד מהם הוא ראיה בשאלה אם ω = 2, וזו השאלה האמיתית. הפער שכן שווה משהו הוא דווקא הראשון: מעוקב לשטראסן הוא פי 14.3 במיליון, לפני שמגיעים לשאר הסולם בכלל.',
    findingClaim: 'ובנובמבר 2026 נטען ש־ω = 9/4 בדיוק — והטענה טרם נבדקה',
    findingClaimBody:
      'ויקיפדיה רושמת: "בשחרור המוני של כתבי יד מתמטיים ב־2026, OpenAI טענה להוכחה שפורמלה ב־Lean שלפיה מעריך כפל המטריצות הוא 9/4 = 2.25. הטענה טרם נבדקה (נכון לנובמבר 2026) על ידי מתמטיקאים מובילים." הטבלה למעלה אינה כוללת אותה, מהסיבה הזאת בדיוק, וגם הדף הזה לא. כך נראית חזית אמיתית: הדבר האחרון שקרה עדיין אינו ידוע אם קרה. חסם התחתון הטריוויאלי ω ≥ 2 עומד, והשאלה אם ω = 2 היא שאלה פתוחה מרכזית.',
    ssspHead: 'מסלולים קצרים: המחסום היה על השיטה ולא על הבעיה',
    sssp1:
      'זמן הריצה של דייקסטרה אינו באמת עוסק במרחקים. הזיזו את גודל הגרף ואת חסם המשקלים, והסתכלו מה היחס בין פעולות הערמה להרפיות.',
    nodesLabel: 'צמתים',
    weightLabel: 'המשקל המרבי',
    readoutHeapOps: 'השוואות בערמה',
    readoutRelaxations: 'הרפיות',
    readoutShare: 'חלק הערמה',
    readoutBuckets: 'דליים, ביחס לערמה',
    sssp2:
      'על גרף של 10,000 צמתים ו־39,997 קשתות דייקסטרה מבצע 39,173 הרפיות — אחת לכל קשת — ו־267,849 השוואות בערמה, שהן 87% מכל מה שהוא עושה. החסם O(m + n log n) הוא המחיר של הסדר, וזה החסם שהתוצאה של 2025 תקפה.',
    crossTitle: 'דליים חלקי ערמה, לפי חסם המשקלים',
    crossSubtitle: 'אותה תשובה בדיוק משתי השיטות; מתחת ל־1 פירושו שהדליים מנצחים',
    axisWeight: 'המשקל המרבי',
    axisRatio: 'דליים חלקי ערמה',
    seriesRatio: 'היחס',
    seriesEven: 'שוויון',
    findingBuckets: 'נקודת המעבר זזה ימינה ככל שהגרף גדל',
    findingBucketsBody:
      'אלגוריתם דייל אינו עושה שום השוואה: הדליים ממופתחים לפי מרחק, והצומת הבא נמצא בצעידה קדימה. ב־1,000 צמתים הדליים מפסיקים לנצח בין C=15 ל־C=20; ב־5,000 צמתים, בין C=25 ל־C=30. גרף גדול יותר נותן לתור הדליים *יותר* מרחב, כי מה שהוא נמנע ממנו הוא ה־log n שכל פעולת ערמה משלמת. המחסום שנשבר הוא מחסום של סידור מבוסס־השוואות, וכך נראית יציאה ממנו על גרף שאפשר להדפיס.',
    resultsHead: 'איפה זה עומד עכשיו',
    results1:
      'אף אחד מהאלגוריתמים האלה אינו ממומש כאן. לכתוב משהו שנראה כמו O(m log^(2/3) n) בדף לימוד היה שקר גרוע יותר מציטוט.',
    resultsCaption: 'מסלולים קצרים ביותר ממקור יחיד',
    resultBoundColumn: 'זמן ריצה',
    noteColumn: 'הערה',
    referenceColumn: 'מקור',
    results2:
      'שלושים ושמונה שנים עמד החסם O(m + n log n) כתשובה. התוצאה של 2025 — דטרמיניסטית, גרפים מכוונים, משקלים ממשיים — זכתה בפרס המאמר הטוב ביותר ב־STOC 2025. והמאמר האחרון בטבלה הוגש ב־25 בנובמבר 2026, כלומר לפני פחות מחודש.',
    findingQuote: 'התוצאה המהירה ביותר הידועה בת שלושה שבועות',
    findingQuoteBody:
      'O(m + n log log log n) בתוחלת, לגרפים לא מכוונים עם משקלים ממשיים אי־שליליים, במודל השוואה־וחיבור — חסם שהוא לינארי בכל פעם ש־m גדול מסדר n log log log n. ושימו לב ללוג המשולש: הוא אינו שם כדי להרשים אלא כי זה מה שנשאר. אותו מאמר גם נותן חתך מינימלי גלובלי מדויק ב־O(m + n) במקרה הגרוע. דף שמלמד אלגוריתמים ונכתב לפני שנתיים היה מציג את דייקסטרה כתשובה הסופית, כי במשך 38 שנים הוא היה.',
    closeHead: 'מה שהדף הזה בעצם מראה',
    close1:
      'שני סוגי חזית. באחד, הסולם ירד במשך חמישים ושבע שנים וכמעט שום דבר ממנו אינו ניתן להרצה — והשאלה האמיתית מעולם לא הייתה כמה פעולות חוסכים אלא אם ω = 2. בשני, בעיה שנחשבה סגורה נפתחה מחדש, והמחסום שנשבר לא היה על הבעיה אלא על ההנחה שצריך למיין את החזית.',
    close2:
      'הדבר המשותף הוא שבשני המקרים ההתקדמות באה מלשאול מה בדיוק נדרש. דייקסטרה ממיין את החזית במלואה כי ערמה היא מה שהיה בהישג יד, לא כי הבעיה דורשת זאת. ותור הדליים כאן מראה שזה אפשרי מאז 1969, אם המשקלים קטנים.',
    close3:
      'וזו גם הסיבה שהדף הזה מצטט ולא מממש, ושהטענה על 9/4 מופיעה כטענה. חזית אמיתית אינה רשימה של תוצאות; היא גבול שלא ידוע בדיוק איפה הוא עובר.',
  },
  en: {
    intro1:
      'Two results carry this page, each a frontier of a different kind. Matrix multiplication is the problem with the longest ladder of improvements and the widest gap between theory and practice: fifty-seven years of falling exponents, exactly one of which anybody runs. Single-source shortest paths is the opposite — a problem the textbooks had closed, which turned out not to be closed at all.',
    intro2:
      'What can be measured here is not the frontier itself — nobody implements a laser-method algorithm — but the thing that makes it interesting: the gap. Strassen is implemented and measured against the naive product, because it is the only one ever run. And Dijkstra’s heap work is measured against a bucket queue, because the sorting barrier is a fact about comparisons, and stepping outside comparisons steps outside the barrier.',
    strassenHead: 'Strassen: seven multiplications instead of eight',
    strassen1:
      'Strassen, 1969: multiply two half-size blocks seven times instead of eight, and the exponent comes out as log₂7 ≈ 2.807. Move the size, and the cutoff below which the algorithm falls back to the definition.',
    sizeLabel: 'Matrix size',
    cutoffLabel: 'Fall back to the definition below',
    readoutNaive: 'The definition',
    readoutStrassen: 'Strassen',
    readoutRatio: 'Ratio',
    readoutAgree: 'Same answer',
    yes: 'yes',
    no: 'no',
    strassen2:
      'Strassen’s multiplication count is 7^log₂n exactly — 343 at 8 and 823,543 at 128, against an n³ of 512 and 2,097,152. The exponent is not an asymptotic approximation here; it is the count.',
    findingStrassen: 'The exponent is right, and the algorithm is slower until n = 32',
    findingStrassenBody:
      'This is the measurement that makes "asymptotically faster" a phrase worth distrusting. Counting everything, pure Strassen at n = 16 costs 15,271 operations against the definition’s 7,936 — nearly twice as much — because it trades 1,695 multiplications for 9,030 extra additions. Even tuned, it does not beat the definition before n = 32, and then by 7%. At 128 it is 25% better. An exponent of 2.807 against 3 promises more than that, and would deliver it — at a size this measurement cannot reach.',
    findingCutoff: 'The best cutoff is 8, at every size measured',
    findingCutoffBody:
      'Not 1, and not the largest available. Below a block size of 8 the additions the recursion adds cost more than the multiplication it saves, and above it the reverse. Every real implementation of Strassen falls back to the definition on small blocks for exactly this reason — and note that the 8 here is not derived from any formula, it is simply measured.',
    ladderHead: 'The exponent ladder, most of which is not about running anything',
    ladder1: 'Every row below 2.8074 is a bound on an algorithm nobody has ever run.',
    ladderCaption: 'The upper bounds on ω, as the field records them',
    yearColumn: 'Year',
    boundColumn: 'ω below',
    whoColumn: 'Who',
    runColumn: 'Runnable',
    atMillionColumn: 'Operations at n=10⁶',
    ladder2:
      'The constants hidden in the laser method are large enough that the crossover size exceeds the number of atoms available to store the matrix in. That is what "galactic" names.',
    findingLadder: 'Thirty-six years of improvements are worth six per cent',
    findingLadderBody:
      'From Coppersmith–Winograd’s 2.3755 in 1990 to 2.371177 in 2026, at a million by a million: 1.79×10¹⁴ operations down to 1.69×10¹⁴. Six per cent, for nine published improvements. The interest in those papers is not the saving — it is that each one is evidence on whether ω = 2, which is the real question. The gap that *is* worth something is the first one: cubic to Strassen is a factor of 14.3 at a million, before any of the rest of the ladder is reached at all.',
    findingClaim: 'And in November 2026 it was claimed that ω = 9/4 exactly — unreviewed',
    findingClaimBody:
      'Wikipedia records: "In a 2026 bulk release of mathematical manuscripts, OpenAI claimed a proof formalized in Lean that the matrix multiplication exponent is 9/4=2.25. This claim has not yet (as of November 2026) been reviewed by leading mathematicians." The table above does not include it, for that reason, and neither does this page. That is what a real frontier looks like: the most recent thing that happened is not yet known to have happened. The trivial lower bound ω ≥ 2 stands, and whether ω = 2 remains a major open question.',
    ssspHead: 'Shortest paths: the barrier was on the method, not the problem',
    sssp1:
      'Dijkstra’s running time is not really about distances. Move the graph size and the weight bound, and watch the ratio between heap operations and relaxations.',
    nodesLabel: 'Nodes',
    weightLabel: 'Largest weight',
    readoutHeapOps: 'Heap comparisons',
    readoutRelaxations: 'Relaxations',
    readoutShare: 'Heap share',
    readoutBuckets: 'Buckets, against the heap',
    sssp2:
      'On a graph of 10,000 nodes and 39,997 edges Dijkstra performs 39,173 relaxations — one per edge — and 267,849 heap comparisons, which is 87% of everything it does. The O(m + n log n) bound is the price of the ordering, and that is the bound the 2025 result went after.',
    crossTitle: 'Buckets over heap, by weight bound',
    crossSubtitle: 'Exactly the same distances from both; below 1 means the buckets win',
    axisWeight: 'Largest weight',
    axisRatio: 'Buckets over heap',
    seriesRatio: 'The ratio',
    seriesEven: 'Even',
    findingBuckets: 'The crossover moves right as the graph grows',
    findingBucketsBody:
      'Dial’s algorithm makes no comparisons at all: buckets are indexed by distance and the next vertex is found by walking forward. At 1,000 nodes the buckets stop winning somewhere between C = 15 and C = 20; at 5,000 nodes, between C = 25 and C = 30. A larger graph gives the bucket queue *more* room, because what it is avoiding is the log n that every heap operation pays. The barrier being broken is a barrier of comparison-based ordering, and this is what stepping outside it looks like on a graph you can print.',
    resultsHead: 'Where this stands now',
    results1:
      'None of these algorithms is implemented here. Writing something that looks like O(m log^(2/3) n) in a teaching page would be a worse lie than a citation.',
    resultsCaption: 'Single-source shortest paths',
    resultBoundColumn: 'Running time',
    noteColumn: 'Note',
    referenceColumn: 'Reference',
    results2:
      'For thirty-eight years O(m + n log n) stood as the answer. The 2025 result — deterministic, directed graphs, real weights — won the best paper award at STOC 2025. And the last paper in the table was submitted on 25 November 2026, which is less than a month ago.',
    findingQuote: 'The fastest known result is three weeks old',
    findingQuoteBody:
      'O(m + n log log log n) expected, for undirected graphs with nonnegative real edge lengths, by a comparison–addition algorithm — a bound that is linear whenever m is at least of order n log log log n. Note the triple log: it is not there to impress, it is what was left. The same paper also gives exact global minimum cut in O(m + n) worst case. A page teaching algorithms written two years ago would have presented Dijkstra as the final answer, because for 38 years it was.',
    closeHead: 'What this page actually shows',
    close1:
      'Two kinds of frontier. In one, the ladder has been descending for fifty-seven years and almost none of it can be run — and the real question was never how many operations are saved but whether ω = 2. In the other, a problem believed closed was reopened, and the barrier broken was not on the problem but on the assumption that the frontier has to be sorted.',
    close2:
      'What they share is that in both cases the progress came from asking what is actually required. Dijkstra sorts the frontier completely because a heap was what came to hand, not because the problem demands it. And the bucket queue here shows that has been escapable since 1969, if the weights are small.',
    close3:
      'Which is also why this page cites rather than implements, and why the 9/4 claim appears as a claim. A real frontier is not a list of results; it is a boundary whose location is not exactly known.',
  },
}

const SIZES = [2, 4, 8, 16, 32, 64] as const
const WEIGHTS = [1, 5, 10, 15, 20, 30, 50, 100] as const

export default function FrontierLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [size, setSize] = useState(4)
  const [cutoff, setCutoff] = useState(3)
  const [nodes, setNodes] = useState(2000)
  const [weight, setWeight] = useState(10)

  const n = SIZES[size]!
  const blockCutoff = Math.min(2 ** cutoff, n)

  const product = useMemo(() => {
    const a = randomMatrix(n, 1)
    const b = randomMatrix(n, 2)
    const naive = new Counter()
    const strassen = new Counter()
    const expected = multiplyNaive(a, b, naive)
    const got = multiplyStrassen(a, b, blockCutoff, strassen)
    return {
      naive: naive.total(),
      strassen: strassen.total(),
      ratio: strassen.total() / naive.total(),
      agree: sameMatrix(got, expected),
    }
  }, [n, blockCutoff])

  const paths = useMemo(() => {
    const graph = randomWeighted(nodes, 4, weight, 5)
    const heap = new Counter()
    const buckets = new Counter()
    const byHeap = dijkstraHeap(graph, 0, heap)
    const byBuckets = dijkstraBuckets(graph, 0, weight, buckets)
    return {
      heap: heap.get('heap'),
      relaxations: heap.get('relaxations'),
      share: heap.get('heap') / heap.total(),
      ratio: buckets.total() / heap.total(),
      agree: byHeap.every((d, i) => d === byBuckets[i]),
    }
  }, [nodes, weight])

  const crossover = useMemo(
    () =>
      WEIGHTS.map((maxWeight) => {
        const graph = randomWeighted(2000, 4, maxWeight, 5)
        const heap = new Counter()
        const buckets = new Counter()
        dijkstraHeap(graph, 0, heap)
        dijkstraBuckets(graph, 0, maxWeight, buckets)
        return { maxWeight, ratio: buckets.total() / heap.total() }
      }),
    [],
  )

  const crossSeries: Series[] = [
    {
      name: copy.seriesRatio,
      slot: 0,
      points: crossover.map((row) => ({ x: row.maxWeight, y: row.ratio })),
    },
    {
      name: copy.seriesEven,
      slot: 1,
      points: crossover.map((row) => ({ x: row.maxWeight, y: 1 })),
    },
  ]

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.strassenHead}</h2>
      <p>{copy.strassen1}</p>

      <Controls>
        <Slider
          label={copy.sizeLabel}
          value={size}
          min={0}
          max={SIZES.length - 1}
          step={1}
          onChange={setSize}
          display={String(n)}
        />
        <Slider
          label={copy.cutoffLabel}
          value={cutoff}
          min={0}
          max={6}
          step={1}
          onChange={setCutoff}
          display={String(blockCutoff)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutNaive} value={product.naive.toLocaleString(locale)} />
        <Readout label={copy.readoutStrassen} value={product.strassen.toLocaleString(locale)} />
        <Readout label={copy.readoutRatio} value={formatValue(product.ratio, 3, locale)} />
        <Readout label={copy.readoutAgree} value={product.agree ? copy.yes : copy.no} />
      </Readouts>

      <p>{copy.strassen2}</p>

      <Finding title={copy.findingStrassen}>
        <p>{copy.findingStrassenBody}</p>
      </Finding>

      <Finding title={copy.findingCutoff}>
        <p>{copy.findingCutoffBody}</p>
      </Finding>

      <h2>{copy.ladderHead}</h2>
      <p>{copy.ladder1}</p>

      <DataTable
        caption={copy.ladderCaption}
        head={[
          copy.yearColumn,
          copy.boundColumn,
          copy.whoColumn,
          copy.runColumn,
          copy.atMillionColumn,
        ]}
        rows={OMEGA_BOUNDS.map((entry) => ({
          key: `${entry.year}-${entry.bound}`,
          cells: [
            <Mono key="y">{entry.year}</Mono>,
            <Mono key="b">{entry.bound}</Mono>,
            entry.who,
            entry.run ? copy.yes : copy.no,
            formatValue(operationsAt(1_000_000, entry.bound), 3, locale),
          ],
          numeric: [false, false, false, false, true],
        }))}
      />

      <p>{copy.ladder2}</p>

      <Finding title={copy.findingLadder}>
        <p>{copy.findingLadderBody}</p>
      </Finding>

      <Finding title={copy.findingClaim}>
        <p>{copy.findingClaimBody}</p>
      </Finding>

      <h2>{copy.ssspHead}</h2>
      <p>{copy.sssp1}</p>

      <Controls>
        <Slider
          label={copy.nodesLabel}
          value={nodes}
          min={500}
          max={5000}
          step={500}
          onChange={setNodes}
          display={nodes.toLocaleString(locale)}
        />
        <Slider
          label={copy.weightLabel}
          value={weight}
          min={1}
          max={60}
          step={1}
          onChange={setWeight}
          display={String(weight)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutHeapOps} value={paths.heap.toLocaleString(locale)} />
        <Readout label={copy.readoutRelaxations} value={paths.relaxations.toLocaleString(locale)} />
        <Readout label={copy.readoutShare} value={`${formatValue(100 * paths.share, 3, locale)}%`} />
        <Readout label={copy.readoutBuckets} value={formatValue(paths.ratio, 3, locale)} />
      </Readouts>

      <p>{copy.sssp2}</p>

      <LineChart
        title={copy.crossTitle}
        subtitle={copy.crossSubtitle}
        series={crossSeries}
        xLabel={copy.axisWeight}
        yLabel={copy.axisRatio}
        includeZero
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingBuckets}>
        <p>{copy.findingBucketsBody}</p>
      </Finding>

      <h2>{copy.resultsHead}</h2>
      <p>{copy.results1}</p>

      <DataTable
        caption={copy.resultsCaption}
        head={[
          copy.yearColumn,
          copy.resultBoundColumn,
          copy.whoColumn,
          copy.noteColumn,
          copy.referenceColumn,
        ]}
        rows={SSSP_RESULTS.map((entry) => ({
          key: String(entry.year),
          cells: [
            <Mono key="y">{entry.year}</Mono>,
            <Mono key="b">{entry.bound}</Mono>,
            entry.who,
            entry.note,
            <Mono key="r">{entry.reference}</Mono>,
          ],
          numeric: [false, false, false, false, false],
        }))}
      />

      <p>{copy.results2}</p>

      <Finding title={copy.findingQuote}>
        <p>{copy.findingQuoteBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
      <p>{copy.close3}</p>
    </>
  )
}

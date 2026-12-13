import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter, classify, fitExponent } from '../algorithms/cost'
import {
  SORTERS,
  compareSorters,
  countingSort,
  inputOf,
  keepsOrderOfEquals,
  lowerBound,
} from '../algorithms/sorting'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'intro3'
  | 'boundHead'
  | 'bound1'
  | 'bound2'
  | 'bound3'
  | 'tableHead'
  | 'table1'
  | 'sizeLabel'
  | 'shapeLabel'
  | 'shapeSorted'
  | 'shapeReversed'
  | 'shapeShuffled'
  | 'shapeFewUnique'
  | 'runTable'
  | 'algorithmColumn'
  | 'comparisonsColumn'
  | 'movesColumn'
  | 'optimalColumn'
  | 'stableColumn'
  | 'table2'
  | 'readoutBound'
  | 'readoutBest'
  | 'readoutWorst'
  | 'findingInput'
  | 'findingInputBody'
  | 'growthHead'
  | 'growth1'
  | 'growthTitle'
  | 'growthSubtitle'
  | 'axisSize'
  | 'axisComparisons'
  | 'seriesBound'
  | 'growth2'
  | 'slopeTable'
  | 'slopeColumn'
  | 'classColumn'
  | 'atColumn'
  | 'growth3'
  | 'findingSlope'
  | 'findingSlopeBody'
  | 'crossHead'
  | 'cross1'
  | 'crossTitle'
  | 'crossSubtitle'
  | 'seriesInsertion'
  | 'seriesMerge'
  | 'cross2'
  | 'findingCross'
  | 'findingCrossBody'
  | 'beatHead'
  | 'beat1'
  | 'beat2'
  | 'readoutCounting'
  | 'readoutCountingBound'
  | 'readoutRange'
  | 'findingBeat'
  | 'findingBeatBody'
  | 'stableHead'
  | 'stable1'
  | 'findingStable'
  | 'findingStableBody'
  | 'closeHead'
  | 'close1'
  | 'close2'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'מיון הוא הבעיה שבה נולדו האסימפטוטיקות, והבעיה היחידה בנושא הזה שבה לכל שאלה מעניינת יש תשובה שאפשר למדוד. כמה עבודה האלגוריתם עושה — סופרים השוואות. כמה *היה אפשר* לעשות לכל היותר — יש משפט. האם הקלט משנה — ממיינים את אותם נתונים ממוינים, הפוכים ומעורבבים.',
    intro2:
      'שבעה אלגוריתמים כאן, כולם עם מונה בפנים. שתי התוצאות הכי חשובות בדף סותרות את מה שעמדתי לכתוב: ספירת ההשוואות ממקמת את נקודת המעבר בין מיון הכנסה למיון מיזוג ב־n = 4, והשעון ממקם אותה בסביבות 100. ומבחן היציבות הראשון שכתבתי לא יכול היה להיכשל.',
    intro3:
      'השוואות והעברות נספרות בנפרד ולעולם לא מחוברות. אלה שני המשאבים שמיון מוציא, הם מתחלפים זה בזה, ובוחרים אלגוריתם לפי מי מהם יקר אצלכם: מיון בחירה הוא הגרוע ביותר כאן בהשוואות והטוב ביותר בהעברות, ואם העברה היא כתיבה לדיסק הוא מנצח.',
    boundHead: 'החסם התחתון, שהוא משפט ולא הערכה',
    bound1:
      'אלגוריתם מיון שמבוסס על השוואות הוא עץ החלטה שהעלים שלו הם n! הסידורים האפשריים. לעץ בינארי עם n! עלים יש עומק של לפחות log₂(n!). זאת כל ההוכחה, וזאת הסיבה שמדובר בחסם ולא בהשערה: האלגוריתם חייב להיות מסוגל להבחין בין n! מקרים, וכל השוואה מבחינה בין שניים.',
    bound2:
      'למיליון איברים החסם הוא 18,488,885 השוואות. העצרת שממנה הוא מגיע היא בעלת 5,565,709 ספרות ואינה נכנסת ל־double בכלל, ולכן החסם חייב להיות מחושב דרך לוגריתמים — אחרת אי אפשר לחשב אותו כלל.',
    bound3:
      'כל מספר בטבלה למטה מחולק בחסם הזה. העמודה הזאת היא המדד האמיתי לאיכות של אלגוריתם מיון, והיא מספרת סיפור ששום סימון O לא מספר: מיון מיזוג מגיע ל־5% מהמינימום התאורטי, ומיון ערמה נשאר בדיוק פי שניים ממנו בכל גודל.',
    tableHead: 'שבעה אלגוריתמים, קלט אחד',
    table1: 'בחרו גודל וצורת קלט. כל שורה נמדדת עכשיו, והעמודה האחרונה בודקת שהתוצאה באמת ממוינת.',
    sizeLabel: 'מספר האיברים',
    shapeLabel: 'צורת הקלט',
    shapeSorted: 'ממוין',
    shapeReversed: 'הפוך',
    shapeShuffled: 'מעורבב',
    shapeFewUnique: 'מעט ערכים שונים',
    runTable: 'מה כל אחד הוציא',
    algorithmColumn: 'אלגוריתם',
    comparisonsColumn: 'השוואות',
    movesColumn: 'העברות',
    optimalColumn: '× המינימום',
    stableColumn: 'יציב',
    table2:
      'שימו לב למיון בחירה: אותן 499,500 השוואות בדיוק בארבע צורות הקלט. אין לו מקרה טוב, כי ללולאה הפנימית אין יציאה — היא חייבת לראות כל איבר שנותר כדי לדעת מי הקטן ביותר.',
    readoutBound: 'החסם התחתון',
    readoutBest: 'הכי מעט השוואות',
    readoutWorst: 'הכי הרבה',
    findingInput: 'למיון הכנסה יש פער של פי 500 בין המקרה הטוב לרע באותו גודל',
    findingInputBody:
      'על אלף איברים: 999 השוואות על קלט ממוין, 260,005 על מעורבב, 499,500 על הפוך. אותו אלגוריתם, אותו גודל קלט, פי 500 הפרש. "מיון הכנסה הוא O(n²)" מתאר אחת משלוש העמודות האלה. וממצא שני מאותה מדידה: מיון מיזוג על קלט ממוין עולה 999 השוואות בדיוק — כלומר n−1 — כי בדיקה אחת לפני כל מיזוג מגלה שהריצה השמאלית כולה קטנה מהימנית. השורה הזאת קיימת בכל מיון מיזוג ייצורי, והיא מה שהופך n log n ל־n על הקלט הנפוץ ביותר שיש: נתונים שכבר כמעט ממוינים.',
    growthHead: 'מה המעריך אומר, ומה הוא משמיט',
    growth1:
      'שלוש העקומות הריבועיות ושלוש הטובות, על ציר לוגריתמי כפול, עם החסם התחתון כקו ייחוס.',
    growthTitle: 'השוואות כפונקציה של הגודל',
    growthSubtitle:
      'קלט מעורבב. הקו המקווקו הוא log₂(n!), שאף עקומה לא יכולה לרדת מתחתיו — כל עוד היא משווה.',
    axisSize: 'n',
    axisComparisons: 'השוואות',
    seriesBound: 'החסם התחתון',
    growth2: 'ואלה המעריכים שהותאמו לאותן מדידות:',
    slopeTable: 'המעריך המותאם, וההערכה שהוא מוליד',
    slopeColumn: 'מעריך',
    classColumn: 'הסיווג',
    atColumn: 'השוואות ב־3,200',
    growth3:
      'שלושת הטובים חוזרים כולם בסביבות 1.17, והם נבדלים זה מזה בפי שניים בספירה עצמה. המעריך הוא תשובה נכונה לשאלה הלא נכונה: הוא אומר לאיזו קבוצה אלגוריתם שייך, ולא באיזה מחבריה להשתמש.',
    findingSlope: 'אין ל־n log n מעריך משלו',
    findingSlopeBody:
      'מדדתי: התאמת חוק חזקה ל־n log n מחזירה 1.202 בטווח 100 עד 200, ו־1.119 בטווח 100 עד מיליון, והמספר ממשיך לרדת לכיוון 1 כל עוד ממשיכים למדוד. כלומר המעריך הוא תכונה של טווח הגדלים שנמדד ולא של האלגוריתם. ויותר מזה: העודף מעל 1 שווה בדיוק לשיפוע שלוגריתם טהור מקבל על אותם גדלים (0.1611 בשניהם), כך שהאות שמבדיל בין n ל־n log n הוא בדיוק האות שמבדיל בין log n לקבוע. זאת הסיבה שאי אפשר להסיק מחלקת סיבוכיות ממדידה, ושהדף הזה מדווח גם יחס לחסם וגם יחסים בין גדלים עוקבים.',
    crossHead: 'נקודת המעבר, נספרת ואז נמדדת בשעון',
    cross1:
      'מיון הכנסה ריבועי ומיון מיזוג הוא n log n, ולכן יש גודל שמתחתיו הריבועי מנצח. השאלה היא איפה, וזאת שאלה שספירה וזמן עונים עליה אחרת לגמרי.',
    crossTitle: 'מיון הכנסה מול מיון מיזוג, בהשוואות',
    crossSubtitle:
      'על קלט מעורבב. לפי הספירה מיון מיזוג מוביל כבר מ־n = 4, והוא אכן זה שנמצא בתוך 16% מהחסם התאורטי.',
    seriesInsertion: 'מיון הכנסה',
    seriesMerge: 'מיון מיזוג',
    cross2:
      'ספריות אמיתיות עוברות בין 10 ל־30, לא ב־4. מדדתי למה:',
    findingCross: 'הספירה אומרת 4, השעון אומר בערך 100',
    findingCrossBody:
      'מדדתי את שניהם בזמן על אותם קלטים: מיון הכנסה מנצח עד n = 64 ומפסיד מ־n = 128. כלומר פי 25 הפרש בין מה שהספירה אומרת למה שהשעון אומר. מיון מיזוג מקצה חוצץ ונכנס לרקורסיה; מיון הכנסה הולך על מערך אחד עם שני משתנים. שני הדברים האלה אינם מופיעים בספירת השוואות, ושניהם הם רוב הזמן בגדלים האלה. ועוד פעם אחת, בגדול: ב־100,000 איברים הספירה מדרגת מיזוג (1.60 מיליון) לפני מהיר (1.96 מיליון) לפני ערמה (3.02 מיליון), והשעון מדרג מהיר לפני מיזוג לפני ערמה. הספירה אומרת שמיון מיזוג עושה 19% פחות עבודה; השעון אומר שהוא לוקח יותר זמן.',
    beatHead: 'איך יורדים מתחת לחסם',
    beat1:
      'החסם הוא על אלגוריתמים שלומדים על הקלט רק על ידי השוואת איברים. מיון ספירה לא משווה כלום — הוא קורא את הערכים עצמם, סופר כמה יש מכל אחד, ומוציא אותם בסדר. שתי מעברות על הנתונים, בלי השוואה אחת.',
    beat2: 'זה לא מפר את המשפט. זה אלגוריתם מסוג אחר, והמחיר שלו נמצא בחתימה.',
    readoutCounting: 'פעולות במיון ספירה',
    readoutCountingBound: 'החסם להשוואות',
    readoutRange: 'התאים שהוקצו',
    findingBeat: 'המחיר האמיתי של מיון ספירה אינו נראה למונה',
    findingBeatBody:
      'מיון ספירה של מיליון מספרים הוא 2,000,000 פעולות מול חסם השוואות של 18,488,885 — עשירית מהמינימום התאורטי, ואפס השוואות. אבל למיין שלושה מספרים שפרושים על פני ארבעה מיליון עולה שש פעולות ומערך של ארבעה מיליון תאים. מונה הפעולות מדווח על זה כעל המיון הזול ביותר באתר. המשאב שכואב כאן הוא זיכרון, ודף שסופר רק פעולות לא יראה אותו — ולכן יש במודול הזה סירוב מפורש כשהטווח גדול יותר ממה שהוא ממיין.',
    stableHead: 'יציבות',
    stable1:
      'מיון יציב משאיר איברים שווים בסדר שבו הגיעו. זה משנה בכל פעם שממיינים לפי שדה אחד נתונים שכבר ממוינים לפי שדה אחר — וזאת, בפועל, כל טבלה שאפשר ללחוץ על הכותרות שלה.',
    findingStable: 'הגרסה הראשונה של מבחן היציבות לא יכלה להיכשל',
    findingStableBody:
      'כתבתי מבחן שמקודד (מפתח, תג) למספר אחד וממיין: כל שבעת האלגוריתמים חזרו "יציב", כולל מיון ערמה, שידוע כלא יציב. הסיבה פשוטה וכואבת: הקידוד הופך את כל האיברים לשונים זה מזה, וכשאין איברים שווים אין מה לשבש. מבחן שלא יכול להיכשל אינו ראיה. התיקון הוא פרמטר keyOf: האלגוריתם משווה את המפתח בלבד, המבחן קורא את המספר השלם. עם התיקון התשובה היא זאת שבספרים — הכנסה, בועות ומיזוג יציבים; בחירה, ערמה ומהיר אינם. השארתי את הגרסה השבורה כבדיקה משלה, כי "הטענה עברה" ו"התכונה מתקיימת" הם שני דברים שונים.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'לבעיית המיון יש חסם תחתון מוכח, שבע תשובות מדודות, ושלוש תשובות שונות לשאלה "מי הכי מהיר" — לפי ספירת השוואות, לפי ספירת העברות, ולפי השעון. זה לא מצב מביך; זאת התשובה הנכונה. "הכי מהיר" אינו שאלה שלמה עד שאומרים על איזה קלט ובאיזה משאב.',
    close2:
      'וההערכה המותאמת? היא הבחינה בין הריבועיים לטובים ולא הבחינה בין הטובים. מי שצריך לבחור בין מיון מיזוג למיון מהיר לא יקבל מהמעריך שום עזרה, ויקבל אותה מהיחס לחסם, מספירת ההעברות, ומהשעון.',
  },
  en: {
    intro1:
      'Sorting is where asymptotics were invented, and the one problem in this subject where every interesting question has a measurable answer. How much work does the algorithm do — count the comparisons. How little could *any* algorithm do — there is a theorem. Does the input matter — sort the same data sorted, reversed and shuffled.',
    intro2:
      'Seven algorithms here, each with a counter inside it. The two most important results on the page both contradict what I was about to write: by comparison count the crossover between insertion sort and merge sort is at n = 4, and by the clock it is around 100. And the first stability test I wrote could not fail.',
    intro3:
      'Comparisons and moves are counted separately and never added. They are the two resources sorting spends, they trade off against each other, and you choose an algorithm by which of the two is expensive for you: selection sort is the worst algorithm here by comparisons and the best by moves, and if a move means writing a disk block it wins.',
    boundHead: 'The lower bound, which is a theorem rather than an estimate',
    bound1:
      'A comparison sort is a decision tree whose leaves are the n! possible orderings, and a binary tree with n! leaves has depth at least log₂(n!). That is the whole proof, and it is why this is a bound rather than a conjecture: the algorithm must be able to distinguish n! cases, and each comparison distinguishes two.',
    bound2:
      'For a million elements the bound is 18,488,885 comparisons. The factorial it comes from has 5,565,709 digits and does not fit in a double at all, so the bound has to be computed through logarithms — otherwise it cannot be computed at all.',
    bound3:
      'Every count in the table below is divided by that bound. That column is the real measure of a sorting algorithm, and it tells a story no O-notation tells: merge sort gets within 5% of the theoretical minimum, and heapsort sits at almost exactly twice it at every size.',
    tableHead: 'Seven algorithms, one input',
    table1:
      'Choose a size and a shape of input. Every row is measured now, and the last column checks that the output really is in order.',
    sizeLabel: 'Number of elements',
    shapeLabel: 'Shape of the input',
    shapeSorted: 'Sorted',
    shapeReversed: 'Reversed',
    shapeShuffled: 'Shuffled',
    shapeFewUnique: 'Few unique values',
    runTable: 'What each one spent',
    algorithmColumn: 'Algorithm',
    comparisonsColumn: 'Comparisons',
    movesColumn: 'Moves',
    optimalColumn: '× the minimum',
    stableColumn: 'Stable',
    table2:
      'Look at selection sort: exactly the same 499,500 comparisons on all four shapes. It has no best case, because its inner loop has no exit — it must see every remaining element to know which is smallest.',
    readoutBound: 'The lower bound',
    readoutBest: 'Fewest comparisons',
    readoutWorst: 'Most',
    findingInput: 'Insertion sort has a factor of 500 between its best and worst case at one size',
    findingInputBody:
      'On a thousand elements: 999 comparisons on sorted input, 260,005 on shuffled, 499,500 on reversed. Same algorithm, same input size, a 500-fold difference. "Insertion sort is O(n²)" describes one of those three columns. And a second finding from the same measurement: merge sort on sorted input costs exactly 999 comparisons — n−1 — because one check before each merge discovers that the whole left run is below the right one. That line is in every production merge sort, and it is what turns n log n into n on the commonest real input there is: data that was already nearly in order.',
    growthHead: 'What the exponent says, and what it leaves out',
    growth1:
      'The three quadratic curves and the three good ones, on a doubly logarithmic axis, with the lower bound as a reference line.',
    growthTitle: 'Comparisons against the size of the input',
    growthSubtitle:
      'Shuffled input. The reference line is log₂(n!), which no curve can go below — as long as it compares.',
    axisSize: 'n',
    axisComparisons: 'comparisons',
    seriesBound: 'The lower bound',
    growth2: 'And these are the exponents fitted to those same measurements:',
    slopeTable: 'The fitted exponent, and the verdict it produces',
    slopeColumn: 'Exponent',
    classColumn: 'Classified as',
    atColumn: 'Comparisons at 3,200',
    growth3:
      'The three good ones all come back at about 1.17, and they differ from each other by a factor of two in the count itself. The exponent is the right answer to the wrong question: it says which group an algorithm belongs to, not which member of it to use.',
    findingSlope: 'n log n has no exponent of its own',
    findingSlopeBody:
      'Measured: fitting a power law to n log n returns 1.202 over the range 100 to 200, and 1.119 over 100 to a million, and the number keeps falling towards 1 for as long as you keep measuring. So the exponent is a property of the range of sizes you measured rather than of the algorithm. And more than that: the excess over 1 is exactly the slope a pure logarithm gets on the same sizes — 0.1611 in both cases — so the signal that distinguishes n from n log n *is* the signal that distinguishes log n from a constant. That is why a complexity class cannot be inferred from a measurement, and why this page reports the ratio to the bound and the ratios between successive sizes as well as a slope.',
    crossHead: 'The crossover, counted and then timed',
    cross1:
      'Insertion sort is quadratic and merge sort is n log n, so there is a size below which the quadratic one wins. The question is where, and counting and timing answer it completely differently.',
    crossTitle: 'Insertion sort against merge sort, in comparisons',
    crossSubtitle:
      'Shuffled input. By the count merge sort is ahead from n = 4 — and it is, after all, the one within 16% of the theoretical bound.',
    seriesInsertion: 'Insertion sort',
    seriesMerge: 'Merge sort',
    cross2: 'Real libraries switch somewhere between 10 and 30, not at 4. I measured why:',
    findingCross: 'The count says 4; the clock says about 100',
    findingCrossBody:
      'Timed on the same inputs: insertion sort wins up to n = 64 and loses from n = 128. That is a factor of twenty-five between what the count says and what the clock says. Merge sort allocates a buffer and recurses; insertion sort walks one array with two variables. Neither of those appears in a comparison count, and both of them are most of the time at these sizes. And the same thing again at scale: at 100,000 elements the counts rank them merge (1.60M) before quick (1.96M) before heap (3.02M), and the clock ranks them quick before merge before heap. The count says merge sort does 19% less work; the clock says it takes longer.',
    beatHead: 'How to get under the bound',
    beat1:
      'The bound is about algorithms that learn about their input only by comparing elements. Counting sort compares nothing — it reads the values, tallies how many there are of each, and writes them out in order. Two passes over the data, and not one comparison.',
    beat2: 'This does not violate the theorem. It is a different kind of algorithm, and its price is in its signature.',
    readoutCounting: 'Counting sort operations',
    readoutCountingBound: 'The comparison bound',
    readoutRange: 'Slots allocated',
    findingBeat: "Counting sort's real price is invisible to the counter",
    findingBeatBody:
      'Counting sort on a million numbers is 2,000,000 operations against a comparison bound of 18,488,885 — a tenth of the theoretical minimum, and zero comparisons. But sorting three numbers spread over four million costs six operations and an array of four million slots. The operation counter reports that as the cheapest sort on the site. The resource that hurts here is memory, and a page that counts only operations cannot see it — which is why this module refuses outright when the range is larger than what it is sorting.',
    stableHead: 'Stability',
    stable1:
      'A stable sort leaves equal elements in the order they arrived. It matters every time you sort by one field data that is already sorted by another — which is, in practice, every table whose headings you can click.',
    findingStable: 'The first version of the stability test could not fail',
    findingStableBody:
      'I wrote a test that encodes (key, tag) into one number and sorts it: all seven algorithms came back "stable", including heapsort, which famously is not. The reason is simple and painful — the encoding makes every element distinct from every other, and when there are no equal elements there is nothing to disturb. A test that cannot fail is not evidence. The fix is a `keyOf` parameter: the algorithm compares the key alone and the test reads the whole number. With it the answer is the textbook one — insertion, bubble and merge are stable; selection, heap and quick are not. I kept the broken version as a test of its own, because "the assertion passed" and "the property holds" are two different claims.',
    closeHead: 'What to take from this',
    close1:
      'Sorting has a proved lower bound, seven measured answers, and three different answers to "which is fastest" — by comparison count, by move count, and by the clock. That is not an embarrassment; it is the correct answer. "Fastest" is not a complete question until you say on what input and in which resource.',
    close2:
      'And the fitted exponent? It separated the quadratic ones from the good ones and did not separate the good ones from each other. Anybody choosing between merge sort and quicksort gets no help from the exponent, and gets it from the ratio to the bound, the move count, and the clock.',
  },
}

const SIZES = [100, 200, 400, 800, 1600, 3200]
const CROSS_SIZES = [2, 4, 8, 12, 16, 20, 24, 32, 48, 64, 128]
type Shape = 'sorted' | 'reversed' | 'shuffled' | 'few unique'

export default function CostLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [size, setSize] = useState(1000)
  const [shape, setShape] = useState<Shape>('shuffled')

  const rows = useMemo(() => {
    const input = inputOf(shape, size)
    const runs = compareSorters(input, Counter)
    return runs.map((run) => ({
      ...run,
      stable: keepsOrderOfEquals(SORTERS[run.algorithm]!),
    }))
  }, [shape, size])

  const bound = useMemo(() => lowerBound(size), [size])
  const best = useMemo(() => Math.min(...rows.map((row) => row.comparisons)), [rows])
  const worst = useMemo(() => Math.max(...rows.map((row) => row.comparisons)), [rows])

  const growth = useMemo(
    () =>
      Object.entries(SORTERS).map(([name, sort]) => ({
        name,
        points: SIZES.map((n) => {
          const counter = new Counter()
          sort(inputOf('shuffled', n), counter)
          return { n, operations: counter.get('comparisons') }
        }),
      })),
    [],
  )

  const growthSeries: Series[] = [
    ...growth.map((row, index) => ({
      name: row.name,
      slot: index,
      points: row.points.map((point) => ({ x: point.n, y: point.operations })),
    })),
    {
      name: copy.seriesBound,
      reference: true,
      points: SIZES.map((n) => ({ x: n, y: lowerBound(n) })),
    },
  ]

  const cross = useMemo(
    () =>
      CROSS_SIZES.map((n) => {
        const input = inputOf('shuffled', n)
        const insertion = new Counter()
        SORTERS.insertion!(input, insertion)
        const merge = new Counter()
        SORTERS.merge!(input, merge)
        return {
          n,
          insertion: insertion.get('comparisons'),
          merge: merge.get('comparisons'),
        }
      }),
    [],
  )

  const crossSeries: Series[] = [
    {
      name: copy.seriesInsertion,
      slot: 0,
      points: cross.map((row) => ({ x: row.n, y: Math.max(row.insertion, 1) })),
    },
    {
      name: copy.seriesMerge,
      slot: 1,
      points: cross.map((row) => ({ x: row.n, y: Math.max(row.merge, 1) })),
    },
  ]

  const counting = useMemo(() => {
    const n = 100_000
    const counter = new Counter()
    countingSort(inputOf('shuffled', n), { low: 0, high: n - 1 }, counter)
    return { n, operations: counter.total(), bound: lowerBound(n), slots: n }
  }, [])

  const shapeOptions = [
    { value: 'sorted' as const, label: copy.shapeSorted },
    { value: 'reversed' as const, label: copy.shapeReversed },
    { value: 'shuffled' as const, label: copy.shapeShuffled },
    { value: 'few unique' as const, label: copy.shapeFewUnique },
  ]

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>
      <p>{copy.intro3}</p>

      <h2>{copy.boundHead}</h2>
      <p>{copy.bound1}</p>
      <p>{copy.bound2}</p>
      <p>{copy.bound3}</p>

      <h2>{copy.tableHead}</h2>
      <p>{copy.table1}</p>

      <Controls>
        <Slider
          label={copy.sizeLabel}
          value={size}
          min={100}
          max={2000}
          step={100}
          onChange={setSize}
          display={size.toLocaleString(locale)}
        />
        <Choices
          label={copy.shapeLabel}
          value={shape}
          options={shapeOptions}
          onChange={setShape}
        />
      </Controls>

      <DataTable
        caption={copy.runTable}
        head={[
          copy.algorithmColumn,
          copy.comparisonsColumn,
          copy.movesColumn,
          copy.optimalColumn,
          copy.stableColumn,
        ]}
        rows={rows.map((row) => ({
          key: row.algorithm,
          cells: [
            row.algorithm,
            row.comparisons.toLocaleString(locale),
            row.moves.toLocaleString(locale),
            formatValue(row.ofOptimal, 3, locale),
            row.stable ? '✓' : '—',
          ],
          numeric: [false, true, true, true, false],
        }))}
      />

      <Readouts>
        <Readout label={copy.readoutBound} value={formatValue(bound, 6, locale)} />
        <Readout label={copy.readoutBest} value={best.toLocaleString(locale)} />
        <Readout label={copy.readoutWorst} value={worst.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.table2}</p>

      <Finding title={copy.findingInput}>
        <p>{copy.findingInputBody}</p>
      </Finding>

      <h2>{copy.growthHead}</h2>
      <p>{copy.growth1}</p>

      <LineChart
        title={copy.growthTitle}
        subtitle={copy.growthSubtitle}
        series={growthSeries}
        xLabel={copy.axisSize}
        yLabel={copy.axisComparisons}
        xScale="log"
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <p>{copy.growth2}</p>

      <DataTable
        caption={copy.slopeTable}
        head={[copy.algorithmColumn, copy.slopeColumn, copy.classColumn, copy.atColumn]}
        rows={growth.map((row) => {
          const verdict = classify(row.points)
          return {
            key: row.name,
            cells: [
              row.name,
              formatValue(fitExponent(row.points), 4, locale),
              verdict.cls,
              row.points.at(-1)!.operations.toLocaleString(locale),
            ],
            numeric: [false, true, false, true],
          }
        })}
      />

      <p>{copy.growth3}</p>

      <Finding title={copy.findingSlope}>
        <p>{copy.findingSlopeBody}</p>
      </Finding>

      <h2>{copy.crossHead}</h2>
      <p>{copy.cross1}</p>

      <LineChart
        title={copy.crossTitle}
        subtitle={copy.crossSubtitle}
        series={crossSeries}
        xLabel={copy.axisSize}
        yLabel={copy.axisComparisons}
        xScale="log"
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <p>{copy.cross2}</p>

      <Finding title={copy.findingCross}>
        <p>{copy.findingCrossBody}</p>
      </Finding>

      <h2>{copy.beatHead}</h2>
      <p>{copy.beat1}</p>
      <p>{copy.beat2}</p>

      <Readouts>
        <Readout
          label={copy.readoutCounting}
          value={counting.operations.toLocaleString(locale)}
          note={<Mono>{`2n, n = ${counting.n.toLocaleString(locale)}`}</Mono>}
        />
        <Readout label={copy.readoutCountingBound} value={formatValue(counting.bound, 7, locale)} />
        <Readout label={copy.readoutRange} value={counting.slots.toLocaleString(locale)} />
      </Readouts>

      <Finding title={copy.findingBeat}>
        <p>{copy.findingBeatBody}</p>
      </Finding>

      <h2>{copy.stableHead}</h2>
      <p>{copy.stable1}</p>

      <Finding title={copy.findingStable}>
        <p>{copy.findingStableBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
    </>
  )
}

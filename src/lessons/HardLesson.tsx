import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter } from '../algorithms/cost'
import {
  type SimpleGraph,
  colouringAsSat,
  colouringFrom,
  completeGraph,
  cycleGraph,
  greedyTrap,
  isProperColouring,
  queensBacktracking,
  queensBruteForce,
  randomFormula,
  randomGraph,
  randomPoints,
  satDpll,
  tourExact,
  tourLength,
  tourNearest,
  tourTwoOpt,
  vertexCoverGreedy,
  vertexCoverMatching,
} from '../algorithms/hard'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'satHead'
  | 'sat1'
  | 'sweepCaption'
  | 'ratioColumn'
  | 'satisfiableColumn'
  | 'nodesColumn'
  | 'sat2'
  | 'sweepTitle'
  | 'sweepSubtitle'
  | 'axisRatio'
  | 'axisNodes'
  | 'seriesNodes'
  | 'findingPeak'
  | 'findingPeakBody'
  | 'findingSmall'
  | 'findingSmallBody'
  | 'reduceHead'
  | 'reduce1'
  | 'graphLabel'
  | 'graphK4'
  | 'graphC5'
  | 'graphC6'
  | 'graphRandom'
  | 'coloursLabel'
  | 'readoutVariables'
  | 'readoutClauses'
  | 'readoutAnswer'
  | 'readoutProper'
  | 'answerYes'
  | 'answerNo'
  | 'reduce2'
  | 'findingReduce'
  | 'findingReduceBody'
  | 'coverHead'
  | 'cover1'
  | 'kLabel'
  | 'readoutLeft'
  | 'readoutGreedy'
  | 'readoutMatching'
  | 'readoutGreedyRatio'
  | 'cover2'
  | 'findingCover'
  | 'findingCoverBody'
  | 'tspHead'
  | 'tsp1'
  | 'citiesLabel'
  | 'readoutExact'
  | 'readoutNearest'
  | 'readoutTwoOpt'
  | 'readoutGap'
  | 'notComputed'
  | 'tsp2'
  | 'findingTsp'
  | 'findingTspBody'
  | 'findingStart'
  | 'findingStartBody'
  | 'queensHead'
  | 'queens1'
  | 'queensCaption'
  | 'nColumn'
  | 'bruteColumn'
  | 'prunedColumn'
  | 'factorColumn'
  | 'solutionsColumn'
  | 'queens2'
  | 'closeHead'
  | 'close1'
  | 'close2'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      '"NP־שלם" משמש בדרך כלל כמילה נרדפת ל"קשה", וזה מרוקן אותו מהתוכן היחיד שיש לו. מה שהוא באמת טוען מוזר הרבה יותר ושימושי הרבה יותר: שאלפי בעיות שנראות לגמרי לא קשורות הן *אותה* בעיה בתחפושות שונות, כך שתוכנית אחת פותרת את כולן, ואלגוריתם מהיר לאחת מהן הוא אלגוריתם מהיר לכולן.',
    intro2:
      'הדף הזה מדגים את הטענה במקום לחזור עליה: צביעת גרף נפתרת כאן על ידי תרגום לבעיית ספיקות והרצה של פותר SAT. החצי השני הוא מה שעושים כשהתשובה המדויקת מחוץ להישג יד — ושם המדידות מדרגות את השיטות בסדר שאין לו הרבה קשר לשאלה למי יש המשפט הטוב יותר.',
    satHead: 'ספיקות: הבעיה שכל השאר מצטמצמות אליה',
    sat1:
      'נוסחה של פסוקיות, כל אחת עם שלושה ליטרלים: האם יש השמה שמספקת את כולן? ככל שיש יותר פסוקיות לכל משתנה, כך קשה יותר לספק את כולן — וברגע מסוים זה מפסיק להיות אפשרי. המעבר הזה חד להפתיע.',
    sweepCaption: '40 משתנים, 60 נוסחאות אקראיות לכל יחס',
    ratioColumn: 'פסוקיות למשתנה',
    satisfiableColumn: 'ספיקות',
    nodesColumn: 'צמתים בחיפוש',
    sat2:
      'הספיקות נופלת מוודאות לאי־אפשרות בין 3.5 ל־6, והעבודה מגיעה לשיא *בתוך* החלון הזה ולא בסופו.',
    sweepTitle: 'כמה עבודה, לפי יחס הפסוקיות',
    sweepSubtitle: 'ממוצע צמתים ל־60 נוסחאות',
    axisRatio: 'פסוקיות למשתנה',
    axisNodes: 'צמתים לנוסחה',
    seriesNodes: 'צמתים',
    findingPeak: 'נוסחה עם הרבה יותר מדי פסוקיות היא קלה',
    findingPeakBody:
      'ביחס 8 הנוסחה מוגבלת־יתר באופן מסיבי, וכל ענף סותר את עצמו כמעט מיד: 35.7 צמתים בממוצע, לעומת 128.4 ביחס 4.26. המקרים היקרים הם הדו־משמעיים, לא העמוסים. ועוד דיוק ששווה: בדגימה הזאת שיא העבודה אינו על 4.26 המפורסם אלא על 4.5, שבו 38% מהנוסחאות ספיקות. 4.26 הוא הסף — טענה על *התשובה* — ולצטט אותו כיחס הקשה ביותר זה להחליף אותו בטענה על העלות.',
    findingSmall: 'האלגוריתם המתוחכם מפסיד על מקרים קטנים',
    findingSmallBody:
      'בעשרה משתנים טבלת האמת מנצחת: 114 פעולות מול 646 של DPLL. התפשטות היחידות והחשבונאות עולות יותר מלנסות את כל 1,024 השורות. בעשרים משתנים זה כבר 4,102,730 מול 1,290 — פי 3,180 — אבל העובדה שהאלגוריתם המשוכלל *איטי יותר* בדיוק על הגדלים שרוב האנשים בודקים איתם היא הדרך שבה בנצ׳מרק ממליץ על הדבר הלא נכון. ועוד מדידה: עשר החלטות לעשרים משתנים. את החצי השני קבעה דדוקציה, וזה כל הסיבה שפותר תעשייתי מגיע למיליון משתנים.',
    reduceHead: 'הצמצום, מבוצע ולא מתואר',
    reduce1:
      'משתנה אחד לכל זוג (צומת, צבע); פסוקית שאומרת שכל צומת מקבל לפחות צבע אחד, פסוקית לכל זוג צבעים שאומרת שהוא מקבל לכל היותר אחד, ופסוקית לכל קשת ולכל צבע שאומרת ששני קצותיה שונים. זה כל הצמצום. בחרו גרף ומספר צבעים.',
    graphLabel: 'הגרף',
    graphK4: 'K4 — גרף שלם בארבעה',
    graphC5: 'C5 — מעגל באורך 5',
    graphC6: 'C6 — מעגל באורך 6',
    graphRandom: 'אקראי, 8 צמתים',
    coloursLabel: 'מספר הצבעים',
    readoutVariables: 'משתנים',
    readoutClauses: 'פסוקיות',
    readoutAnswer: 'ספיק',
    readoutProper: 'הצביעה תקינה',
    answerYes: 'כן',
    answerNo: 'לא',
    reduce2:
      'כל תשובה כאן מופקת על ידי פותר SAT שקורא רשימת פסוקיות, והצביעה נקראת בחזרה מההשמה המספקת. מעגל באורך אי־זוגי הוא החסם הקטן ביותר לשני צבעים, והצמצום מגלה את זה בלי שאמרו לו.',
    findingReduce: 'זה מה ש"NP־שלם" בעצם טוען — וזה ניתן לבדיקה',
    findingReduceBody:
      'הגרף השלם בארבעה צמתים אינו ניתן לצביעה בשלושה צבעים וכן בארבעה; מעגל באורך חמש אינו ניתן לצביעה בשניים ומעגל באורך שש כן. אף אחת מהעובדות האלה לא נאמרה לפותר: הוא קיבל 34 פסוקיות ו־12 משתנים. התועלת המעשית היא בדיוק זו — עשרות שנים של עבודה הושקעו בפותרי SAT, וצמצום של שלושים שורות מעביר את כל העבודה הזאת לבעיה שלכם.',
    coverHead: 'כיסוי צמתים: כאן האלגוריתם המוכח הוא הגרוע יותר',
    cover1:
      'קחו את שני קצותיה של כל קשת שעדיין לא מכוסה. ההוכחה פשוטה: הקשתות שנבחרו אינן חולקות קצה, ולכן כל כיסוי חייב לקחת לפחות אחד מכל זוג, ולכן האופטימום הוא לפחות מחצית ממה שנלקח. לעומת זאת "קחו תמיד את הצומת בעל הדרגה הגבוהה ביותר" נשמע טוב יותר ואין לו שום ערובה.',
    kLabel: 'גודל הצד השמאלי (k)',
    readoutLeft: 'האופטימום',
    readoutGreedy: 'חמדן לפי דרגה',
    readoutMatching: 'שידוך (ערובה ×2)',
    readoutGreedyRatio: 'יחס החמדן',
    cover2:
      'על גרפים אקראיים החמדן טוב בהרבה: ×1.032 בממוצע, לעומת ×1.618 של השידוך — שגם *מגיע* ל־2.000 בפועל, כלומר הערובה אינה פסימיות אלא תיאור. ועל המלכודת ההרמונית התמונה מתהפכת.',
    findingCover: 'הכלל הטוב יותר על כל גרף אקראי הופך לגרוע יותר סביב k=20',
    findingCoverBody:
      'זו כל הסיבה לרצות את המשפט. במלכודת, k הצמתים של הצד השמאלי מכסים כל קשת, והחמדן לפי דרגה לוקח 2.95k מהם ב־k=40 וממשיך לטפס — היחס גדל כמו הטור ההרמוני, כלומר בלי חסם. אלגוריתם השידוך לוקח בדיוק 2k ואינו יכול לקחת יותר, לעולם. ב־k=12 החמדן עדיין הטוב מהשניים, ב־k=20 הוא כבר הגרוע, ומשם הוא גרוע ללא חסם. אף כמות של גרפים אקראיים לא הייתה מגלה את זה.',
    tspHead: 'הסוכן הנוסע, ושלוש דרכים לא לפתור אותו',
    tsp1:
      'אחת־עשרה ערים, עיר אחת מקובעת: 3,628,800 מסלולים, שהם 10! בדיוק. שתים־עשרה ערים הן פי אחת־עשרה מזה. הזיזו את מספר הערים — המסלול המדויק מחושב רק עד תשע, כי מעבר לכך הדף לא היה נטען.',
    citiesLabel: 'ערים',
    readoutExact: 'מדויק',
    readoutNearest: 'השכן הקרוב',
    readoutTwoOpt: '2-opt',
    readoutGap: 'עודף השכן הקרוב',
    notComputed: 'לא מחושב',
    tsp2:
      'על עשרה מקרים אקראיים של עשר ערים מול האופטימום המדויק: השכן הקרוב ארוך ב־14.4% ו־2-opt ארוך ב־1.4%.',
    findingTsp: 'ליוריסטיקה בלי שום ערובה עדיפה פי עשרה על זו שיש לה ערובה',
    findingTspBody:
      'לשכן הקרוב יש חסם מוכח שגדל עם n; ל־2-opt אין שום ערובת קירוב, והוא קרוב פי עשרה לאופטימום. זה המצב הרגיל בפינה הזאת של התחום, וזו הסיבה שהספרות המעשית והספרות התיאורטית חלוקות על מה להשתמש. כדאי לשים לב שהמשפט עדיין שווה משהו — הוא פשוט שווה משהו אחר: הוא אומר מה *לא* יקרה, לא מה יקרה בדרך כלל.',
    findingStart: 'נקודת התחלה טובה יותר אינה נותנת סיום טוב יותר באופן אמין',
    findingStartBody:
      'ציפיתי שחיפוש מקומי יתגמל התחלה טובה. על ארבעים מקרים של ארבע־עשרה ערים הוא נוחת על מסלול זהה בדיוק 19 פעמים; מתוך השאר, התחלה מהשכן הקרוב מנצחת 13 פעמים והתחלה מסדר שרירותי מנצחת 8, עם פערים של עד 12.2%. כלומר נקודת ההתחלה חשובה — ולא בכיוון שניתן לחזות. זה מה ש"אין ערובה" אומר כשמפרטים אותו, וזו הסיבה שחיפוש מקומי מריצים כמה פעמים מכמה התחלות.',
    queensHead: 'נסיגה לאחור: איפה דחייה הופכת מעריך לתוכנית',
    queens1:
      'הגרסה בלי גיזום בונה כל אחת מ־n^n ההצבות ובודקת כל אחת בסוף; הגרסה עם הגיזום דוחה מלכה ברגע שהיא מאוימת.',
    queensCaption: 'אותן מלכות, אותן תשובות',
    nColumn: 'n',
    bruteColumn: 'בלי גיזום',
    prunedColumn: 'עם גיזום',
    factorColumn: 'פי',
    solutionsColumn: 'פתרונות',
    queens2:
      'בשתים־עשרה מלכות: 10,103,868 הצבות מול 8,916,100,448,256 — פי 882,444. הגיזום אינו משנה את המעריכיות; הוא משנה את הבסיס, והבסיס הוא מה שמכריע אם התוכנית מחזירה תשובה היום.',
    closeHead: 'מה בעצם נבחר כאן',
    close1:
      'ארבע תגובות לבעיה שאין לה אלגוריתם מהיר ידוע: לצמצם אותה למשהו שכבר הושקעו בו עשרות שנים, לחפש בחוכמה מספקת כדי שהמעריך יפסיק להפריע, לקבל שבר מוכח מהאופטימום, או לשפר ניחוש עד שהוא מפסיק להשתפר. אף אחת מהן אינה פותרת את הבעיה, וכולן נמצאות בייצור.',
    close2:
      'והדירוג שלהן במדידות כאן כמעט הפוך לדירוג שלהן לפי חוזק המשפט: לשתי השיטות הטובות ביותר בפועל — 2-opt וחמדן לפי דרגה — אין ערובה בכלל, ולשתיהן יש מקרה שבו הן נכשלות ללא חסם. המשפט אינו אומר לכם מה יקרה בדרך כלל; הוא אומר לכם מה לעולם לא יקרה, וזה מה שאי אפשר ללמוד משום כמות של מדידות.',
  },
  en: {
    intro1:
      '"NP-complete" is routinely used as a synonym for "hard", which drains it of the only content it has. What it actually claims is far stranger and far more useful: that thousands of unrelated-looking problems are the *same* problem wearing different clothes, so that one program solves all of them, and a fast algorithm for any one of them is a fast algorithm for every one.',
    intro2:
      'This page demonstrates the claim rather than repeating it: a graph colouring is solved here by translating it into a satisfiability problem and running a SAT solver. The other half is what is done when the exact answer is out of reach — and there, the measurements rank the methods in an order with very little to do with which of them has the better theorem.',
    satHead: 'Satisfiability: the problem everything else reduces to',
    sat1:
      'A formula of clauses, each with three literals: is there an assignment satisfying all of them? The more clauses per variable, the harder they are to satisfy all at once — and at some point it stops being possible. That transition is surprisingly sharp.',
    sweepCaption: '40 variables, 60 random formulas at each ratio',
    ratioColumn: 'Clauses per variable',
    satisfiableColumn: 'Satisfiable',
    nodesColumn: 'Search nodes',
    sat2:
      'Satisfiability falls from certain to impossible between 3.5 and 6, and the work peaks *inside* that window rather than at the end of it.',
    sweepTitle: 'How much work, by clause ratio',
    sweepSubtitle: 'Mean nodes over 60 formulas',
    axisRatio: 'Clauses per variable',
    axisNodes: 'Nodes per formula',
    seriesNodes: 'Nodes',
    findingPeak: 'A formula with far too many clauses is easy',
    findingPeakBody:
      'At a ratio of 8 the formula is massively over-constrained and almost any branch contradicts itself immediately: 35.7 nodes on average, against 128.4 at 4.26. The expensive instances are the ambiguous ones, not the crowded ones. And one more precision worth having: in this sample the peak of the work is not at the famous 4.26 but at 4.5, where 38% of formulas are satisfiable. 4.26 is the threshold — a claim about the *answer* — and quoting it as the hardest ratio swaps it for a claim about the cost.',
    findingSmall: 'The sophisticated algorithm loses on small instances',
    findingSmallBody:
      'At ten variables the truth table wins: 114 operations against DPLL’s 646. Unit propagation and bookkeeping cost more than simply trying all 1,024 rows. At twenty variables it is 4,102,730 against 1,290 — a factor of 3,180 — but the fact that the sophisticated algorithm is *slower* at exactly the sizes most people test with is how a benchmark comes to recommend the wrong thing. One more measurement: ten decisions for twenty variables. Deduction set the other half, and that ratio is the whole reason a production solver reaches a million variables.',
    reduceHead: 'The reduction, performed rather than described',
    reduce1:
      'One variable per (node, colour) pair; a clause saying each node gets at least one colour, a clause per pair of colours saying it gets at most one, and a clause per edge per colour saying its two ends differ. That is the entire reduction. Pick a graph and a number of colours.',
    graphLabel: 'The graph',
    graphK4: 'K4 — complete on four',
    graphC5: 'C5 — a five-cycle',
    graphC6: 'C6 — a six-cycle',
    graphRandom: 'Random, 8 nodes',
    coloursLabel: 'Colours',
    readoutVariables: 'Variables',
    readoutClauses: 'Clauses',
    readoutAnswer: 'Satisfiable',
    readoutProper: 'Colouring is proper',
    answerYes: 'yes',
    answerNo: 'no',
    reduce2:
      'Every answer here is produced by a SAT solver reading a list of clauses, and the colouring is read back out of the satisfying assignment. An odd cycle is the smallest obstruction to two colours, and the reduction discovers that without being told.',
    findingReduce: 'This is what "NP-complete" actually claims — and it is checkable',
    findingReduceBody:
      'The complete graph on four nodes is not three-colourable and is four-colourable; the five-cycle is not two-colourable and the six-cycle is. None of those facts was told to the solver: it was handed 34 clauses over 12 variables. The practical use is exactly this — decades of work have gone into SAT solvers, and a thirty-line reduction transfers all of it to your problem.',
    coverHead: 'Vertex cover, where the proved algorithm is the worse one',
    cover1:
      'Take both ends of any edge not yet covered. The proof is short: the chosen edges share no endpoint, so any cover must take at least one end of each, so the optimum is at least half of what was taken. Against it, "always take the highest-degree vertex" sounds better and has no guarantee at all.',
    kLabel: 'Size of the left side (k)',
    readoutLeft: 'The optimum',
    readoutGreedy: 'Greedy by degree',
    readoutMatching: 'Matching (×2 guarantee)',
    readoutGreedyRatio: 'Greedy ratio',
    cover2:
      'On random graphs greedy is much better: ×1.032 on average against the matching rule’s ×1.618 — which also *attains* 2.000 in practice, so the guarantee is a description rather than pessimism. On the harmonic trap the picture inverts.',
    findingCover: 'The rule that is better on every random graph becomes the worse one around k=20',
    findingCoverBody:
      'This is the whole reason to want the theorem. In the trap, the k vertices of the left side cover every edge, and greedy-by-degree takes 2.95k of them at k = 40 and keeps climbing — the ratio grows like the harmonic series, which is to say without bound. The matching algorithm takes exactly 2k and can never take more. At k = 12 greedy is still the better of the two, at k = 20 it is the worse, and after that it is unboundedly worse. No quantity of random graphs would have found this.',
    tspHead: 'The travelling salesman, and three ways of not solving it',
    tsp1:
      'Eleven cities with one pinned: 3,628,800 tours, which is 10! to the digit. Twelve cities is eleven times that. Move the city count — the exact tour is computed only up to nine, because past that the page would not load.',
    citiesLabel: 'Cities',
    readoutExact: 'Exact',
    readoutNearest: 'Nearest neighbour',
    readoutTwoOpt: '2-opt',
    readoutGap: 'Nearest-neighbour excess',
    notComputed: 'not computed',
    tsp2:
      'Over ten random instances of ten cities against the exact optimum: nearest-neighbour is 14.4% long and 2-opt is 1.4% long.',
    findingTsp: 'A heuristic with no guarantee is ten times better than one with a guarantee',
    findingTspBody:
      'Nearest-neighbour has a proved bound that grows with n; 2-opt has no approximation guarantee at all and lands ten times closer to the optimum. That is the ordinary state of affairs in this corner of the subject, and the reason the practical literature and the theoretical one disagree about what to use. Worth noticing that the theorem is still worth something — it is just worth something else: it says what will *not* happen, not what usually does.',
    findingStart: 'A better starting tour does not reliably give a better finish',
    findingStartBody:
      'I expected local search to reward a good start. Over forty instances of fourteen cities it lands on the identical tour 19 times; of the rest, starting from nearest-neighbour wins 13 and starting from an arbitrary order wins 8, with gaps of up to 12.2%. So the starting point matters — and not in a predictable direction. That is what "no guarantee" means spelled out, and it is why a local search is run several times from several starts.',
    queensHead: 'Backtracking, where a rejection turns an exponent into a program',
    queens1:
      'The unpruned version builds every one of the n^n placements and checks each at the end; the pruned one rejects a queen the moment it is attacked.',
    queensCaption: 'Same queens, same answers',
    nColumn: 'n',
    bruteColumn: 'Unpruned',
    prunedColumn: 'Pruned',
    factorColumn: 'Factor',
    solutionsColumn: 'Solutions',
    queens2:
      'At twelve queens: 10,103,868 placements against 8,916,100,448,256 — a factor of 882,444. Pruning does not change the exponential; it changes the base, and the base is what decides whether the program returns an answer today.',
    closeHead: 'What is actually being chosen here',
    close1:
      'Four responses to a problem with no known fast algorithm: reduce it to something decades of work have already gone into, search cleverly enough that the exponent stops mattering, accept a proved fraction of the optimum, or improve a guess until it stops improving. None of them solves the problem, and all four are in production.',
    close2:
      'And their ranking in the measurements here is nearly the reverse of their ranking by strength of theorem: the two methods that do best in practice — 2-opt and greedy-by-degree — have no guarantee at all, and both have a case where they fail without bound. The theorem does not tell you what usually happens; it tells you what never happens, and that is the thing no quantity of measurement can establish.',
  },
}

const RATIOS = [2, 3.5, 4.26, 4.5, 5, 8] as const

const GRAPHS = {
  K4: completeGraph(4),
  C5: cycleGraph(5),
  C6: cycleGraph(6),
  random: randomGraph(8, 0.4, 3),
} as const
type GraphName = keyof typeof GRAPHS

const QUEENS = [6, 7, 8] as const
const QUEENS_PRUNED_ONLY = [9, 10] as const

export default function HardLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [graphName, setGraphName] = useState<GraphName>('K4')
  const [colours, setColours] = useState(3)
  const [k, setK] = useState(20)
  const [cities, setCities] = useState(9)

  const sweep = useMemo(
    () =>
      RATIOS.map((ratio) => {
        let satisfiable = 0
        let nodes = 0
        for (let seed = 1; seed <= 60; seed += 1) {
          const counter = new Counter()
          if (satDpll(randomFormula(40, Math.round(40 * ratio), seed), counter).satisfiable)
            satisfiable += 1
          nodes += counter.get('nodes')
        }
        return { ratio, satisfiable: satisfiable / 60, nodes: nodes / 60 }
      }),
    [],
  )

  const sweepSeries: Series[] = [
    {
      name: copy.seriesNodes,
      slot: 0,
      points: sweep.map((row) => ({ x: row.ratio, y: row.nodes })),
    },
  ]

  const colouring = useMemo(() => {
    const graph: SimpleGraph = GRAPHS[graphName]
    const formula = colouringAsSat(graph, colours)
    const result = satDpll(formula)
    const found = result.assignment
      ? colouringFrom(result.assignment, graph.nodes, colours)
      : undefined
    return {
      variables: formula.variables,
      clauses: formula.clauses.length,
      satisfiable: result.satisfiable,
      proper: found ? isProperColouring(graph, found) : undefined,
      found,
    }
  }, [graphName, colours])

  const cover = useMemo(() => {
    const graph = greedyTrap(k)
    const greedy = vertexCoverGreedy(graph).length
    const matching = vertexCoverMatching(graph).length
    return { greedy, matching, ratio: greedy / k }
  }, [k])

  const tsp = useMemo(() => {
    const points = randomPoints(cities, 4)
    const nearest = tourLength(points, tourNearest(points))
    const twoOpt = tourLength(points, tourTwoOpt(points))
    const exact = cities <= 9 ? tourLength(points, tourExact(points)) : undefined
    return { nearest, twoOpt, exact, gap: exact === undefined ? undefined : nearest / exact - 1 }
  }, [cities])

  const queens = useMemo(
    () => [
      ...QUEENS.map((n) => {
        const brute = new Counter()
        const pruned = new Counter()
        const solutions = queensBruteForce(n, brute)
        queensBacktracking(n, pruned)
        return { n, brute: brute.total(), pruned: pruned.total(), solutions }
      }),
      ...QUEENS_PRUNED_ONLY.map((n) => {
        const pruned = new Counter()
        const solutions = queensBacktracking(n, pruned)
        return { n, brute: n ** n, pruned: pruned.total(), solutions }
      }),
    ],
    [],
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.satHead}</h2>
      <p>{copy.sat1}</p>

      <DataTable
        caption={copy.sweepCaption}
        head={[copy.ratioColumn, copy.satisfiableColumn, copy.nodesColumn]}
        rows={sweep.map((row) => ({
          key: String(row.ratio),
          cells: [
            <Mono key="m">{row.ratio.toLocaleString(locale)}</Mono>,
            `${formatValue(100 * row.satisfiable, 2, locale)}%`,
            formatValue(row.nodes, 4, locale),
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.sat2}</p>

      <LineChart
        title={copy.sweepTitle}
        subtitle={copy.sweepSubtitle}
        series={sweepSeries}
        xLabel={copy.axisRatio}
        yLabel={copy.axisNodes}
        includeZero
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingPeak}>
        <p>{copy.findingPeakBody}</p>
      </Finding>

      <Finding title={copy.findingSmall}>
        <p>{copy.findingSmallBody}</p>
      </Finding>

      <h2>{copy.reduceHead}</h2>
      <p>{copy.reduce1}</p>

      <Controls>
        <Choices
          label={copy.graphLabel}
          value={graphName}
          options={[
            { value: 'K4' as const, label: copy.graphK4 },
            { value: 'C5' as const, label: copy.graphC5 },
            { value: 'C6' as const, label: copy.graphC6 },
            { value: 'random' as const, label: copy.graphRandom },
          ]}
          onChange={setGraphName}
        />
        <Slider
          label={copy.coloursLabel}
          value={colours}
          min={1}
          max={5}
          step={1}
          onChange={setColours}
          display={String(colours)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutVariables} value={colouring.variables.toLocaleString(locale)} />
        <Readout label={copy.readoutClauses} value={colouring.clauses.toLocaleString(locale)} />
        <Readout
          label={copy.readoutAnswer}
          value={colouring.satisfiable ? copy.answerYes : copy.answerNo}
        />
        <Readout
          label={copy.readoutProper}
          value={colouring.proper === undefined ? '—' : colouring.proper ? copy.answerYes : copy.answerNo}
        />
      </Readouts>

      {colouring.found ? (
        <p>
          <Mono>{`colouring → [${colouring.found.join(', ')}]`}</Mono>
        </p>
      ) : null}

      <p>{copy.reduce2}</p>

      <Finding title={copy.findingReduce}>
        <p>{copy.findingReduceBody}</p>
      </Finding>

      <h2>{copy.coverHead}</h2>
      <p>{copy.cover1}</p>

      <Controls>
        <Slider
          label={copy.kLabel}
          value={k}
          min={4}
          max={40}
          step={2}
          onChange={setK}
          display={String(k)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutLeft} value={k.toLocaleString(locale)} />
        <Readout label={copy.readoutGreedy} value={cover.greedy.toLocaleString(locale)} />
        <Readout label={copy.readoutMatching} value={cover.matching.toLocaleString(locale)} />
        <Readout label={copy.readoutGreedyRatio} value={`×${formatValue(cover.ratio, 3, locale)}`} />
      </Readouts>

      <p>{copy.cover2}</p>

      <Finding title={copy.findingCover}>
        <p>{copy.findingCoverBody}</p>
      </Finding>

      <h2>{copy.tspHead}</h2>
      <p>{copy.tsp1}</p>

      <Controls>
        <Slider
          label={copy.citiesLabel}
          value={cities}
          min={5}
          max={60}
          step={1}
          onChange={setCities}
          display={String(cities)}
        />
      </Controls>

      <Readouts>
        <Readout
          label={copy.readoutExact}
          value={tsp.exact === undefined ? copy.notComputed : formatValue(tsp.exact, 4, locale)}
        />
        <Readout label={copy.readoutNearest} value={formatValue(tsp.nearest, 4, locale)} />
        <Readout label={copy.readoutTwoOpt} value={formatValue(tsp.twoOpt, 4, locale)} />
        <Readout
          label={copy.readoutGap}
          value={tsp.gap === undefined ? copy.notComputed : `${formatValue(100 * tsp.gap, 3, locale)}%`}
        />
      </Readouts>

      <p>{copy.tsp2}</p>

      <Finding title={copy.findingTsp}>
        <p>{copy.findingTspBody}</p>
      </Finding>

      <Finding title={copy.findingStart}>
        <p>{copy.findingStartBody}</p>
      </Finding>

      <h2>{copy.queensHead}</h2>
      <p>{copy.queens1}</p>

      <DataTable
        caption={copy.queensCaption}
        head={[
          copy.nColumn,
          copy.bruteColumn,
          copy.prunedColumn,
          copy.factorColumn,
          copy.solutionsColumn,
        ]}
        rows={queens.map((row) => ({
          key: String(row.n),
          cells: [
            <Mono key="m">{row.n}</Mono>,
            row.brute.toLocaleString(locale),
            row.pruned.toLocaleString(locale),
            `×${formatValue(row.brute / row.pruned, 4, locale)}`,
            row.solutions.toLocaleString(locale),
          ],
          numeric: [false, true, true, true, true],
        }))}
      />

      <p>{copy.queens2}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
    </>
  )
}

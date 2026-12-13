import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter } from '../algorithms/cost'
import {
  UnionFind,
  chainUnions,
  chainedTable,
  collisionChance,
  expectedFailedProbes,
  growByFactor,
  growByStep,
  insertAll,
  linearProbing,
  mixHash,
  modHash,
  searchAll,
  shuffled,
  treeHeight,
} from '../algorithms/structures'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'hashHead'
  | 'hash1'
  | 'patternLabel'
  | 'patternRandom'
  | 'patternSequential'
  | 'patternAligned'
  | 'patternTimestamps'
  | 'hashTable'
  | 'hashColumn'
  | 'longestColumn'
  | 'emptyColumn'
  | 'lookupColumn'
  | 'hash2'
  | 'findingHash'
  | 'findingHashBody'
  | 'findingMix'
  | 'findingMixBody'
  | 'findingSign'
  | 'findingSignBody'
  | 'loadHead'
  | 'load1'
  | 'loadLabel'
  | 'readoutInsert'
  | 'readoutFailed'
  | 'readoutTheory'
  | 'readoutLongest'
  | 'loadTitle'
  | 'loadSubtitle'
  | 'axisLoad'
  | 'axisProbes'
  | 'seriesMeasured'
  | 'seriesTheory'
  | 'load2'
  | 'birthdayHead'
  | 'birthday1'
  | 'birthday2'
  | 'growthHead'
  | 'growth1'
  | 'growthTable'
  | 'ruleColumn'
  | 'copiedColumn'
  | 'reallocColumn'
  | 'perAppendColumn'
  | 'worstColumn'
  | 'growth2'
  | 'findingGrowth'
  | 'findingGrowthBody'
  | 'unionHead'
  | 'union1'
  | 'unionTable'
  | 'variantColumn'
  | 'opsColumn'
  | 'depthColumn'
  | 'union2'
  | 'findingUnion'
  | 'findingUnionBody'
  | 'treeHead'
  | 'tree1'
  | 'treeLabel'
  | 'treeShuffled'
  | 'treeSorted'
  | 'readoutHeight'
  | 'readoutIdeal'
  | 'readoutSearch'
  | 'tree2'
  | 'findingTree'
  | 'findingTreeBody'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'העלות של אלגוריתם היא בדרך כלל העלות של המבנה שמתחתיו. דייקסטרה הוא ערמה עם לולאה סביבה, וטבלת גיבוב היא מה שהופך את "האם זה בקבוצה" מחיפוש לגישה. ארבעה מבנים כאן, וכל אחד נמדד ישירות.',
    intro2:
      'שלושה ממצאים בדף הזה סתרו את מה שעמדתי לכתוב, ואחד מהם היה באג בקוד שלי: פונקציית הגיבוב שכתבתי החזירה אינדקס שלילי, כי אופרטור ה־xor ב־JavaScript מחזיר ערך 32־ביט *מסומן*.',
    hashHead: 'טבלת גיבוב טובה כמו הגיבוב שלה',
    hash1:
      'מפתחות אמיתיים כמעט לעולם אינם אקראיים — הם מזהים, חותמות זמן, כפולות של גודל עמוד, היסטים ברשת. בחרו דפוס מפתחות וראו מה כל אחת משתי פונקציות הגיבוב עושה איתו.',
    patternLabel: 'דפוס המפתחות',
    patternRandom: 'אקראי',
    patternSequential: 'רציף',
    patternAligned: 'כפולות של 1024',
    patternTimestamps: 'חותמות זמן',
    hashTable: '800 מפתחות ב־1,024 תאים',
    hashColumn: 'גיבוב',
    longestColumn: 'השרשרת הארוכה',
    emptyColumn: 'תאים ריקים',
    lookupColumn: 'השוואות לכל החיפושים',
    hash2:
      'עמודת החיפושים היא מה שמשתמש מרגיש: כמה השוואות עולה למצוא את כל 800 המפתחות, פעם אחת כל אחד. המינימום הוא 800.',
    findingHash: 'כפולות של גודל הטבלה הופכות אותה לרשימה מקושרת',
    findingHashBody:
      'טבלה של 1,024 תאים ומפתחות שהם כפולות של 1,024 — היסטי עמוד, כתובות מיושרות, מזהים ממערכת שמקצה בבלוקים. כל מפתח נופל לתא 0, השרשרת הארוכה היא 800, והחיפושים עולים 320,400 השוואות במקום 800. זה פי 291 מהגיבוב המערבב. וכפולות של 8 הן אותו כישלון בקטן: 128 תאים בשימוש מתוך 1,024.',
    findingMix: 'והגיבוב המערבב גרוע ב־37% על מפתחות שכבר היו פרושים היטב',
    findingMixBody:
      'מדדתי: על המפתחות 0 עד 799 הגיבוב המודולרי הוא *מושלם* — מפתח אחד לכל תא, 800 השוואות ל־800 חיפושים — והמערבב מייצר שרשראות באורך 5 ועולה 1,098. כלומר ערבוב הוא ביטוח: הוא עולה 37% על קלט מתנהג יפה וחוסך פי 291 על קלט שלא. זאת פשרה ולא כלל, ומי שמצטט "תמיד להשתמש בגיבוב טוב" בלי הפרמיה לא מדד את שניהם.',
    findingSign: 'באג: ה־xor ב־JavaScript מחזיר ערך מסומן',
    findingSignBody:
      'הגרסה הראשונה של הגיבוב המערבב כאן החזירה אינדקס שלילי בערך בחצי מהמקרים, כי `x ^= x >>> 13` מחזיר 32־ביט *מסומן* — גם כשהקלט היה חיובי. התוצאה: `x % slots` שלילי, וקריאה מתא שלא קיים. זה קרס על המערך הראשון שקיבל, וזה המקרה הטוב: אותו באג על Map במקום מערך היה מייצר טבלה שפשוט לא מוצאת כלום, בשקט. התיקון הוא `>>> 0` אחרי כל xor ולא רק אחרי הכפלות.',
    loadHead: 'מקדם העומס',
    load1:
      'בגישה פתוחה עם בדיקה לינארית, התוחלת של מספר הבדיקות בחיפוש כושל היא ½(1 + 1/(1−α)²) — נוסחה של קנות\'. ב־0.5 זה 2.5 בדיקות, ב־0.9 זה 50.5. העקומה אינה עדינה.',
    loadLabel: 'מקדם העומס',
    readoutInsert: 'בדיקות בהכנסה',
    readoutFailed: 'בדיקות בחיפוש כושל',
    readoutTheory: 'הנוסחה',
    readoutLongest: 'האשכול הארוך',
    loadTitle: 'בדיקות בחיפוש כושל מול מקדם העומס',
    loadSubtitle: '4,096 תאים, גיבוב מערבב. ציר ה־y לוגריתמי.',
    axisLoad: 'מקדם העומס',
    axisProbes: 'בדיקות',
    seriesMeasured: 'נמדד',
    seriesTheory: 'הנוסחה של קנות\'',
    load2:
      'המדידה והנוסחה נצמדות עד 0.95 — שם הנוסחה אומרת 200.50 והמדידה 200.25 — ונפרדות ב־0.99: הנוסחה אומרת 5,000 והמדידה 1,139. הנוסחה אסימפטוטית בגודל הטבלה, וב־99% מתוך 4,096 תאים נשארו 40 תאים פנויים. שתיהן נכונות, והן עונות על שאלות קצת שונות — רק המדידה יודעת כמה גדולה הטבלה.',
    birthdayHead: 'בעיית ימי ההולדת',
    birthday1:
      'ההתנגשות הראשונה מגיעה בערך ב־1.177√n מפתחות: 23 אנשים ו־365 ימי הולדת נותנים 50.7%. במונחי טבלה — טבלה שמלאה ב־6% כבר סביר יותר שיש בה התנגשות מאשר שאין.',
    birthday2:
      'לכן "התנגשויות הן נדירות" אינו נכון באף מקדם עומס שימושי, וטיפול בהתנגשות הוא המסלול הרגיל ולא החריג.',
    growthHead: 'ניתוח משוערך: החלק בתאוריה שמשנה איך כותבים קוד רגיל',
    growth1:
      'מערך שגדל: כמה איברים הועתקו בסך הכל במהלך 100,000 הוספות, לפי כלל הגדילה.',
    growthTable: '100,000 הוספות',
    ruleColumn: 'כלל הגדילה',
    copiedColumn: 'איברים שהועתקו',
    reallocColumn: 'הקצאות מחדש',
    perAppendColumn: 'להוספה',
    worstColumn: 'ההעתקה הגדולה',
    growth2:
      'הכפלה: 131,071 העתקות ב־17 הקצאות, 1.31 להוספה — קבוע. גדילה בעשרה: 499,950,000 העתקות, 4,999.5 להוספה, וזה גדל. המעריכים המותאמים הם 1.054 ו־2.002. אותה פעולה בדיוק, ליניארית בסך הכל במקרה אחד וריבועית בשני, וההבדל הוא קבוע אחד בכלל הגדילה.',
    findingGrowth: 'גדילה פי 1.5 מעתיקה פי שניים מהכפלה',
    findingGrowthBody:
      'וזה ההפך ממה שטיעון הזיכרון מרמז. פי 1.5 מבזבז פחות מקום — לכל היותר חצי מהעודף — ובגלל ש־29 הקצאות במקום 17 הוא מעתיק 276,521 איברים מול 131,071. שניהם משוערכים קבועים; הקבוע גדול פי 2.11. ועוד תיקון שהמדידה עשתה לי: ציפיתי שההעתקה הגדולה ביותר תהיה קטנה יותר בגורם הקטן, והיא גדולה יותר — 92,170 מול 65,536 — כי מה שקובע הוא איפה n נופל בין ההקצאות. ההכפלה הקצתה לאחרונה ב־65,536 והבאה הייתה ב־131,072; פי 1.5 הקצה ב־92,170 בדרך.',
    unionHead: 'איחוד־מציאה',
    union1:
      'המבנה שמאחורי קרוסקל, רכיבי קשירות, וכל שאלה מסוג "האם שני הדברים האלה כבר באותה קבוצה". שתי אופטימיזציות, כל אחת שורה אחת, וכל אחת נמדדת כאן לחוד.',
    unionTable: 'n = 10,000, שרשרת של איחודים ואז מציאה לכל איבר',
    variantColumn: 'וריאנט',
    opsColumn: 'פעולות',
    depthColumn: 'העומק שנותר',
    union2:
      'בלי אף אחת מהשתיים: 49,995,000 קפיצות מצביע — המבנה הוא רשימה מקושרת וכל מציאה הולכת לאורכה. עם איחוד לפי דרגה בלבד: 19,997. עם כיווץ מסלול בלבד: 29,995. עם שתיהן: 19,997.',
    findingUnion: 'כל אחת מהשתיים לבדה מספיקה, והתוצאה המפורסמת צריכה את שתיהן',
    findingUnionBody:
      'מדדתי: כל אופטימיזציה לבדה כבר הופכת את המבנה לליניארי, והתוצאה המפורסמת — O(m α(n)), כאשר α היא ההופכית של אקרמן — דורשת את שתיהן. והפער בין "ליניארי" ל־α(n) אינו נראה באף גודל שהדף הזה יכול להריץ: 100,000 איחודים אקראיים ו־100,000 מציאות הם 199,997 פעולות, כלומר 1.0000 לכל קריאה, והמבנה נשאר בעומק 1. "קבוע למעשה" עושה עבודה אמיתית במשפט הזה, וכך זה נראה.',
    treeHead: 'עץ חיפוש בינארי',
    tree1:
      'עץ חיפוש הוא לוגריתמי על הנתונים שבדקתם וליניארי על הנתונים שיש למשתמשים שלכם. בחרו סדר הכנסה:',
    treeLabel: 'סדר ההכנסה',
    treeShuffled: 'מעורבב',
    treeSorted: 'ממוין',
    readoutHeight: 'גובה העץ',
    readoutIdeal: 'log₂(n)',
    readoutSearch: 'השוואות לכל החיפושים',
    tree2:
      'וקלט ממוין אינו חריג: מזהים מגיעים לפי הסדר, חותמות זמן מגיעות לפי הסדר, קובץ שנקרא שורה־שורה מגיע לפי הסדר. זאת הסיבה שעצי אדום־שחור ו־AVL קיימים.',
    findingTree: 'הפונקציה שמדדה את גובה העץ קרסה על העץ שהיא נועדה למדוד',
    findingTreeBody:
      'קלט ממוין הופך עץ חיפוש לרשימה מקושרת: גובה 10,000 ב־n = 10,000, וחיפוש כל המפתחות עולה 50,005,000 השוואות מול 162,259 לאותם מפתחות מעורבבים — פי 308, מסדר הקלט בלבד. אבל הממצא האמיתי הגיע כשניסיתי למדוד את זה: הגרסה הרקורסיבית של treeHeight נכנסת לרקורסיה אחת לכל איבר וגומרת את המחסנית בדיוק על העץ הזה. הצורה ששוברת את האלגוריתם שוברת את מכשיר המדידה באותו רגע. לכן יש במודול גרסה עם מחסנית מפורשת, והגרסה הרקורסיבית נשארה שם כבדיקה שמאמתת שהיא קורסת.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'ארבעת המבנים האלה חולקים תכונה אחת: העלות הממוצעת שלהם מצוינת והעלות הגרועה שלהם מגיעה מקלט שנראה רגיל לגמרי — כפולות של גודל הטבלה, הוספות שגדלות בקצב קבוע, איחודים בשרשרת, מזהים לפי הסדר. אף אחד מארבעת המקרים האלה אינו אקזוטי, ושלושה מהם הם מה שקורה כשמייבאים נתונים אמיתיים.',
  },
  en: {
    intro1:
      "An algorithm's cost is usually the cost of the structure underneath it. Dijkstra is a heap with a loop round it, and a hash table is what turns \"is this in the set\" from a search into a lookup. Four structures here, each measured directly.",
    intro2:
      'Three findings on this page contradicted what I was about to write, and one of them was a bug in my own code: the hash function I wrote returned a negative index, because the xor operator in JavaScript yields a *signed* 32-bit value.',
    hashHead: 'A hash table is only as good as its hash',
    hash1:
      'Real keys are almost never random — they are identifiers, timestamps, multiples of a page size, offsets in a grid. Choose a key pattern and see what each of the two hash functions does with it.',
    patternLabel: 'Key pattern',
    patternRandom: 'Random',
    patternSequential: 'Sequential',
    patternAligned: 'Multiples of 1024',
    patternTimestamps: 'Timestamps',
    hashTable: '800 keys in 1,024 slots',
    hashColumn: 'Hash',
    longestColumn: 'Longest chain',
    emptyColumn: 'Empty slots',
    lookupColumn: 'Comparisons for all lookups',
    hash2:
      'The lookup column is what a user feels: how many comparisons it takes to find all 800 keys, once each. The minimum is 800.',
    findingHash: 'Multiples of the table size turn it into a linked list',
    findingHashBody:
      'A table of 1,024 slots and keys that are multiples of 1,024 — page offsets, aligned addresses, ids from a system that allocates in blocks. Every key lands in slot 0, the longest chain is 800, and the lookups cost 320,400 comparisons instead of 800. That is 291 times the mixing hash. And multiples of 8 are the same failure in miniature: 128 slots used out of 1,024.',
    findingMix: 'And the mixing hash is 37% worse on keys that were already well spread',
    findingMixBody:
      'Measured: on the keys 0 to 799 the modulo hash is *perfect* — one key per slot, 800 comparisons for 800 lookups — and the mixing hash produces chains up to 5 long and costs 1,098. So mixing is insurance: it costs 37% on well-behaved input and saves a factor of 291 on badly behaved input. That is a trade rather than a rule, and anybody quoting "always use a good hash" without the premium has measured only one of the two.',
    findingSign: 'A bug: xor in JavaScript returns a signed value',
    findingSignBody:
      'The first version of the mixing hash here returned a negative index about half the time, because `x ^= x >>> 13` yields a *signed* 32-bit result even when the input was positive. The consequence: `x % slots` is negative, and the table reads a slot that does not exist. It crashed on the first array it was handed, which is the good case — the same bug over a Map rather than an array would have produced a table that silently never found anything. The fix is `>>> 0` after every xor and not only after the multiplications.',
    loadHead: 'The load factor',
    load1:
      "In open addressing with linear probing, the expected number of probes for an unsuccessful search is ½(1 + 1/(1−α)²) — Knuth's formula. At 0.5 that is 2.5 probes; at 0.9 it is 50.5. The curve is not gentle.",
    loadLabel: 'Load factor',
    readoutInsert: 'Probes per insertion',
    readoutFailed: 'Probes per failed search',
    readoutTheory: 'The formula',
    readoutLongest: 'Longest cluster',
    loadTitle: 'Probes for a failed search against load factor',
    loadSubtitle: '4,096 slots, mixing hash. The y axis is logarithmic.',
    axisLoad: 'load factor',
    axisProbes: 'probes',
    seriesMeasured: 'Measured',
    seriesTheory: "Knuth's formula",
    load2:
      'Measurement and formula stay together up to 0.95 — there the formula says 200.50 and the measurement says 200.25 — and part company at 0.99: the formula says 5,000 and the measurement says 1,139. The formula is asymptotic in the table size, and at 99% of 4,096 slots there are 40 free slots left. Both are right; they answer slightly different questions, and only the measurement knows how big the table is.',
    birthdayHead: 'The birthday problem',
    birthday1:
      'The first collision arrives at about 1.177√n keys: twenty-three people and three hundred and sixty-five birthdays give 50.7%. In table terms, a table that is 6% full is already more likely than not to contain a collision.',
    birthday2:
      'So "collisions are rare" is false at every useful load factor, and handling one is the normal path rather than the exception.',
    growthHead: 'Amortised analysis: the part of the theory that changes ordinary code',
    growth1:
      'A growable array: how many elements were copied in total over 100,000 appends, by growth rule.',
    growthTable: '100,000 appends',
    ruleColumn: 'Growth rule',
    copiedColumn: 'Elements copied',
    reallocColumn: 'Reallocations',
    perAppendColumn: 'Per append',
    worstColumn: 'Largest single copy',
    growth2:
      'Doubling: 131,071 copies in 17 reallocations, 1.31 per append — constant. Growing by ten: 499,950,000 copies, 4,999.5 per append, and rising. The fitted exponents are 1.054 and 2.002. Exactly the same operation, overall linear in one case and quadratic in the other, decided by one constant in the growth rule.',
    findingGrowth: 'Growing by 1.5 copies twice as much as doubling does',
    findingGrowthBody:
      'Which is the opposite of what the memory argument suggests. A factor of 1.5 wastes less space — at most half as much slack — and because it reallocates 29 times instead of 17 it copies 276,521 elements against 131,071. Both are amortised constant; the constant is 2.11 times larger. And a second correction the measurement made: I expected the smaller factor to have the smaller worst-case copy, and it is the larger — 92,170 against 65,536 — because what decides that is where n falls between reallocations. Doubling last reallocated at 65,536 and its next would be at 131,072; the 1.5 factor reallocated at 92,170 on the way past.',
    unionHead: 'Union–find',
    union1:
      'The structure behind Kruskal, connected components, and every question of the form "are these two things already in the same group". Two optimisations, one line each, and each measured separately here.',
    unionTable: 'n = 10,000, a chain of unions and then a find for every element',
    variantColumn: 'Variant',
    opsColumn: 'Operations',
    depthColumn: 'Depth left',
    union2:
      'With neither: 49,995,000 pointer hops — the structure is a linked list and every find walks it. With union by rank alone: 19,997. With path compression alone: 29,995. With both: 19,997.',
    findingUnion: 'Either optimisation alone is enough, and the famous result needs both',
    findingUnionBody:
      'Measured: either one on its own already makes the structure linear, and the famous result — O(m α(n)), with α the inverse Ackermann function — needs both. And the gap between "linear" and "α(n)" is invisible at any size this page can run: 100,000 random unions and 100,000 finds come to 199,997 operations, which is 1.0000 per call, and the structure stays one level deep. "Effectively constant" is doing real work in that sentence, and this is what it looks like.',
    treeHead: 'A binary search tree',
    tree1:
      'A search tree is logarithmic on the data you tested and linear on the data your users have. Choose an insertion order:',
    treeLabel: 'Insertion order',
    treeShuffled: 'Shuffled',
    treeSorted: 'Sorted',
    readoutHeight: 'Tree height',
    readoutIdeal: 'log₂(n)',
    readoutSearch: 'Comparisons for all lookups',
    tree2:
      'And sorted input is not unusual: ids arrive in order, timestamps arrive in order, a file read line by line arrives in order. This is why red-black and AVL trees exist.',
    findingTree: 'The function that measured the tree died on the tree it was measuring',
    findingTreeBody:
      'Sorted input turns a search tree into a linked list: height 10,000 at n = 10,000, and looking every key up costs 50,005,000 comparisons against 162,259 for the same keys shuffled — a factor of 308, from the input order alone. But the real finding arrived while measuring it: the recursive version of treeHeight recurses once per element and runs out of stack on exactly this tree. The shape that breaks the algorithm breaks the instrument at the same moment. So the module has a version with an explicit stack, and the recursive one is kept there with a test that asserts it overflows.',
    closeHead: 'What to take from this',
    close1:
      'These four structures share one property: their average cost is excellent and their bad case arrives from input that looks entirely ordinary — multiples of the table size, appends that grow by a fixed amount, unions in a chain, identifiers in order. None of those four is exotic, and three of them are what happens when you import real data.',
  },
}

type Pattern = 'random' | 'sequential' | 'aligned' | 'timestamps'
type Order = 'shuffled' | 'sorted'
const LOADS = [0.1, 0.25, 0.5, 0.7, 0.8, 0.9, 0.95]

export default function StructuresLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [pattern, setPattern] = useState<Pattern>('aligned')
  const [load, setLoad] = useState(0.9)
  const [order, setOrder] = useState<Order>('sorted')

  const keys = useMemo(() => {
    if (pattern === 'random') return shuffled(800)
    if (pattern === 'sequential') return Array.from({ length: 800 }, (_, i) => i)
    if (pattern === 'aligned') return Array.from({ length: 800 }, (_, i) => i * 1024)
    return Array.from({ length: 800 }, (_, i) => 1_700_000_000 + i * 60)
  }, [pattern])

  const hashRows = useMemo(
    () =>
      [
        { name: 'key % slots', report: chainedTable(keys, 1024, modHash) },
        { name: 'mix(key) % slots', report: chainedTable(keys, 1024, mixHash) },
      ] as const,
    [keys],
  )

  const probing = useMemo(() => {
    const slots = 4096
    const sample = shuffled(Math.floor(slots * load)).map((key) => key * 7919)
    const result = linearProbing(sample, slots, mixHash)
    return {
      insert: result.probes / Math.max(sample.length, 1),
      failed: result.failedProbes,
      theory: expectedFailedProbes(load),
      longest: result.longest,
    }
  }, [load])

  const loadCurve = useMemo(
    () =>
      LOADS.map((value) => {
        const slots = 4096
        const sample = shuffled(Math.floor(slots * value)).map((key) => key * 7919)
        return {
          load: value,
          measured: linearProbing(sample, slots, mixHash).failedProbes,
          theory: expectedFailedProbes(value),
        }
      }),
    [],
  )

  const loadSeries: Series[] = [
    {
      name: copy.seriesMeasured,
      slot: 0,
      points: loadCurve.map((row) => ({ x: row.load, y: row.measured })),
    },
    {
      name: copy.seriesTheory,
      slot: 1,
      points: loadCurve.map((row) => ({ x: row.load, y: row.theory })),
    },
  ]

  const growth = useMemo(
    () => [
      { rule: '× 2', report: growByFactor(100_000, 2) },
      { rule: '× 1.5', report: growByFactor(100_000, 1.5) },
      { rule: '+ 10', report: growByStep(100_000, 10) },
      { rule: '+ 1000', report: growByStep(100_000, 1000) },
    ],
    [],
  )

  const unions = useMemo(
    () =>
      [
        { label: '—', options: { compress: false, byRank: false } },
        { label: 'path compression', options: { compress: true, byRank: false } },
        { label: 'union by rank', options: { compress: false, byRank: true } },
        { label: 'both', options: { compress: true, byRank: true } },
      ].map(({ label, options }) => {
        const counter = new Counter()
        const structure = chainUnions(10_000, options, counter)
        return { label, operations: counter.total(), depth: structure.depth() }
      }),
    [],
  )

  const randomUnions = useMemo(() => {
    const n = 20_000
    const counter = new Counter()
    const structure = new UnionFind(n, {}, counter)
    const sequence = shuffled(n)
    for (let i = 1; i < n; i += 1) structure.union(sequence[i - 1]!, sequence[i]!)
    for (let i = 0; i < n; i += 1) structure.find(i)
    return { n, operations: counter.total(), perCall: counter.total() / (2 * n) }
  }, [])

  const tree = useMemo(() => {
    const n = 2000
    const input = order === 'sorted' ? Array.from({ length: n }, (_, i) => i) : shuffled(n)
    const root = insertAll(input)
    const counter = new Counter()
    searchAll(root, input, counter)
    return { n, height: treeHeight(root), ideal: Math.log2(n), search: counter.total() }
  }, [order])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.hashHead}</h2>
      <p>{copy.hash1}</p>

      <Controls>
        <Choices
          label={copy.patternLabel}
          value={pattern}
          options={[
            { value: 'random' as const, label: copy.patternRandom },
            { value: 'sequential' as const, label: copy.patternSequential },
            { value: 'aligned' as const, label: copy.patternAligned },
            { value: 'timestamps' as const, label: copy.patternTimestamps },
          ]}
          onChange={setPattern}
        />
      </Controls>

      <DataTable
        caption={copy.hashTable}
        head={[copy.hashColumn, copy.longestColumn, copy.emptyColumn, copy.lookupColumn]}
        rows={hashRows.map((row) => ({
          key: row.name,
          cells: [
            <Mono key="m">{row.name}</Mono>,
            row.report.longest,
            row.report.empty,
            row.report.lookupCost.toLocaleString(locale),
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.hash2}</p>

      <Finding title={copy.findingHash}>
        <p>{copy.findingHashBody}</p>
      </Finding>

      <Finding title={copy.findingMix}>
        <p>{copy.findingMixBody}</p>
      </Finding>

      <Finding title={copy.findingSign}>
        <p>{copy.findingSignBody}</p>
      </Finding>

      <h2>{copy.loadHead}</h2>
      <p>{copy.load1}</p>

      <Controls>
        <Slider
          label={copy.loadLabel}
          value={load}
          min={0.1}
          max={0.95}
          step={0.05}
          onChange={setLoad}
          display={formatValue(load, 2, locale)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutInsert} value={formatValue(probing.insert, 3, locale)} />
        <Readout label={copy.readoutFailed} value={formatValue(probing.failed, 4, locale)} />
        <Readout label={copy.readoutTheory} value={formatValue(probing.theory, 4, locale)} />
        <Readout label={copy.readoutLongest} value={probing.longest.toLocaleString(locale)} />
      </Readouts>

      <LineChart
        title={copy.loadTitle}
        subtitle={copy.loadSubtitle}
        series={loadSeries}
        xLabel={copy.axisLoad}
        yLabel={copy.axisProbes}
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <p>{copy.load2}</p>

      <h2>{copy.birthdayHead}</h2>
      <p>{copy.birthday1}</p>
      <p>
        <Mono>{`23 keys, 365 slots → ${(collisionChance(23, 365) * 100).toFixed(1)}%`}</Mono>
        <br />
        <Mono>{`38 keys, 1024 slots → ${(collisionChance(38, 1024) * 100).toFixed(1)}%`}</Mono>
        <br />
        <Mono>{`1178 keys, 10⁶ slots → ${(collisionChance(1178, 1_000_000) * 100).toFixed(1)}%`}</Mono>
      </p>
      <p>{copy.birthday2}</p>

      <h2>{copy.growthHead}</h2>
      <p>{copy.growth1}</p>

      <DataTable
        caption={copy.growthTable}
        head={[
          copy.ruleColumn,
          copy.copiedColumn,
          copy.reallocColumn,
          copy.perAppendColumn,
          copy.worstColumn,
        ]}
        rows={growth.map((row) => ({
          key: row.rule,
          cells: [
            <Mono key="m">{row.rule}</Mono>,
            row.report.copied.toLocaleString(locale),
            row.report.reallocations.toLocaleString(locale),
            formatValue(row.report.perAppend, 4, locale),
            row.report.worstCopy.toLocaleString(locale),
          ],
          numeric: [false, true, true, true, true],
        }))}
      />

      <p>{copy.growth2}</p>

      <Finding title={copy.findingGrowth}>
        <p>{copy.findingGrowthBody}</p>
      </Finding>

      <h2>{copy.unionHead}</h2>
      <p>{copy.union1}</p>

      <DataTable
        caption={copy.unionTable}
        head={[copy.variantColumn, copy.opsColumn, copy.depthColumn]}
        rows={unions.map((row) => ({
          key: row.label,
          cells: [row.label, row.operations.toLocaleString(locale), row.depth],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.union2}</p>

      <Readouts>
        <Readout
          label={`${randomUnions.n.toLocaleString(locale)} × union + find`}
          value={randomUnions.operations.toLocaleString(locale)}
        />
        <Readout label="per call" value={formatValue(randomUnions.perCall, 5, locale)} />
      </Readouts>

      <Finding title={copy.findingUnion}>
        <p>{copy.findingUnionBody}</p>
      </Finding>

      <h2>{copy.treeHead}</h2>
      <p>{copy.tree1}</p>

      <Controls>
        <Choices
          label={copy.treeLabel}
          value={order}
          options={[
            { value: 'shuffled' as const, label: copy.treeShuffled },
            { value: 'sorted' as const, label: copy.treeSorted },
          ]}
          onChange={setOrder}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutHeight} value={tree.height.toLocaleString(locale)} />
        <Readout label={copy.readoutIdeal} value={formatValue(tree.ideal, 4, locale)} />
        <Readout label={copy.readoutSearch} value={tree.search.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.tree2}</p>

      <Finding title={copy.findingTree}>
        <p>{copy.findingTreeBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}

import { useMemo, useState } from 'react'
import { formatValue } from '../charts/scale'
import {
  KNOWN_BEAVERS,
  type Machine,
  answerAtLimit,
  censusOf,
  compress,
  decompress,
  haltingProfile,
  refute,
  run,
} from '../algorithms/limits'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'beaverHead'
  | 'beaver1'
  | 'statesLabel'
  | 'readoutMachines'
  | 'readoutHalted'
  | 'readoutSteps'
  | 'readoutOnes'
  | 'beaver2'
  | 'limitHead'
  | 'limit1'
  | 'limitCaption'
  | 'limitColumn'
  | 'answerColumn'
  | 'haltedColumn'
  | 'rightColumn'
  | 'yes'
  | 'no'
  | 'limit2'
  | 'findingLimit'
  | 'findingLimitBody'
  | 'knownHead'
  | 'known1'
  | 'knownCaption'
  | 'nColumn'
  | 'stepsColumn'
  | 'onesColumn'
  | 'foundColumn'
  | 'bySearch'
  | 'byProof'
  | 'known2'
  | 'findingKnown'
  | 'findingKnownBody'
  | 'detectHead'
  | 'detect1'
  | 'machineLabel'
  | 'machineChampion'
  | 'machineWalker'
  | 'machineStuck'
  | 'stepLabel'
  | 'readoutHalt'
  | 'readoutEndless'
  | 'readoutTape'
  | 'readoutSpan'
  | 'detect2'
  | 'findingDetect'
  | 'findingDetectBody'
  | 'diagonalHead'
  | 'diagonal1'
  | 'diagonalCaption'
  | 'oracleColumn'
  | 'claimedColumn'
  | 'actualColumn'
  | 'wrongColumn'
  | 'oracleAlways'
  | 'oracleNever'
  | 'oracleShort'
  | 'diagonal2'
  | 'compressHead'
  | 'compress1'
  | 'lengthLabel'
  | 'readoutTotal'
  | 'readoutShrunk'
  | 'readoutGrew'
  | 'readoutBest'
  | 'compress2'
  | 'findingCompress'
  | 'findingCompressBody'
  | 'findingBug'
  | 'findingBugBody'
  | 'closeHead'
  | 'close1'
  | 'close2'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'תוצאת אי־אפשרות נשמעת כמו סוף של שיחה ובדרך כלל היא ההתחלה שלה. "שום תוכנית לא יכולה להכריע אם תוכנית עוצרת" אינו אומר שאי אפשר להכריע דבר על עצירה — הוא אומר ששום תוכנית *אחת* אינה מכריעה את זה לכל קלט, וכל העבודה המעניינת היא בשאלה עד כמה תוכנית מסוימת מגיעה לפני שהיא פוגשת את הגבול.',
    intro2:
      'וזה ניתן למדידה. בדף הזה מנויות ומורצות כל מכונות טיורינג בנות שני מצבים ושלושה, וכך מחושבים שני הערכים הראשונים של פונקציה שידוע שאינה ניתנת לחישוב. הפונקציה אינה ניתנת לחישוב באופן כללי, וניתנת לחישוב לגמרי כש־n=2. המקום שבו שתי העובדות האלה נפגשות הוא הנושא.',
    beaverHead: 'הבונה החרוץ, מחושב במקום שבו אפשר',
    beaver1:
      'מכונה בת n מצבים מתחילה על סרט ריק. כמה צעדים יכולה כזו לרוץ לפני שהיא עוצרת? זו פונקציית הבונה החרוץ, והיא גדלה מהר יותר מכל פונקציה שניתנת לחישוב — אבל אפשר פשוט להריץ את כולן ולראות.',
    statesLabel: 'מצבים',
    readoutMachines: 'מכונות',
    readoutHalted: 'עצרו',
    readoutSteps: 'הצעדים הרבים ביותר',
    readoutOnes: 'האחדות הרבות ביותר',
    beaver2:
      'מיליון ומאה אלף מכונות בנות שלושה מצבים, כולן מורצות, בפחות משלוש שניות. התוצאה — 21 צעדים ו־6 אחדות — היא בדיוק BB(3) הידוע. שימו לב שהמכונה שרצה הכי הרבה צעדים והמכונה שהשאירה הכי הרבה אחדות אינן אותה מכונה: אלופת הצעדים עוצרת עם ארבע אחדות.',
    limitHead: 'ומדוע החיפוש אינו יכול לדעת שהוא צודק',
    limit1:
      'כל הרצה חייבת גבול צעדים, אחרת החיפוש בעצמו לא עוצר. השאלה היא מה החיפוש מדווח כשהגבול קטן מדי.',
    limitCaption: 'אותו חיפוש, גבולות שונים',
    limitColumn: 'גבול הצעדים',
    answerColumn: 'BB(3) נראה כמו',
    haltedColumn: 'מכונות שעצרו',
    rightColumn: 'נכון',
    yes: 'כן',
    no: 'לא',
    limit2:
      'עם גבול 5 החיפוש מדווח שהתשובה היא 5. עם 10 הוא מדווח 10. עם 21 הוא מדווח 21, ומשם הוא אינו משתנה לעולם — ושום דבר בחיפוש אינו אומר מה משני אלה קרה.',
    findingLimit: 'מתחת לערך האמיתי, התשובה היא תמיד הגבול — והחיפוש בטוח באותה מידה',
    findingLimitBody:
      'זה כל הלקח, בטבלה אחת. החיפוש אינו "קרוב יותר" בגבול 10 מאשר בגבול 5; הוא פשוט מדווח מספר אחר, ובשני המקרים המספר הוא הגבול שנתתם לו. 471,236 מכונות עצרו עד צעד 21 ואף אחת לא עצרה ב־479 הצעדים שאחרי — וזו ראיה חזקה מאוד ולא הוכחה. ההבדל בין שתי אלה הוא הסיבה היחידה ש־BB(5) דרש ארבעים שנה.',
    knownHead: 'ארבעה ערכים, ואז קיר',
    known1: 'הערכים הידועים של הפונקציה, ומה מהם נמצא כאן בחיפוש ומה דרש הוכחה.',
    knownCaption: 'כל מה שידוע',
    nColumn: 'מצבים',
    stepsColumn: 'צעדים',
    onesColumn: 'אחדות',
    foundColumn: 'איך נקבע',
    bySearch: 'חיפוש בדף הזה',
    byProof: 'הוכחה',
    known2:
      'BB(5) = 47,176,870 נקבע ביולי 2024 על ידי שיתוף הפעולה Busy Beaver Challenge, בהוכחה שפורמלה ב־Coq ומכריעה את כל 181,385,789 המכונות בנות חמישה מצבים. זהו הערך החדש הראשון מזה למעלה מארבעים שנה, והערך הראשון שאומת פורמלית אי פעם.',
    findingKnown: 'הפונקציה גדלה פי 440,905 בין המצב הרביעי לחמישי',
    findingKnownBody:
      '1, 6, 21, 107 — ואז 47,176,870. על BB(6) ידוע רק שהוא גדול מ־10↑↑15, שהוא סימון ולא מספר. וזו בדיוק הסיבה שהפונקציה אינה ניתנת לחישוב: היא גדלה מהר יותר מכל פונקציה שניתנת לחישוב, ולכן תוכנית שחישבה אותה הייתה חייבת לגדול מהר יותר מעצמה. ספירת המכונות מסבירה גם למה החיפוש כאן נעצר בשלושה מצבים: (4(n+1))^(2n−1), כלומר כל מצב נוסף מכפיל את העבודה במאות אלפים.',
    detectHead: 'גלאי הלולאות: מכריע חלק מהמקרים, לא את רובם',
    detect1:
      'חזרה על קונפיגורציה — אותו מצב, אותו מיקום ראש, אותו סרט — היא הוכחה שהמכונה אינה עוצרת לעולם, כי מכונת טיורינג דטרמיניסטית. זו ההוכחה הזולה ביותר מסוגה. בחרו מכונה והזיזו את גבול הצעדים.',
    machineLabel: 'המכונה',
    machineChampion: 'אלופת שלושת המצבים',
    machineWalker: 'הולכת ימינה לנצח',
    machineStuck: 'תקועה בלולאה',
    stepLabel: 'גבול הצעדים',
    readoutHalt: 'עצרה',
    readoutEndless: 'הוכח שאינה עוצרת',
    readoutTape: 'אחדות על הסרט',
    readoutSpan: 'תאים שנגעו',
    detect2:
      'על כל המכונות בנות שני מצבים הגלאי מוכיח ש־47 מתוך 920 אינן עוצרות — 5%. על שלושה מצבים, 40,998 מתוך 577,340 — 7%.',
    findingDetect: 'מכונה שהולכת ימינה לנצח לעולם אינה חוזרת על קונפיגורציה',
    findingDetectBody:
      'אדם רואה מיד שהיא אינה עוצרת; הגלאי אינו יכול להוכיח זאת לעולם, כי הסרט מאחוריה משתנה כל הזמן ולכן שום קונפיגורציה אינה חוזרת. זה הפער בין "הוכח שאינו עוצר" ל"ברור שאינו עוצר", וכל יוריסטיקת עצירה חיה בדיוק שם. שימו לב גם לכיוון שבו המספר זז: החלק שגלאי זול מצליח להכריע אינו גדל עם מספר המצבים.',
    diagonalHead: 'הטיעון האלכסוני, כפונקציה שאפשר לקרוא לה',
    diagonal1:
      'בהינתן אורקל שטוען שהוא מכריע עצירה, בונים את התוכנית ששואלת אותו על עצמה ואז עושה את ההפך. אם האורקל אומר שהיא עוצרת היא נכנסת ללולאה, ואם הוא אומר שהיא לא — היא חוזרת מיד.',
    diagonalCaption: 'שלושה אורקלים, שלוש טעויות',
    oracleColumn: 'האורקל',
    claimedColumn: 'טען',
    actualColumn: 'קרה',
    wrongColumn: 'טעה',
    oracleAlways: 'תמיד "עוצר"',
    oracleNever: 'תמיד "לא עוצר"',
    oracleShort: 'עוצר אם השם קצר',
    diagonal2:
      'זו אינה הוכחה — הוכחה דורשת קידוד אמיתי של תוכניות, וזה אינו כזה. זו צורת ההוכחה, מורצת: מה שהאורקל טוען והמה שקרה בפועל מוחזרים זה לצד זה כדי שאפשר יהיה להשוות אותם במקום לתאר אותם.',
    compressHead: 'דחיסה: טיעון הספירה, מורץ ולא מצוטט',
    compress1:
      'טיעון שובך היונים אומר שלכל היותר 2^n − 1 מתוך 2^n המחרוזות יכולות להתמפות למשהו קצר יותר, כי אין יותר מחרוזות קצרות יותר להתמפות אליהן. לכן דוחס שמקטין משהו חייב להגדיל משהו אחר. הזיזו את האורך.',
    lengthLabel: 'אורך המחרוזת',
    readoutTotal: 'מחרוזות',
    readoutShrunk: 'התכווצו',
    readoutGrew: 'גדלו',
    readoutBest: 'היחס הטוב ביותר',
    compress2:
      'החסם מתיר כמעט לכולן להתכווץ. מה שבאמת קורה לדוחס מסוים הוא ההפך: מתוך 65,536 מחרוזות באורך 16, בדיוק 242 מתכווצות ו־65,294 גדלות, ואף אחת אינה נשארת באותו אורך.',
    findingCompress: 'החסם הוא גבול האפשרי, ורחוק מאוד ממה שקורה',
    findingCompressBody:
      '0.37% מהמחרוזות מתכווצות. המקרה הטוב ביותר הוא 0.563 מהאורך והגרוע ביותר הוא פי 4.063 — וזה המחיר של הטוב ביותר. כשמישהו מבטיח "דחיסה של כל קובץ" הטענה אינה קשה, היא בלתי אפשרית, וזו טענה על ספירה ולא על דחיסה: אין בה שום דבר שתלוי בחוכמה של האלגוריתם.',
    findingBug: 'בדיקת ההלוך־ושוב מצאה באג שקריאת הקוד לא מצאה',
    findingBugBody:
      'הגרסה הראשונה של הדוחס כאן חסמה רצף ב־15 — האורך המרבי שנכנס בארבעה ביטים — והמשיכה עם אותו סמל, בעוד שהמפענח מחליף סמל בכל אורך. רצף של שישה־עשר אפסים נדחס ונפתח שגוי. הקוד נראה נכון בשתי הגרסאות; רק הבדיקה שמפענחת כל אחת מ־65,536 המחרוזות בחזרה גילתה את זה. הדוחס הנוכחי פולט רצפים לסירוגין בקפדנות ומוסיף רצף באורך אפס היכן שצריך, ולכן שישה־עשר אפסים הם 15, ואז רצף ריק של אחדות, ואז אפס אחד נוסף.',
    closeHead: 'מה בעצם נבחר כאן',
    close1:
      'שלושה גבולות שונים לגמרי. העצירה אינה ניתנת להכרעה — ובכל זאת 7% מהמקרים הפתוחים הוכרעו כאן בשורות ספורות. הבונה החרוץ אינו ניתן לחישוב — וחושב כאן עבור n=3, ונקבע ב־2024 עבור n=5. וטיעון הספירה בדחיסה אינו "קשה" אלא בלתי אפשרי, ובכל זאת כל קובץ שאתם מחזיקים נדחס.',
    close2:
      'ההבדל בכל שלושת המקרים הוא בין "לכל קלט" לבין "לקלט הזה". תוצאת אי־אפשרות אוסרת על שיטה אחת שעובדת תמיד; היא אינה אוסרת כלום על שיטה שעובדת לפעמים ויודעת מתי היא לא. וזו ההבחנה שמפרידה בין תחום שנסגר לתחום שנפתח.',
  },
  en: {
    intro1:
      'An impossibility result sounds like the end of a conversation and is usually the start of one. "No program can decide whether a program halts" does not mean nothing can be decided about halting — it means no *single* program decides it for every input, and all the interesting work is in how far a particular program gets before it meets its limit.',
    intro2:
      'And that is measurable. This page enumerates and runs every two-state and every three-state Turing machine, computing the first values of a function known to be uncomputable. The function is uncomputable in general and perfectly computable at n = 2. Where those two facts meet is the subject.',
    beaverHead: 'The busy beaver, computed where it can be',
    beaver1:
      'An n-state machine starts on a blank tape. How many steps can such a machine run before halting? That is the busy beaver function, and it grows faster than any computable function — but one can simply run all of them and look.',
    statesLabel: 'States',
    readoutMachines: 'Machines',
    readoutHalted: 'Halted',
    readoutSteps: 'Most steps',
    readoutOnes: 'Most ones',
    beaver2:
      'A million and a bit three-state machines, every one of them run, in under three seconds. The result — 21 steps and 6 ones — is exactly the known BB(3). Note that the machine running the most steps and the machine leaving the most ones are not the same machine: the step champion halts with four ones.',
    limitHead: 'And why the search cannot know that it is right',
    limit1:
      'Every run needs a step limit, or the search itself does not halt. The question is what the search reports when the limit is too small.',
    limitCaption: 'The same search at different limits',
    limitColumn: 'Step limit',
    answerColumn: 'BB(3) looks like',
    haltedColumn: 'Machines halted',
    rightColumn: 'Correct',
    yes: 'yes',
    no: 'no',
    limit2:
      'With a limit of 5 the search reports that the answer is 5. With 10 it reports 10. With 21 it reports 21, and from there it never changes again — and nothing in the search says which of those has happened.',
    findingLimit: 'Below the true value the answer is always the limit — and the search is equally confident',
    findingLimitBody:
      'This is the whole lesson in one table. The search is not "closer" at a limit of 10 than at 5; it simply reports a different number, and in both cases the number is the limit you gave it. 471,236 machines had halted by step 21 and not one more halts in the 479 steps after that — which is very strong evidence and not a proof. The difference between those two is the only reason BB(5) took forty years.',
    knownHead: 'Four values, and then a wall',
    known1: 'The known values of the function, and which of them this page found and which took a proof.',
    knownCaption: 'Everything that is known',
    nColumn: 'States',
    stepsColumn: 'Steps',
    onesColumn: 'Ones',
    foundColumn: 'How settled',
    bySearch: 'searched on this page',
    byProof: 'proof',
    known2:
      'BB(5) = 47,176,870 was settled in July 2024 by the Busy Beaver Challenge collaboration, in a proof formalised in Coq that decides all 181,385,789 five-state machines. It is the first new value in over forty years and the first ever to be formally verified.',
    findingKnown: 'The function grows by a factor of 440,905 between the fourth state and the fifth',
    findingKnownBody:
      '1, 6, 21, 107 — and then 47,176,870. Of BB(6) it is known only that it exceeds 10↑↑15, which is a notation rather than a number. And that is exactly why the function is uncomputable: it grows faster than any computable function, so a program computing it would have to grow faster than itself. The machine count explains why the search here stops at three states: (4(n+1))^(2n−1), so each extra state multiplies the work by hundreds of thousands.',
    detectHead: 'The loop detector: it settles some of the cases, not most',
    detect1:
      'A repeated configuration — same state, same head position, same tape — is a proof that the machine never halts, because a Turing machine is deterministic. It is the cheapest proof of its kind. Pick a machine and move the step limit.',
    machineLabel: 'The machine',
    machineChampion: 'The three-state champion',
    machineWalker: 'Walks right forever',
    machineStuck: 'Stuck in a loop',
    stepLabel: 'Step limit',
    readoutHalt: 'Halted',
    readoutEndless: 'Proved endless',
    readoutTape: 'Ones on the tape',
    readoutSpan: 'Cells touched',
    detect2:
      'Across every two-state machine the detector proves 47 of the 920 non-halters endless — 5%. Across three states, 40,998 of 577,340 — 7%.',
    findingDetect: 'A machine walking right forever never repeats a configuration',
    findingDetectBody:
      'A person sees at once that it never halts; the detector can never prove it, because the tape behind it keeps changing and so no configuration ever recurs. That is the gap between "proved endless" and "obviously endless", and every halting heuristic lives in it. Notice also which way the number moves: the share a cheap detector settles does not grow with the number of states.',
    diagonalHead: 'The diagonal argument, as a function you can call',
    diagonal1:
      'Given an oracle claiming to decide halting, build the program that asks it about itself and then does the opposite. If the oracle says it halts, it loops; if the oracle says it loops, it returns at once.',
    diagonalCaption: 'Three oracles, three mistakes',
    oracleColumn: 'The oracle',
    claimedColumn: 'Claimed',
    actualColumn: 'Happened',
    wrongColumn: 'Wrong',
    oracleAlways: 'always "halts"',
    oracleNever: 'always "loops"',
    oracleShort: 'halts if the name is short',
    diagonal2:
      'This is not a proof — a proof needs a real encoding of programs, and this is not one. It is the shape of the proof, executed: what the oracle claimed and what actually happened are returned side by side, so they can be compared rather than described.',
    compressHead: 'Compression: the counting argument, run rather than quoted',
    compress1:
      'The pigeonhole argument says at most 2^n − 1 of the 2^n strings can map to something shorter, because there are no more short strings than that to map them to. So a compressor that shrinks anything must grow something. Move the length.',
    lengthLabel: 'String length',
    readoutTotal: 'Strings',
    readoutShrunk: 'Shrunk',
    readoutGrew: 'Grew',
    readoutBest: 'Best ratio',
    compress2:
      'The bound permits nearly all of them to shrink. What actually happens to a fixed compressor is the opposite: of 65,536 strings of length 16, exactly 242 shrink and 65,294 grow, and not one stays the same length.',
    findingCompress: 'The bound is the limit of the possible, and nowhere near what occurs',
    findingCompressBody:
      '0.37% of strings shrink. The best case is 0.563 of the length and the worst is 4.063 times it — and that is the price of the best case. When somebody promises "compression of any file", the claim is not difficult but impossible, and it is a claim about counting rather than about compression: nothing in it depends on how clever the algorithm is.',
    findingBug: 'The round-trip check found a bug that reading the code did not',
    findingBugBody:
      'The first version of the compressor here capped a run at 15 — the largest length that fits in four bits — and carried on with the same symbol, while the decoder alternates symbols after every length. A run of sixteen zeroes compressed and decompressed wrongly. The code looks correct in both versions; only the check that decodes all 65,536 strings back found it. The present compressor emits runs strictly alternating and inserts a zero-length run where needed, so sixteen zeroes become 15, then an empty run of ones, then one more zero.',
    closeHead: 'What is actually being chosen here',
    close1:
      'Three entirely different limits. Halting is undecidable — and yet 7% of the open cases were settled here in a few lines. The busy beaver is uncomputable — and is computed here for n = 3, and was settled in 2024 for n = 5. And the counting argument about compression is not "hard" but impossible, and yet every file you hold is compressed.',
    close2:
      'The difference in all three is between "for every input" and "for this input". An impossibility result forbids one method that always works; it forbids nothing at all about a method that works sometimes and knows when it does not. That distinction is what separates a subject that closes from a subject that opens.',
  },
}

const WALKER: Machine = [[{ write: 1, move: 1, next: 0 }, { write: 1, move: 1, next: 0 }]]
const STUCK: Machine = [
  [{ write: 0, move: 1, next: 1 }, { write: 0, move: 1, next: 1 }],
  [{ write: 0, move: -1, next: 0 }, { write: 0, move: -1, next: 0 }],
]
const LIMITS = [5, 10, 15, 20, 21, 22, 50] as const
const CENSUS_LENGTHS = [4, 8, 12, 16] as const

export default function LimitsLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const [states, setStates] = useState(2)
  const [which, setWhich] = useState<'champion' | 'walker' | 'stuck'>('walker')
  const [steps, setSteps] = useState(21)
  const [length, setLength] = useState(16)

  // Computed once: the three-state search is a second's work and the two-state one is instant,
  // so both are done eagerly and the slider only picks between the results.
  const searches = useMemo(
    () =>
      ({ 1: haltingProfile(1, 200), 2: haltingProfile(2, 200), 3: haltingProfile(3, 200) }) as const,
    [],
  )
  const search = searches[states as 1 | 2 | 3]

  const limitRows = useMemo(
    () => LIMITS.map((limit) => ({ limit, result: answerAtLimit(searches[3], limit) })),
    [searches],
  )

  const machine = which === 'walker' ? WALKER : which === 'stuck' ? STUCK : searches[3].champion!
  const traced = run(machine, steps, true)

  const oracles = [
    { name: copy.oracleAlways, oracle: () => true },
    { name: copy.oracleNever, oracle: () => false },
    { name: copy.oracleShort, oracle: (program: string) => program.length < 5 },
  ].map((entry) => ({ name: entry.name, ...refute(entry.oracle) }))

  const census = useMemo(() => censusOf(length), [length])
  const censusRows = useMemo(
    () => CENSUS_LENGTHS.map((n) => ({ n, census: censusOf(n) })),
    [],
  )

  const sample = '0'.repeat(16)

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.beaverHead}</h2>
      <p>{copy.beaver1}</p>

      <Controls>
        <Slider
          label={copy.statesLabel}
          value={states}
          min={1}
          max={3}
          step={1}
          onChange={setStates}
          display={String(states)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutMachines} value={search.machines.toLocaleString(locale)} />
        <Readout label={copy.readoutHalted} value={search.halted.toLocaleString(locale)} />
        <Readout label={copy.readoutSteps} value={search.steps.toLocaleString(locale)} />
        <Readout label={copy.readoutOnes} value={search.ones.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.beaver2}</p>

      <h2>{copy.limitHead}</h2>
      <p>{copy.limit1}</p>

      <DataTable
        caption={copy.limitCaption}
        head={[copy.limitColumn, copy.answerColumn, copy.haltedColumn, copy.rightColumn]}
        rows={limitRows.map((row) => ({
          key: String(row.limit),
          cells: [
            <Mono key="m">{row.limit}</Mono>,
            row.result.steps.toLocaleString(locale),
            row.result.halted.toLocaleString(locale),
            row.result.steps === 21 ? copy.yes : copy.no,
          ],
          numeric: [false, true, true, false],
        }))}
      />

      <p>{copy.limit2}</p>

      <Finding title={copy.findingLimit}>
        <p>{copy.findingLimitBody}</p>
      </Finding>

      <h2>{copy.knownHead}</h2>
      <p>{copy.known1}</p>

      <DataTable
        caption={copy.knownCaption}
        head={[copy.nColumn, copy.stepsColumn, copy.onesColumn, copy.foundColumn]}
        rows={Object.entries(KNOWN_BEAVERS).map(([n, value]) => ({
          key: n,
          cells: [
            <Mono key="m">{n}</Mono>,
            value.steps.toLocaleString(locale),
            value.ones.toLocaleString(locale),
            Number(n) <= 3 ? copy.bySearch : copy.byProof,
          ],
          numeric: [false, true, true, false],
        }))}
      />

      <p>{copy.known2}</p>

      <Finding title={copy.findingKnown}>
        <p>{copy.findingKnownBody}</p>
      </Finding>

      <h2>{copy.detectHead}</h2>
      <p>{copy.detect1}</p>

      <Controls>
        <Choices
          label={copy.machineLabel}
          value={which}
          options={[
            { value: 'champion' as const, label: copy.machineChampion },
            { value: 'walker' as const, label: copy.machineWalker },
            { value: 'stuck' as const, label: copy.machineStuck },
          ]}
          onChange={setWhich}
        />
        <Slider
          label={copy.stepLabel}
          value={steps}
          min={1}
          max={60}
          step={1}
          onChange={setSteps}
          display={String(steps)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutHalt} value={traced.halted ? copy.yes : copy.no} />
        <Readout label={copy.readoutEndless} value={traced.provedEndless ? copy.yes : copy.no} />
        <Readout label={copy.readoutTape} value={traced.ones.toLocaleString(locale)} />
        <Readout label={copy.readoutSpan} value={traced.span.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.detect2}</p>

      <Finding title={copy.findingDetect}>
        <p>{copy.findingDetectBody}</p>
      </Finding>

      <h2>{copy.diagonalHead}</h2>
      <p>{copy.diagonal1}</p>

      <DataTable
        caption={copy.diagonalCaption}
        head={[copy.oracleColumn, copy.claimedColumn, copy.actualColumn, copy.wrongColumn]}
        rows={oracles.map((row) => ({
          key: row.name,
          cells: [
            row.name,
            row.claimed ? copy.yes : copy.no,
            row.actual ? copy.yes : copy.no,
            row.claimed === row.actual ? copy.no : copy.yes,
          ],
          numeric: [false, false, false, false],
        }))}
      />

      <p>{copy.diagonal2}</p>

      <h2>{copy.compressHead}</h2>
      <p>{copy.compress1}</p>

      <Controls>
        <Slider
          label={copy.lengthLabel}
          value={length}
          min={4}
          max={18}
          step={1}
          onChange={setLength}
          display={String(length)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutTotal} value={census.total.toLocaleString(locale)} />
        <Readout
          label={copy.readoutShrunk}
          value={`${census.shrunk.toLocaleString(locale)} (${formatValue((100 * census.shrunk) / census.total, 2, locale)}%)`}
        />
        <Readout label={copy.readoutGrew} value={census.grew.toLocaleString(locale)} />
        <Readout label={copy.readoutBest} value={formatValue(census.best, 3, locale)} />
      </Readouts>

      <DataTable
        caption={copy.compressHead}
        head={[copy.lengthLabel, copy.readoutTotal, copy.readoutShrunk, copy.readoutGrew, copy.readoutBest]}
        rows={censusRows.map((row) => ({
          key: String(row.n),
          cells: [
            <Mono key="m">{row.n}</Mono>,
            row.census.total.toLocaleString(locale),
            row.census.shrunk.toLocaleString(locale),
            row.census.grew.toLocaleString(locale),
            formatValue(row.census.best, 3, locale),
          ],
          numeric: [false, true, true, true, true],
        }))}
      />

      <p>{copy.compress2}</p>
      <p>
        <Mono>{`"${sample}" (16) → ${compress(sample).length} bits, back again: ${decompress(compress(sample)) === sample}`}</Mono>
      </p>

      <Finding title={copy.findingCompress}>
        <p>{copy.findingCompressBody}</p>
      </Finding>

      <Finding title={copy.findingBug}>
        <p>{copy.findingBugBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
    </>
  )
}

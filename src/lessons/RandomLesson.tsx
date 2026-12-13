import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter } from '../algorithms/cost'
import {
  bloomBestHashes,
  bloomFalseRate,
  bloomFilter,
  chiSquared,
  countDistinct,
  countDistinctSingle,
  distinctStrings,
  isPrime,
  isProbablyPrime,
  majorityVote,
  passesBase,
  positionCounts,
  quicksortFixed,
  quicksortRandom,
  reservoirSample,
  shuffle,
  shuffleBiased,
} from '../algorithms/random'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'vegasHead'
  | 'vegas1'
  | 'inputLabel'
  | 'inputSorted'
  | 'inputShuffled'
  | 'inputReversed'
  | 'readoutFixed'
  | 'readoutRandom'
  | 'readoutRatio'
  | 'readoutIdeal'
  | 'vegas2'
  | 'findingVegas'
  | 'findingVegasBody'
  | 'reservoirHead'
  | 'reservoir1'
  | 'reservoirCaption'
  | 'itemColumn'
  | 'keptColumn'
  | 'deviationColumn'
  | 'reservoir2'
  | 'bloomHead'
  | 'bloom1'
  | 'itemsLabel'
  | 'hashesLabel'
  | 'readoutLoad'
  | 'readoutPredicted'
  | 'readoutMeasured'
  | 'readoutMissing'
  | 'bloom2'
  | 'findingBloom'
  | 'findingBloomBody'
  | 'distinctHead'
  | 'distinct1'
  | 'distinctCaption'
  | 'bitsColumn'
  | 'registersColumn'
  | 'estimateColumn'
  | 'errorColumn'
  | 'boundColumn'
  | 'distinct2'
  | 'findingDistinct'
  | 'findingDistinctBody'
  | 'majorityHead'
  | 'majority1'
  | 'streamLabel'
  | 'streamMajority'
  | 'streamThirds'
  | 'streamPlurality'
  | 'readoutCandidate'
  | 'readoutOccurrences'
  | 'readoutConfirmed'
  | 'readoutShare'
  | 'majority2'
  | 'findingMajority'
  | 'findingMajorityBody'
  | 'primeHead'
  | 'prime1'
  | 'primeCaption'
  | 'numberColumn'
  | 'base2Column'
  | 'base3Column'
  | 'base5Column'
  | 'actuallyColumn'
  | 'prime2'
  | 'shuffleHead'
  | 'shuffle1'
  | 'shuffleCaption'
  | 'valueColumn'
  | 'versionLabel'
  | 'versionGood'
  | 'versionBad'
  | 'readoutChi'
  | 'readoutWorst'
  | 'readoutPermutation'
  | 'readoutTrials'
  | 'shuffle2'
  | 'findingShuffle'
  | 'findingShuffleBody'
  | 'closeHead'
  | 'close1'
  | 'close2'
  | 'yes'
  | 'no'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'אקראיות קונה שני דברים שונים, וקל לבלבל ביניהם. אלגוריתם לאס־וגאס תמיד צודק ולפעמים איטי: אי אפשר לבנות מקרה גרוע ל־quicksort אקראי גם אם יודעים את כל הקוד, כי לא יודעים את הטלות המטבע. אלגוריתם מונטה־קרלו תמיד מהיר ולפעמים שגוי, והשימושיים שבהם שגויים בכיוון מבוקר אחד.',
    intro2:
      'החצי השני הוא זרימה. כשהנתונים גדולים מכדי לשמור אותם, תשובה מדויקת אינה רק יקרה אלא בלתי אפשרית, והשאלה משתנה מ"כמה מהר" ל"כמה מעט אפשר לזכור ועדיין להיות שימושי". רוב המדידות כאן עוסקות בפער בין השגיאה שנוסחה מבטיחה לשגיאה שבאמת קורית.',
    vegasHead: 'לאס וגאס: תמיד צודק, לפעמים איטי',
    vegas1:
      'quicksort שבוחר את האיבר הראשון כציר הוא ריבועי על קלט ממוין — וקלט ממוין הוא הקלט הנפוץ ביותר בעולם. בחירת הציר באקראי אינה מתקנת את המקרה הגרוע; היא מונעת ממישהו למסור אותו לכם.',
    inputLabel: 'הקלט',
    inputSorted: 'ממוין',
    inputShuffled: 'מעורבב',
    inputReversed: 'הפוך',
    readoutFixed: 'ציר קבוע',
    readoutRandom: 'ציר אקראי',
    readoutRatio: 'יחס',
    readoutIdeal: 'n log n',
    vegas2:
      'על קלט מעורבב שני הצירים זהים כמעט לגמרי: 24,723 מול 24,225, הפרש של 2.1%. על קלט ממוין זה 1,999,000 מול 26,180.',
    findingVegas: 'האקראיות אינה האצה — היא הסרת הסמכות של הקלט',
    findingVegasBody:
      '1,999,000 הוא בדיוק n(n−1)/2, כלומר המקרה הריבועי המלא, והוא יוצא גם על קלט ממוין וגם על קלט הפוך — לציר הראשון שניהם אותו מקרה. הגרסה האקראית עולה בין 22,293 ל־27,196 על פני עשרים זרעים, פיזור של 22%, והגרוע שבהם עדיין קטן פי 73.5 מהמקרה הריבועי. שימו לב מה לא השתנה: המקרה הגרוע *קיים* גם בגרסה האקראית ועדיין ריבועי. מה שהשתנה הוא שכדי להגיע אליו צריך לדעת את פלט המחולל, לא את קוד התוכנית.',
    reservoirHead: 'דגימת מאגר: מדגם הוגן מזרם שאורכו לא ידוע',
    reservoir1:
      'שמרו את k הפריטים הראשונים; הפריט ה־i מחליף אחד מהם בהסתברות k/i. התוצאה היא מדגם אחיד בלי לדעת כמה פריטים יהיו ובלי לשמור יותר מ־k. ההוכחה היא אינדוקציה בשורה אחת, וזו בדיוק הטענה שצריך לבדוק אמפירית במקום להאמין לה.',
    reservoirCaption: '5 מתוך 20, ארבעת אלפים פעמים',
    itemColumn: 'פריט',
    keptColumn: 'נשמר',
    deviationColumn: 'סטייה',
    reservoir2:
      'כל פריט אמור להישמר 1,000 פעמים, והמדידות נעות בין 944 ל־1,069 — חי בריבוע 20.32 על 19 דרגות חופש, כלומר כמעט בדיוק הערך הצפוי. והמחיר: על 100,000 פריטים עם k=10 מתבצעות 90 כתיבות בלבד, כי סכום ההסתברויות הוא k·ln(n/k) ≈ 92.',
    bloomHead: 'מסנן בלום: השגיאה שיכולה רק לבזבז זמן',
    bloom1:
      'k פונקציות גיבוב לתוך m ביטים. "לא נמצא" היא התשובה היחידה שהמסנן בטוח בה — הוא לעולם אינו מדווח שפריט שמור חסר, ולכן מטמון שמשתמש בו לעולם אינו מפספס ערך ששמר. הזיזו את מספר הפריטים ואת מספר הגיבובים.',
    itemsLabel: 'פריטים שמורים',
    hashesLabel: 'פונקציות גיבוב',
    readoutLoad: 'ביטים שהודלקו',
    readoutPredicted: 'שיעור חזוי',
    readoutMeasured: 'שיעור נמדד',
    readoutMissing: 'שליליות שגויות',
    bloom2:
      'השליליות השגויות הן תמיד אפס, בכל עומס — זו הערובה היחידה שיש למסנן, וזו הסיבה שמשתמשים בו. אבל השיעור החיובי השגוי אינו מה שהנוסחה אומרת.',
    findingBloom: 'השיעור האמיתי גדול פי 2.8 ממה שהנוסחה מבטיחה',
    findingBloomBody:
      'עם 10,000 ביטים, 7 גיבובים ו־1,000 פריטים, הנוסחה מבטיחה 0.82% והמדידה נותנת 2.29%. הנוסחה מניחה k פונקציות גיבוב בלתי תלויות ואחידות; המסנן הזה, כמו רוב המסננים, גוזר את k המיקומים משני גיבובים לפי h1 + i·h2 — זול, סטנדרטי, ולא בלתי תלוי. שימו לב שעומס הביטים דווקא כן תואם לחיזוי, 0.487 מול 0.503, כלומר הביטים מתמלאים כצפוי; מה שחורג הוא אי־התלות בין המיקומים שמפתח יחיד נוגע בהם. המסקנה המעשית: הנוסחה נכונה כצורה ולא כמספר. היא צודקת לגבי המגמה — פי שלושה פריטים ומגיעים ל־46%, בעומס מלא ל־97% — ואין לצטט אותה בשתי ספרות אחרי הנקודה על שום מימוש מסוים.',
    distinctHead: 'לספור ערכים שונים בקילובייט',
    distinct1:
      'אם הגיבובים אחידים, גיבוב עם r אפסים מובילים מרמז שעברו כ־2^r ערכים שונים. רגיסטר אחד הוא אומד נורא; התיקון הוא למצע הרבה מהם, וזה בדיוק HyperLogLog.',
    distinctCaption: '100,000 ערכים שונים',
    bitsColumn: 'ביטים',
    registersColumn: 'רגיסטרים',
    estimateColumn: 'אומדן',
    errorColumn: 'שגיאה',
    boundColumn: 'חסם תיאורטי',
    distinct2:
      'רגיסטר יחיד יכול להחזיר רק חזקות של שתיים, וזו כל הבעיה איתו: על 1,000 ערכים שונים הוא אומר 8,192. 1,024 רגיסטרים — קילובייט אחד, לא משנה מה n — נופלים בטווח של 3.5%.',
    findingDistinct: 'השגיאה קטנה כשורש מספר הרגיסטרים, והתיקון לטווח קטן הוא מה שמשמיטים',
    findingDistinctBody:
      'השגיאה הסטנדרטית התיאורטית היא 1.04/√רגיסטרים: 26% ב־16 רגיסטרים, 6.5% ב־256, 0.8% ב־16,384. המדידות נופלות בתוך החסם בכל גודל, וזה כל מה שדגימה אחת יכולה להראות. והחלק שרוב התיאורים משמיטים הוא תיקון הטווח הקטן: בלעדיו האומדן לקבוצה של חמישה ערכים הוא שטות, ואיתו קבוצה של חמישה נקראת 5.0 וקבוצה של אחד נקראת 1.0. מבנה שמעריך נכון רק בטווח שבו ממילא אפשר היה לספור במדויק אינו מבנה שימושי.',
    majorityHead: 'הצבעת הרוב: מוצאת את המועמד היחיד, לא את התשובה',
    majority1:
      'מועמד אחד, מונה אחד, מעבר אחד — ארבע שורות שהנכונות שלהן מפתיעה באמת. החלק שמשמיטים הוא שהאלגוריתם אינו מחליט אם יש רוב בכלל: הוא מוצא את הערך היחיד שיכול להיות רוב, ומעבר שני נדרש כדי לדעת.',
    streamLabel: 'הזרם',
    streamMajority: '60 מתוך 100 זהים',
    streamThirds: 'שלושה ערכים במחזור',
    streamPlurality: '40 / 35 / 25',
    readoutCandidate: 'המועמד',
    readoutOccurrences: 'מופעים',
    readoutConfirmed: 'אושר כרוב',
    readoutShare: 'חלקו',
    majority2:
      'על זרם בלי רוב בכלל האלגוריתם מחזיר מועמד — ומועמד שמופיע 33 פעמים מתוך 100. מימוש שמחזיר את המועמד בלבד שגוי בדיוק על הקלט שאיש לא בדק.',
    findingMajority: 'גם "בדיוק חצי" אינו רוב, וזו שגיאת ההיסט שהאלגוריתם מזמין',
    findingMajorityBody:
      '[1,1,2,2] מחזיר את 1 עם שני מופעים, ושניים אינם רוב מתוך ארבעה; [1,1,1,2] כן. התנאי הוא 2·מופעים > אורך ולא ≥, וההבדל הוא בדיוק המקרה שבו שתי אפשרויות שקולות. ריבוי אינו רוב: 40 מתוך 100 הוא הערך השכיח ביותר ועדיין לא רוב, והמעבר השני הוא מה שמבחין ביניהם.',
    primeHead: 'ראשוניות: מבחן ששגוי בהסתברות שאתם בוחרים',
    prime1:
      'מילר–רבין מכריז "פריק" בוודאות ו"ראשוני" בהסתברות. כל סיבוב שעובר משאיר לכל היותר רבע סיכוי שפריק חמק, ולכן k סיבובים משאירים 4^-k. הטבלה מראה למה בסיס קבוע אינו הוכחה.',
    primeCaption: 'פריקים שעוברים בסיסים קבועים',
    numberColumn: 'מספר',
    base2Column: 'בסיס 2',
    base3Column: 'בסיס 3',
    base5Column: 'בסיס 5',
    actuallyColumn: 'ראשוני באמת',
    prime2:
      'הפריקים שעוברים את בסיס 2 מתחת ל־10,000 הם בדיוק 2047, 3277, 4033, 4681 ו־8321 — רשימה מפורסמת, שהחיפוש כאן משחזר. סיבוב אחד חולק על חלוקת ניסיון ב־4 מתוך 9,999 המספרים האי־זוגיים מתחת ל־20,000; שני סיבובים חולקים באפס מהם. וארבעים הסיבובים המקובלים משאירים כ־10^-24 — לא אפס, וקטן יותר מהסיכוי שהמכונה טועה בכל דבר אחר.',
    shuffleHead: 'ערבוב, והבאג בן השורה האחת',
    shuffle1:
      'פישר–ייטס מחליף כל מיקום עם מיקום שנבחר אחיד מתוכו או לפניו. הבאג הנפוץ ביותר בכל התחום הוא לבחור מתוך כל המערך במקום מתוך הרישא — הוא נראה זהה, והוא מחזיר תמורה בכל פעם.',
    shuffleCaption: '60,000 ערבובים של שישה פריטים: כמה פעמים כל ערך נחת בכל מיקום',
    valueColumn: 'ערך',
    versionLabel: 'הגרסה',
    versionGood: 'פישר–ייטס',
    versionBad: 'הגרסה השגויה',
    readoutChi: 'חי בריבוע',
    readoutWorst: 'הסטייה הגרועה',
    readoutPermutation: 'תמיד תמורה',
    readoutTrials: 'צפוי בכל תא',
    shuffle2:
      'שתי הגרסאות מחזירות תמורה בכל אחד מאלף הזרעים. זו התכונה שבדיקה הייתה בודקת, והיא אינה רואה את הבאג בכלל.',
    findingShuffle: 'חי בריבוע 32.7 מול 36,120 — על אותו קוד פחות או יותר',
    findingShuffleBody:
      'בפישר־ייטס אף תא אינו חורג ביותר מ־1.9%. בגרסה השגויה יש תא שחורג ב־140.8%: האיבר הראשון נשאר במקום הראשון 24,081 פעמים במקום 10,000, ויורד משם בהדרגה — 10,155, 8,245, 6,888, 5,841, 4,790. לבאג יש חתימה ולא רק גודל. ושימו לב מה כן נכון בשתי הגרסאות: כל שורה וכל עמודה מסתכמות במספר הניסיונות, וכל פלט הוא תמורה. שתי טענות נכונות לחלוטין שאינן אומרות דבר על אחידות.',
    closeHead: 'מה בעצם נבחר כאן',
    close1:
      'שלוש עסקאות שונות עם אקראיות. לאס וגאס מוותר על זמן ריצה קבוע ושומר על נכונות. מונטה־קרלו מוותר על נכונות ושומר על מהירות — ורק אם השגיאה חד־כיוונית זה שימושי. וזרימה מוותרת על דיוק כדי לא לשמור את הנתונים בכלל, ואז השאלה היחידה היא כמה השגיאה גדולה ועד כמה היא צפויה.',
    close2:
      'בשלושת המקרים מה שנדרש הוא בדיוק מה שאי אפשר להסיק מקריאת הקוד: האם ההתפלגות היא זו שחשבתם. הערבוב השגוי נראה נכון, מסנן הבלום עמד בכל בדיקת נכונות, והאומד עם רגיסטר אחד מחזיר מספר יפה. רק ספירה גילתה את שלושתם.',
    yes: 'כן',
    no: 'לא',
  },
  en: {
    intro1:
      'Randomness buys two different things, and they are easy to confuse. A Las Vegas algorithm is always right and sometimes slow: nobody can construct a worst case for randomised quicksort even knowing all of the code, because they do not know the coin flips. A Monte Carlo algorithm is always fast and sometimes wrong, and the useful ones are wrong in one controlled direction.',
    intro2:
      'Streaming is the other half. When the data is too large to keep, an exact answer is not merely expensive but impossible, and the question changes from "how fast" to "how little can be remembered and still be useful". Most of the measurements here are about the gap between the error a formula promises and the error that actually occurs.',
    vegasHead: 'Las Vegas: always right, sometimes slow',
    vegas1:
      'Quicksort taking the first element as its pivot is quadratic on sorted input — and sorted input is the most common input in the world. Choosing the pivot at random does not fix the worst case; it stops anyone handing it to you.',
    inputLabel: 'The input',
    inputSorted: 'Sorted',
    inputShuffled: 'Shuffled',
    inputReversed: 'Reversed',
    readoutFixed: 'Fixed pivot',
    readoutRandom: 'Random pivot',
    readoutRatio: 'Ratio',
    readoutIdeal: 'n log n',
    vegas2:
      'On shuffled input the two pivots are nearly identical: 24,723 against 24,225, a difference of 2.1%. On sorted input it is 1,999,000 against 26,180.',
    findingVegas: 'Randomisation is not a speed-up — it is the removal of the input’s authority',
    findingVegasBody:
      '1,999,000 is exactly n(n−1)/2, the full quadratic, and it comes out the same on sorted and on reversed input — to a first-element pivot those are the same instance. The randomised version costs between 22,293 and 27,196 over twenty seeds, a spread of 22%, and the worst of them is still 73.5 times below the quadratic case it replaced. Notice what did not change: the bad case still *exists* in the randomised version and is still quadratic. What changed is that reaching it requires knowing the generator’s output rather than the program’s source.',
    reservoirHead: 'Reservoir sampling: a fair sample of a stream of unknown length',
    reservoir1:
      'Keep the first k items; the i-th item replaces one of them with probability k/i. The result is a uniform sample without ever knowing how many items there will be or holding more than k. The proof is a one-line induction, and that is exactly the kind of claim to test empirically rather than believe.',
    reservoirCaption: '5 of 20, four thousand times',
    itemColumn: 'Item',
    keptColumn: 'Kept',
    deviationColumn: 'Deviation',
    reservoir2:
      'Each item should be kept 1,000 times, and the counts run from 944 to 1,069 — a chi-squared of 20.32 on 19 degrees of freedom, which is almost exactly its expected value. And the cost: over 100,000 items with k=10 there are only 90 writes, because the probabilities sum to k·ln(n/k) ≈ 92.',
    bloomHead: 'The Bloom filter: an error that can only waste time',
    bloom1:
      'k hash functions into m bits. "Absent" is the only answer the filter is sure of — it never reports a stored item missing, so a cache using it never misses a value it stored. Move the item count and the hash count.',
    itemsLabel: 'Items stored',
    hashesLabel: 'Hash functions',
    readoutLoad: 'Bits set',
    readoutPredicted: 'Predicted rate',
    readoutMeasured: 'Measured rate',
    readoutMissing: 'False negatives',
    bloom2:
      'The false negatives are zero at every load — that is the filter’s one guarantee, and the reason to use it at all. But the false-positive rate is not what the formula says.',
    findingBloom: 'The real rate is 2.8 times what the formula promises',
    findingBloomBody:
      'With 10,000 bits, 7 hashes and 1,000 items, the formula promises 0.82% and the measurement gives 2.29%. The formula assumes k independent uniform hash functions; this filter, like most, derives its k positions from two hashes as h1 + i·h2 — cheap, standard, and not independent. Notice that the bit load *does* match the prediction, 0.487 against 0.503, so the bits are filling as expected; what is off is the independence of the positions a single key touches. The practical conclusion: the formula is right as a shape and not as a number. It gets the trend right — triple the items and it reaches 46%, overload it and it reaches 97% — and it should not be quoted to two decimal places about any particular implementation.',
    distinctHead: 'Counting distinct values in a kilobyte',
    distinct1:
      'If hashes are uniform, a hash with r leading zeros suggests about 2^r distinct values have gone past. One register is a terrible estimator; the fix is to average many of them, which is what HyperLogLog is.',
    distinctCaption: '100,000 distinct values',
    bitsColumn: 'Bits',
    registersColumn: 'Registers',
    estimateColumn: 'Estimate',
    errorColumn: 'Error',
    boundColumn: 'Theoretical bound',
    distinct2:
      'A single register can only ever return a power of two, which is the whole problem with it: on 1,000 distinct values it says 8,192. A thousand registers — one kilobyte, whatever n is — land within 3.5%.',
    findingDistinct: 'The error falls with the square root of the register count, and the small-range correction is the part that gets left out',
    findingDistinctBody:
      'The theoretical standard error is 1.04/√registers: 26% at 16 registers, 6.5% at 256, 0.8% at 16,384. The measurements fall inside the bound at every size, which is all a single sample can show. And the part most descriptions omit is the small-range correction: without it the estimate for a handful of values is nonsense, and with it a set of five reads as 5.0 and a set of one reads as 1.0. A structure that only estimates correctly in the range where you could have counted exactly anyway is not a useful structure.',
    majorityHead: 'The majority vote: it finds the only candidate, not the answer',
    majority1:
      'One candidate, one counter, one pass — four lines whose correctness is genuinely surprising. The part that gets left out is that the algorithm does not decide whether a majority exists at all: it finds the only value that could be one, and a second pass is needed to know.',
    streamLabel: 'The stream',
    streamMajority: '60 of 100 the same',
    streamThirds: 'Three values cycling',
    streamPlurality: '40 / 35 / 25',
    readoutCandidate: 'Candidate',
    readoutOccurrences: 'Occurrences',
    readoutConfirmed: 'Confirmed majority',
    readoutShare: 'Its share',
    majority2:
      'On a stream with no majority at all the algorithm returns a candidate — one that occurs 33 times out of 100. An implementation returning the candidate alone is wrong on exactly the input nobody tested.',
    findingMajority: 'Exactly half is not a majority either, and that is the off-by-one this invites',
    findingMajorityBody:
      '[1,1,2,2] returns 1 with two occurrences, and two is not a majority of four; [1,1,1,2] is. The condition is 2·occurrences > length and not ≥, and the difference is precisely the case where two options are tied. A plurality is not a majority either: 40 of 100 is the most common value and still not a majority, and the second pass is what tells them apart.',
    primeHead: 'Primality: a test that is wrong with a probability you choose',
    prime1:
      'Miller–Rabin says "composite" with certainty and "prime" with a probability. Each round that passes leaves at most a quarter chance that a composite slipped through, so k rounds leave 4^-k. The table shows why a fixed base is not a proof.',
    primeCaption: 'Composites that pass fixed bases',
    numberColumn: 'Number',
    base2Column: 'Base 2',
    base3Column: 'Base 3',
    base5Column: 'Base 5',
    actuallyColumn: 'Actually prime',
    prime2:
      'The composites passing base 2 below 10,000 are exactly 2047, 3277, 4033, 4681 and 8321 — a published list, which the search here reproduces. One round disagrees with trial division on 4 of the 9,999 odd numbers below 20,000; two rounds disagree on none of them. And the customary forty rounds leave about 10⁻²⁴ — not zero, and smaller than the chance of the machine being wrong about anything else.',
    shuffleHead: 'Shuffling, and the one-line bug',
    shuffle1:
      'Fisher–Yates swaps each position with one chosen uniformly from it or before it. The most common bug in the whole subject is to choose from the whole array instead of the prefix — it looks identical, and it returns a permutation every time.',
    shuffleCaption: '60,000 shuffles of six items: how often each value landed in each position',
    valueColumn: 'Value',
    versionLabel: 'Version',
    versionGood: 'Fisher–Yates',
    versionBad: 'The buggy one',
    readoutChi: 'Chi-squared',
    readoutWorst: 'Worst deviation',
    readoutPermutation: 'Always a permutation',
    readoutTrials: 'Expected per cell',
    shuffle2:
      'Both versions return a permutation on every one of a thousand seeds. That is the property a test would check, and it cannot see the bug at all.',
    findingShuffle: 'Chi-squared 32.7 against 36,120 — from roughly the same code',
    findingShuffleBody:
      'In Fisher–Yates no cell is more than 1.9% out. In the buggy version one cell is 140.8% out: the first element stays in first place 24,081 times instead of 10,000, and falls away steadily from there — 10,155, 8,245, 6,888, 5,841, 4,790. The bug has a signature and not merely a size. And notice what stays true in both: every row and every column sums to the trial count, and every output is a permutation. Two entirely true statements that say nothing about uniformity.',
    closeHead: 'What is actually being chosen here',
    close1:
      'Three different bargains with chance. Las Vegas gives up a fixed running time and keeps correctness. Monte Carlo gives up correctness and keeps speed — and is only useful where the error runs one way. Streaming gives up accuracy in order not to keep the data at all, and then the only question is how large the error is and how predictable.',
    close2:
      'In all three the thing you need is exactly the thing reading the code cannot tell you: whether the distribution is the one you think. The broken shuffle looks right, the Bloom filter passed every correctness test, and the one-register estimator returns a perfectly respectable number. Only counting found all three.',
    yes: 'yes',
    no: 'no',
  },
}

const SORTED = Array.from({ length: 2000 }, (_, i) => i)
const INPUTS = {
  sorted: SORTED,
  shuffled: shuffle(SORTED, 7),
  reversed: [...SORTED].reverse(),
} as const
type InputName = keyof typeof INPUTS

const STREAMS = {
  majority: shuffle(
    [...Array.from({ length: 60 }, () => 7), ...Array.from({ length: 40 }, (_, i) => i)],
    3,
  ),
  thirds: Array.from({ length: 100 }, (_, i) => i % 3),
  plurality: shuffle(
    [
      ...Array.from({ length: 40 }, () => 1),
      ...Array.from({ length: 35 }, () => 2),
      ...Array.from({ length: 25 }, () => 3),
    ],
    2,
  ),
} as const
type StreamName = keyof typeof STREAMS

const BLOOM_BITS = 10_000
const PROBES = distinctStrings(10_000, 'out')
const DISTINCT = distinctStrings(100_000)
const TRIALS = 60_000
const PRIME_ROWS = [2047, 3277, 1_373_653, 561, 7919] as const

export default function RandomLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [input, setInput] = useState<InputName>('sorted')
  const [items, setItems] = useState(1000)
  const [hashes, setHashes] = useState(7)
  const [stream, setStream] = useState<StreamName>('thirds')
  const [version, setVersion] = useState<'good' | 'bad'>('bad')

  const sort = useMemo(() => {
    const values = INPUTS[input]
    const fixed = new Counter()
    const randomised = new Counter()
    quicksortFixed(values, fixed)
    quicksortRandom(values, 1, randomised)
    return {
      fixed: fixed.total(),
      random: randomised.total(),
      ratio: fixed.total() / randomised.total(),
      ideal: Math.round(values.length * Math.log2(values.length)),
    }
  }, [input])

  const reservoir = useMemo(() => {
    const counts = Array.from<number>({ length: 20 }).fill(0)
    for (let seed = 1; seed <= 4000; seed += 1)
      for (const value of reservoirSample(Array.from({ length: 20 }, (_, i) => i), 5, seed))
        counts[value] += 1
    return counts
  }, [])

  const bloom = useMemo(() => {
    const filter = bloomFilter(BLOOM_BITS, hashes)
    const stored = distinctStrings(items, 'in')
    for (const value of stored) filter.add(value)
    let falsePositives = 0
    for (const value of PROBES) if (filter.mayContain(value)) falsePositives += 1
    let missing = 0
    for (const value of stored) if (!filter.mayContain(value)) missing += 1
    return {
      load: filter.load(),
      predicted: bloomFalseRate(BLOOM_BITS, hashes, items),
      measured: falsePositives / PROBES.length,
      missing,
      best: bloomBestHashes(BLOOM_BITS, items),
    }
  }, [items, hashes])

  const distinct = useMemo(
    () =>
      [4, 8, 10, 14].map((bits) => {
        const estimate = countDistinct(DISTINCT, bits)
        return {
          bits,
          registers: 1 << bits,
          estimate,
          error: Math.abs(estimate - 100_000) / 100_000,
          bound: 1.04 / Math.sqrt(1 << bits),
        }
      }),
    [],
  )

  const single = useMemo(() => countDistinctSingle(DISTINCT), [])

  const vote = useMemo(() => {
    const values = STREAMS[stream]
    const result = majorityVote(values)
    return { ...result, share: result.count / values.length }
  }, [stream])

  const primes = useMemo(
    () =>
      PRIME_ROWS.map((n) => ({
        n,
        base2: passesBase(n, 2),
        base3: passesBase(n, 3),
        base5: passesBase(n, 5),
        prime: isPrime(n),
        probable: isProbablyPrime(n),
      })),
    [],
  )

  const shuffles = useMemo(
    () => ({
      good: positionCounts((values, seed) => shuffle(values, seed), 6, TRIALS),
      bad: positionCounts((values, seed) => shuffleBiased(values, seed), 6, TRIALS),
    }),
    [],
  )

  const counts = shuffles[version]
  const deviation = Math.max(
    ...counts.flat().map((c) => Math.abs(c - TRIALS / 6) / (TRIALS / 6)),
  )

  const shuffleSeries: Series[] = [0, 1, 2].map((value) => ({
    name: `${copy.valueColumn} ${value}`,
    slot: value,
    points: counts[value]!.map((count, position) => ({ x: position, y: count })),
  }))

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.vegasHead}</h2>
      <p>{copy.vegas1}</p>

      <Controls>
        <Choices
          label={copy.inputLabel}
          value={input}
          options={[
            { value: 'sorted' as const, label: copy.inputSorted },
            { value: 'shuffled' as const, label: copy.inputShuffled },
            { value: 'reversed' as const, label: copy.inputReversed },
          ]}
          onChange={setInput}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutFixed} value={sort.fixed.toLocaleString(locale)} />
        <Readout label={copy.readoutRandom} value={sort.random.toLocaleString(locale)} />
        <Readout label={copy.readoutRatio} value={`×${formatValue(sort.ratio, 3, locale)}`} />
        <Readout label={copy.readoutIdeal} value={sort.ideal.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.vegas2}</p>

      <Finding title={copy.findingVegas}>
        <p>{copy.findingVegasBody}</p>
      </Finding>

      <h2>{copy.reservoirHead}</h2>
      <p>{copy.reservoir1}</p>

      <DataTable
        caption={copy.reservoirCaption}
        head={[copy.itemColumn, copy.keptColumn, copy.deviationColumn]}
        rows={reservoir.slice(0, 8).map((count, index) => ({
          key: String(index),
          cells: [
            <Mono key="m">{index}</Mono>,
            count.toLocaleString(locale),
            `${formatValue((100 * (count - 1000)) / 1000, 2, locale)}%`,
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>{copy.reservoir2}</p>

      <h2>{copy.bloomHead}</h2>
      <p>{copy.bloom1}</p>

      <Controls>
        <Slider
          label={copy.itemsLabel}
          value={items}
          min={500}
          max={3000}
          step={500}
          onChange={setItems}
          display={items.toLocaleString(locale)}
        />
        <Slider
          label={copy.hashesLabel}
          value={hashes}
          min={1}
          max={12}
          step={1}
          onChange={setHashes}
          display={String(hashes)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutLoad} value={formatValue(bloom.load, 3, locale)} />
        <Readout
          label={copy.readoutPredicted}
          value={`${formatValue(100 * bloom.predicted, 3, locale)}%`}
        />
        <Readout
          label={copy.readoutMeasured}
          value={`${formatValue(100 * bloom.measured, 3, locale)}%`}
        />
        <Readout label={copy.readoutMissing} value={bloom.missing.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.bloom2}</p>

      <Finding title={copy.findingBloom}>
        <p>{copy.findingBloomBody}</p>
      </Finding>

      <h2>{copy.distinctHead}</h2>
      <p>{copy.distinct1}</p>

      <DataTable
        caption={copy.distinctCaption}
        head={[
          copy.bitsColumn,
          copy.registersColumn,
          copy.estimateColumn,
          copy.errorColumn,
          copy.boundColumn,
        ]}
        rows={[
          {
            key: 'single',
            cells: [
              <Mono key="m">1</Mono>,
              '1',
              single.toLocaleString(locale),
              `${formatValue((100 * (single - 100_000)) / 100_000, 3, locale)}%`,
              '—',
            ],
            numeric: [false, true, true, true, false],
          },
          ...distinct.map((row) => ({
            key: String(row.bits),
            cells: [
              <Mono key="m">{row.bits}</Mono>,
              row.registers.toLocaleString(locale),
              formatValue(row.estimate, 5, locale),
              `${formatValue(100 * row.error, 2, locale)}%`,
              `${formatValue(100 * row.bound, 2, locale)}%`,
            ],
            numeric: [false, true, true, true, true],
          })),
        ]}
      />

      <p>{copy.distinct2}</p>

      <Finding title={copy.findingDistinct}>
        <p>{copy.findingDistinctBody}</p>
      </Finding>

      <h2>{copy.majorityHead}</h2>
      <p>{copy.majority1}</p>

      <Controls>
        <Choices
          label={copy.streamLabel}
          value={stream}
          options={[
            { value: 'majority' as const, label: copy.streamMajority },
            { value: 'thirds' as const, label: copy.streamThirds },
            { value: 'plurality' as const, label: copy.streamPlurality },
          ]}
          onChange={setStream}
        />
      </Controls>

      <Readouts>
        <Readout
          label={copy.readoutCandidate}
          value={vote.candidate === undefined ? '—' : vote.candidate.toLocaleString(locale)}
        />
        <Readout label={copy.readoutOccurrences} value={vote.count.toLocaleString(locale)} />
        <Readout label={copy.readoutConfirmed} value={vote.confirmed ? copy.yes : copy.no} />
        <Readout label={copy.readoutShare} value={`${formatValue(100 * vote.share, 3, locale)}%`} />
      </Readouts>

      <p>{copy.majority2}</p>

      <Finding title={copy.findingMajority}>
        <p>{copy.findingMajorityBody}</p>
      </Finding>

      <h2>{copy.primeHead}</h2>
      <p>{copy.prime1}</p>

      <DataTable
        caption={copy.primeCaption}
        head={[
          copy.numberColumn,
          copy.base2Column,
          copy.base3Column,
          copy.base5Column,
          copy.actuallyColumn,
        ]}
        rows={primes.map((row) => ({
          key: String(row.n),
          cells: [
            <Mono key="m">{row.n.toLocaleString(locale)}</Mono>,
            row.base2 ? copy.yes : copy.no,
            row.base3 ? copy.yes : copy.no,
            row.base5 ? copy.yes : copy.no,
            row.prime ? copy.yes : copy.no,
          ],
          numeric: [false, false, false, false, false],
        }))}
      />

      <p>{copy.prime2}</p>

      <h2>{copy.shuffleHead}</h2>
      <p>{copy.shuffle1}</p>

      <Controls>
        <Choices
          label={copy.versionLabel}
          value={version}
          options={[
            { value: 'good' as const, label: copy.versionGood },
            { value: 'bad' as const, label: copy.versionBad },
          ]}
          onChange={setVersion}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutTrials} value={(TRIALS / 6).toLocaleString(locale)} />
        <Readout
          label={copy.readoutChi}
          value={formatValue(chiSquared(counts, TRIALS), 5, locale)}
        />
        <Readout label={copy.readoutWorst} value={`${formatValue(100 * deviation, 3, locale)}%`} />
        <Readout label={copy.readoutPermutation} value={copy.yes} />
      </Readouts>

      <DataTable
        caption={copy.shuffleCaption}
        head={[copy.valueColumn, ...counts.map((_, position) => position)]}
        rows={counts.map((row, value) => ({
          key: String(value),
          cells: [<Mono key="m">{value}</Mono>, ...row.map((c) => c.toLocaleString(locale))],
          numeric: [false, ...row.map(() => true)],
        }))}
      />

      <LineChart
        title={copy.shuffleCaption}
        subtitle={version === 'good' ? copy.versionGood : copy.versionBad}
        series={shuffleSeries}
        xLabel={copy.valueColumn}
        yLabel={copy.keptColumn}
        includeZero
        locale={locale}
        labels={labels}
      />

      <p>{copy.shuffle2}</p>

      <Finding title={copy.findingShuffle}>
        <p>{copy.findingShuffleBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
    </>
  )
}

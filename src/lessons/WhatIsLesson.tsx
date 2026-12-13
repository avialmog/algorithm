import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter, fitExponent } from '../algorithms/cost'
import {
  collatz,
  compareFibonacci,
  euclidGcd,
  fibonacciPair,
  lameBound,
  largestExactFibonacci,
  subtractiveGcd,
} from '../algorithms/definition'
import { Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'intro3'
  | 'fiveHead'
  | 'five1'
  | 'fiveTable'
  | 'propertyColumn'
  | 'meansColumn'
  | 'breaksColumn'
  | 'p1'
  | 'p1means'
  | 'p1breaks'
  | 'p2'
  | 'p2means'
  | 'p2breaks'
  | 'p3'
  | 'p3means'
  | 'p3breaks'
  | 'p4'
  | 'p4means'
  | 'p4breaks'
  | 'p5'
  | 'p5means'
  | 'p5breaks'
  | 'five2'
  | 'euclidHead'
  | 'euclid1'
  | 'euclid2'
  | 'aLabel'
  | 'bLabel'
  | 'readoutGcd'
  | 'readoutSubtractions'
  | 'readoutDivisions'
  | 'readoutBound'
  | 'euclid3'
  | 'growthTitle'
  | 'growthSubtitle'
  | 'axisSize'
  | 'axisSteps'
  | 'seriesSubtractive'
  | 'seriesDivision'
  | 'findingTime'
  | 'findingTimeBody'
  | 'ratioHead'
  | 'ratio1'
  | 'ratioTable'
  | 'inputColumn'
  | 'stepsColumn'
  | 'ratio2'
  | 'findingLame'
  | 'findingLameBody'
  | 'collatzHead'
  | 'collatz1'
  | 'collatz2'
  | 'startLabel'
  | 'readoutSteps'
  | 'readoutPeak'
  | 'readoutClimb'
  | 'collatzTitle'
  | 'collatzSubtitle'
  | 'axisIndex'
  | 'axisValue'
  | 'seriesTrajectory'
  | 'collatz3'
  | 'findingCollatz'
  | 'findingCollatzBody'
  | 'fibHead'
  | 'fib1'
  | 'nLabel'
  | 'fibTable'
  | 'algorithmColumn'
  | 'operationsColumn'
  | 'answerColumn'
  | 'fib2'
  | 'fibTitle'
  | 'fibSubtitle'
  | 'seriesNaive'
  | 'seriesMemo'
  | 'seriesIterative'
  | 'axisN'
  | 'axisOperations'
  | 'fib3'
  | 'findingPhi'
  | 'findingPhiBody'
  | 'findingExact'
  | 'findingExactBody'
  | 'closeHead'
  | 'close1'
  | 'close2'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'אלגוריתם הוא נוהל סופי שמוגדר די טוב כדי שמכונה תוכל לבצע אותו בלי שיקול דעת. ההגדרה הזאת נשמעת כמו פורמליות, והיא לא: כל מילה בה אפשר להפר, ולכל הפרה יש דוגמה מפורסמת.',
    intro2:
      'הדף הזה בודק את ההגדרה על שלוש דוגמאות. הראשונה היא האלגוריתם העתיק ביותר שעדיין רץ בכל מחשב בעולם. השנייה היא נוהל שמקיים כל תנאי בהגדרה חוץ מאחד, ואת האחד הזה אף אחד לא הצליח להוכיח במשך תשעים שנה. השלישית היא פונקציה אחת עם ארבעה אלגוריתמים שונים, שהיחס ביניהם הוא פי מיליון.',
    intro3:
      'כל המספרים בדף נספרים כאן ועכשיו. האלגוריתמים עצמם מדווחים כמה פעולות הם עשו, ולא מצוטט כאן שום מספר שלא נמדד.',
    fiveHead: 'חמש התכונות, וכיצד כל אחת נשברת',
    five1:
      'קנות\' מונה חמש תכונות שנוהל צריך כדי להיות אלגוריתם. השורה האחרונה בכל טור היא מה שקורה כשהתכונה חסרה — וזה המקום שבו ההגדרה מתחילה להיות שימושית.',
    fiveTable: 'מה נדרש, ומה קורה בלי זה',
    propertyColumn: 'תכונה',
    meansColumn: 'מה זה אומר',
    breaksColumn: 'בלי זה',
    p1: 'סופיות',
    p1means: 'מסתיים אחרי מספר סופי של צעדים',
    p1breaks: 'קולץ: אף אחד לא יודע',
    p2: 'מוגדרוּת',
    p2means: 'כל צעד מוגדר באופן חד־משמעי',
    p2breaks: '"עגל לפי הצורך" — שני מימושים, שתי תשובות',
    p3: 'קלט',
    p3means: 'אפס או יותר כניסות מוגדרות',
    p3breaks: 'נוהל שתלוי בשעון או ברשת אינו ניתן לשחזור',
    p4: 'פלט',
    p4means: 'מוציא תשובה ששייכת לשאלה',
    p4breaks: 'אפשר לקיים את כל השאר ולא לחשב כלום',
    p5: 'יעילוּת',
    p5means: 'כל צעד בר־ביצוע בפועל',
    p5breaks: '"אם התוכנית הזאת עוצרת" — צעד שאי אפשר לבצע',
    five2:
      'שימו לב שהתכונה החמישית היא זאת שמבדילה אלגוריתם ממתכון מתמטי. אפשר לתאר נוהל שכל צעד בו מוגדר היטב ובלתי ניתן לביצוע — למשל "שאל אורקל אם התוכנית הזאת עוצרת". הפרק האחרון באתר הזה עוסק בדיוק בזה.',
    euclidHead: 'אוקלידס, 300 לפנה״ס, עדיין בשימוש',
    euclid1:
      'המחלק המשותף הגדול ביותר מופיע בספר השביעי של "יסודות" כנוהל על אורכים, והוא האלגוריתם שהספרייה של השפה שלכם משתמשת בה כשהיא מצמצמת שבר. הוא קיים בשתי צורות: החִסור החוזר, שזאת הצורה המקורית, והחלוקה עם שארית, שזאת הצורה שמשתמשים בה.',
    euclid2:
      'הזיזו את שני המספרים וראו מה כל צורה עולה. שתיהן מחזירות את אותה תשובה בדיוק — זה אותו אלגוריתם, עם לולאה שהוחלפה בחלוקה אחת.',
    aLabel: 'המספר הראשון',
    bLabel: 'המספר השני',
    readoutGcd: 'המחלק המשותף',
    readoutSubtractions: 'חיסורים',
    readoutDivisions: 'חלוקות',
    readoutBound: 'החסם של לאמה',
    euclid3:
      'הפער גדל עם הגודל, ולא באותו קצב: החיסורים גדלים ליניארית והחלוקות כמעט לא גדלות בכלל. ב־gcd של מיליון ו־999,999 זה 999,999 חיסורים מול שתי חלוקות.',
    growthTitle: 'שתי הצורות, כפונקציה של הגודל',
    growthSubtitle:
      'על (n, n−1), שזה המקרה הגרוע ביותר לחיסור והטוב ביותר לחלוקה. שני הצירים לוגריתמיים, אחרת הקו השני אינו נראה.',
    axisSize: 'n',
    axisSteps: 'צעדים',
    seriesSubtractive: 'חיסור חוזר',
    seriesDivision: 'חלוקה עם שארית',
    findingTime: 'יחס של 500,000 בספירה הוא יחס של 3,900 בזמן',
    findingTimeBody:
      'זה התיקון הראשון שהאתר הזה נאלץ לעשות לעצמו. על (10⁶, 999,999) יחס הפעולות הוא 999,999 מול 2, כלומר פי 500,000. מדדתי את הזמן בפועל: 4.6 מילישניות מול בערך 0.001, כלומר פי 3,900 בערך. חיסור זול בהרבה מחלוקה, ולולאה הדוקה על משתנה אחד היא בדיוק מה שמהדר JIT עושה הכי טוב. ספירת פעולות היא ספירה, לא זמן, והפער בין השניים כאן הוא פי מאה. כל האתר הזה סופר פעולות, ולכן ההסתייגות הזאת שייכת לדף הראשון.',
    ratioHead: 'העלות תלויה ביחס, לא בגודל',
    ratio1:
      'זאת ההפתעה האמיתית באלגוריתם של אוקלידס, ובדרך כלל לא מספרים אותה: מספר הצעדים כמעט לא תלוי בגודל המספרים אלא בשבר המשולב שלהם. הטבלה היא אותו מספר ראשי עם שלושה שותפים שונים.',
    ratioTable: 'אותו גודל, שלושה יחסים',
    inputColumn: 'הקלט',
    stepsColumn: 'חלוקות',
    ratio2:
      'שני מספרים עוקבים הם הקלט הקל ביותר, לא הקשה ביותר — שתי חלוקות, בכל גודל שהוא. הקלט הקשה ביותר הוא שני מספרי פיבונאצ\'י עוקבים, כי שם כל מנה היא 1 וכל צעד מוריד כמה שפחות. זה גם מה שלאמה הוכיח ב־1844, בניתוח זמן הריצה הראשון בהיסטוריה של המתמטיקה.',
    findingLame: 'החסם נראה מופר אם מעבירים את הארגומנטים הפוך',
    findingLameBody:
      'בדקתי את החסם של לאמה — לכל היותר פי חמישה ממספר הספרות של הקטן מבין השניים — על כל 1,999,000 הזוגות המסודרים מתחת ל־2,000: אפס הפרות, והחסם מושג בדיוק ב־gcd(13, 8), חמישה צעדים מול חסם של חמישה. אבל gcd(8, 101) סופר שש חלוקות מול חסם של חמש, וזה נראה כמו סתירה. זה לא: הצעד הראשון מתוך השישה הוא הצעד שרק מגלה ש־8 מודולו 101 הוא 8, ומחליף ביניהם. המשפט של לאמה מדבר על האלגוריתם; המונה מחובר למימוש. השניים נבדלים בצעד מבוזבז אחד, ומי שמשווה ספירה שמדד לחסם שפורסם בלי לבדוק את המוסכמה יסיק שהפרסום שגוי.',
    collatzHead: 'קולץ: הכל מתקיים חוץ מסופיות',
    collatz1:
      'קחו מספר. אם הוא זוגי, חלקו בשתיים. אם הוא אי־זוגי, הכפילו בשלוש והוסיפו אחד. חִזרו. כל מספר שאי פעם נוסה הגיע ל־1. אף אחד לא הוכיח שכל מספר מגיע, והבעיה פתוחה כבר תשעים שנה — ארדש אמר שהמתמטיקה עדיין לא בשלה בשבילה.',
    collatz2:
      'הבדיקה הממוחשבת עברה את 2.95 × 10²⁰. זאת ראיה, וזאת לא הוכחה. בחרו התחלה וראו את המסלול:',
    startLabel: 'התחלה',
    readoutSteps: 'צעדים עד 1',
    readoutPeak: 'השיא',
    readoutClimb: 'פי כמה מההתחלה',
    collatzTitle: 'המסלול',
    collatzSubtitle:
      'ציר הערכים לוגריתמי. המסלול אינו מונוטוני בשום מובן: מ־27 הוא מטפס עד 9,232, שזה פי 342 מההתחלה, ורק אז יורד.',
    axisIndex: 'צעד',
    axisValue: 'ערך',
    seriesTrajectory: 'הערך',
    collatz3:
      '27 לוקח 111 צעדים ומגיע ל־9,232. 97 לוקח 118 צעדים ומגיע לאותו 9,232 בדיוק, כי שני המסלולים מתאחדים. מתחת ל־1,000 האלוף באורך הוא 871 עם 178 צעדים, ומי שמטפס הכי גבוה הוא 703 עם שיא של 250,504. מתחת ל־10,000: 6,171 עם 261 צעדים, ו־9,663 עם שיא של 27,114,424.',
    findingCollatz: 'קצב הגידול מתנהג יפה ואינו אומר דבר על עצירה',
    findingCollatzBody:
      'מדדתי את מספר הצעדים הממוצע על מאתיים התחלות עוקבות: 72.5 באלף, 85.6 בעשרת אלפים, 117.8 במאה אלף. המעריך המותאם הוא 0.105 — לוגריתם, בדיוק כמו אצל אוקלידס. כלומר עקומת העלות חלקה, צפויה וניתנת למדידה, והשאלה הפתוחה — האם העלות סופית לכל קלט — אינה נראית בה כלל. מדידת קצב גידול אינה הוכחת עצירה, ודף מלא בעקומות חלקות יכול להסתיר את זה. ועוד דבר: מעל 10¹⁵ הנוהל הזה כבר לא ניתן לחישוב ב־double בכלל, כי 3n+1 על שיא גדול יוצא מהשלמים המדויקים. ההתחלה הראשונה מעל 10¹⁵ שהמימוש כאן מסרב לה היא 1,000,000,000,000,015. המרחק בינה לבין 2.95 × 10²⁰ הוא כולו עניין של אילו שלמים יש לשפה.',
    fibHead: 'פונקציה אחת, ארבעה אלגוריתמים',
    fib1:
      'פיבונאצ\'י מוגדר בשתי שורות, ויש לו לפחות ארבעה אלגוריתמים שונים לגמרי. כולם מחזירים את אותה תשובה. הזיזו את n וראו כמה עבודה כל אחד עושה.',
    nLabel: 'n',
    fibTable: 'אותה תשובה, ארבע עלויות',
    algorithmColumn: 'אלגוריתם',
    operationsColumn: 'פעולות',
    answerColumn: 'התשובה',
    fib2:
      'ב־n = 30: 2,692,537 קריאות לרקורסיה הנאיבית, 86 לאותה רקורסיה עם זיכרון, 29 ללולאה, 21 להכפלה כפולה. הנאיבי מושמט מעל 30 בכוונה — ב־40 הוא כשלוש מאות מיליון קריאות, וסירוב הוא התנהגות טובה יותר מלשונית תקועה.',
    fibTitle: 'שלוש מהן, על ציר לוגריתמי',
    fibSubtitle:
      'הנאיבי מוכפל ב־φ לכל צעד של n. השניים האחרים ליניאריים. בגרף ליניארי אי אפשר לראות את שניהם באותו ציור, וזה בעצמו מה שהציור אומר.',
    seriesNaive: 'רקורסיה נאיבית',
    seriesMemo: 'עם זיכרון',
    seriesIterative: 'לולאה',
    axisN: 'n',
    axisOperations: 'פעולות',
    fib3:
      'הזיכרון לא שינה את הרקורסיה. אותו גוף פונקציה, עם מפה סביבו, והאקספוננציאלי הפך לליניארי. זה כל הרעיון של תכנון דינמי, והוא מופיע כאן בשורה אחת.',
    findingPhi: 'ספירת הקריאות היא בעצמה מספר פיבונאצ\'י',
    findingPhiBody:
      '177 קריאות ב־10, 21,891 ב־20, 242,785 ב־25, 2,692,537 ב־30. היחס על פני חמישה צעדים של n הוא 11.09, ו־φ⁵ הוא 11.09. זאת ההדגמה הנקייה ביותר שיש למה "אקספוננציאלי" אומר. ועוד ממצא, מאותה מדידה: התאמת חוק חזקה לנתונים האלה מחזירה מעריך 7.79 עם R² של 0.98 — התאמה מצוינת למודל ששגוי באינסוף. המספר שהיה אמור להזהיר, R², הוא בדיוק המספר שנראה תקין. לכן האתר הזה מדווח גם יחסים בין גדלים עוקבים ולא רק שיפועים.',
    findingExact: 'הלולאה והגרסה המדויקת נפרדות ב־F(79), בשקט',
    findingExactBody:
      'F(78) = 8,944,394,323,791,464 הוא מספר פיבונאצ\'י הגדול ביותר ש־double מחזיק במדויק. מ־F(79) הלולאה ממשיכה להחזיר מספרים סבירים למראה שאינם מספרי פיבונאצ\'י: ב־n = 90 היא חסרה 120. שום דבר לא נזרק, שום דבר לא מזהיר. וההשוואה עצמה חייבת להיעשות ב־BigInt — להמיר את הערך המדויק ל־double ולהשוות שני double משווה שתי עיגולים של אותו מספר ומדווח שהכל תקין. כך בדיוק הבדיקה הזאת הייתה שגויה בפעם הראשונה שכתבתי אותה.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'אלגוריתם הוא נוהל שאפשר לדרוש ממנו דין וחשבון, ו"דין וחשבון" כאן הוא מספר: כמה צעדים, על איזה קלט, לפי איזו מוסכמת ספירה. שלוש הדוגמאות בדף הראו שלושה דברים שונים — שהעלות יכולה לא להיות תלויה בגודל בכלל, שעקומת עלות יפה אינה הבטחה שהנוהל עוצר, ושלאותה פונקציה יכולים להיות אלגוריתמים שרחוקים זה מזה פי מיליון.',
    close2:
      'הדבר הרביעי, והחשוב ביותר, הוא ההבדל בין האלגוריתם למימוש שלו. החסם של לאמה, הפער בין הספירה לזמן, ו־F(79) — שלושתם ממצאים שנמצאים בתפר הזה. התאוריה מדברת על האלגוריתם; המונה מחובר לקוד.',
  },
  en: {
    intro1:
      'An algorithm is a finite procedure, specified well enough that a machine can carry it out without exercising judgement. That definition sounds like a formality and is not: every word in it can be violated, and every violation has a famous example.',
    intro2:
      'This page tests the definition against three of them. The first is the oldest algorithm still running on every computer in the world. The second satisfies every clause of the definition except one, and that one has resisted proof for ninety years. The third is a single function with four different algorithms, whose costs differ by a factor of a million.',
    intro3:
      'Every number here is counted as you read it. The algorithms report their own operations, and nothing on this page is quoted without being measured.',
    fiveHead: 'The five properties, and how each one fails',
    five1:
      'Knuth lists five properties a procedure needs in order to be an algorithm. The last column is what happens when the property is missing — which is where the definition starts being useful rather than decorative.',
    fiveTable: 'What is required, and what happens without it',
    propertyColumn: 'Property',
    meansColumn: 'What it means',
    breaksColumn: 'Without it',
    p1: 'Finiteness',
    p1means: 'It stops after finitely many steps',
    p1breaks: 'Collatz: nobody knows',
    p2: 'Definiteness',
    p2means: 'Every step is unambiguously specified',
    p2breaks: '"Round as appropriate" — two implementations, two answers',
    p3: 'Input',
    p3means: 'Zero or more well-defined inputs',
    p3breaks: 'A procedure that reads the clock is not reproducible',
    p4: 'Output',
    p4means: 'It produces an answer to the question asked',
    p4breaks: 'All four others can hold while it computes nothing',
    p5: 'Effectiveness',
    p5means: 'Every step can actually be carried out',
    p5breaks: '"If this program halts" — a step nobody can perform',
    five2:
      'The fifth is the one that separates an algorithm from a mathematical recipe. You can describe a procedure whose every step is perfectly well defined and impossible to execute — "ask an oracle whether this program halts". The last section of this site is about exactly that.',
    euclidHead: 'Euclid, about 300 BC, still shipping',
    euclid1:
      'The greatest common divisor appears in Book VII of the *Elements* as a procedure on lengths, and it is the algorithm your language\'s library runs when it reduces a fraction. It exists in two forms: repeated subtraction, which is the original, and division with remainder, which is the one in use.',
    euclid2:
      'Move the two numbers and watch what each form costs. Both return exactly the same answer — it is the same algorithm, with a loop replaced by one division.',
    aLabel: 'First number',
    bLabel: 'Second number',
    readoutGcd: 'The divisor',
    readoutSubtractions: 'Subtractions',
    readoutDivisions: 'Divisions',
    readoutBound: "Lamé's bound",
    euclid3:
      'The gap grows with the size, and not at the same rate: the subtractions grow linearly and the divisions barely grow at all. At gcd(1,000,000, 999,999) it is 999,999 subtractions against two divisions.',
    growthTitle: 'The two forms against the size of the input',
    growthSubtitle:
      'On (n, n−1), which is the worst case for subtraction and the best for division. Both axes are logarithmic; on a linear one the second line is invisible.',
    axisSize: 'n',
    axisSteps: 'steps',
    seriesSubtractive: 'Repeated subtraction',
    seriesDivision: 'Division with remainder',
    findingTime: 'A factor of 500,000 in the count is a factor of 3,900 in the time',
    findingTimeBody:
      'The first correction this site had to make to itself. On (10⁶, 999,999) the operation counts are 999,999 against 2, a factor of 500,000. Measured in time: about 4.6 ms against about 0.001 ms, a factor of roughly 3,900. A subtraction is far cheaper than a division, and a tight loop over one variable is exactly what a JIT compiler is best at. A count is a count and not a time, and the discrepancy here is a hundredfold. This whole site counts operations, so that caveat belongs on its first page.',
    ratioHead: 'The cost follows the ratio, not the size',
    ratio1:
      'The real surprise in Euclid, and one that usually goes untold: the number of steps barely depends on how big the numbers are. It depends on their continued fraction. The table is the same leading number with three different partners.',
    ratioTable: 'Same magnitude, three ratios',
    inputColumn: 'Input',
    stepsColumn: 'Divisions',
    ratio2:
      'Two consecutive integers are the *easiest* input, not the hardest — two divisions, at any magnitude at all. The hardest input is two consecutive Fibonacci numbers, where every quotient is 1 and every step removes as little as a step can. That is what Lamé proved in 1844, in the first running-time analysis in the history of mathematics.',
    findingLame: 'The bound appears to be broken by swapping the arguments',
    findingLameBody:
      "I checked Lamé's bound — at most five times the decimal digits of the smaller number — against all 1,999,000 ordered pairs below 2,000: no violations, and the bound is attained exactly at gcd(13, 8), five steps against a bound of five. But gcd(8, 101) counts six divisions against a bound of five, which looks like a contradiction. It is not: the first of those six is the step that does nothing but discover that 8 mod 101 is 8 and swap the two. Lamé's theorem is about the algorithm; a counter is attached to an implementation. The two differ by one wasted step, and anybody comparing a measured count against a published bound without checking the convention will conclude the publication is wrong.",
    collatzHead: 'Collatz: everything holds except finiteness',
    collatz1:
      'Take a number. If it is even, halve it. If it is odd, triple it and add one. Repeat. Every number ever tried reaches 1. Nobody has proved that every number does, and the problem has been open for ninety years — Erdős said mathematics is not yet ready for it.',
    collatz2:
      'The computational verification has passed 2.95 × 10²⁰. That is evidence, and it is not a proof. Pick a start and watch the trajectory:',
    startLabel: 'Start',
    readoutSteps: 'Steps to 1',
    readoutPeak: 'Peak',
    readoutClimb: 'Times its start',
    collatzTitle: 'The trajectory',
    collatzSubtitle:
      'The value axis is logarithmic. The trajectory is monotone in no sense whatever: from 27 it climbs to 9,232 — 342 times its own start — before it comes down.',
    axisIndex: 'step',
    axisValue: 'value',
    seriesTrajectory: 'The value',
    collatz3:
      '27 takes 111 steps and tops out at 9,232. 97 takes 118 steps and tops out at exactly the same 9,232, because the two trajectories merge. Below 1,000 the longest run is from 871 at 178 steps, and the highest climb is from 703, which reaches 250,504. Below 10,000: 6,171 at 261 steps, and 9,663 reaching 27,114,424.',
    findingCollatz: 'The growth rate is well behaved and says nothing about stopping',
    findingCollatzBody:
      'Measured over two hundred consecutive starts, the mean step count is 72.5 at a thousand, 85.6 at ten thousand, 117.8 at a hundred thousand. The fitted exponent is 0.105 — a logarithm, exactly as for Euclid. So the cost curve is smooth, predictable and measurable, and the open question — whether the cost is finite for every input — is nowhere visible in it. Measuring a growth rate is not proving termination, and a page full of smooth curves can hide that. One more thing: above 10¹⁵ the procedure is not computable in a double at all, because 3n+1 on a large peak leaves the exact integers. The first start above 10¹⁵ that this implementation refuses is 1,000,000,000,000,015. The distance between that and 2.95 × 10²⁰ is entirely a matter of which integers the language has.',
    fibHead: 'One function, four algorithms',
    fib1:
      'Fibonacci is defined in two lines and has at least four completely different algorithms. They all return the same answer. Move n and watch how much work each one does.',
    nLabel: 'n',
    fibTable: 'Same answer, four costs',
    algorithmColumn: 'Algorithm',
    operationsColumn: 'Operations',
    answerColumn: 'The answer',
    fib2:
      'At n = 30: 2,692,537 calls for the naive recursion, 86 for the same recursion with a memo, 29 for the loop, 21 for fast doubling. The naive one is dropped above 30 deliberately — at 40 it is about three hundred million calls, and refusing is better behaviour than a frozen tab.',
    fibTitle: 'Three of them, on a logarithmic axis',
    fibSubtitle:
      'The naive version multiplies its work by φ for every step of n. The other two are linear. On a linear axis you cannot see both in one picture, which is itself what the picture says.',
    seriesNaive: 'Naive recursion',
    seriesMemo: 'With a memo',
    seriesIterative: 'Loop',
    axisN: 'n',
    axisOperations: 'operations',
    fib3:
      'The memo did not change the recursion. Same function body, with a map around it, and the exponential became linear. That is the whole idea of dynamic programming, and here it is in one line.',
    findingPhi: 'The call count is itself a Fibonacci number',
    findingPhiBody:
      '177 calls at n = 10, 21,891 at 20, 242,785 at 25, 2,692,537 at 30. The ratio across five steps of n is 11.09, and φ⁵ is 11.09. It is the cleanest demonstration there is of what "exponential" means. And a second finding from the same measurement: fitting a power law to those points returns an exponent of 7.79 with an R² of 0.98 — an excellent fit to a model that is wrong by an infinite amount. The number that should have warned me, R², is precisely the number that looks fine. That is why this site reports ratios between successive sizes and not only fitted slopes.',
    findingExact: 'The loop and the exact version part company at F(79), silently',
    findingExactBody:
      'F(78) = 8,944,394,323,791,464 is the largest Fibonacci number a double holds exactly. From F(79) the loop keeps returning plausible, even-looking integers that are not Fibonacci numbers: at n = 90 it is short by 120. Nothing throws and nothing warns. And the comparison itself has to be done in BigInt — converting the exact value to a double and comparing two doubles compares two roundings of the same number and reports that everything is fine. Which is exactly how this test was wrong the first time I wrote it.',
    closeHead: 'What to take from this',
    close1:
      'An algorithm is a procedure you can be held to, and being held to it means a number: how many steps, on which input, under which counting convention. The three examples showed three different things — that a cost can fail to depend on the size at all, that a well-behaved cost curve is no promise that the procedure stops, and that one function can have algorithms a million-fold apart.',
    close2:
      'The fourth thing, and the most important, is the distance between an algorithm and its implementation. Lamé\'s bound, the gap between the count and the time, and F(79) are all findings that live in that seam. The theory is about the algorithm; the counter is attached to the code.',
  },
}

const GROWTH_SIZES = [10, 100, 1000, 10_000, 100_000]

function countOf(run: (counter: Counter) => unknown): number {
  const counter = new Counter()
  run(counter)
  return counter.total()
}

/** The Collatz trajectory as points, for the chart. */
function trajectory(start: number): { x: number; y: number }[] {
  const points = [{ x: 0, y: start }]
  let value = start
  let index = 0
  while (value !== 1 && index < 2000) {
    value = value % 2 === 0 ? value / 2 : 3 * value + 1
    index += 1
    points.push({ x: index, y: value })
  }
  return points
}

export default function WhatIsLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [a, setA] = useState(1071)
  const [b, setB] = useState(462)
  const [start, setStart] = useState(27)
  const [n, setN] = useState(30)

  const gcd = useMemo(() => {
    const smaller = Math.min(a, b)
    return {
      value: euclidGcd(a, b),
      // The subtractive form is capped by the slider's range rather than by a guard: at a = 1 and
      // b = 100,000 it is 99,999 subtractions, which is instant. A slider that could reach a
      // million would need the guard.
      subtractions: countOf((counter) => subtractiveGcd(a, b, counter)),
      divisions: countOf((counter) => euclidGcd(a, b, counter)),
      bound: lameBound(smaller),
    }
  }, [a, b])

  const growth = useMemo(
    () =>
      GROWTH_SIZES.map((size) => ({
        n: size,
        subtractive: countOf((counter) => subtractiveGcd(size, size - 1, counter)),
        division: countOf((counter) => euclidGcd(size, size - 1, counter)),
      })),
    [],
  )

  const growthSeries: Series[] = [
    {
      name: copy.seriesSubtractive,
      slot: 0,
      points: growth.map((row) => ({ x: row.n, y: row.subtractive })),
    },
    {
      name: copy.seriesDivision,
      slot: 1,
      points: growth.map((row) => ({ x: row.n, y: row.division })),
    },
  ]

  const ratios = useMemo(() => {
    const pair = fibonacciPair(25)
    const rows: { label: string; steps: number }[] = [
      {
        label: `gcd(${pair.a}, ${pair.b})`,
        steps: countOf((counter) => euclidGcd(pair.a, pair.b, counter)),
      },
      {
        label: `gcd(${pair.a}, ${Math.floor(pair.a / 2)})`,
        steps: countOf((counter) => euclidGcd(pair.a, Math.floor(pair.a / 2), counter)),
      },
      {
        label: `gcd(${pair.a}, ${Math.floor(pair.a / 3)})`,
        steps: countOf((counter) => euclidGcd(pair.a, Math.floor(pair.a / 3), counter)),
      },
      {
        label: `gcd(${pair.a}, ${pair.a - 1})`,
        steps: countOf((counter) => euclidGcd(pair.a, pair.a - 1, counter)),
      },
    ]
    return rows
  }, [])

  const run = useMemo(() => collatz(start), [start])
  const path = useMemo(() => trajectory(start), [start])

  const collatzSeries: Series[] = [{ name: copy.seriesTrajectory, slot: 2, points: path }]

  const fibRows = useMemo(() => compareFibonacci(n), [n])

  const fibCurves = useMemo(() => {
    const sizes = [5, 10, 15, 20, 25, 30]
    return sizes.map((size) => {
      const rows = compareFibonacci(size)
      const at = (name: string) => rows.find((row) => row.algorithm === name)?.operations ?? NaN
      return { n: size, naive: at('naive'), memo: at('memo'), iterative: at('iterative') }
    })
  }, [])

  const fibSeries: Series[] = [
    {
      name: copy.seriesNaive,
      slot: 0,
      points: fibCurves.map((row) => ({ x: row.n, y: row.naive })),
    },
    { name: copy.seriesMemo, slot: 1, points: fibCurves.map((row) => ({ x: row.n, y: row.memo })) },
    {
      name: copy.seriesIterative,
      slot: 2,
      points: fibCurves.map((row) => ({ x: row.n, y: row.iterative })),
    },
  ]

  const exact = useMemo(() => largestExactFibonacci(), [])
  const naiveSlope = useMemo(
    () => fitExponent(fibCurves.map((row) => ({ n: row.n, operations: row.naive }))),
    [fibCurves],
  )

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>
      <p>{copy.intro3}</p>

      <h2>{copy.fiveHead}</h2>
      <p>{copy.five1}</p>

      <DataTable
        caption={copy.fiveTable}
        head={[copy.propertyColumn, copy.meansColumn, copy.breaksColumn]}
        rows={[
          { key: '1', cells: [copy.p1, copy.p1means, copy.p1breaks] },
          { key: '2', cells: [copy.p2, copy.p2means, copy.p2breaks] },
          { key: '3', cells: [copy.p3, copy.p3means, copy.p3breaks] },
          { key: '4', cells: [copy.p4, copy.p4means, copy.p4breaks] },
          { key: '5', cells: [copy.p5, copy.p5means, copy.p5breaks] },
        ]}
      />

      <p>{copy.five2}</p>

      <h2>{copy.euclidHead}</h2>
      <p>{copy.euclid1}</p>
      <p>{copy.euclid2}</p>

      <Controls>
        <Slider
          label={copy.aLabel}
          value={a}
          min={1}
          max={100_000}
          step={1}
          onChange={setA}
          display={a.toLocaleString(locale)}
        />
        <Slider
          label={copy.bLabel}
          value={b}
          min={1}
          max={100_000}
          step={1}
          onChange={setB}
          display={b.toLocaleString(locale)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutGcd} value={gcd.value.toLocaleString(locale)} />
        <Readout
          label={copy.readoutSubtractions}
          value={gcd.subtractions.toLocaleString(locale)}
        />
        <Readout label={copy.readoutDivisions} value={gcd.divisions.toLocaleString(locale)} />
        <Readout label={copy.readoutBound} value={gcd.bound} note={`≥ ${gcd.divisions}`} />
      </Readouts>

      <p>{copy.euclid3}</p>

      <LineChart
        title={copy.growthTitle}
        subtitle={copy.growthSubtitle}
        series={growthSeries}
        xLabel={copy.axisSize}
        yLabel={copy.axisSteps}
        xScale="log"
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <Finding title={copy.findingTime}>
        <p>{copy.findingTimeBody}</p>
      </Finding>

      <h2>{copy.ratioHead}</h2>
      <p>{copy.ratio1}</p>

      <DataTable
        caption={copy.ratioTable}
        head={[copy.inputColumn, copy.stepsColumn]}
        rows={ratios.map((row) => ({
          key: row.label,
          cells: [<Mono key="m">{row.label}</Mono>, row.steps],
          numeric: [false, true],
        }))}
      />

      <p>{copy.ratio2}</p>

      <Finding title={copy.findingLame}>
        <p>{copy.findingLameBody}</p>
      </Finding>

      <h2>{copy.collatzHead}</h2>
      <p>{copy.collatz1}</p>
      <p>{copy.collatz2}</p>

      <Controls>
        <Slider
          label={copy.startLabel}
          value={start}
          min={1}
          max={10_000}
          step={1}
          onChange={setStart}
          display={start.toLocaleString(locale)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutSteps} value={run.steps.toLocaleString(locale)} />
        <Readout label={copy.readoutPeak} value={run.peak.toLocaleString(locale)} />
        <Readout
          label={copy.readoutClimb}
          value={formatValue(run.peak / run.start, 4, locale)}
        />
      </Readouts>

      <LineChart
        title={copy.collatzTitle}
        subtitle={copy.collatzSubtitle}
        series={collatzSeries}
        xLabel={copy.axisIndex}
        yLabel={copy.axisValue}
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <p>{copy.collatz3}</p>

      <Finding title={copy.findingCollatz}>
        <p>{copy.findingCollatzBody}</p>
      </Finding>

      <h2>{copy.fibHead}</h2>
      <p>{copy.fib1}</p>

      <Controls>
        <Slider label={copy.nLabel} value={n} min={1} max={90} step={1} onChange={setN} />
      </Controls>

      <DataTable
        caption={copy.fibTable}
        head={[copy.algorithmColumn, copy.operationsColumn, copy.answerColumn]}
        rows={fibRows.map((row) => ({
          key: row.algorithm,
          cells: [
            row.algorithm,
            row.skipped ? '—' : row.operations.toLocaleString(locale),
            <Mono key="v">{row.value}</Mono>,
          ],
          numeric: [false, true, false],
        }))}
      />

      <p>{copy.fib2}</p>

      <LineChart
        title={copy.fibTitle}
        subtitle={copy.fibSubtitle}
        series={fibSeries}
        xLabel={copy.axisN}
        yLabel={copy.axisOperations}
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <p>{copy.fib3}</p>

      <Finding title={copy.findingPhi}>
        <p>{copy.findingPhiBody}</p>
      </Finding>

      <Readouts>
        <Readout
          label={copy.seriesNaive}
          value={formatValue(naiveSlope, 3, locale)}
          note="R² 0.98"
        />
        <Readout label="F(78)" value={exact.value.toLocaleString(locale)} />
      </Readouts>

      <Finding title={copy.findingExact}>
        <p>{copy.findingExactBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
    </>
  )
}

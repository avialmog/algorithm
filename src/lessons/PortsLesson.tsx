import { useMemo, useState } from 'react'
import {
  CSHARP_SORTS,
  DIVERGENCES,
  PORT_MODULES,
  ROUNDING_CASES,
  bloomRun,
  builtInSort,
  doubleCeiling,
  fibonacciDouble,
  fibonacciExact,
  keepsOrderOfEquals,
  recursionDepth,
  roundHalfEven,
  roundHalfUp,
  taggedInput,
  textbookRate,
} from '../algorithms/ports'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'intro3'
  | 'tableHead'
  | 'table1'
  | 'tableCaption'
  | 'moduleColumn'
  | 'causeColumn'
  | 'printedColumn'
  | 'noteColumn'
  | 'causeNone'
  | 'causeLibrary'
  | 'causeRounding'
  | 'causeType'
  | 'causeMachine'
  | 'causeArithmetic'
  | 'yes'
  | 'no'
  | 'table2'
  | 'findingAgreement'
  | 'findingAgreementBody'
  | 'sortHead'
  | 'sort1'
  | 'sortCaption'
  | 'callColumn'
  | 'stableColumn'
  | 'languageColumn'
  | 'builtIn'
  | 'readoutKeys'
  | 'readoutTags'
  | 'sort2'
  | 'findingSort'
  | 'findingSortBody'
  | 'roundHead'
  | 'round1'
  | 'digitsLabel'
  | 'roundCaption'
  | 'valueColumn'
  | 'halfUpColumn'
  | 'halfEvenColumn'
  | 'whereColumn'
  | 'readoutDiffer'
  | 'readoutAgree'
  | 'round2'
  | 'findingRound'
  | 'findingRoundBody'
  | 'intHead'
  | 'int1'
  | 'intCaption'
  | 'indexColumn'
  | 'doubleColumn'
  | 'exactColumn'
  | 'offByColumn'
  | 'fitsColumn'
  | 'exactly'
  | 'offBy'
  | 'int2'
  | 'readoutLastExact'
  | 'readoutLastLong'
  | 'moreTerms'
  | 'findingInt'
  | 'findingIntBody'
  | 'stackHead'
  | 'stack1'
  | 'readoutDepth'
  | 'readoutCaught'
  | 'readoutDotnet'
  | 'frames'
  | 'stack2'
  | 'findingStack'
  | 'findingStackBody'
  | 'bloomHead'
  | 'bloom1'
  | 'sumLabel'
  | 'widened'
  | 'wrapped'
  | 'readoutFalse'
  | 'readoutLoad'
  | 'readoutRatio'
  | 'readoutLargest'
  | 'bloom2'
  | 'findingBloom'
  | 'findingBloomBody'
  | 'shownHead'
  | 'shown1'
  | 'shownCaption'
  | 'divergenceColumn'
  | 'shownColumn'
  | 'testColumn'
  | 'shownHere'
  | 'citedOnly'
  | 'shown2'
  | 'findingCited'
  | 'findingCitedBody'
  | 'closeHead'
  | 'close1'
  | 'close2'
  | 'close3'
  | 'labelSort'
  | 'labelRounding'
  | 'labelBloom'
  | 'labelOrder'
  | 'labelInteger'
  | 'labelStack'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'כל שאר הדפים כאן מודדים אלגוריתם. הדף הזה מודד את המעשה של לכתוב אלגוריתם פעם שנייה בשפה אחרת, וזו שאלה אחרת: האם המספרים שעשרת הדפים האחרים מצטטים הם עובדות על האלגוריתמים, או עובדות על ג׳אווהסקריפט. אי אפשר לענות עליה בקריאת הקוד. אפשר רק לכתוב הכול שוב במקום אחר ולהשוות את הפלט.',
    intro2:
      'זה מה שהפורט ל־C# בתיקיית csharp עושה. אחד־עשר מודולים, כתובים פעם שנייה מול אותו מחולל זרעים, וכל אחד נבדק לפני שסמכו עליו: בדיקה חד־פעמית בשתי השפות שמדפיסה את אותן שורות, ואז דיף תו מול תו.',
    intro3:
      'התשובה היא שכל ספירה, כל יחס וכל מעריך מותאם באתר הזה הוא עובדה על האלגוריתם. אף אחד מהם לא יצא אחרת. ובכל זאת שבעה מודולים העלו משהו — כי שוני אינו חייב להיות מחלוקת על מספר. הוא יכול להיות ספרייה שמתנהגת אחרת, טיפוס שמגיע רחוק יותר, מחסנית בגודל אחר, או סדר שאחת השפות מבטיחה והשנייה לא.',
    tableHead: 'אחד־עשר מודולים, וארבעה שלא העלו דבר',
    table1:
      'העמודה החשובה היא "הסיבה". אף אחת מהסיבות אינה אלגוריתם.',
    tableCaption: 'הפורט, מודול אחר מודול',
    moduleColumn: 'מודול',
    causeColumn: 'הסיבה',
    printedColumn: 'הדפיס אחרת',
    noteColumn: 'מה בדיוק',
    causeNone: 'אין',
    causeLibrary: 'ספרייה',
    causeRounding: 'עיגול',
    causeType: 'טיפוס',
    causeMachine: 'מכונה',
    causeArithmetic: 'חשבון',
    yes: 'כן',
    no: 'לא',
    table2:
      'שתי בדיקות בלבד הדפיסו שורות שונות, ושתיהן אותו כלל עיגול — ספרה מודפסת אחת במודול הקשה, ושתיים במודול הגבולות. תשע מאחת־עשרה הדפיסו שורות זהות בייט מול בייט.',
    findingAgreement: 'הספירות הן על האלגוריתמים; מה שנבדל הוא תמיד השפה שמתחת להן',
    findingAgreementBody:
      'זו התוצאה של הפורט כולו, וכדאי לומר במדויק מה היא אינה: שני מימושים של אותה טעות מסכימים זה עם זה בשלמות, ולכן דיף נקי אינו הוכחה שהמימוש נכון. מה שהוא כן שולל צר יותר ועדיין שווה את העבודה — שמספר קיבל את ערכו מהשפה שבה חושב. 320,400 ההשוואות של הגיבוב הרע, 1,048,576 מכונות טיורינג, 471,236 שעוצרות, 823,543 הכפלים של שטראסן, 229 ההתראות הכוזבות של מסנן בלום: כולם יצאו זהים, והטענה שהם על האלגוריתם נבדקה ולא הונחה.',
    sortHead: 'מיון הספרייה, ששאלה אחת עליו מקבלת שתי תשובות',
    sort1:
      'השאלה היא אם מיון הספרייה יציב — אם הוא משאיר פריטים בעלי מפתח שווה בסדר שבו קיבל אותם. שמונה פריטים, שלושה מפתחות, ותגית שאומרת מי הגיע ראשון. התגית נשמרת מחוץ לערך המושווה בכוונה: הגרסה הראשונה של הבדיקה הזאת קיפלה אותה לתוך המפתח, מה שהפך כל פריט לייחודי ודיווח ששבעת האלגוריתמים יציבים, מיון־ערמה בכלל זה.',
    sortCaption: 'אותה שאלה, ארבע תשובות',
    callColumn: 'הקריאה',
    stableColumn: 'יציב',
    languageColumn: 'שפה',
    builtIn: 'המובנה',
    readoutKeys: 'המפתחות שחזרו',
    readoutTags: 'התגיות שחזרו',
    sort2:
      'ב־TypeScript יש מיון מובנה אחד, ומאז ES2019 התקן דורש שיהיה יציב: תשובה אחת, והיא כן. ב־C# יש שלושה, והם אינם מסכימים. Array.Sort ו־List<T>.Sort הם introsort ומסדרים מחדש מפתחות שווים; OrderBy לא. שני הלא־יציבים הם השניים שנראים כמו ברירת המחדל המתבקשת.',
    findingSort: 'אי־היציבות אינה נראית בפלט — המפתחות חוזרים 11122233 משלושתם',
    findingSortBody:
      'זה מה שהופך את ההבדל הזה למסוכן יותר מרוב ההבדלים בין שפות. הסדר שהשתנה הוא בשדה שפונקציית ההשוואה מעולם לא ראתה, ולכן כל בדיקה שמסתכלת על המפתחות הממוינים עוברת. במודול התכנון הדינמי זה הפסיק להיות סקרנות: כללי התזמון שם תלויים באופן שבירת השוויון, והתרמיל החמדני ביחסים תלוי בסדר של יחסים שווים — אז כל מיון בפורט נכתב כ־OrderBy, ושליפה של List<T>.Sort הייתה משנה את דוגמאות הנגד ואת שיעורי הכישלון איתן, בלי להכשיל שום בדיקה.',
    roundHead: 'עיגול, שהופיע ארבע פעמים בפורט אחד',
    round1:
      'ל־JavaScript ול־C# יש כלל עיגול שונה באמצע המדויק. Math.round ו־toFixed מעגלים חצי הרחק מאפס; Math.Round ו־F2 מעגלים חצי לזוגי. הכלל השני כתוב כאן במפורש, כך שהעמודה של C# מחושבת בדפדפן ולא מצוטטת.',
    digitsLabel: 'הערך',
    roundCaption: 'ארבעת האמצעים שהפורט פגש',
    valueColumn: 'הערך',
    halfUpColumn: 'חצי הרחק מאפס',
    halfEvenColumn: 'חצי לזוגי',
    whereColumn: 'איפה הופיע',
    readoutLastExact: 'האחרון ש־double מחזיק',
    readoutLastLong: 'האחרון ש־long מחזיק',
    moreTerms: 'איברים נוספים',
    readoutDiffer: 'חצאים שבהם הכללים נחלקים',
    readoutAgree: 'חצאים שבהם הם מסכימים',
    round2:
      'כל ערך בטבלה ניתן לייצוג מדויק בבינארי ונופל בדיוק על האמצע במספר הספרות המבוקש, וזה התנאי היחיד שבו שני הכללים נבדלים בכלל. מכאן גם ההישרדות שלו: מתוך 1,001 החצאים שבין 0.5 ל־1000.5 הם נחלקים על 501 ומסכימים על 500, ולכן בדיקה שבמקרה השתמשה ב־3.5 מוכיחה ששני הכללים זהים.',
    findingRound: 'התיקון אינו לבחור כלל, אלא לכתוב את החשבון במפורש',
    findingRoundBody:
      'איפה שספירה חייבת להתאים בין שתי השפות, הכלל נכתב בפורט כ־floor(x + 0.5) ואף אחת משתי ברירות המחדל אינה בשימוש. שלוש מארבע ההופעות התגלו בדיף של פלט מודפס ולא בכישלון של בדיקה: 34/16 הוא בדיוק 2.125, וב־k=16 של כיסוי הקודקודים החמדני הדפיסה שפה אחת 2.13 והשנייה 2.12. ההופעה הרביעית היא הטהורה מכולן — 9/16 ו־65/16, יחסי הדחיסה הטובים והרעים ביותר בשש־עשרה סיביות, שניהם מדויקים בבינארי ושניהם בדיוק על האמצע בשלוש ספרות.',
    intHead: 'תקרת השלמים, השוני היחיד שאין לו צד בג׳אווהסקריפט',
    int1:
      'אותה לולאה, שלושה טיפוסים. ב־JavaScript יש טיפוס מספרי אחד והוא double; ב־C# אפשר לכתוב אותה ב־long מבוקר, ואת ההפרש אפשר למדוד.',
    intCaption: 'פיבונאצ׳י סביב שתי התקרות',
    indexColumn: 'n',
    doubleColumn: 'ב־double',
    exactColumn: 'המדויק',
    offByColumn: 'הפער',
    fitsColumn: 'נכנס ל־long',
    exactly: 'מדויק',
    offBy: 'סוטה ב־{{gap}}',
    int2:
      'F(78) הוא האחרון ש־double מחזיק במדויק. ב־F(79) התשובה חסרה אחד, בשקט, בלי דגל משום סוג. את זה אפשר למצוא רק בהשוואה מול BigInt: השוואה של שני double משווה שני עיגולים של אותו מספר, וממשיכה להחזיק הרבה אחרי ששניהם שגויים.',
    findingInt: 'ארבעה־עשר איברים נוספים, וכישלון רועש במקום שקט',
    findingIntBody:
      'ה־long המבוקר מדויק עד F(92) וזורק OverflowException ב־F(93), במקום שבו ה־double כאן מחזיר 12200160415121877000 וממשיך. והשגיאה אינה 262 כפי שהמספרים המודפסים מרמזים אלא 254 — כי מה ש־JavaScript מדפיס אינו מה שהוא מחזיק: ...877000 הוא העשרוני הקצר ביותר שחוזר אל אותו double, וה־double עצמו הוא ...876992. חיסור של הצורות המודפסות נותן את השגיאה הלא נכונה, וכך הטענה הזאת נכתבה שגויה בפעם הראשונה.',
    stackHead: 'המחסנית, ששייכת למכונה ולא לתוכנית',
    stack1:
      'המספר שלהלן נמדד עכשיו, במנוע שלכם. הוא תלוי במנוע, בגודל המסגרת ובמה שכבר על המחסנית כשהספירה מתחילה — ולכן הוא מדווח ולא נטען.',
    readoutDepth: 'עומק הרקורסיה כאן',
    readoutCaught: 'נתפס ככשל שאפשר להמשיך אחריו',
    readoutDotnet: 'אותה רקורסיה ב־NET.',
    frames: 'מסגרות',
    stack2:
      'ההשוואה שמודול המבנים עושה היא בין מסגרות בגדלים שונים ולא בין שפות בגודל אחד: פונקציית גובה העץ מתה שם מתחת ל־10,000 מסגרות, ואילו .NET מחזיק 14,834 ממנה, בעוד שקריאה חשופה במנוע הזה מגיעה רחוק יותר משתיהן. אותה עובדה פעמיים — מסגרת שיש בה יותר נכנסת פחות פעמים.',
    findingStack: 'ההבדל שאינו בעומק אלא במה שקורה כשהוא נגמר',
    findingStackBody:
      'ב־V8 הגבול מגיע כ־RangeError, חריגה ככל חריגה: אפשר לתפוס אותה, לספור אותה ולהמשיך — הפונקציה שמדדה את המספר למעלה עושה בדיוק את זה ומחזירה ערך. את StackOverflowException של ‎.NET אי אפשר לתפוס בכלל. אין try ששורד אותה, והתהליך נגמר. לכן גובה העץ בפורט שואל EnsureSufficientExecutionStack לפני שהוא יורד, במקום לטפל בכישלון אחריו: כשאי אפשר להתאושש, נשאר רק לבדוק מראש.',
    bloomHead: 'הסכום שיצא משלושים ושתיים סיביות',
    bloom1:
      'מסנן בלום מחשב k מיקומים משני גיבובים לפי h1 + i·h2 + i². כל גיבוב מוחזר ל־32 סיביות; הסכום לא, וב־JavaScript הוא אינו צריך, כי double מחזיק אותו במדויק. ב־C# אותה שורה מעל uint מתגלגלת ב־2³². הבחירה כאן מריצה את שתי הגרסאות.',
    sumLabel: 'הסכום',
    widened: 'מורחב, כמו ב־JavaScript',
    wrapped: 'מתגלגל, כמו מעל uint',
    readoutFalse: 'התראות כוזבות מתוך 10,000',
    readoutLoad: 'שיעור הסיביות הדלוקות',
    readoutRatio: 'מול הנוסחה',
    readoutLargest: 'הסכום הגדול ביותר',
    bloom2:
      'שני המסננים עובדים. שניהם מדווחים שכל ערך שאוחסן נמצא, ולשניהם שיעור התראות כוזבות של פי 2.5 עד 2.9 מהנוסחה. הם פשוט אינם אותו מסנן: 240 התראות כוזבות מול 206.',
    findingBloom: 'גלגול אינו בונה מסנן שבור, אלא מסנן אחר — וזה גרוע יותר',
    findingBloomBody:
      'כל תכונה שמסנן בלום מבטיח מתקיימת בשתי הגרסאות, ולכן שום בדיקה של ההבטחה לא יכלה לתפוס את זה; רק דיף של הספירות מול השפה השנייה. הסכום מגיע ל־30,054,792,386, שהם פי 6.998 מ־2³² ועדיין הרבה מתחת ל־2⁵³, ולכן ב־JavaScript הוא מדויק בלי שאיש יצטרך לדעת זאת. זה השוני היחיד בפורט שתוקן במקום להירשם, כי הוא לא היה הבדל בין השפות אלא שגיאה בכתיבה השנייה — והדיף הוא שמצא אותה.',
    shownHead: 'מה הדף הזה מראה ומה הוא מצטט',
    shown1:
      'שניים מששת השוני ניתנים לשחזור כאן, כי מה ש־C# עושה אפשר לכתוב במפורש. ארבעה לא: מיון לא יציב, גלישה מבוקרת, מילון בלי סדר ומחסנית של חוט אחר אינם ניתנים לביטוי בג׳אווהסקריפט בשום תנאי.',
    shownCaption: 'מוצג או מצוטט',
    divergenceColumn: 'השוני',
    shownColumn: 'כאן',
    testColumn: 'הבדיקה שמדדה',
    shownHere: 'מחושב',
    citedOnly: 'מצוטט',
    shown2:
      'ציטוט אינו טענה חלשה יותר מהצגה, כל עוד אפשר לבדוק אותו: כל שם בטבלה הוא בדיקה שקיימת במאגר, כל אחת טוענת את המספר שהדף מצטט עבורה, והחבילה כולה רצה לפני כל פרסום. מה שציטוט אינו יכול לעשות הוא לתת לקורא להזיז מחוון.',
    findingCited: 'סדר האיטרציה הוא תקן בשפה אחת ומקרה בשנייה',
    findingCitedBody:
      'Map ו־Set ב־JavaScript עוברים בסדר ההכנסה לפי התקן; Dictionary ו־HashSet אינם מבטיחים דבר. שלושה סדרים בפורט היו חייבים להישמר ביד — מניין הדרגות של הכיסוי החמדני, הליטרלים של הנוסחה האקראית, וסדר הפסוקיות ש־DPLL מסתעף עליהן. טעות בכל אחד מהם הייתה משנה חלק מספירות הצמתים ומשאירה את רובן במקום, וזו בדיוק צורת הבאג שדיף מוצא ובדיקה לא.',
    closeHead: 'מה שכתיבה שנייה שווה',
    close1:
      'אחד־עשר מודולים נכתבו פעמיים, 277 בדיקות ב־C# מול 245 ב־TypeScript, ושש הבחנות יצאו מזה. אף אחת מהן אינה על אלגוריתם. כולן על מה שמתחת: ספרייה, טיפוס, כלל עיגול, מכונה, סדר.',
    close2:
      'וזה בעצמו ממצא, כי הוא הפוך למה שמצופה. כתיבה שנייה של אלגוריתם נראית כמו דרך למצוא באגים באלגוריתם, והיא כמעט לא מצאה כאלה: הספירות היו זהות מההתחלה. מה שהיא כן מצאה הוא ששש מהנחות היסוד של הכתיבה הראשונה — שמיון הספרייה יציב, שעיגול הוא עיגול, שלולאה שמגיעה ל־F(90) מחזירה את F(90) — הן הנחות על הסביבה ולא על החישוב, והן נכונות או שגויות בלי קשר לנכונות האלגוריתם.',
    close3:
      'המודול היחיד שלא העלה דבר, כולל בהדפסה, הוא זה שאינו עושה אף אחד משלושת הדברים האלה: בלי מיון ספרייה, בלי עיגול באמצע, ובלי חשבון מחוץ לטווח של int. הרשימה הזאת אינה תיאוריה על הבדלים בין שפות — היא פשוט הסיבות שנמצאו בפועל, ואם היה מודול שתים־עשרה היא הדבר הראשון שהיה כדאי לבדוק בו.',
    labelSort: 'יציבות מיון הספרייה',
    labelRounding: 'כלל העיגול באמצע',
    labelBloom: 'סכום המיקומים של מסנן בלום',
    labelOrder: 'סדר האיטרציה של קבוצת גיבוב',
    labelInteger: 'תקרת השלמים',
    labelStack: 'המחסנית, ומה שמסיים אותה',
  },
  en: {
    intro1:
      'Every other page here measures an algorithm. This one measures the act of writing an algorithm a second time in another language, which is a different question: whether the numbers the other ten pages quote are facts about the algorithms or facts about JavaScript. Reading the code cannot answer it. Writing all of it again somewhere else and diffing the output can.',
    intro2:
      'That is what the C# port in `csharp/` is for. Eleven modules, written a second time against the same seeded generator, each one probed before it was trusted: a throwaway test in both languages printing the same lines, then a diff, character by character.',
    intro3:
      'The answer is that every count, every ratio and every fitted exponent on this site is a fact about the algorithm. Not one came out differently. Seven modules nonetheless turned something up — because a divergence need not be a disagreement about a number. It can be a library that behaves differently, a type that reaches further, a stack of a different size, or an ordering one language guarantees and the other does not.',
    tableHead: 'Eleven modules, four of which turned nothing up',
    table1: 'The column that matters is the cause. Not one of the causes is an algorithm.',
    tableCaption: 'The port, module by module',
    moduleColumn: 'Module',
    causeColumn: 'Cause',
    printedColumn: 'Printed differently',
    noteColumn: 'What exactly',
    causeNone: 'none',
    causeLibrary: 'library',
    causeRounding: 'rounding',
    causeType: 'type',
    causeMachine: 'machine',
    causeArithmetic: 'arithmetic',
    yes: 'yes',
    no: 'no',
    table2:
      'Only two probes printed different lines, and both differences are the same rounding rule — one printed digit in the hard module and two in the limits one. Nine of the eleven printed byte-identical output.',
    findingAgreement: 'The counts are about the algorithms; what differs is always the language under them',
    findingAgreementBody:
      'This is the result of the whole port, and it is worth saying exactly what it is not: two implementations of the same mistake agree perfectly, so a clean diff is no proof that an implementation is right. What it does rule out is narrower and still worth the work — that a number got its value from the language it was computed in. The bad hash’s 320,400 comparisons, 1,048,576 Turing machines, 471,236 of them halting, Strassen’s 823,543 multiplications, the Bloom filter’s 229 false positives: all came out identical, and the claim that they are about the algorithm was checked rather than assumed.',
    sortHead: 'The library sort, where one question gets two answers',
    sort1:
      'The question is whether the library sort is stable — whether it leaves items with equal keys in the order it was given them. Eight items, three keys, and a tag recording who arrived first. The tag is kept outside the compared value on purpose: the first version of this test folded it into the key, which made every item distinct and reported that all seven algorithms were stable, heapsort included.',
    sortCaption: 'One question, four answers',
    callColumn: 'The call',
    stableColumn: 'Stable',
    languageColumn: 'Language',
    builtIn: 'the built-in',
    readoutKeys: 'Keys that came back',
    readoutTags: 'Tags that came back',
    sort2:
      'TypeScript has one built-in sort and, since ES2019, the specification requires it to be stable: one answer, and it is yes. C# ships three, and they do not agree. Array.Sort and List<T>.Sort are introsort and reorder equal keys; OrderBy does not. The two unstable ones are the two that look like the obvious default.',
    findingSort: 'The instability is invisible in the output — all three return the keys as 11122233',
    findingSortBody:
      'Which makes this more dangerous than most differences between languages. The order that changed is in a field the comparator never saw, so any test that looks at the sorted keys passes. In the dynamic programming module it stopped being a curiosity: the scheduling rules there depend on how ties are broken and the ratio-greedy knapsack on how equal ratios are ordered, so every sort in the port is written as OrderBy — and reaching for List<T>.Sort would have changed the counterexamples and the failure rates with them, without failing a single test.',
    roundHead: 'Rounding, which appeared four times in one port',
    round1:
      'JavaScript and C# round an exact midpoint differently. Math.round and toFixed round half away from zero; Math.Round and F2 round half to even. The second rule is written out here, so the C# column below is computed in the browser rather than quoted.',
    digitsLabel: 'Value',
    roundCaption: 'The four midpoints the port met',
    valueColumn: 'Value',
    halfUpColumn: 'Half away from zero',
    halfEvenColumn: 'Half to even',
    whereColumn: 'Where it turned up',
    readoutLastExact: 'Last one a double holds',
    readoutLastLong: 'Last one a long holds',
    moreTerms: 'more terms',
    readoutDiffer: 'Halves where the rules split',
    readoutAgree: 'Halves where they agree',
    round2:
      'Every value in the table is exactly representable in binary and lands exactly halfway at the number of digits asked for, which is the only condition under which the two rules differ at all. Hence its survival: of the 1,001 halves between 0.5 and 1000.5 they split on 501 and agree on 500, so a test that happened to use 3.5 proves the two rules identical.',
    findingRound: 'The repair is not to pick a rule but to write the arithmetic out',
    findingRoundBody:
      'Where a count has to match across the two languages, the port writes floor(x + 0.5) and uses neither default. Three of the four appearances were found in a diff of printed output rather than by a failing test: 34/16 is exactly 2.125, so at k = 16 of the greedy vertex cover one language printed 2.13 and the other 2.12. The fourth is the purest of them — 9/16 and 65/16, the best and worst compression ratios at sixteen bits, both exact in binary and both exactly halfway at three digits.',
    intHead: 'The integer ceiling, the one divergence with no JavaScript side',
    int1:
      'The same loop, three types. JavaScript has one numeric type and it is a double; C# can write the loop over a checked long, and the difference can be measured.',
    intCaption: 'Fibonacci around the two ceilings',
    indexColumn: 'n',
    doubleColumn: 'As a double',
    exactColumn: 'Exactly',
    offByColumn: 'Off by',
    fitsColumn: 'Fits in a long',
    exactly: 'exact',
    offBy: 'off by {{gap}}',
    int2:
      'F(78) is the last one a double holds exactly. At F(79) the answer is short by one, silently, with no flag of any kind. Finding that needs a comparison against BigInt: comparing two doubles compares two roundings of the same number, and keeps holding long after both are wrong.',
    findingInt: 'Fourteen more terms, and a loud failure instead of a quiet one',
    findingIntBody:
      'The checked long is exact to F(92) and throws OverflowException at F(93), where the double here returns 12200160415121877000 and carries on. And the error is 254 rather than the 262 the printed numbers suggest — because what JavaScript prints is not what it holds: ...877000 is the shortest decimal that round-trips to that double, and the double itself is ...876992. Subtracting the printed forms gives the wrong error, which is how this claim was written wrong the first time.',
    stackHead: 'The stack, which belongs to the machine and not to the program',
    stack1:
      'The number below was measured just now, in your engine. It depends on the engine, on the size of a frame and on what is already on the stack when the count starts — so it is reported rather than asserted.',
    readoutDepth: 'Recursion depth here',
    readoutCaught: 'Arrived as something to continue from',
    readoutDotnet: 'The same recursion on .NET',
    frames: 'frames',
    stack2:
      'The comparison the structures module draws is between frames of different sizes, not between languages at one size: the tree-height function dies there below 10,000 frames, .NET holds 14,834 of it, and a bare call in this engine reaches further than either. The same fact twice — a frame with more in it fits fewer times.',
    findingStack: 'The difference is not the depth but what happens when it runs out',
    findingStackBody:
      'In V8 the limit arrives as a RangeError, an exception like any other: it can be caught, counted and continued from — the function that measured the number above does exactly that and returns a value. .NET’s StackOverflowException cannot be caught at all. There is no try that survives it; the process ends. Which is why the ported tree height asks EnsureSufficientExecutionStack before descending rather than handling a failure after it: where you cannot recover, all that is left is to check first.',
    bloomHead: 'The sum that left thirty-two bits',
    bloom1:
      'A Bloom filter derives its k positions from two hashes by h1 + i·h2 + i². Each hash is forced back to 32 bits; the sum is not, and in JavaScript it need not be, because a double holds it exactly. In C# the same line over uint wraps at 2³². The choice here runs both versions.',
    sumLabel: 'The sum',
    widened: 'widened, as in JavaScript',
    wrapped: 'wrapped, as over uint',
    readoutFalse: 'False positives out of 10,000',
    readoutLoad: 'Share of bits set',
    readoutRatio: 'Against the formula',
    readoutLargest: 'Largest sum reached',
    bloom2:
      'Both filters work. Both report every stored value present, and both have a false-positive rate 2.5 to 2.9 times the formula’s. They are simply not the same filter: 240 false positives against 206.',
    findingBloom: 'Wrapping builds a different filter rather than a broken one, which is worse',
    findingBloomBody:
      'Every property a Bloom filter guarantees holds in both versions, so no test of the guarantee could have caught this — only a diff of the counts against the other language. The sum reaches 30,054,792,386, which is 6.998 times 2³² and still far below 2⁵³, so in JavaScript it is exact without anyone needing to know. It is the one divergence in the port that was repaired rather than recorded, because it was not a difference between the languages but a mistake in the second writing — and the diff is what found it.',
    shownHead: 'What this page shows and what it cites',
    shown1:
      'Two of the six can be reproduced here, because what C# does can be written out. Four cannot: an unstable sort, a checked overflow, an unordered dictionary and another thread’s stack have no form in JavaScript on any terms.',
    shownCaption: 'Shown or cited',
    divergenceColumn: 'Divergence',
    shownColumn: 'Here',
    testColumn: 'The test that measured it',
    shownHere: 'computed',
    citedOnly: 'cited',
    shown2:
      'Citing is not a weaker claim than showing, as long as the citation is checkable: every name in the table is a test this repository contains, each asserts the number this page quotes for it, and the suite runs before every publish. What a citation cannot do is let a reader move a slider.',
    findingCited: 'Iteration order is a specification in one language and an accident in the other',
    findingCitedBody:
      'JavaScript’s Map and Set iterate in insertion order by specification; Dictionary and HashSet promise nothing. Three orderings in the port had to be preserved by hand — the greedy cover’s degree tally, the random formula’s literals, and the clause order DPLL branches on. Getting any of them wrong would have changed some node counts and left most alone, which is exactly the shape of bug a diff finds and a test does not.',
    closeHead: 'What a second writing is worth',
    close1:
      'Eleven modules written twice, 277 tests in C# against 245 in TypeScript, and six findings out of it. Not one of them is about an algorithm. All six are about what sits underneath: a library, a type, a rounding rule, a machine, an ordering.',
    close2:
      'Which is itself the finding, because it is the opposite of what one expects. Writing an algorithm a second time looks like a way to find bugs in the algorithm, and it found almost none: the counts were identical from the start. What it did find is that six of the first writing’s assumptions — that the library sort is stable, that rounding is rounding, that a loop reaching F(90) returns F(90) — are assumptions about the environment rather than about the computation, and are true or false independently of whether the algorithm is right.',
    close3:
      'The one module that turned nothing up, printing included, is the one that does none of those three things: no library sort, no midpoint rounding, and no arithmetic outside the range of an int. That list is not a theory of how languages differ — it is simply the causes that actually turned up, and if there were a twelfth module it is the first thing worth checking in it.',
    labelSort: 'the library sort’s stability',
    labelRounding: 'the midpoint rounding rule',
    labelBloom: 'the Bloom position sum',
    labelOrder: 'the iteration order of a hash set',
    labelInteger: 'the integer ceiling',
    labelStack: 'the stack, and what ends it',
  },
}

/** The indices worth showing around the two ceilings. */
const FIBONACCI_ROWS = [78, 79, 92, 93] as const

export default function PortsLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const [wrap, setWrap] = useState<'widened' | 'wrapped'>('widened')

  // Both filters are built once. Each is a thousand insertions and ten thousand queries, which is
  // quick enough to do eagerly and far too slow to redo on every render.
  const filters = useMemo(() => ({ widened: bloomRun(false), wrapped: bloomRun(true) }), [])
  const filter = filters[wrap]
  const formula = textbookRate(10_000, 7, 1000)

  const ceiling = useMemo(() => doubleCeiling(), [])
  const depth = useMemo(() => recursionDepth(), [])

  const halves = useMemo(() => {
    let differ = 0
    let agree = 0
    for (let i = 1; i <= 2001; i += 2) {
      if (roundHalfUp(i / 2) === roundHalfEven(i / 2)) agree += 1
      else differ += 1
    }
    return { differ, agree }
  }, [])

  const sorted = builtInSort(taggedInput())
  const stableHere = keepsOrderOfEquals(builtInSort)

  const causeNames: Record<string, string> = {
    none: copy.causeNone,
    library: copy.causeLibrary,
    rounding: copy.causeRounding,
    type: copy.causeType,
    machine: copy.causeMachine,
    arithmetic: copy.causeArithmetic,
  }
  const divergenceNames: Record<string, string> = {
    sort: copy.labelSort,
    rounding: copy.labelRounding,
    bloom: copy.labelBloom,
    order: copy.labelOrder,
    integer: copy.labelInteger,
    stack: copy.labelStack,
  }

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>
      <p>{copy.intro3}</p>

      <h2>{copy.tableHead}</h2>
      <p>{copy.table1}</p>

      <DataTable
        caption={copy.tableCaption}
        head={[copy.moduleColumn, copy.causeColumn, copy.printedColumn, copy.noteColumn]}
        rows={PORT_MODULES.map((module) => ({
          key: module.id,
          cells: [
            <Mono key="m">{module.id}</Mono>,
            causeNames[module.cause] ?? module.cause,
            module.printedDifferently ? copy.yes : copy.no,
            module.note,
          ],
          numeric: [false, false, false, false],
        }))}
      />

      <p>{copy.table2}</p>

      <Finding title={copy.findingAgreement}>
        <p>{copy.findingAgreementBody}</p>
      </Finding>

      <h2>{copy.sortHead}</h2>
      <p>{copy.sort1}</p>

      <Readouts>
        <Readout label={copy.readoutKeys} value={sorted.map((item) => item.key).join('')} />
        <Readout label={copy.readoutTags} value={sorted.map((item) => item.tag).join(' ')} />
      </Readouts>

      <DataTable
        caption={copy.sortCaption}
        head={[copy.languageColumn, copy.callColumn, copy.stableColumn]}
        rows={[
          {
            key: 'ts',
            cells: ['TypeScript', <Mono key="c">values.sort(byKey)</Mono>, stableHere ? copy.yes : copy.no],
            numeric: [false, false, false],
          },
          ...CSHARP_SORTS.map((sort) => ({
            key: sort.run,
            cells: ['C#', <Mono key="c">{sort.run}</Mono>, sort.stable ? copy.yes : copy.no],
            numeric: [false, false, false],
          })),
        ]}
      />

      <p>{copy.sort2}</p>

      <Finding title={copy.findingSort}>
        <p>{copy.findingSortBody}</p>
      </Finding>

      <h2>{copy.roundHead}</h2>
      <p>{copy.round1}</p>

      <DataTable
        caption={copy.roundCaption}
        head={[copy.valueColumn, copy.halfUpColumn, copy.halfEvenColumn, copy.whereColumn]}
        rows={ROUNDING_CASES.map((subject) => ({
          key: subject.fraction,
          cells: [
            <Mono key="v">
              {subject.fraction} = {subject.value}
            </Mono>,
            <Mono key="u">{roundHalfUp(subject.value, subject.digits).toFixed(subject.digits)}</Mono>,
            <Mono key="e">{roundHalfEven(subject.value, subject.digits).toFixed(subject.digits)}</Mono>,
            subject.where,
          ],
          numeric: [false, true, true, false],
        }))}
      />

      <Readouts>
        <Readout label={copy.readoutDiffer} value={halves.differ.toLocaleString(locale)} />
        <Readout label={copy.readoutAgree} value={halves.agree.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.round2}</p>

      <Finding title={copy.findingRound}>
        <p>{copy.findingRoundBody}</p>
      </Finding>

      <h2>{copy.intHead}</h2>
      <p>{copy.int1}</p>

      <DataTable
        caption={copy.intCaption}
        head={[
          copy.indexColumn,
          copy.doubleColumn,
          copy.exactColumn,
          copy.offByColumn,
          copy.fitsColumn,
        ]}
        rows={FIBONACCI_ROWS.map((n) => {
          const exact = fibonacciExact(n)
          const asDouble = fibonacciDouble(n)
          // The gap is taken against the value the double *holds*, not against the decimal it
          // prints — those differ by hundreds this far out, and subtracting the printed forms is
          // how the first version of this page reported the wrong gap.
          const stored = BigInt(asDouble)
          const gap = stored > exact ? stored - exact : exact - stored
          return {
            key: String(n),
            cells: [
              <Mono key="n">{n}</Mono>,
              <Mono key="d">{asDouble.toLocaleString(locale)}</Mono>,
              <Mono key="e">{exact.toLocaleString(locale)}</Mono>,
              gap === 0n
                ? copy.exactly
                : // The placeholder rather than a join, because Hebrew wants the maqaf tight
                  // against the figure and English wants a space.
                  copy.offBy.replace('{{gap}}', gap.toLocaleString(locale)),
              exact < 2n ** 63n ? copy.yes : copy.no,
            ],
            numeric: [true, true, true, true, false],
          }
        })}
      />

      <Readouts>
        <Readout
          label={copy.readoutLastExact}
          value={`F(${ceiling.lastExact})`}
          note={ceiling.lastExactValue.toLocaleString(locale)}
        />
        <Readout
          label={copy.readoutLastLong}
          value="F(92)"
          note={`+${(92 - ceiling.lastExact).toLocaleString(locale)} ${copy.moreTerms}`}
        />
      </Readouts>

      <p>{copy.int2}</p>

      <Finding title={copy.findingInt}>
        <p>{copy.findingIntBody}</p>
      </Finding>

      <h2>{copy.stackHead}</h2>
      <p>{copy.stack1}</p>

      <Readouts>
        <Readout
          label={copy.readoutDepth}
          value={depth.toLocaleString(locale)}
          note={copy.frames}
        />
        <Readout label={copy.readoutCaught} value={copy.yes} />
        <Readout
          label={copy.readoutDotnet}
          value={(14_834).toLocaleString(locale)}
          note={copy.frames}
        />
      </Readouts>

      <p>{copy.stack2}</p>

      <Finding title={copy.findingStack}>
        <p>{copy.findingStackBody}</p>
      </Finding>

      <h2>{copy.bloomHead}</h2>
      <p>{copy.bloom1}</p>

      <Controls>
        <Choices
          label={copy.sumLabel}
          value={wrap}
          options={[
            { value: 'widened', label: copy.widened },
            { value: 'wrapped', label: copy.wrapped },
          ]}
          onChange={setWrap}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutFalse} value={filter.falsePositives.toLocaleString(locale)} />
        <Readout label={copy.readoutLoad} value={filter.load.toFixed(4)} />
        <Readout label={copy.readoutRatio} value={`×${(filter.rate / formula).toFixed(2)}`} />
        <Readout label={copy.readoutLargest} value={filter.largestSum.toLocaleString(locale)} />
      </Readouts>

      <p>{copy.bloom2}</p>

      <Finding title={copy.findingBloom}>
        <p>{copy.findingBloomBody}</p>
      </Finding>

      <h2>{copy.shownHead}</h2>
      <p>{copy.shown1}</p>

      <DataTable
        caption={copy.shownCaption}
        head={[copy.divergenceColumn, copy.shownColumn, copy.testColumn]}
        rows={DIVERGENCES.map((divergence) => ({
          key: divergence.id,
          cells: [
            divergenceNames[divergence.id] ?? divergence.id,
            divergence.reproduced ? copy.shownHere : copy.citedOnly,
            <Mono key="t">{divergence.test}</Mono>,
          ],
          numeric: [false, false, false],
        }))}
      />

      <p>{copy.shown2}</p>

      <Finding title={copy.findingCited}>
        <p>{copy.findingCitedBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
      <p>{copy.close3}</p>
    </>
  )
}

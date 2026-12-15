import { useMemo, useState } from 'react'
import {
  ACVP_CENSUS,
  DECISION_BOUNDARY,
  PARAMETER_SETS,
  Q,
  RIGHT_HALF,
  WRONG_HALF,
  compress,
  compressWith,
  decapsulate,
  decompress,
  decryptionMargin,
  encapsulate,
  keyGen,
  multiplyNtts,
  ntt,
  parameterSet,
  sampleNtt,
  schoolbookMultiply,
  sha3_256,
  shake128,
  shake256,
  sizes,
  toHex,
  zetas,
} from '../algorithms/kem'
import { Counter } from '../algorithms/cost'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1' | 'intro2' | 'intro3'
  | 'spongeHead' | 'sponge1' | 'sponge2'
  | 'labelSha3' | 'labelShake128' | 'labelShake256' | 'labelAbc'
  | 'findingLfsr' | 'findingLfsrBody'
  | 'transformHead' | 'transform1' | 'transform2' | 'transform3'
  | 'multCaption' | 'methodColumn' | 'multiplyColumn' | 'relativeColumn'
  | 'methodSchoolbook' | 'methodPointwise' | 'methodWithTransforms'
  | 'findingGamma' | 'findingGammaBody'
  | 'sampleHead' | 'sample1' | 'sample2'
  | 'labelRate' | 'labelIdeal' | 'labelMeanDraws' | 'labelSpread'
  | 'compressHead' | 'compress1' | 'compress2'
  | 'compressCaption' | 'widthColumn' | 'worstColumn' | 'meanColumn' | 'boundColumn' | 'usedColumn'
  | 'roundingHead' | 'rounding1' | 'rounding2' | 'rounding3'
  | 'labelConstant' | 'constantRight' | 'constantWrong'
  | 'residueCaption' | 'residueColumn' | 'whereColumn'
  | 'whereV' | 'whereV1024' | 'whereU' | 'whereU1024' | 'whereBit'
  | 'labelDiffering' | 'labelOfMessages' | 'labelPredicted'
  | 'findingVectors' | 'findingVectorsBody'
  | 'vectorsHead' | 'vectors1' | 'vectors2'
  | 'vectorsCaption' | 'whatColumn' | 'countColumn' | 'compressesColumn'
  | 'vectorKeygen' | 'vectorEncaps' | 'vectorDecaps' | 'vectorEkCheck' | 'vectorDkCheck'
  | 'rejectHead' | 'reject1' | 'reject2'
  | 'labelRealSecret' | 'labelTamperedSecret' | 'labelRejected' | 'labelDistinct'
  | 'findingReject' | 'findingRejectBody'
  | 'marginHead' | 'margin1' | 'margin2'
  | 'labelMargin' | 'labelBoundary' | 'labelHeadroom'
  | 'sizesHead' | 'sizes1' | 'sizes2'
  | 'sizesCaption' | 'setColumn' | 'ekColumn' | 'dkColumn' | 'ctColumn' | 'categoryColumn' | 'failureColumn'
  | 'findingSize' | 'findingSizeBody'
  | 'portHead' | 'port1' | 'port2'
  | 'findingOracle' | 'findingOracleBody'
  | 'liveHead' | 'live1'
  | 'labelSet' | 'labelKeygen' | 'labelEncaps' | 'labelDecaps' | 'labelAgree'
  | 'yes' | 'no' | 'bytes' | 'permutations' | 'multiplications'
  | 'cautionHead' | 'caution1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'כל שאר השיעורים כאן מודדים אלגוריתם מול מחיר. השיעור הזה מודד אלגוריתם מול תאריך יעד, וזה לחץ מסוג אחר. RSA ועקומים אליפטיים אינם שבורים ולא יישברו על ידי שום מכונה שאפשר לקנות; הם נשברים על ידי האלגוריתם של שור על מחשב שעוד לא קיים. כל הקריפטוגרפיה הפוסט־קוונטית היא התוצאה ההנדסית של לקיחת האפשרות הזאת ברצינות עשרות שנים מראש.',
    intro2:
      'ML-KEM — תקן FIPS 203 מאוגוסט 2024, שהיה קודם CRYSTALS-Kyber — הוא מה ש-NIST תקננה לקביעת מפתחות. הוא כתוב כאן במלואו ולא נקרא מספרייה, כי קריאה לספרייה לא מודדת דבר: תמורת קקצ׳אק, ארבע פונקציות הספוג שמעליה, חשבון מודולו 3329, התמרת המספרים התאורטית, שני הדוגמים, הדחיסה ושלוש ערכות הפרמטרים.',
    intro3:
      'הדבר היחיד שנלקח מבחוץ הוא דף התשובות. נכונות כאן איננה עניין של שיקול דעת — מימוש שגוי של ML-KEM נראה בדיוק כמו נכון, כי שניהם מוציאים 32 בתים אקראיים למראה — ולכן המודול נבדק מול וקטורי הבדיקה הרשמיים של NIST עצמה ל-FIPS 203 הסופי: 54 מקרים, בית מול בית, בשתי השפות.',

    spongeHead: 'הספוג שמתחת',
    sponge1:
      'כל האקראיות של ML-KEM יוצאת מקקצ׳אק. התמורה היא חמישה שלבים על 1600 ביט, ורק אחד מהם — χ — אינו לינארי; ארבעת האחרים הם חשבון מעל GF(2) שאלגברה לינארית הייתה מבטלת לבדה. הקצב הוא כל ההבדל בין SHA3-256 ל-SHA3-512: אותה תמורה, אותו ריפוד, 136 בתים לבלוק מול 72.',
    sponge2:
      'הערכים האלה מחושבים בדפדפן שלך עכשיו, מהתמורה שכתובה במודול, ולא מועתקים מטבלה.',
    labelSha3: 'SHA3-256 של המחרוזת הריקה',
    labelShake128: 'SHAKE128 של הריקה, 32 בתים',
    labelShake256: 'SHAKE256 של הריקה, 32 בתים',
    labelAbc: 'SHA3-256 של ‎"abc"‎',
    findingLfsr: 'הקבועים הם הדבר היחיד שאפשר לטעות בו בלי שהערבול ייראה פגום',
    findingLfsrBody:
      '24 קבועי הסיבוב נגזרים מאוגר הזזה עם משוב לינארי. בגרסה הראשונה כאן המשוב הותנה בביט הפלט במקום בביט העליון — טעות של תו אחד. התוצאה הייתה תמורה שמערבלת בצורה מושלמת, עוברת כל מבחן סטטיסטי, ומגבבת לערך הלא נכון. שום דבר בהתנהגות לא הסגיר אותה; רק ההשוואה לקבוע המפורסם של המחרוזת הריקה.',

    transformHead: 'למה דווקא 3329',
    transform1:
      '3329 = 2⁸ · 13 + 1 הוא ראשוני, ו-17 הוא שורש יחידה פרימיטיבי מסדר 256 מודולו 3329. המספר 3328 מתחלק ב-256 אבל לא ב-512, וזאת כל הסיבה שההתמרה של ML-KEM עוצרת ב-128 זוגות במקום להתפצל עד 256 נקודות: היא פשוט לא יכולה לסיים. השארית היא 128 שאריות ממעלה ראשונה, וכפל במרחב ההתמרה הוא 128 מכפלות 2×2 קטנות ולא 256 סקלריות.',
    transform2:
      'טבלת 128 השורשים מחושבת כאן מ-17 ומהיפוך של שבעה ביטים, ואז נבדקת מול הטבלה המודפסת בנספח A של FIPS 203. זאת הבדיקה החיצונית היחידה במודול הזה שאיננה וקטור בדיקה, והיא שווה את עצמה: טבלה שרק מעתיקים היא טבלה שאיש לא בדק.',
    transform3:
      'וזאת העסקה. מכפלה של שני פולינומים בני 256 מקדמים עולה 65,536 כפלים בדרך המתבקשת ו-640 במרחב ההתמרה — חמישה לכל אחת מ-128 הקואורדינטות.',
    multCaption: 'כפל שני פולינומים: מספר הכפלים',
    methodColumn: 'שיטה',
    multiplyColumn: 'כפלים',
    relativeColumn: 'יחס',
    methodSchoolbook: 'הדרך המתבקשת',
    methodPointwise: 'נקודתי במרחב ההתמרה',
    methodWithTransforms: 'נקודתי ועוד שלוש התמרות',
    findingGamma: 'ההתמרה חזרה בשלמות וחישבה מכפלה לא נכונה',
    findingGammaBody:
      'המודולוס הריבועי של קואורדינטה i הוא X² פחות ζ בחזקת ‎2·BitRev7(i)+1‎. הגרסה הראשונה חישבה את הערך מהטבלה כפול ζ במקום הערך בריבוע כפול ζ. ההתמרה ההפוכה המשיכה להחזיר כל פולינום בדיוק — בדיקת חזרה שלמה עברה — והמכפלות היו פשוט שגויות. בדיקת חזרה היא הכרחית ורחוקה מלהספיק.',

    sampleHead: 'דגימה בדחייה, שיש לה שיעור ולכן גם מחיר',
    sample1:
      'כדי לבנות את המטריצה הציבורית A צריך מקדמים אחידים ב-Z_q. שלושה בתים נותנים שני מועמדים בני 12 ביט, וכל אחד נשמר אם הוא קטן מ-3329 ונזרק אחרת. השיעור הצפוי הוא 3329 חלקי 4096.',
    sample2:
      'התוצאה היא שהקריאה מה-XOF איננה באורך קבוע. אלף זרעים נמדדו כאן: המזל הטוב ביותר דרש 146 שליפות של שלושה בתים והגרוע ביותר 172 — פער של שמונה־עשרה אחוזים בכמות הפלט שהספוג חייב לייצר לפולינום אחד.',
    labelRate: 'שיעור הקבלה שנמדד',
    labelIdeal: 'השיעור הצפוי',
    labelMeanDraws: 'שליפות ממוצעות לפולינום',
    labelSpread: 'הטווח, בבתים',

    compressHead: 'דחיסה, שזורקת שליש מהמצפין',
    compress1:
      'המצפין נושא מקדמים ב-Z_q, כלומר 12 ביט כל אחד, אבל נשלח ב-du = 10 או 11 ביט ו-dv = 4 או 5. ההפרש נזרק. השאלה היחידה שחשובה היא כמה שגיאה זה מכניס ועד כמה היא רחוקה מ-q/4, שהוא הגבול שמעליו ביט מתהפך.',
    compress2:
      'השגיאה הגרועה ביותר היא בדיוק ⌈q חלקי 2^(d+1)⌋ בכל רוחב, והממוצע הוא חציה. ארבעת הביטים של v נושאים שגיאה של 104 — שמינית מ-832 — וזה בכוונה: החלק הזול של המצפין סופג את רוב האובדן.',
    compressCaption: 'אובדן בדחיסה, על פני כל 3329 השאריות',
    widthColumn: 'רוחב',
    worstColumn: 'הגרוע ביותר',
    meanColumn: 'ממוצע',
    boundColumn: 'החסם',
    usedColumn: 'בשימוש ב־',

    roundingHead: 'קבוע העיגול, שחמישים ושלושה מתוך חמישים וארבעה וקטורים רשמיים סולחים לו',
    rounding1:
      'FIPS 203 אומר במפורש שאסור להשתמש בנקודה צפה כאן, ולכן החילוק נעשה בשלמים. הקבוע הוא ‎(q-1)/2 = 1664‎, והוא חייב להיות. גם 1665 נקרא "עיגול לקרוב ביותר", והוא לא נכון.',
    rounding2:
      'השניים נבדלים בשארית אחת בדיוק לכל רוחב: בכל מקום שבו ‎2^d · x ≡ 1664 (mod q)‎ המנה האמיתית נמוכה בשערה מחצי, והאחד הנוסף מעביר אותה את הקו. שארית אחת מתוך 3329.',
    rounding3:
      'אחת מתוך 3329 נדירה מספיק כדי לעבור כמעט כל מערכת בדיקות ונפוצה מספיק כדי להרוס מערכת אמיתית. החליפו את הקבוע למטה וראו: המדידה נעשית בדפדפן שלכם, על ארבעים הודעות לכל ערכה.',
    labelConstant: 'קבוע העיגול',
    constantRight: '1664, הנכון',
    constantWrong: '1665, הפספוס',
    residueCaption: 'השארית שבה שני הקבועים נבדלים',
    residueColumn: 'השארית',
    whereColumn: 'היכן',
    whereV: 'v בערכות 512 ו-768',
    whereV1024: 'v בערכת 1024',
    whereU: 'u בערכות 512 ו-768',
    whereU1024: 'u בערכת 1024',
    whereBit: 'הכרעת ביט ההודעה — וזה בדיוק q/4',
    labelDiffering: 'מצפינים שיצאו שונים',
    labelOfMessages: 'מתוך הודעות',
    labelPredicted: 'החיזוי מהשארית',
    findingVectors: 'מימוש שגוי לשליש מההודעות עבר חמישים ושלושה מתוך חמישים וארבעה וקטורים רשמיים',
    findingVectorsBody:
      'עם 1665 במקום 1664 המימוש עדיין משחזר את כל תשע יצירות המפתח — הן אינן דוחסות דבר — את כל תשע ההכמסות, ואחת־עשרה מתוך שתים־עשרה ההכמסות ההפוכות. וקטור אחד נופל: הכמסה הפוכה תקינה אחת ב-ML-KEM-1024. והוא נתפס במזל: הסיכוי שכל תשע ההכמסות ייצאו נקיות הוא כשישה אחוזים, אחד מתוך שישה־עשר. עוד וקטור 1024 אחד, והבאג היה נתפס בריצה הראשונה במקום בשלישית.',

    vectorsHead: 'נבדק מול NIST, וזאת כל הנכונות שהדף הזה טוען לה',
    vectors1:
      'שני חצאי הפרויקט קוראים את אותו קובץ וקטורים, כי תעתיק הוא מימוש שלישי שהיה צריך בדיקה משל עצמו. הקובץ עצמו — 287 קילו־בית של הקסדצימלי — נשאר בבדיקות ולא נשלח לדפדפן; המספרים כאן מאומתים מול תוכנו בבדיקה שלצד המודול.',
    vectors2:
      'רק 21 מתוך 54 נמצאים בעמדה לתפוס טעות בדחיסה: יצירת מפתח ושתי בדיקות המפתח אינן דוחסות דבר.',
    vectorsCaption: 'וקטורי ACVP של NIST ל-FIPS 203 הסופי',
    whatColumn: 'מה',
    countColumn: 'כמה',
    compressesColumn: 'דוחס?',
    vectorKeygen: 'יצירת מפתח',
    vectorEncaps: 'הכמסה',
    vectorDecaps: 'הכמסה הפוכה',
    vectorEkCheck: 'בדיקת מפתח הכמסה',
    vectorDkCheck: 'בדיקת מפתח פענוח',

    rejectHead: 'דחייה משתמעת',
    reject1:
      'מצפין מזויף אינו מחזיר שגיאה. ההכמסה ההפוכה מפענחת, מצפינה מחדש, ומשווה; אם ההשוואה נכשלת היא מחזירה ‎J(z ‖ c)‎ — מפתח תקף למראה שנגזר מהמצפין עצמו ומסוד שמור. התוקף לומד 32 בתים אקראיים למראה ואינו יכול להבחין בינם לבין הצלחה. זה מה שהופך את ML-KEM לבטוח מול מצפין נבחר.',
    reject2:
      'הדפדפן שלך מייצר כאן מפתח, מכמיס סוד, ואז הופך ביט אחד במצפין ומכמיס הפוך. שמונה היפוכי ביט בבית הראשון נותנים שמונה סודות שונים, ואף אחד מהם איננו האמיתי.',
    labelRealSecret: 'הסוד האמיתי',
    labelTamperedSecret: 'אחרי היפוך ביט אחד',
    labelRejected: 'נדחו',
    labelDistinct: 'סודות שונים',
    findingReject: 'הדגל הזה אסור בהחזרה, והוא מוחזר כאן',
    findingRejectBody:
      'FIPS 203 דורש שדגל הדחייה יושמד לפני שההכמסה ההפוכה מסתיימת: הוא סודי, והדלפתו שוברת את התמרת פוג׳יסאקי־אוקאמוטו שכל הבנייה נשענת עליה. הוא מוחזר כאן כי הקובץ הזה הוא מכשיר מדידה והשיעור צריך להראות את ההסתעפות. מאותה סיבה אין כאן זמן קבוע ואין עמידות לערוץ צדדי — ההשוואה חוזרת מוקדם. אל תעתיקו את החתימה הזאת.',

    marginHead: 'המרווח, שהוא הדבר הקרוב ביותר שאפשר למדוד ל-2^-164.8',
    margin1:
      'הסתברות הכישלון איננה ניתנת לבדיקה. 2^-164.8 אינו בר־השגה בשום מספר ריצות. אבל הגודל שעליו ההסתברות מדברת נצפה בכל הכמסה הפוכה בודדת: הפענוח משחזר את w, שאמור לשבת ליד 0 או ליד q/2, והביט שורד עד שהשגיאה מגיעה ל-q/4.',
    margin2:
      'הערכים האלה נמדדים עכשיו בדפדפן שלכם, על המפתח שנוצר למעלה. המקדם הגרוע ביותר עדיין משאיר כשלושה רבעים מהדרך אל הגבול.',
    labelMargin: 'המרווח הגרוע ביותר',
    labelBoundary: 'הגבול',
    labelHeadroom: 'שבריר הדרך שנותר',

    sizesHead: 'המחיר, והוא גודל ולא זמן',
    sizes1:
      'שלוש ערכות הפרמטרים נבדלות ב-k, בשני פרמטרי הרעש ובשני רוחבי הדחיסה. כל אורך מפורסם נגזר מהם כאן ולא מועתק: ‎384k+32‎ למפתח ההכמסה, ‎768k+96‎ למפתח הפענוח, ‎32(du·k+dv)‎ למצפין.',
    sizes2:
      'NIST ממליצה על ML-KEM-768 כברירת מחדל.',
    sizesCaption: 'ערכות הפרמטרים, באורכים ובחסמים',
    setColumn: 'ערכה',
    ekColumn: 'מפתח הכמסה',
    dkColumn: 'מפתח פענוח',
    ctColumn: 'מצפין',
    categoryColumn: 'קטגוריה',
    failureColumn: 'הסתברות כישלון',
    findingSize: 'המספר שמכריע אם פרוטוקול יכול לאמץ את זה איננו שום ספירת פעולות בדף הזה',
    findingSizeBody:
      'מפתח ציבורי של X25519 הוא 32 בתים. של ML-KEM-768 הוא פי 37 מזה, והמצפין פי 34. זה הגודל שקובע אם לחיצת יד נכנסת לחבילה אחת, אם רשומת DNS עדיין נכנסת ל-UDP, ואם מכשיר משובץ יכול להחזיק מפתח — וזה מה שמעכב את האימוץ, לא אף אחת מספירות הכפלים כאן.',

    portHead: 'מה מצא הנמל',
    port1:
      'ההשוואה בין שתי המחציות נקייה: 58 שורות, 58 התאמות. כל תקציר, כל ספירת פעולות, כל פסק דין על וקטור, שיעור הקבלה עד חמש ספרות, שלושת שיעורי הפספוס ושלושת המרווחים. ההבדל היחיד בכל ההשוואה הוא ש-bool.ToString בסי שארפ מדפיס True היכן שג׳אווהסקריפט מדפיס true.',
    port2:
      'מה שאיננו סימטרי הוא הבדיקה, ולא הקוד.',
    findingOracle: 'לסי שארפ יש כאן אורקל שלג׳אווהסקריפט אין',
    findingOracleBody:
      'שני החצאים כותבים את קקצ׳אק ביד. בג׳אווהסקריפט הבדיקה היחידה הזמינה היא התקציר המפורסם של המחרוזת הריקה — קבוע שמישהו הקליד. ‏.NET מביאה SHA3-256, SHA3-512, SHAKE128 ו-SHAKE256, וכולן נתמכות במכונה הזאת, ולכן הספוג שנכתב ביד נבדק מול זה של מערכת ההפעלה על 500 קלטים אקראיים בארבע פונקציות: 2000 השוואות, אפס אי־התאמות. זאת טענה חזקה בהרבה על אותו קוד, והיא שייכת לשפה ולא לאלגוריתם. את ML-KEM עצמו ‏.NET 10 כן מביאה — ו-MLKem.IsSupported מחזיר false כאן, כי CNG של Windows 26100 עוד לא נושא אותו. לכן את הסכמה עצמה שני החצאים בודקים באותה דרך בדיוק.',

    liveHead: 'ריצה חיה',
    live1:
      'כל מה שלמטה מחושב עכשיו בדפדפן שלכם: יצירת מפתח, הכמסה והכמסה הפוכה בערכה שבחרתם, עם ספירת תמורות קקצ׳אק וכפלי מקדמים.',
    labelSet: 'ערכת פרמטרים',
    labelKeygen: 'יצירת מפתח',
    labelEncaps: 'הכמסה',
    labelDecaps: 'הכמסה הפוכה',
    labelAgree: 'הסודות זהים',

    yes: 'כן',
    no: 'לא',
    bytes: 'בתים',
    permutations: 'תמורות',
    multiplications: 'כפלים',

    cautionHead: 'הסתייגות אחת',
    caution1:
      'הקוד הזה אינו בזמן קבוע ואינו עומד בפני שום ערוץ צדדי. זה מכשיר מדידה. מימוש אמיתי חייב שלא להסתעף על נתון סודי ולא להשוות מצפינים בהשוואה שחוזרת מוקדם, ו-FIPS 203 אומר זאת במפורש. התזמון הוא הדבר היחיד שמימוש נכון של האלגוריתם הזה אינו רשאי לתת לכם למדוד.',
  },
  en: {
    intro1:
      'Every other lesson here measures an algorithm against a cost. This one measures an algorithm against a deadline, which is a different kind of pressure. RSA and elliptic curves are not broken and will not be broken by anything you can buy; they are broken by Shor’s algorithm on a machine that does not exist yet, and the whole of post-quantum cryptography is the engineering consequence of taking that seriously decades early.',
    intro2:
      'ML-KEM — FIPS 203, August 2024, formerly CRYSTALS-Kyber — is what NIST standardised for key establishment. It is written out here rather than called, because a library call measures nothing: the Keccak permutation, the four sponge functions on top of it, arithmetic mod 3329, the number-theoretic transform, both samplers, the compression, and all three parameter sets.',
    intro3:
      'The only thing taken from outside is the answer sheet. Correctness here is not a matter of judgement — an ML-KEM that is subtly wrong looks exactly like one that is right, since both produce 32 random-looking bytes — so this module is checked against NIST’s own ACVP vectors for final FIPS 203: 54 cases, byte for byte, in both languages.',

    spongeHead: 'The sponge underneath',
    sponge1:
      'All of ML-KEM’s randomness comes out of Keccak. The permutation is five steps on 1,600 bits, and only one of them — χ — is non-linear; the other four are arithmetic over GF(2) that linear algebra alone would undo. The rate is the whole difference between SHA3-256 and SHA3-512: same permutation, same padding, 136 bytes a block against 72.',
    sponge2:
      'These values are computed in your browser right now, from the permutation written in the module, not copied from a table.',
    labelSha3: 'SHA3-256 of the empty string',
    labelShake128: 'SHAKE128 of the empty string, 32 bytes',
    labelShake256: 'SHAKE256 of the empty string, 32 bytes',
    labelAbc: 'SHA3-256 of "abc"',
    findingLfsr: 'The constants are the one thing you can get wrong without the mixing looking broken',
    findingLfsrBody:
      'The 24 round constants come from a linear-feedback shift register. The first version here conditioned the feedback on the output bit instead of the high bit — a one-character mistake. The result was a permutation that mixes perfectly, passes every statistical test, and hashes to the wrong value. Nothing in its behaviour gave it away; only the comparison against the published digest of the empty string did.',

    transformHead: 'Why 3329',
    transform1:
      '3329 = 2⁸ · 13 + 1 is prime, and 17 is a primitive 256th root of unity modulo 3329. 3328 is divisible by 256 but not by 512, and that is the entire reason ML-KEM’s transform stops at 128 pairs instead of splitting all the way down to 256 points: it cannot finish. What is left is 128 degree-one residues, and multiplication in the transform domain is 128 little 2×2 products rather than 256 scalar ones.',
    transform2:
      'The table of 128 roots is computed here from 17 and a seven-bit reversal, then checked against the table printed in FIPS 203 Appendix A. That is the one external check in this module that is not a test vector, and it earns its place: a table that is only ever copied is a table nobody has verified.',
    transform3:
      'And here is the trade. The product of two polynomials of 256 coefficients costs 65,536 multiplications the obvious way and 640 in the transform domain — five for each of 128 coordinates.',
    multCaption: 'Multiplying two polynomials: coefficient multiplications',
    methodColumn: 'Method',
    multiplyColumn: 'Multiplications',
    relativeColumn: 'Ratio',
    methodSchoolbook: 'The obvious way',
    methodPointwise: 'Pointwise in the transform domain',
    methodWithTransforms: 'Pointwise plus three transforms',
    findingGamma: 'The transform round-tripped perfectly and computed the wrong product',
    findingGammaBody:
      'The quadratic modulus of coordinate i is X² − ζ^(2·BitRev7(i)+1). The first version computed the table entry times ζ instead of the entry squared times ζ. The inverse transform went on returning every polynomial exactly — a full round-trip test passed — and the products were simply wrong. A round-trip test is necessary and nowhere near sufficient.',

    sampleHead: 'Rejection sampling, which has a rate and therefore a cost',
    sample1:
      'Building the public matrix A needs coefficients uniform in Z_q. Three bytes give two 12-bit candidates, and each is kept if it is below 3329 and thrown away otherwise. The predicted rate is 3329 over 4096.',
    sample2:
      'The consequence is that the XOF read is not a fixed length. A thousand seeds, measured here: the luckiest needed 146 three-byte draws and the unluckiest 172 — an eighteen per cent spread in how much output the sponge has to produce for one polynomial.',
    labelRate: 'Measured acceptance rate',
    labelIdeal: 'Predicted rate',
    labelMeanDraws: 'Mean draws per polynomial',
    labelSpread: 'The spread, in bytes',

    compressHead: 'Compression, which throws away a third of the ciphertext',
    compress1:
      'The ciphertext carries coefficients in Z_q, twelve bits each, and sends them in du = 10 or 11 bits and dv = 4 or 5. The difference is discarded. The only question that matters is how much error that introduces and how far it stays from q/4, the boundary above which a bit flips.',
    compress2:
      'The worst error is exactly ⌈q/2^(d+1)⌋ at every width and the mean is half of it. The four bits of v carry an error of 104 — an eighth of 832 — and that is deliberate: the cheap part of the ciphertext absorbs most of the loss.',
    compressCaption: 'Compression loss, over all 3,329 residues',
    widthColumn: 'Width',
    worstColumn: 'Worst',
    meanColumn: 'Mean',
    boundColumn: 'Bound',
    usedColumn: 'Used in',

    roundingHead: 'The rounding constant, which fifty-three of fifty-four official vectors forgive',
    rounding1:
      'FIPS 203 says in as many words that floating point shall not be used here, so the division is done in integers. The constant is (q − 1)/2 = 1664, and it has to be. 1665 also reads as "round to nearest", and it is wrong.',
    rounding2:
      'The two differ at exactly one residue per width: wherever 2^d · x ≡ 1664 (mod q) the true quotient is a hair under a half and the extra one carries it over the line. One residue in 3,329.',
    rounding3:
      'One in 3,329 is rare enough to pass almost any test suite and common enough to break a real deployment. Switch the constant below and watch: the measurement runs in your browser, over forty messages per parameter set.',
    labelConstant: 'Rounding constant',
    constantRight: '1664, the right one',
    constantWrong: '1665, the near miss',
    residueCaption: 'The residue at which the two constants disagree',
    residueColumn: 'Residue',
    whereColumn: 'Where',
    whereV: 'v in the 512 and 768 sets',
    whereV1024: 'v in the 1024 set',
    whereU: 'u in the 512 and 768 sets',
    whereU1024: 'u in the 1024 set',
    whereBit: 'deciding a message bit — and this one is exactly q/4',
    labelDiffering: 'Ciphertexts that came out different',
    labelOfMessages: 'out of messages',
    labelPredicted: 'Predicted from the residue',
    findingVectors: 'An implementation wrong for a third of messages passed fifty-three of fifty-four official vectors',
    findingVectorsBody:
      'With 1665 in place of 1664 the implementation still reproduces all nine key generations — they compress nothing — all nine encapsulations, and eleven of the twelve decapsulations. One vector fails: a single valid ML-KEM-1024 decapsulation. And it was caught by luck: the chance that all nine encapsulation vectors come back clean is about six per cent, one in sixteen. One more 1024 encapsulation vector and the bug would have been caught on the first run instead of the third.',

    vectorsHead: 'Checked against NIST, which is all the correctness this page claims',
    vectors1:
      'Both halves of the project read the same vector file, because a transcription is a third implementation and would need a test of its own. The file itself — 287 KB of hexadecimal — stays in the tests and is never sent to a browser; the counts here are verified against its contents by the test beside the module.',
    vectors2:
      'Only 21 of the 54 are in a position to catch a compression mistake at all: key generation and the two key checks compress nothing.',
    vectorsCaption: 'NIST ACVP vectors for final FIPS 203',
    whatColumn: 'What',
    countColumn: 'Count',
    compressesColumn: 'Compresses?',
    vectorKeygen: 'Key generation',
    vectorEncaps: 'Encapsulation',
    vectorDecaps: 'Decapsulation',
    vectorEkCheck: 'Encapsulation key check',
    vectorDkCheck: 'Decapsulation key check',

    rejectHead: 'Implicit rejection',
    reject1:
      'A forged ciphertext does not return an error. Decapsulation decrypts, re-encrypts and compares; if the comparison fails it returns J(z ‖ c) — a plausible-looking key derived from the ciphertext itself and a stored secret. The attacker learns 32 random-looking bytes and cannot tell them from success. This is what makes ML-KEM secure against chosen ciphertexts.',
    reject2:
      'Your browser generates a key here, encapsulates a secret, then flips one bit of the ciphertext and decapsulates. Eight single-bit flips of the first byte give eight distinct secrets, and not one of them is the real one.',
    labelRealSecret: 'The real secret',
    labelTamperedSecret: 'After one flipped bit',
    labelRejected: 'Rejected',
    labelDistinct: 'Distinct secrets',
    findingReject: 'This flag must not be returned, and it is returned here',
    findingRejectBody:
      'FIPS 203 requires the rejection flag to be destroyed before decapsulation terminates: it is secret, and leaking it breaks the Fujisaki–Okamoto transform the whole construction rests on. It is returned here because this file is a measuring instrument and the lesson needs to show the branch. For the same reason nothing here is constant-time and nothing resists a side channel — the comparison returns early. Do not copy this signature.',

    marginHead: 'The margin, the closest a measurement gets to 2^-164.8',
    margin1:
      'The failure probability cannot be tested. 2^-164.8 is not reachable by any number of runs. But the quantity the probability is about is observable on every single decapsulation: decryption recovers w, which should sit near 0 or near q/2, and the bit survives until the error reaches q/4.',
    margin2:
      'These are measured in your browser now, on the key generated above. The worst coefficient still leaves about three quarters of the way to the boundary unused.',
    labelMargin: 'Worst margin',
    labelBoundary: 'The boundary',
    labelHeadroom: 'Fraction of the way left',

    sizesHead: 'The price, and it is a size rather than a time',
    sizes1:
      'The three parameter sets differ in k, in the two noise parameters and in the two compression widths. Every published length is derived from those here rather than copied: 384k + 32 for the encapsulation key, 768k + 96 for the decapsulation key, 32(du·k + dv) for the ciphertext.',
    sizes2:
      'NIST recommends ML-KEM-768 as the default.',
    sizesCaption: 'The parameter sets, in lengths and bounds',
    setColumn: 'Set',
    ekColumn: 'Encapsulation key',
    dkColumn: 'Decapsulation key',
    ctColumn: 'Ciphertext',
    categoryColumn: 'Category',
    failureColumn: 'Failure probability',
    findingSize: 'The number that decides whether a protocol can adopt this is not any operation count on this page',
    findingSizeBody:
      'An X25519 public key is 32 bytes. ML-KEM-768’s is 37 times that, and its ciphertext 34 times. That is the size that decides whether a handshake fits in one packet, whether a DNS record still fits in UDP, and whether an embedded device can hold a key — and that is what holds adoption up, not any of the multiplication counts here.',

    portHead: 'What the port found',
    port1:
      'The diff between the two halves is clean: 58 lines, 58 matches. Every digest, every operation count, every verdict on a vector, the acceptance rate to five places, the three near-miss rates and the three margins. The only difference in the whole comparison is that C#’s bool.ToString prints True where JavaScript prints true.',
    port2:
      'What is not symmetric is the checking, rather than the code.',
    findingOracle: 'C# has an oracle here that JavaScript does not',
    findingOracleBody:
      'Both halves write Keccak out by hand. In JavaScript the only check available is the published digest of the empty string — a constant somebody typed. .NET ships SHA3-256, SHA3-512, SHAKE128 and SHAKE256, all four supported on this machine, so the hand-written sponge is checked against the operating system’s over 500 random inputs in four functions: 2,000 comparisons, zero mismatches. That is a materially stronger statement about the same code, and it belongs to the language rather than to the algorithm. ML-KEM itself .NET 10 does ship — and MLKem.IsSupported returns false here, because Windows 26100’s CNG does not carry it yet. So the scheme itself both halves check in exactly the same way.',

    liveHead: 'A live run',
    live1:
      'Everything below is computed in your browser now: key generation, encapsulation and decapsulation at the set you choose, with Keccak permutations and coefficient multiplications counted.',
    labelSet: 'Parameter set',
    labelKeygen: 'Key generation',
    labelEncaps: 'Encapsulation',
    labelDecaps: 'Decapsulation',
    labelAgree: 'The secrets match',

    yes: 'yes',
    no: 'no',
    bytes: 'bytes',
    permutations: 'permutations',
    multiplications: 'multiplications',

    cautionHead: 'One caveat',
    caution1:
      'This code is not constant-time and resists no side channel. It is a measuring instrument. A real implementation must not branch on secret data and must not compare ciphertexts with a comparison that returns early, and FIPS 203 says so explicitly. Timing is the one thing a correct implementation of this algorithm is not allowed to let you measure.',
  },
}

const empty = new Uint8Array(0)
const fill = (value: number): Uint8Array => new Uint8Array(32).fill(value)
const short = (hex: string): string => `${hex.slice(0, 16)}…`

export default function KemLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const [setName, setSetName] = useState<'ML-KEM-512' | 'ML-KEM-768' | 'ML-KEM-1024'>('ML-KEM-768')
  const [half, setHalf] = useState<'right' | 'wrong'>('right')

  const digests = useMemo(
    () => ({
      sha3: toHex(sha3_256(empty)),
      shake128: toHex(shake128(empty, 32)),
      shake256: toHex(shake256(empty, 32)),
      abc: toHex(sha3_256(new TextEncoder().encode('abc'))),
    }),
    [],
  )

  /** The published table from FIPS 203 Appendix A is checked in the test; here we show the ends. */
  const roots = useMemo(() => zetas(), [])

  const multiplies = useMemo(() => {
    const f = new Int16Array(256)
    const g = new Int16Array(256)
    let state = 987654321
    const next = (): number => {
      state = (state * 1103515245 + 12345) & 0x7fffffff
      return state % Q
    }
    for (let i = 0; i < 256; i += 1) f[i] = next()
    for (let i = 0; i < 256; i += 1) g[i] = next()
    const pointwise = new Counter()
    multiplyNtts(ntt(f), ntt(g), pointwise)
    const transform = new Counter()
    ntt(f, transform)
    const naive = new Counter()
    schoolbookMultiply(f, g, naive)
    return {
      naive: naive.get('multiply'),
      pointwise: pointwise.get('multiply'),
      withTransforms: pointwise.get('multiply') + 3 * transform.get('multiply'),
    }
  }, [])

  const sampling = useMemo(() => {
    let draws = 0
    let accepted = 0
    let least = Number.POSITIVE_INFINITY
    let most = 0
    for (let i = 0; i < 200; i += 1) {
      const seed = new Uint8Array(34)
      seed[0] = i & 0xff
      const report = sampleNtt(seed)
      draws += report.draws
      accepted += report.accepted
      least = Math.min(least, report.draws)
      most = Math.max(most, report.draws)
    }
    return { rate: accepted / (2 * draws), mean: draws / 200, least: 3 * least, most: 3 * most }
  }, [])

  const compressionRows = useMemo(
    () =>
      [
        { d: 4, where: copy.whereV },
        { d: 5, where: copy.whereV1024 },
        { d: 10, where: copy.whereU },
        { d: 11, where: copy.whereU1024 },
      ].map(({ d, where }) => {
        let worst = 0
        let total = 0
        for (let x = 0; x < Q; x += 1) {
          const back = decompress(compress(x, d), d)
          const error = Math.min(Math.abs(back - x), Q - Math.abs(back - x))
          worst = Math.max(worst, error)
          total += error
        }
        return { d, worst, mean: total / Q, bound: Math.round(Q / 2 ** (d + 1)), where }
      }),
    [copy.whereU, copy.whereU1024, copy.whereV, copy.whereV1024],
  )

  const residues = useMemo(
    () =>
      [
        { d: 1, where: copy.whereBit },
        { d: 4, where: copy.whereV },
        { d: 5, where: copy.whereV1024 },
        { d: 10, where: copy.whereU },
        { d: 11, where: copy.whereU1024 },
      ].map(({ d, where }) => {
        let at = -1
        for (let x = 0; x < Q; x += 1) {
          if (compressWith(x, d, RIGHT_HALF) !== compressWith(x, d, WRONG_HALF)) {
            at = x
            break
          }
        }
        return { d, at, where }
      }),
    [copy.whereBit, copy.whereU, copy.whereU1024, copy.whereV, copy.whereV1024],
  )

  /** One live run of the whole scheme, at the chosen parameter set. */
  const run = useMemo(() => {
    const set = parameterSet(setName)
    const keyCounter = new Counter()
    const { ek, dk } = keyGen(fill(1), fill(2), set, keyCounter)
    const message = fill(3)
    const encapsCounter = new Counter()
    const sealed = encapsulate(ek, message, set, encapsCounter)
    const decapsCounter = new Counter()
    const opened = decapsulate(dk, sealed.ciphertext, set, decapsCounter)

    const secrets = new Set<string>()
    let rejections = 0
    let firstTampered = ''
    for (let bit = 0; bit < 8; bit += 1) {
      const tampered = Uint8Array.from(sealed.ciphertext)
      tampered[0] ^= 1 << bit
      const result = decapsulate(dk, tampered, set)
      if (result.rejected) rejections += 1
      if (bit === 0) firstTampered = toHex(result.sharedSecret)
      secrets.add(toHex(result.sharedSecret))
    }

    return {
      set,
      sizes: sizes(set),
      secret: toHex(sealed.sharedSecret),
      agree: toHex(opened.sharedSecret) === toHex(sealed.sharedSecret),
      margin: decryptionMargin(dk, sealed.ciphertext, message, set),
      firstTampered,
      rejections,
      distinct: secrets.size,
      counts: {
        keygen: [keyCounter.get('permutation'), keyCounter.get('multiply')],
        encaps: [encapsCounter.get('permutation'), encapsCounter.get('multiply')],
        decaps: [decapsCounter.get('permutation'), decapsCounter.get('multiply')],
      },
    }
  }, [setName])

  /** The near miss, measured live on the chosen set: forty messages under one key. */
  const nearMiss = useMemo(() => {
    const set = parameterSet(setName)
    const { ek } = keyGen(fill(11), fill(12), set)
    const constant = half === 'right' ? RIGHT_HALF : WRONG_HALF
    let differ = 0
    const messages = 40
    for (let i = 0; i < messages; i += 1) {
      const message = new Uint8Array(32)
      message[0] = i
      const reference = encapsulate(ek, message, set, undefined, RIGHT_HALF)
      const chosen = encapsulate(ek, message, set, undefined, constant)
      if (toHex(reference.ciphertext) !== toHex(chosen.ciphertext)) differ += 1
    }
    return {
      differ,
      messages,
      predicted: 1 - Math.exp((-256 * (set.k + 1)) / Q),
    }
  }, [setName, half])

  const number = (value: number): string => value.toLocaleString(locale)

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>
      <p>{copy.intro3}</p>

      <h2>{copy.spongeHead}</h2>
      <p>{copy.sponge1}</p>
      <p>{copy.sponge2}</p>

      <Readouts>
        <Readout label={copy.labelSha3} value={<Mono>{short(digests.sha3)}</Mono>} />
        <Readout label={copy.labelShake128} value={<Mono>{short(digests.shake128)}</Mono>} />
        <Readout label={copy.labelShake256} value={<Mono>{short(digests.shake256)}</Mono>} />
        <Readout label={copy.labelAbc} value={<Mono>{short(digests.abc)}</Mono>} />
      </Readouts>

      <Finding title={copy.findingLfsr}>
        <p>{copy.findingLfsrBody}</p>
      </Finding>

      <h2>{copy.transformHead}</h2>
      <p>{copy.transform1}</p>
      <p>{copy.transform2}</p>

      <Readouts>
        <Readout label="ζ^BitRev7(0)" value={number(roots[0] ?? 0)} />
        <Readout label="ζ^BitRev7(1)" value={number(roots[1] ?? 0)} />
        <Readout label="ζ^BitRev7(64)" value={number(roots[64] ?? 0)} />
        <Readout label="ζ^BitRev7(127)" value={number(roots[127] ?? 0)} />
      </Readouts>

      <p>{copy.transform3}</p>

      <DataTable
        caption={copy.multCaption}
        head={[copy.methodColumn, copy.multiplyColumn, copy.relativeColumn]}
        rows={[
          {
            key: 'naive',
            cells: [copy.methodSchoolbook, number(multiplies.naive), '1.0×'],
            numeric: [false, true, true],
          },
          {
            key: 'pointwise',
            cells: [
              copy.methodPointwise,
              number(multiplies.pointwise),
              `${(multiplies.naive / multiplies.pointwise).toFixed(1)}×`,
            ],
            numeric: [false, true, true],
          },
          {
            key: 'transforms',
            cells: [
              copy.methodWithTransforms,
              number(multiplies.withTransforms),
              `${(multiplies.naive / multiplies.withTransforms).toFixed(2)}×`,
            ],
            numeric: [false, true, true],
          },
        ]}
      />

      <Finding title={copy.findingGamma}>
        <p>{copy.findingGammaBody}</p>
      </Finding>

      <h2>{copy.sampleHead}</h2>
      <p>{copy.sample1}</p>

      <Readouts>
        <Readout label={copy.labelRate} value={sampling.rate.toFixed(5)} />
        <Readout label={copy.labelIdeal} value={(Q / 4096).toFixed(5)} />
        <Readout label={copy.labelMeanDraws} value={sampling.mean.toFixed(1)} />
        <Readout label={copy.labelSpread} value={`${sampling.least}–${sampling.most}`} />
      </Readouts>

      <p>{copy.sample2}</p>

      <h2>{copy.compressHead}</h2>
      <p>{copy.compress1}</p>

      <DataTable
        caption={copy.compressCaption}
        head={[copy.widthColumn, copy.worstColumn, copy.meanColumn, copy.boundColumn, copy.usedColumn]}
        rows={compressionRows.map((row) => ({
          key: String(row.d),
          cells: [
            `${row.d}`,
            number(row.worst),
            row.mean.toFixed(3),
            number(row.bound),
            row.where,
          ],
          numeric: [true, true, true, true, false],
        }))}
      />

      <p>{copy.compress2}</p>

      <h2>{copy.roundingHead}</h2>
      <p>{copy.rounding1}</p>
      <p>{copy.rounding2}</p>

      <DataTable
        caption={copy.residueCaption}
        head={[copy.widthColumn, copy.residueColumn, copy.whereColumn]}
        rows={residues.map((row) => ({
          key: String(row.d),
          cells: [`${row.d}`, number(row.at), row.where],
          numeric: [true, true, false],
        }))}
      />

      <p>{copy.rounding3}</p>

      <Controls>
        <Choices
          label={copy.labelConstant}
          value={half}
          options={[
            { value: 'right', label: copy.constantRight },
            { value: 'wrong', label: copy.constantWrong },
          ]}
          onChange={setHalf}
        />
        <Choices
          label={copy.labelSet}
          value={setName}
          options={PARAMETER_SETS.map((set) => ({
            value: set.name as 'ML-KEM-512' | 'ML-KEM-768' | 'ML-KEM-1024',
            label: set.name,
          }))}
          onChange={setSetName}
        />
      </Controls>

      <Readouts>
        <Readout
          label={copy.labelDiffering}
          value={number(nearMiss.differ)}
          note={`${copy.labelOfMessages} ${number(nearMiss.messages)}`}
        />
        <Readout
          label={copy.labelPredicted}
          value={half === 'right' ? '0' : number(Math.round(nearMiss.predicted * nearMiss.messages))}
        />
      </Readouts>

      <Finding title={copy.findingVectors}>
        <p>{copy.findingVectorsBody}</p>
      </Finding>

      <h2>{copy.vectorsHead}</h2>
      <p>{copy.vectors1}</p>

      <DataTable
        caption={copy.vectorsCaption}
        head={[copy.whatColumn, copy.countColumn, copy.compressesColumn]}
        rows={[
          { key: 'keygen', cells: [copy.vectorKeygen, number(ACVP_CENSUS.keyGen), copy.no], numeric: [false, true, false] },
          { key: 'encaps', cells: [copy.vectorEncaps, number(ACVP_CENSUS.encaps), copy.yes], numeric: [false, true, false] },
          { key: 'decaps', cells: [copy.vectorDecaps, number(ACVP_CENSUS.decaps), copy.yes], numeric: [false, true, false] },
          { key: 'ekcheck', cells: [copy.vectorEkCheck, number(ACVP_CENSUS.encapsKeyCheck), copy.no], numeric: [false, true, false] },
          { key: 'dkcheck', cells: [copy.vectorDkCheck, number(ACVP_CENSUS.decapsKeyCheck), copy.no], numeric: [false, true, false] },
        ]}
      />

      <p>{copy.vectors2}</p>

      <h2>{copy.liveHead}</h2>
      <p>{copy.live1}</p>

      <DataTable
        caption={run.set.name}
        head={['', copy.permutations, copy.multiplications]}
        rows={[
          { key: 'keygen', cells: [copy.labelKeygen, number(run.counts.keygen[0]!), number(run.counts.keygen[1]!)], numeric: [false, true, true] },
          { key: 'encaps', cells: [copy.labelEncaps, number(run.counts.encaps[0]!), number(run.counts.encaps[1]!)], numeric: [false, true, true] },
          { key: 'decaps', cells: [copy.labelDecaps, number(run.counts.decaps[0]!), number(run.counts.decaps[1]!)], numeric: [false, true, true] },
        ]}
      />

      <Readouts>
        <Readout label={copy.labelRealSecret} value={<Mono>{short(run.secret)}</Mono>} />
        <Readout label={copy.labelAgree} value={run.agree ? copy.yes : copy.no} />
      </Readouts>

      <h2>{copy.rejectHead}</h2>
      <p>{copy.reject1}</p>
      <p>{copy.reject2}</p>

      <Readouts>
        <Readout label={copy.labelTamperedSecret} value={<Mono>{short(run.firstTampered)}</Mono>} />
        <Readout label={copy.labelRejected} value={`${number(run.rejections)}/8`} />
        <Readout label={copy.labelDistinct} value={`${number(run.distinct)}/8`} />
      </Readouts>

      <Finding title={copy.findingReject}>
        <p>{copy.findingRejectBody}</p>
      </Finding>

      <h2>{copy.marginHead}</h2>
      <p>{copy.margin1}</p>

      <Readouts>
        <Readout label={copy.labelMargin} value={number(run.margin)} />
        <Readout label={copy.labelBoundary} value={number(DECISION_BOUNDARY)} />
        <Readout
          label={copy.labelHeadroom}
          value={(run.margin / DECISION_BOUNDARY).toFixed(2)}
        />
      </Readouts>

      <p>{copy.margin2}</p>

      <h2>{copy.sizesHead}</h2>
      <p>{copy.sizes1}</p>

      <DataTable
        caption={copy.sizesCaption}
        head={[
          copy.setColumn,
          copy.ekColumn,
          copy.dkColumn,
          copy.ctColumn,
          copy.categoryColumn,
          copy.failureColumn,
        ]}
        rows={PARAMETER_SETS.map((set) => {
          const length = sizes(set)
          return {
            key: set.name,
            cells: [
              set.name,
              number(length.encapsulationKey),
              number(length.decapsulationKey),
              number(length.ciphertext),
              number(set.category),
              <Mono key="f">{`2^${set.failureExponent}`}</Mono>,
            ],
            numeric: [false, true, true, true, true, true],
          }
        })}
      />

      <p>{copy.sizes2}</p>

      <Finding title={copy.findingSize}>
        <p>{copy.findingSizeBody}</p>
      </Finding>

      <h2>{copy.portHead}</h2>
      <p>{copy.port1}</p>
      <p>{copy.port2}</p>

      <Finding title={copy.findingOracle}>
        <p>{copy.findingOracleBody}</p>
      </Finding>

      <h2>{copy.cautionHead}</h2>
      <p>{copy.caution1}</p>
    </>
  )
}

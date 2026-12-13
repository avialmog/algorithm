import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter } from '../algorithms/cost'
import {
  type Item,
  SCHEDULE_RULES,
  coinGaps,
  editDistance,
  editDistanceMatrix,
  editDistanceRows,
  fewestCoins,
  greedyCoins,
  knapsackFractional,
  knapsackGreedy,
  knapsackMemo,
  knapsackTable,
  longestIncreasingBinary,
  longestIncreasingQuadratic,
  randomIntervals,
  randomItems,
  randomValues,
  ratioTrap,
  schedule,
} from '../algorithms/dynamic'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'tableHead'
  | 'table1'
  | 'pairLabel'
  | 'matrixCaption'
  | 'table2'
  | 'spaceCaption'
  | 'versionColumn'
  | 'cellsColumn'
  | 'memoryColumn'
  | 'versionTable'
  | 'versionRows'
  | 'table3'
  | 'findingSpace'
  | 'findingSpaceBody'
  | 'coinsHead'
  | 'coins1'
  | 'coinsLabel'
  | 'readoutWrong'
  | 'readoutExcess'
  | 'readoutImpossible'
  | 'readoutCost'
  | 'gapsCaption'
  | 'amountColumn'
  | 'greedyColumn'
  | 'optimalColumn'
  | 'noneFound'
  | 'coins2'
  | 'findingCoins'
  | 'findingCoinsBody'
  | 'packHead'
  | 'pack1'
  | 'capacityLabel'
  | 'readoutGreedy'
  | 'readoutOptimal'
  | 'readoutFractional'
  | 'readoutRatio'
  | 'pack2'
  | 'findingPack'
  | 'findingPackBody'
  | 'memoCaption'
  | 'scaleColumn'
  | 'tableCellsColumn'
  | 'visitedColumn'
  | 'shareColumn'
  | 'pack3'
  | 'findingMemo'
  | 'findingMemoBody'
  | 'scheduleHead'
  | 'schedule1'
  | 'ruleCaption'
  | 'ruleColumn'
  | 'keptColumn'
  | 'shareOfBestColumn'
  | 'shortColumn'
  | 'provedColumn'
  | 'yes'
  | 'no'
  | 'schedule2'
  | 'findingTie'
  | 'findingTieBody'
  | 'lisHead'
  | 'lis1'
  | 'lisTitle'
  | 'lisSubtitle'
  | 'axisN'
  | 'axisComparisons'
  | 'seriesQuadratic'
  | 'seriesBinary'
  | 'lis2'
  | 'findingLis'
  | 'findingLisBody'
  | 'closeHead'
  | 'close1'
  | 'close2'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'שתי השיטות בדף הזה מתחילות מאותה תצפית — שבעיה גדולה מורכבת מבעיות קטנות יותר — ונפרדות על שאלה אחת: האם אפשר לדעת, בכל צעד, איזו בעיה קטנה כדאי לשמור. אלגוריתם חמדן מהמר שכן, ולכן הוא מעבר אחד וכמעט בלי זיכרון. תכנון דינמי מניח שלא, ולכן הוא שומר כל תשובה שאולי יצטרך.',
    intro2:
      'מה שמעניין כאן אינו מי מהר יותר. ההימור החמדני הוא לפעמים נכון ולפעמים לא, ההבדל בין השניים הוא משפט ולא עניין של מידה, והמקרים שבהם הוא נכשל קטנים מספיק כדי להדפיס אותם. אחד מהם מדווח שלבעיה פתירה אין פתרון.',
    tableHead: 'מרחק עריכה: הטבלה שכולם מציירים',
    table1:
      'מרחק העריכה בין שתי מחרוזות הוא מספר ההוספות, המחיקות וההחלפות המינימלי שהופך את האחת לשנייה. כל תא בטבלה הוא התשובה לתת־בעיה אחת, וכל תא מחושב משלושה שכנים בלבד — זו כל הרקורסיה.',
    pairLabel: 'זוג המילים',
    matrixCaption: 'כל תת־בעיה, מחושבת פעם אחת',
    table2:
      'התא בפינה הימנית התחתונה הוא התשובה. המסלול אליו — למעלה, שמאלה, או באלכסון — הוא רצף העריכות עצמו, וזו הסיבה היחידה לשמור את שאר הטבלה.',
    spaceCaption: 'אותה תשובה, אותה עבודה, זיכרון אחר לגמרי',
    versionColumn: 'גרסה',
    cellsColumn: 'תאים שחושבו',
    memoryColumn: 'מספרים בזיכרון',
    versionTable: 'טבלה מלאה מול שתי שורות',
    versionRows: 'שתי שורות',
    table3:
      'על 258 מול 252 תווים, שתי הגרסאות מחשבות בדיוק 65,016 תאים. הרקורסיה קוראת רק מהשורה שמעל, ולכן אפשר לזרוק את כל השאר.',
    findingSpace: '"תכנון דינמי יקר" הוא כמעט תמיד טענה על זיכרון בתחפושת של טענה על זמן',
    findingSpaceBody:
      'ספירת התאים זהה לחלוטין — 65,016 בשתי הגרסאות — בעוד שהזיכרון יורד מ־65,527 מספרים ל־506, פי 129.5. הזמן אינו משתנה כלל, והמחיר היחיד הוא אובדן היכולת לשחזר את רצף העריכות. לכן כלי diff שומר את הטבלה ובודק איות לא: השאלה אינה כמה זה עולה אלא האם צריך את התשובה או את הדרך אליה.',
    coinsHead: 'עודף: כאן החמדנות נכונה או שגויה לפי חשבון',
    coins1:
      'קחו את המטבע הגדול ביותר שנכנס, וחזרו. כך כל אדם נותן עודף, ועל המטבעות של כל מטבע במחזור זה גם אופטימלי — וזו אינה מקריות, כי מערכות מטבעות מתוכננות כך. על מערכות אחרות זה פשוט שגוי. בחרו מערכת וראו על כמה מ־200 הסכומים הראשונים.',
    coinsLabel: 'מערכת המטבעות',
    readoutWrong: 'סכומים שגויים מתוך 200',
    readoutExcess: 'העודף הגרוע ביותר',
    readoutImpossible: 'סכומים שהחמדן לא מצא בכלל',
    readoutCost: 'תאים לסכום 198',
    gapsCaption: 'הסכומים שבהם החמדנות נכשלת',
    amountColumn: 'סכום',
    greedyColumn: 'חמדן',
    optimalColumn: 'מינימום',
    noneFound: 'לא מצא',
    coins2:
      'שימו לב שהמחיר של להיות נכון הוא כל הטבלה שמתחת לתשובה: על 198 פני, החמדן עושה שבע בחירות והטבלה ממלאת 1,205 תאים — פי 172 עבודה, לאותה תשובה בדיוק.',
    findingCoins: 'על המטבעות {3,4} החמדן מדווח שלבעיה פתירה אין פתרון',
    findingCoinsBody:
      'זו כבר לא שגיאה של מידה. מתוך 200 הסכומים הראשונים, 97 הם סכומים שהחמדן אינו מצליח להרכיב כלל — ובכל 97 המקרים האלה הסכום כן ניתן להרכבה. שש הוא הקטן ביותר: החמדן לוקח 4, נשאר עם 2, ומכריז שאין פתרון, בזמן ש־3+3 היו שם כל הזמן. חמש באמת לא ניתן להרכבה, ושם שניהם מסכימים — כלומר ה"לא" של החמדן אומר שני דברים שונים ואינו מבחין ביניהם. ועוד מדידה ששווה לציין: על {1,3,4} החמדן שגוי ב־49 סכומים אבל אף פעם לא ביותר ממטבע אחד, ועל {1,7,10} ב־57 סכומים ועד שלושה מטבעות. "שגוי" מכסה טווח רחב.',
    packHead: 'תרמיל הגב: אותו כלל חמדני, פעם מדויק ופעם אסון',
    pack1:
      'פריט קל עם הערך הגבוה ביותר ליחידת משקל, ופריט כבד ששווה פי מאה. החמדן לוקח את הקל, ונשאר עם תרמיל ריק כמעט שאין בו מה לשים. הזיזו את הקיבולת וראו שהפער אינו חסום.',
    capacityLabel: 'קיבולת',
    readoutGreedy: 'חמדן',
    readoutOptimal: 'אופטימום',
    readoutFractional: 'חסם שברי',
    readoutRatio: 'יחס',
    pack2:
      'אותו כלל בדיוק, ממוין באותה צורה, הוא אופטימלי מוכח ברגע שמותר לחתוך פריטים — ואז הוא גם חסם עליון על הבעיה השלמה, וזה החסם שכל פותר ענפים־וחסמים גוזם לפיו. שום דבר בכלל לא השתנה; מה שהשתנה הוא אם אפשר לקחת את הבחירה האחרונה בחלקה.',
    findingPack: 'חמדן שגוי על 42% מהמקרים האקראיים — ולעולם לא ביותר מ־22%',
    findingPackBody:
      'זה מה שהופך את המלכודת למעניינת. על 200 מקרים אקראיים של שנים־עשר פריטים, החמדן אינו אופטימלי ב־83 מהם, ובכל זאת אינו גרוע יותר מפי 1.219. הוא בדרך כלל קצת שגוי ולפעמים שגוי ללא חסם, ושום כמות של בדיקות על קלט אקראי אינה מבחינה בין שתי העובדות האלה. את המלכודת מוצאים בשני פריטים על מפית, לא בעשרת אלפים הרצות.',
    memoCaption: 'הטבלה מול מה שבאמת נגיש',
    scaleColumn: 'משקלים',
    tableCellsColumn: 'תאים בטבלה',
    visitedColumn: 'מצבים שבוקרו',
    shareColumn: 'חלק מהטבלה',
    pack3:
      'אותם פריטים, עם כל המשקלים מוכפלים. הטבלה גדלה פי עשר ופי חמישים; מספר המצבים שרקורסיה עם מזכר באמת מבקרת לא זז בכלל.',
    findingMemo: '1,144 מצבים — בכל קנה מידה, בלי יוצא מן הכלל',
    findingMemoBody:
      'זו אשליית ה"פסאודו־פולינומי", נמדדת. גודל הטבלה נקבע על ידי *המספרים* בקלט, ומספר המצבים הנגישים על ידי *הקומבינטוריקה* — ורק אחד מהשניים גדל כשמכפילים כל משקל ב־50. הטבלה מחשבת 140,014 תאים שמתוכם 0.8 אחוז בלבד ניתנים להשגה באיזשהו רצף בחירות; השאר הם תשובות לשאלות שאיש לא ישאל. שתי הגרסאות מחזירות גם את אותה אריזה, וזה החלק ששווה לבדוק: דרך זולה יותר לחשב את אותו מספר שימושית רק אם היא עונה גם על "אילו פריטים".',
    scheduleHead: 'שיבוץ: ארבעה כללים סבירים, אחד מהם מוכח',
    schedule1:
      'בהינתן אוסף פגישות, כמה אפשר לקיים בלי חפיפה? ארבעה כללים חמדניים מתבקשים, ורק לראשון יש הוכחה — שתי שורות: מה שלא עושה שיבוץ אופטימלי ראשון, החלפתו בפגישה שמסתיימת ראשונה משאירה לפחות אותה כמות מקום.',
    ruleCaption: '100 מקרים אקראיים של 40 פגישות',
    ruleColumn: 'כלל',
    keptColumn: 'סך הפגישות',
    shareOfBestColumn: 'מהאופטימום',
    shortColumn: 'נפל מתוך 100',
    provedColumn: 'מוכח',
    yes: 'כן',
    no: 'לא',
    schedule2:
      'שלושה מהארבעה אינם מוכחים ורק אחד מהם באמת גרוע. "המוקדם ביותר להתחיל" נופל ב־99 מקרים מתוך 100 ומאבד יותר מרבע מהשיבוץ; "הקצר ביותר" נופל ב־16 ומאבד אחוז וחצי; "הכי פחות התנגשויות" נופל במקרה אחד.',
    findingTie: 'הכלל החכם ביותר נכשל רק על שוויון — שהכלל עצמו לא אומר איך לשבור',
    findingTieBody:
      'מציאת המקרה הזה דרשה חיפוש, והתוצאה תיקנה את ההערה שכתבתי בקוד עצמו. שבע פגישות, בסדר הזה בדיוק, עולות לכלל "הכי פחות התנגשויות" פגישה אחת. אותן שבע, ממוינות לפי זמן התחלה לפני שמוסרים אותן, משובצות אופטימלית. שום דבר באוסף אינו קשה, והכישלון כולו בשאלה איזו מכמה פגישות בעלות אותו מספר התנגשויות נבדקה ראשונה. כלומר הכלל כפי שהוא מנוסח בדרך כלל — "קחו את זו שמתנגשת עם הכי מעט אחרות" — אינו אלגוריתם שלם, ושני מימושים שלו יחלקו בלי שאף אחד מהם יהיה באג. ל"מסתיימת ראשונה" אין מה לשבור: מפתח המיון מכריע, ושתי פגישות שמסתיימות יחד הן בנות־החלפה לפי אותה טענת החלפה שמוכיחה את הכלל.',
    lisHead: 'תת־סדרה עולה: כאן רעיון טוב יותר מנצח את הטבלה',
    lis1:
      'הרקורסיה הריבועית שואלת, לכל איבר, מה התת־סדרה הטובה ביותר שמסתיימת בו. הגרסה המהירה שומרת במקום זה, לכל אורך k, את הערך הקטן ביותר שתת־סדרה באורך k יכולה להסתיים בו — ומוצאת את מקומו של כל איבר חדש בחיפוש בינארי.',
    lisTitle: 'השוואות, לפי גודל הקלט',
    lisSubtitle: 'ערכים אקראיים, אותה תשובה משתי הגרסאות',
    axisN: 'מספר האיברים',
    axisComparisons: 'השוואות',
    seriesQuadratic: 'ריבועי',
    seriesBinary: 'חיפוש בינארי',
    lis2:
      'ב־4,000 איברים: 7,998,000 השוואות מול 24,713 — פי 323.6, לאותו אורך בדיוק. והגרסה הריבועית משלמת את מלוא המחיר גם על קלט ממוין, כי גבולות הלולאה אינם תלויים בנתונים: אין לה מקרה טוב.',
    findingLis: 'שתי הגרסאות מסכימות על האורך ולא על הסדרה — ושתיהן נכונות',
    findingLisBody:
      'התשובה היא אורך; הסדרה היא רק עדות לו. הריבועי מחזיר [3,4,5,9] והבינארי מחזיר [1,2,3,5] על אותו קלט, ושתיהן תת־סדרות עולות באורך ארבע. בדיקה שהשוותה את הסדרות הייתה נכשלת על שני מימושים נכונים — וזו בדיוק הדרך שבה בדיקה מפורטת מדי שורדת את התועלת שלה. מה שכן נבדק כאן: שהסדרה שהוחזרה באורך שהוכרז, ושהיא באמת עולה.',
    closeHead: 'מה בעצם נבחר כאן',
    close1:
      'השאלה אינה "חמדן או דינמי" אלא האם יש הוכחה. על המטבעות שבארנק החמדנות אופטימלית, ומטבע אחד אחרת והיא אינה. על תרמיל שבו מותר לחתוך היא משפט, ועל אותו תרמיל בדיוק בלי חיתוך היא יכולה להיות שגויה פי אלף. על שיבוץ, שלושה כללים סבירים הם נכונים כמעט תמיד ואחד מהם נכון תמיד.',
    close2:
      'המדידות כאן מדרגות את הכללים השגויים לפי כמה הם שגויים, וזו בדיוק הסיבה שההוכחה שווה משהו: הטבלה לא תגיד לכם איפה נמצא האחוז הנותר.',
  },
  en: {
    intro1:
      'The two methods on this page start from the same observation — that a big problem is made of smaller ones — and part company over one question: can you tell, at each step, which smaller problem to keep? A greedy algorithm bets that you can, and is therefore one pass and almost no memory. Dynamic programming assumes you cannot, and so keeps every answer it might later need.',
    intro2:
      'What is interesting here is not which is faster. The greedy bet is sometimes correct and sometimes not, the difference between the two is a theorem rather than a matter of degree, and the failing cases are small enough to print. One of them reports that a solvable problem has no solution.',
    tableHead: 'Edit distance: the table everyone draws',
    table1:
      'The edit distance between two strings is the fewest insertions, deletions and substitutions that turn one into the other. Every cell in the table is the answer to one subproblem, and every cell is computed from three neighbours — that is the whole recurrence.',
    pairLabel: 'The pair',
    matrixCaption: 'Every subproblem, computed once',
    table2:
      'The bottom-right cell is the answer. The path back to the top-left — up, left, or diagonally — is the sequence of edits itself, and that is the only reason to keep the rest of the table.',
    spaceCaption: 'Same answer, same work, entirely different memory',
    versionColumn: 'Version',
    cellsColumn: 'Cells computed',
    memoryColumn: 'Numbers held',
    versionTable: 'Full table',
    versionRows: 'Two rows',
    table3:
      'On 258 against 252 characters, both versions compute exactly 65,016 cells. The recurrence only ever reads the row above, so everything else can be thrown away.',
    findingSpace: '“Dynamic programming is expensive” is nearly always a claim about memory in a claim about time’s clothes',
    findingSpaceBody:
      'The cell counts are identical — 65,016 either way — while the memory falls from 65,527 numbers to 506, a factor of 129.5. The time does not change at all, and the only price is losing the ability to reconstruct the edits. That is why a diff tool keeps the table and a spell checker does not: the question is not what it costs but whether you need the answer or the route to it.',
    coinsHead: 'Making change, where greedy is right or wrong by arithmetic',
    coins1:
      'Take the largest coin that fits, and repeat. This is how every human makes change, and on the coins of every circulating currency it is also optimal — which is no coincidence, because currencies are designed so that it is. On other sets it is simply wrong. Pick a system and see on how many of the first 200 amounts.',
    coinsLabel: 'The coins',
    readoutWrong: 'Amounts wrong, of 200',
    readoutExcess: 'Worst excess',
    readoutImpossible: 'Amounts greedy could not make',
    readoutCost: 'Cells to reach 198',
    gapsCaption: 'The amounts where the greedy choice loses',
    amountColumn: 'Amount',
    greedyColumn: 'Greedy',
    optimalColumn: 'Fewest',
    noneFound: 'none found',
    coins2:
      'Notice what being right costs: on 198p the greedy rule makes seven choices, and the table fills 1,205 cells — 172 times the work, for exactly the same answer.',
    findingCoins: 'On the coins {3,4}, greedy reports that a solvable problem has no solution',
    findingCoinsBody:
      'This is no longer an error of degree. Of the first 200 amounts, 97 are ones greedy cannot make at all — and in all 97 the amount is makeable. Six is the smallest: greedy takes a 4, is left with 2, and declares the problem impossible, while 3+3 was there the whole time. Five genuinely cannot be made, and there the two agree — which means greedy’s "no" means two different things and does not distinguish them. One more measurement worth stating: on {1,3,4} greedy is wrong on 49 amounts but never by more than one coin, and on {1,7,10} on 57 amounts and by as many as three. "Wrong" covers a wide range.',
    packHead: 'The knapsack, where the same greedy rule is exact and catastrophic',
    pack1:
      'A light item with the best value per unit weight, and a heavy one worth a hundred times more. Greedy takes the light one and is left with an almost empty sack and nothing that fits in it. Move the capacity and watch the gap fail to be bounded.',
    capacityLabel: 'Capacity',
    readoutGreedy: 'Greedy',
    readoutOptimal: 'Optimum',
    readoutFractional: 'Fractional bound',
    readoutRatio: 'Ratio',
    pack2:
      'That exact rule, sorted that exact way, is provably optimal the moment items may be cut — and is then also an upper bound on the whole-item problem, which is the bound every branch-and-bound solver prunes with. Nothing about the rule changed; what changed is whether the last choice can be taken in part.',
    findingPack: 'Greedy is wrong on 42% of random instances — and never by more than 22%',
    findingPackBody:
      'This is what makes the trap worth stating carefully. Over 200 random instances of twelve items, greedy is suboptimal on 83, and yet never worse than a factor of 1.219. It is usually a little wrong and occasionally unboundedly wrong, and no amount of testing on random input distinguishes those two facts. The trap is found on a napkin with two items, not in ten thousand runs.',
    memoCaption: 'The table against what is actually reachable',
    scaleColumn: 'Weights',
    tableCellsColumn: 'Table cells',
    visitedColumn: 'States visited',
    shareColumn: 'Share of the table',
    pack3:
      'The same items, with every weight multiplied. The table grows by ten and by fifty; the number of states memoised recursion actually visits does not move.',
    findingMemo: '1,144 states — at every scale, without exception',
    findingMemoBody:
      'This is the pseudo-polynomial illusion, measured. The table’s size is set by the *numbers* in the input and the reachable state count by the *combinatorics*, and only one of those two gets bigger when every weight is multiplied by 50. The table computes 140,014 cells of which 0.8 per cent can be reached by any sequence of choices at all; the rest are answers to questions nobody will ask. Both versions also return the same packing, which is the part worth checking: a cheaper way of computing the same number is only useful if it also answers "which items".',
    scheduleHead: 'Scheduling: four plausible rules, one of them proved',
    schedule1:
      'Given a pile of appointments, how many can be kept without overlap? Four greedy rules suggest themselves, and only the first has a proof — a two-liner: whatever an optimal schedule does first, swapping in the earliest-finishing appointment leaves at least as much room.',
    ruleCaption: '100 random instances of 40 appointments',
    ruleColumn: 'Rule',
    keptColumn: 'Appointments kept',
    shareOfBestColumn: 'Of the optimum',
    shortColumn: 'Short, of 100',
    provedColumn: 'Proved',
    yes: 'yes',
    no: 'no',
    schedule2:
      'Three of the four are unproved and only one of them is actually bad. Earliest-start falls short on 99 instances of 100 and loses more than a quarter of the schedule; shortest-first falls short on 16 and loses one and a half per cent; fewest-conflicts falls short on one.',
    findingTie: 'The cleverest rule fails only on a tie — which the rule never says how to break',
    findingTieBody:
      'Finding this case took a search, and the result corrected the comment I had written in the module itself. Seven appointments, in this exact order, cost the fewest-conflicts rule one appointment. The same seven, sorted by start time before being handed over, are scheduled optimally. Nothing about the set is hard, and the failure is entirely in which of several equally-conflicted appointments was looked at first. So the rule as it is usually stated — "take whichever conflicts with fewest others" — is not a complete algorithm, and two implementations of it will disagree without either being a bug. Earliest-finish has nothing to tie-break: the sort key decides, and two appointments that finish together are interchangeable by the very exchange argument that proves the rule.',
    lisHead: 'The longest increasing subsequence, where a better idea beats the table outright',
    lis1:
      'The quadratic recurrence asks, for each element, what the best subsequence ending there is. The fast version instead keeps, for each length k, the smallest value any subsequence of that length can end on — and finds each new element’s place by binary search.',
    lisTitle: 'Comparisons, by input size',
    lisSubtitle: 'Random values; both versions return the same length',
    axisN: 'Elements',
    axisComparisons: 'Comparisons',
    seriesQuadratic: 'Quadratic',
    seriesBinary: 'Binary search',
    lis2:
      'At 4,000 elements: 7,998,000 comparisons against 24,713 — a factor of 323.6, for exactly the same length. And the quadratic version pays in full even on already-sorted input, because its loop bounds do not depend on the data: it has no best case.',
    findingLis: 'The two versions agree on the length and disagree on the subsequence — and both are right',
    findingLisBody:
      'The answer is a length; the subsequence is only a witness to it. The quadratic version returns [3,4,5,9] and the binary one returns [1,2,3,5] on the same input, and both are increasing subsequences of length four. A test that compared the sequences would fail on two correct implementations — which is exactly how an over-specified test outlives its usefulness. What is checked here instead: that the returned sequence is as long as claimed, and that it really does increase.',
    closeHead: 'What is actually being chosen here',
    close1:
      'The question is not "greedy or dynamic" but whether there is a proof. On the coins in your pocket greedy is optimal, and one coin away it is not. On a knapsack whose items may be cut it is a theorem, and on that same knapsack without cutting it can be a thousand times wrong. On scheduling, three plausible rules are nearly always right and one of them is always right.',
    close2:
      'The measurements here rank the wrong rules by how wrong they are, and that is precisely why the proof is worth having: the table will not tell you where the remaining one per cent is.',
  },
}

const PAIRS = [
  ['kitten', 'sitting'],
  ['algorithm', 'logarithm'],
  ['greedy', 'dynamic'],
] as const
type Pair = `${number}`

const COIN_SETS = {
  'UK 1 2 5 10 20 50 100 200': [1, 2, 5, 10, 20, 50, 100, 200],
  'US 1 5 10 25': [1, 5, 10, 25],
  '1 3 4': [1, 3, 4],
  '1 7 10': [1, 7, 10],
  '3 4': [3, 4],
} as const
type CoinSet = keyof typeof COIN_SETS

const LONG_A = 'the quick brown fox jumps over the lazy dog'.repeat(6)
const LONG_B = 'the quick brown cat jumped over a lazy dog'.repeat(6)

const LIS_SIZES = [100, 250, 500, 1000, 2000, 4000] as const

/** The seven appointments, in the arrival order that costs the fewest-conflicts rule one of them. */
const TIE_CASE = [
  { start: 41, end: 49 },
  { start: 36, end: 45 },
  { start: 46, end: 58 },
  { start: 52, end: 72 },
  { start: 28, end: 29 },
  { start: 22, end: 40 },
  { start: 59, end: 77 },
]

export default function DynamicLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [pair, setPair] = useState<Pair>('0')
  const [coins, setCoins] = useState<CoinSet>('3 4')
  const [capacity, setCapacity] = useState(100)

  const [a, b] = PAIRS[Number(pair)]!
  const matrix = useMemo(() => editDistanceMatrix(a, b), [a, b])

  const space = useMemo(
    () => ({ table: editDistance(LONG_A, LONG_B), rows: editDistanceRows(LONG_A, LONG_B) }),
    [],
  )

  const coinReport = useMemo(() => {
    const set = COIN_SETS[coins]
    const gaps = coinGaps(set, 200)
    const comparable = gaps.filter((gap) => gap.greedy !== undefined && gap.optimal !== undefined)
    const cells = new Counter()
    fewestCoins(set, 198, cells)
    return {
      gaps,
      wrong: gaps.length,
      excess: comparable.length === 0 ? 0 : Math.max(...comparable.map((g) => g.greedy! - g.optimal!)),
      impossible: gaps.filter((gap) => gap.greedy === undefined).length,
      cells: cells.total(),
      example: greedyCoins(set, 198),
    }
  }, [coins])

  const pack = useMemo(() => {
    const items = ratioTrap(capacity)
    const greedy = knapsackGreedy(items, capacity).value
    const optimal = knapsackTable(items, capacity).value
    return { greedy, optimal, fractional: knapsackFractional(items, capacity), ratio: optimal / greedy }
  }, [capacity])

  const reachable = useMemo(
    () =>
      [1, 10, 50].map((scale) => {
        const items: Item[] = randomItems(14, 3).map((item) => ({
          ...item,
          weight: item.weight * scale,
        }))
        const room = 200 * scale
        const counter = new Counter()
        const table = knapsackTable(items, room, counter)
        const memo = knapsackMemo(items, room)
        return { scale, cells: table.cells, visited: memo.visited, agree: memo.value === table.value }
      }),
    [],
  )

  const rules = useMemo(() => {
    const rows = SCHEDULE_RULES.map((rule) => ({ rule, total: 0, short: 0 }))
    let best = 0
    for (let seed = 1; seed <= 100; seed += 1) {
      const intervals = randomIntervals(40, 100, seed)
      const optimal = schedule(intervals, 'earliest finish').length
      best += optimal
      for (const row of rows) {
        const got = schedule(intervals, row.rule).length
        row.total += got
        if (got < optimal) row.short += 1
      }
    }
    return { rows, best }
  }, [])

  const lis = useMemo(
    () =>
      LIS_SIZES.map((n) => {
        const values = randomValues(n, 11)
        const quadratic = new Counter()
        const binary = new Counter()
        longestIncreasingQuadratic(values, quadratic)
        longestIncreasingBinary(values, binary)
        return { n, quadratic: quadratic.total(), binary: binary.total() }
      }),
    [],
  )

  const lisSeries: Series[] = [
    {
      name: copy.seriesQuadratic,
      slot: 0,
      points: lis.map((row) => ({ x: row.n, y: row.quadratic })),
    },
    { name: copy.seriesBinary, slot: 1, points: lis.map((row) => ({ x: row.n, y: row.binary })) },
  ]

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.tableHead}</h2>
      <p>{copy.table1}</p>

      <Controls>
        <Choices
          label={copy.pairLabel}
          value={pair}
          options={PAIRS.map((entry, index) => ({
            value: String(index) as Pair,
            label: `${entry[0]} → ${entry[1]}`,
          }))}
          onChange={setPair}
        />
      </Controls>

      <DataTable
        caption={copy.matrixCaption}
        head={['', '∅', ...[...b].map((character, index) => <Mono key={index}>{character}</Mono>)]}
        rows={matrix.map((row, i) => ({
          key: `row-${i}`,
          cells: [
            i === 0 ? '∅' : <Mono key="label">{a[i - 1]}</Mono>,
            ...row.map((value) => value.toLocaleString(locale)),
          ],
          numeric: [false, ...row.map(() => true)],
        }))}
      />

      <p>{copy.table2}</p>

      <DataTable
        caption={copy.spaceCaption}
        head={[copy.versionColumn, copy.cellsColumn, copy.memoryColumn]}
        rows={[
          {
            key: 'table',
            cells: [
              copy.versionTable,
              space.table.cells.toLocaleString(locale),
              space.table.memory.toLocaleString(locale),
            ],
            numeric: [false, true, true],
          },
          {
            key: 'rows',
            cells: [
              copy.versionRows,
              space.rows.cells.toLocaleString(locale),
              space.rows.memory.toLocaleString(locale),
            ],
            numeric: [false, true, true],
          },
        ]}
      />

      <p>{copy.table3}</p>

      <Finding title={copy.findingSpace}>
        <p>{copy.findingSpaceBody}</p>
      </Finding>

      <h2>{copy.coinsHead}</h2>
      <p>{copy.coins1}</p>

      <Controls>
        <Choices
          label={copy.coinsLabel}
          value={coins}
          options={(Object.keys(COIN_SETS) as CoinSet[]).map((value) => ({ value, label: value }))}
          onChange={setCoins}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutWrong} value={coinReport.wrong.toLocaleString(locale)} />
        <Readout label={copy.readoutExcess} value={coinReport.excess.toLocaleString(locale)} />
        <Readout label={copy.readoutImpossible} value={coinReport.impossible.toLocaleString(locale)} />
        <Readout label={copy.readoutCost} value={coinReport.cells.toLocaleString(locale)} />
      </Readouts>

      {coinReport.gaps.length > 0 ? (
        <DataTable
          caption={copy.gapsCaption}
          head={[copy.amountColumn, copy.greedyColumn, copy.optimalColumn]}
          rows={coinReport.gaps.slice(0, 6).map((gap) => ({
            key: String(gap.amount),
            cells: [
              gap.amount.toLocaleString(locale),
              gap.greedy === undefined ? copy.noneFound : gap.greedy.toLocaleString(locale),
              gap.optimal === undefined ? copy.noneFound : gap.optimal.toLocaleString(locale),
            ],
            numeric: [true, true, true],
          }))}
        />
      ) : null}

      <p>{copy.coins2}</p>

      <Finding title={copy.findingCoins}>
        <p>{copy.findingCoinsBody}</p>
      </Finding>

      <h2>{copy.packHead}</h2>
      <p>{copy.pack1}</p>

      <Controls>
        <Slider
          label={copy.capacityLabel}
          value={capacity}
          min={10}
          max={400}
          step={10}
          onChange={setCapacity}
          display={capacity.toLocaleString(locale)}
        />
      </Controls>

      <Readouts>
        <Readout label={copy.readoutGreedy} value={pack.greedy.toLocaleString(locale)} />
        <Readout label={copy.readoutOptimal} value={pack.optimal.toLocaleString(locale)} />
        <Readout label={copy.readoutFractional} value={pack.fractional.toLocaleString(locale)} />
        <Readout label={copy.readoutRatio} value={`×${formatValue(pack.ratio, 3, locale)}`} />
      </Readouts>

      <p>{copy.pack2}</p>

      <Finding title={copy.findingPack}>
        <p>{copy.findingPackBody}</p>
      </Finding>

      <DataTable
        caption={copy.memoCaption}
        head={[copy.scaleColumn, copy.tableCellsColumn, copy.visitedColumn, copy.shareColumn]}
        rows={reachable.map((row) => ({
          key: String(row.scale),
          cells: [
            <Mono key="m">{`× ${row.scale}`}</Mono>,
            row.cells.toLocaleString(locale),
            row.visited.toLocaleString(locale),
            `${formatValue((100 * row.visited) / row.cells, 1, locale)}%`,
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.pack3}</p>

      <Finding title={copy.findingMemo}>
        <p>{copy.findingMemoBody}</p>
      </Finding>

      <h2>{copy.scheduleHead}</h2>
      <p>{copy.schedule1}</p>

      <DataTable
        caption={copy.ruleCaption}
        head={[
          copy.ruleColumn,
          copy.keptColumn,
          copy.shareOfBestColumn,
          copy.shortColumn,
          copy.provedColumn,
        ]}
        rows={rules.rows.map((row) => ({
          key: row.rule,
          cells: [
            <Mono key="m">{row.rule}</Mono>,
            row.total.toLocaleString(locale),
            `${formatValue((100 * row.total) / rules.best, 1, locale)}%`,
            row.short.toLocaleString(locale),
            row.rule === 'earliest finish' ? copy.yes : copy.no,
          ],
          numeric: [false, true, true, true, false],
        }))}
      />

      <p>{copy.schedule2}</p>

      <Finding title={copy.findingTie}>
        <p>{copy.findingTieBody}</p>
        <p>
          <Mono>{`arrival order → ${schedule(TIE_CASE, 'fewest conflicts').length}`}</Mono>
          <br />
          <Mono>{`sorted by start → ${schedule([...TIE_CASE].sort((x, y) => x.start - y.start), 'fewest conflicts').length}`}</Mono>
          <br />
          <Mono>{`earliest finish → ${schedule(TIE_CASE, 'earliest finish').length}`}</Mono>
        </p>
      </Finding>

      <h2>{copy.lisHead}</h2>
      <p>{copy.lis1}</p>

      <LineChart
        title={copy.lisTitle}
        subtitle={copy.lisSubtitle}
        series={lisSeries}
        xLabel={copy.axisN}
        yLabel={copy.axisComparisons}
        xScale="log"
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <p>{copy.lis2}</p>

      <Finding title={copy.findingLis}>
        <p>{copy.findingLisBody}</p>
      </Finding>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
      <p>{copy.close2}</p>
    </>
  )
}

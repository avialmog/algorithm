import { useMemo, useState } from 'react'
import { LineChart, type Series } from '../charts/LineChart'
import { formatValue } from '../charts/scale'
import { useChartLabels } from '../charts/useChartLabels'
import { Counter } from '../algorithms/cost'
import {
  Graph,
  aStar,
  bellmanFord,
  breadthFirst,
  depthFirst,
  dijkstra,
  dijkstraScanning,
  dijkstraUnchecked,
  makeGrid,
  makeTerrainGrid,
  manhattan,
  pathTo,
  randomGraph,
  topologicalOrder,
  weighted,
} from '../algorithms/graphs'
import { Choices, Controls, DataTable, Finding, Mono, Readout, Readouts, Slider } from '../ui/bits'
import { type LessonText, useLessonText } from './text'

type Key =
  | 'intro1'
  | 'intro2'
  | 'shapeHead'
  | 'shape1'
  | 'shape2'
  | 'orderHead'
  | 'order1'
  | 'order2'
  | 'orderTable'
  | 'algorithmColumn'
  | 'meanColumn'
  | 'maxColumn'
  | 'opsColumn'
  | 'order3'
  | 'findingDepth'
  | 'findingDepthBody'
  | 'gridHead'
  | 'grid1'
  | 'algorithmLabel'
  | 'mazeLabel'
  | 'mazeOpen'
  | 'mazeWalls'
  | 'mazeTerrain'
  | 'weightLabel'
  | 'readoutExpanded'
  | 'readoutCost'
  | 'readoutOptimal'
  | 'readoutGuess'
  | 'grid2'
  | 'findingMaze'
  | 'findingMazeBody'
  | 'findingWeighted'
  | 'findingWeightedBody'
  | 'negativeHead'
  | 'negative1'
  | 'negativeTable'
  | 'vertexColumn'
  | 'dijkstraColumn'
  | 'bellmanColumn'
  | 'negative2'
  | 'findingNegative'
  | 'findingNegativeBody'
  | 'heapHead'
  | 'heap1'
  | 'heapTitle'
  | 'heapSubtitle'
  | 'axisDegree'
  | 'axisOperations'
  | 'seriesHeap'
  | 'seriesScan'
  | 'heap2'
  | 'findingHeap'
  | 'findingHeapBody'
  | 'topoHead'
  | 'topo1'
  | 'topo2'
  | 'closeHead'
  | 'close1'

const TEXT: LessonText<Key> = {
  he: {
    intro1:
      'רשת כבישים, עץ תלויות, רשת חברתית, מרחב מצבים, צינור משימות — כולם קודקודים וקשתות. זאת הסיבה ללמוד אלגוריתמים על גרפים פעם אחת: הם חלים על כל אלה יחד.',
    intro2:
      'חמישה כאן, כולם עם מונה: חיפוש לרוחב, שמוצא הכי מעט קפיצות ולא את המסלול הזול; דייקסטרה, שמוצא את הזול ומסרב למשקל שלילי; בלמן־פורד, שמקבל אותו ומשלם V·E; A*, שהוא דייקסטרה ועוד ניחוש; וסידור טופולוגי, שעיקר עבודתו הוא להיכשל בצורה מועילה.',
    shapeHead: 'איך מייצגים גרף',
    shape1:
      'רשימת שכנויות או מטריצה — וזאת ההחלטה הראשונה שמשפיעה על הביצועים בכל תוכנית על גרפים. רשימה עולה O(V + E) בזיכרון ועונה מיד על "מי השכנים של v"; מטריצה עולה O(V²) ועונה מיד על "האם יש קשת מ־u ל־v".',
    shape2:
      'לרשת כבישים יש בערך ארבע קשתות לכל צומת. מטריצה לעיר עם מיליון צמתים היא טריליון תאים, שמתוכם ארבעה מיליון בשימוש. כל המודול הזה משתמש ברשימות.',
    orderHead: 'לרוחב ולעומק: אותה עבודה, שתי תשובות',
    order1:
      'שני החיפושים עוברים על אותן קשתות בדיוק ובאותו מספר פעולות. ההבדל הוא תור מול מחסנית, והתוצאה שונה לגמרי.',
    order2: 'על גרף של 500 קודקודים עם דרגה ממוצעת 6:',
    orderTable: 'אותה עבודה, עומק אחר',
    algorithmColumn: 'אלגוריתם',
    meanColumn: 'עומק ממוצע',
    maxColumn: 'העומק המרבי',
    opsColumn: 'פעולות',
    order3:
      'חיפוש לרוחב מחזיר את המרחק האמיתי בקפיצות. חיפוש לעומק מחזיר מרחק שאין לו שום משמעות — הוא העומק שבו האלגוריתם במקרה הגיע לשם.',
    findingDepth: 'קודקוד במרחק שתיים שחיפוש לעומק מוצא בעומק 121',
    findingDepthBody:
      'מדדתי: העומק הממוצע בחיפוש לעומק הוא 56.59, בחיפוש לרוחב 3.44. הקוטר האמיתי של הגרף הוא 5, והעומק המרבי של חיפוש לעומק הוא 125. יש קודקוד שחיפוש לרוחב מוצא בשני צעדים וחיפוש לעומק מוצא בעומק 121. שני האלגוריתמים ביצעו 3,000 בדיקות קשת — בדיוק אותו מספר. ההבדל היחיד ביניהם הוא איזה מבנה נתונים מחזיק את החזית, ורק אחד מהם עונה על השאלה "כמה רחוק".',
    gridHead: 'A* על רשת',
    grid1:
      'רשת היא גרף, וחיפוש מסלול על מפה הוא הדוגמה הקלאסית. בחרו אלגוריתם וסוג מפה וראו כמה קודקודים כל אחד פתח.',
    algorithmLabel: 'אלגוריתם',
    mazeLabel: 'המפה',
    mazeOpen: 'פתוחה',
    mazeWalls: 'מבוך',
    mazeTerrain: 'שטח יקר',
    weightLabel: 'משקל ההיוריסטיקה',
    readoutExpanded: 'קודקודים שנפתחו',
    readoutCost: 'עלות המסלול',
    readoutOptimal: 'העלות האופטימלית',
    readoutGuess: 'הניחוש מההתחלה',
    grid2:
      'עם היוריסטיקה שמחזירה אפס, A* הוא דייקסטרה — אותו קוד, אותו גרף, אותו מספר קודקודים שנפתחו. כל מה שההיוריסטיקה חוסכת הוא ההפרש בין שתי השורות האלה.',
    findingMaze: 'במבוך הניחוש בטוח בעצמו וטועה',
    findingMazeBody:
      'על רשת 100×100 פתוחה: דייקסטרה פותח 2,500 קודקודים (ב־50×50) ו־A* פותח 561 — פי 4.46 פחות. על אותה רשת עם קירות: דייקסטרה פותח 9,109 ו־A* פותח 8,107, חיסכון של 11% בלבד. מרחק מנהטן אומר שהיעד במרחק 198; המרחק האמיתי הוא 990, כי המסלול חייב לעשות זיגזג. היוריסטיקה היא מודל של הבעיה, ובמבוך המודל הוא בדיוק מה שחסר.',
    findingWeighted: 'על רשת אחידה אי אפשר להדגים היוריסטיקה לא קבילה בכלל',
    findingWeightedBody:
      'התכוונתי להראות שהיוריסטיקה מנופחת מחזירה מסלול ארוך יותר, ומדדתי שלא: על רשת עם עלות אחידה מרחק מנהטן אינו רק קביל אלא *מדויק*, ולכן גם הכפלה פי עשרה שומרת על מסלול אופטימלי. בשביל ההדגמה נדרשה רשת עם שטח יקר, ושם הפשרה מופיעה כפי שהתאוריה אומרת: משקל 1 פותח 440 קודקודים במסלול אופטימלי של 78; משקל 1.5 פותח 81 במסלול 80 (2.6% יותר יקר, פי 5.4 פחות עבודה); משקל 5 פותח 79 במסלול 86 (10.3% יותר יקר). וההבטחה התאורטית — המסלול לכל היותר פי המשקל מהאופטימלי — מתקיימת בשוליים עצומים: במשקל 5 החסם מתיר 390 והמסלול עולה 86.',
    negativeHead: 'הקשת השלילית',
    negative1:
      'דייקסטרה דורש משקלים אי־שליליים. זה לא טכני: עם קשת שלילית הוא מחזיר תשובה שגויה במקום להיכשל, כי הוא מקבע כל קודקוד בפעם הראשונה שהוא יוצא מהערמה. הגרף כאן הוא הדוגמה הקטנה ביותר שבה זה קורה.',
    negativeTable: '0→A 5, 0→B 6, B→A −4, A→C 1',
    vertexColumn: 'קודקוד',
    dijkstraColumn: 'דייקסטרה',
    bellmanColumn: 'בלמן־פורד',
    negative2:
      'המימוש כאן מסרב לקלט כזה. הגרסה בלי השמירה קיימת לידו כדי שאפשר יהיה לראות את התשובה השגויה ולא רק לקרוא עליה.',
    findingNegative: 'התשובה לא רק שגויה — היא סותרת את עצמה',
    findingNegativeBody:
      'מדדתי: דייקסטרה מחזיר מרחק 2 ל־A ומרחק 6 ל־C, והמסלול שהוא מדווח ל־C הוא 0→B→A→C, שעולה 3 לפי המספרים שלו עצמו. מה שקרה: A התקבע על 5, C חושב מתוך ה־5 הזה, ואז B שיפר את A ל־2 — ו־A כבר מקובע, אז השיפור לא התפשט הלאה. פלט שסותר את עצמו גרוע מפלט שגוי באופן אחיד: בדיקת שפיות על מערך המרחקים לבדו הייתה עוברת. בלמן־פורד מחזיר 3, וגם מזהה מעגל שלילי — המקרה שבו לשאלה אין תשובה בכלל.',
    heapHead: 'הערמה, וכמה היא באמת שווה',
    heap1:
      'דייקסטרה עם ערמה בינארית הוא O(E log V), ועם סריקה לינארית O(V²). בגרף דליל הערמה מנצחת בענק. בגרף צפוף — לא בהכרח.',
    heapTitle: 'ערמה מול סריקה, לפי צפיפות',
    heapSubtitle: 'V = 200 קבוע, הדרגה הממוצעת משתנה. שני הצירים לוגריתמיים.',
    axisDegree: 'דרגה ממוצעת',
    axisOperations: 'פעולות',
    seriesHeap: 'ערמה בינארית',
    seriesScan: 'סריקה לינארית',
    heap2:
      'ספירת הפעולות אומרת שהערמה מנצחת תמיד בגרפים האלה. השעון לא מסכים.',
    findingHeap: 'הערמה מנצחת בספירה ומפסידה בשעון על גרף צפוף קטן',
    findingHeapBody:
      'ב־V = 1000 ודרגה 4: ערמה 31,040 פעולות מול סריקה 1,004,996, והערמה מהירה פי חמישה־עשר. ב־V = 200 ודרגה 150: ערמה 41,164 מול סריקה 70,064 — הערמה עושה פחות עבודה — והסריקה מנצחת בשעון. סריקה של מערך היא גישה רציפה לזיכרון, וערמה אינה. "O(E log V) טוב מ־O(V²)" הוא משפט נכון, והוא אינו אותה טענה כמו "הערמה מהירה יותר".',
    topoHead: 'סידור טופולוגי, שתפקידו להיכשל',
    topo1:
      'מערכת בנייה, גיליון אלקטרוני, מנהל חבילות ומתזמן משימות — כולם מריצים את זה, ובכל הארבעה המקרה המעניין הוא המעגל. "הדברים האלה תלויים זה בזה" היא ההודעה שהמשתמש צריך, ואלגוריתם שהיה מחזיר סדר שרירותי במקומה היה מייצר בנייה שגויה במקום שגיאה ברורה.',
    topo2:
      'המימוש כאן מחזיר גם את הסדר וגם את הדגל, והחלק המועיל הוא הכישלון החלקי: החלק שאין בו מעגל יוצא, והחלק שיש בו — לא. זאת בדיוק הרשימה שצריך להראות למי שצריך לתקן את זה.',
    closeHead: 'מה לקחת מכאן',
    close1:
      'חמישה אלגוריתמים שעוברים על אותו מבנה, ולכל אחד תשובה לשאלה אחרת: הכי מעט קפיצות, הכי זול, הכי זול עם משקלים שליליים, הכי זול עם ניחוש, או "אין תשובה כי יש מעגל". בחירה ביניהם היא בחירה של שאלה, לא של ביצועים — והמקום שבו הביצועים כן נכנסים, המבנה שמחזיק את החזית, התברר כאן כתלוי בצפיפות ובזיכרון ולא בסימון.',
  },
  en: {
    intro1:
      'A road network, a dependency tree, a social network, a state space, a pipeline of jobs — all of them are vertices and edges. That is the reason to learn graph algorithms once: they then apply to all of those at the same time.',
    intro2:
      'Five of them here, each instrumented: breadth-first search, which finds the fewest hops and not the cheapest path; Dijkstra, which finds the cheapest and refuses a negative weight; Bellman–Ford, which accepts one and pays V·E for it; A*, which is Dijkstra plus a guess; and topological order, whose main job is to fail usefully.',
    shapeHead: 'How a graph is held',
    shape1:
      'An adjacency list or a matrix — and that is the first decision in any graph program that affects what it costs. A list costs O(V + E) in space and answers "who are v\'s neighbours" instantly; a matrix costs O(V²) and answers "is there an edge from u to v" instantly.',
    shape2:
      'A road network has about four edges per junction. A matrix for a city of a million junctions is a trillion entries of which four million are used. Everything in this module uses lists.',
    orderHead: 'Wide and deep: the same work, two answers',
    order1:
      'The two searches walk exactly the same edges and do exactly the same number of operations. The difference is a queue against a stack, and the results have nothing in common.',
    order2: 'On a 500-vertex graph of average degree 6:',
    orderTable: 'Same work, different depth',
    algorithmColumn: 'Algorithm',
    meanColumn: 'Mean depth',
    maxColumn: 'Deepest',
    opsColumn: 'Operations',
    order3:
      'Breadth-first search returns the real distance in hops. Depth-first search returns a distance with no meaning at all — it is the depth at which the algorithm happened to arrive.',
    findingDepth: 'A vertex two steps away that depth-first search finds at depth 121',
    findingDepthBody:
      'Measured: the mean depth-first depth is 56.59 and the mean breadth-first depth is 3.44. The graph\'s real diameter is 5, and the deepest vertex in the depth-first tree is at 125. There is a vertex that breadth-first search finds in two steps and depth-first search finds at depth 121. Both algorithms performed 3,000 edge inspections — exactly the same number. The only difference between them is which structure holds the frontier, and only one of them answers "how far".',
    gridHead: 'A* on a grid',
    grid1:
      'A grid is a graph, and pathfinding on a map is the classic example. Choose an algorithm and a map and watch how many vertices each one opens.',
    algorithmLabel: 'Algorithm',
    mazeLabel: 'The map',
    mazeOpen: 'Open',
    mazeWalls: 'Maze',
    mazeTerrain: 'Costly terrain',
    weightLabel: 'Heuristic weight',
    readoutExpanded: 'Vertices expanded',
    readoutCost: 'Path cost',
    readoutOptimal: 'Optimal cost',
    readoutGuess: 'The guess from the start',
    grid2:
      'With a heuristic that returns zero, A* *is* Dijkstra — same code, same graph, the same number of vertices expanded. Everything the heuristic saves is the difference between those two rows.',
    findingMaze: 'In a maze the guess is confident and wrong',
    findingMazeBody:
      'On an open grid: Dijkstra expands 2,500 vertices (at 50×50) and A* expands 561 — 4.46 times fewer. On the same grid with walls: Dijkstra expands 9,109 and A* expands 8,107, a saving of 11%. The Manhattan distance says the goal is 198 away; the real distance is 990, because the path has to zigzag. A heuristic is a model of the problem, and in a maze the model is exactly what is missing.',
    findingWeighted: 'An inadmissible heuristic cannot be demonstrated on a uniform grid at all',
    findingWeightedBody:
      'I meant to show that an inflated heuristic returns a longer path, and measured that it does not: on a grid of uniform cost the Manhattan distance is not merely admissible but *exact*, so multiplying it by ten still yields an optimal path. The demonstration needed a grid with costly terrain, and there the trade appears exactly as the theory says. Weight 1: 440 vertices expanded, optimal path of 78. Weight 1.5: 81 expanded, path of 80 — 2.6% worse for 5.4 times less work. Weight 5: 79 expanded, path of 86, 10.3% worse. And the theoretical guarantee — the path is within the weight factor of optimal — holds with an enormous margin: at weight 5 the bound allows 390 and the path costs 86.',
    negativeHead: 'The negative edge',
    negative1:
      'Dijkstra requires non-negative weights. That is not a technicality: with a negative edge it returns a wrong answer rather than failing, because it settles each vertex permanently the first time it leaves the heap. The graph here is the smallest one where that happens.',
    negativeTable: '0→A 5, 0→B 6, B→A −4, A→C 1',
    vertexColumn: 'Vertex',
    dijkstraColumn: 'Dijkstra',
    bellmanColumn: 'Bellman–Ford',
    negative2:
      'The implementation here refuses such an input. The unguarded version sits beside it so that the wrong answer can be looked at rather than described.',
    findingNegative: 'The answer is not merely wrong — it contradicts itself',
    findingNegativeBody:
      'Measured: Dijkstra returns a distance of 2 for A and 6 for C, and the path it reports for C is 0→B→A→C, which costs 3 by its own numbers. What happened: A settled at 5, C was computed from that 5, and then B improved A to 2 — and A was already settled, so the improvement never propagated. An output that disagrees with itself is worse than one that is uniformly wrong: a sanity check on the distance array alone would have passed. Bellman–Ford returns 3, and also detects a negative cycle, which is the case where the question has no answer at all.',
    heapHead: 'The heap, and what it is actually worth',
    heap1:
      'Dijkstra with a binary heap is O(E log V); with a linear scan it is O(V²). On a sparse graph the heap wins enormously. On a dense one, not necessarily.',
    heapTitle: 'Heap against scan, by density',
    heapSubtitle: 'V = 200 throughout, average degree varying. Both axes logarithmic.',
    axisDegree: 'average degree',
    axisOperations: 'operations',
    seriesHeap: 'Binary heap',
    seriesScan: 'Linear scan',
    heap2: 'The operation count says the heap always wins on these graphs. The clock disagrees.',
    findingHeap: 'The heap wins the count and loses the clock on a small dense graph',
    findingHeapBody:
      'At V = 1000 with degree 4: the heap does 31,040 operations against the scan\'s 1,004,996, and is fifteen times faster. At V = 200 with degree 150: the heap does 41,164 against 70,064 — it does less work — and the scan wins on the clock. A scan of an array is sequential memory access and a heap is not. "O(E log V) beats O(V²)" is a true theorem, and it is not the same claim as "the heap is faster".',
    topoHead: 'Topological order, whose job is to fail',
    topo1:
      'A build system, a spreadsheet, a package manager and a task scheduler all run this, and in all four the interesting case is the cycle. "These things depend on each other" is the message the user needs, and an algorithm that returned an arbitrary order instead would produce a build that is wrong rather than an error that is clear.',
    topo2:
      'The implementation returns both the order and the flag, and the useful part is the partial failure: the acyclic part comes out and the cyclic part does not. That is exactly the list to show whoever has to untangle it.',
    closeHead: 'What to take from this',
    close1:
      'Five algorithms over one structure, each answering a different question: the fewest hops, the cheapest path, the cheapest path with negative weights, the cheapest path with a guess, or "there is no answer because there is a cycle". Choosing between them is choosing a question rather than a performance level — and the place where performance does come in, the structure that holds the frontier, turned out here to depend on density and memory layout rather than on the notation.',
  },
}

type Algorithm = 'bfs' | 'dijkstra' | 'astar'
type Map = 'open' | 'maze' | 'terrain'

const DEGREES = [4, 8, 16, 32, 64, 120, 150]

export default function GraphsLesson() {
  const { copy, locale } = useLessonText(TEXT)
  const labels = useChartLabels()
  const [algorithm, setAlgorithm] = useState<Algorithm>('astar')
  const [map, setMap] = useState<Map>('open')
  const [weight, setWeight] = useState(1)

  const orderRows = useMemo(() => {
    const graph = randomGraph(500, 6, 1)
    const rows: { name: string; mean: number; max: number; operations: number }[] = []
    for (const [name, search] of [
      ['breadth first', breadthFirst],
      ['depth first', depthFirst],
    ] as const) {
      const counter = new Counter()
      const result = search(graph, 0, counter)
      const finite = result.distance.filter(Number.isFinite)
      rows.push({
        name,
        mean: finite.reduce((a, b) => a + b, 0) / finite.length,
        max: Math.max(...finite),
        operations: counter.total(),
      })
    }
    return rows
  }, [])

  const grid = useMemo(() => {
    if (map === 'terrain') return makeTerrainGrid(40, 40)
    return makeGrid(50, 50, map === 'maze' ? 10 : 0)
  }, [map])

  const target = useMemo(() => grid.at(grid.width - 1, grid.height - 1), [grid])

  const search = useMemo(() => {
    const counter = new Counter()
    if (algorithm === 'bfs') {
      const result = breadthFirst(grid.graph, 0, counter)
      return { result, cost: result.distance[target]!, operations: counter.total() }
    }
    if (algorithm === 'dijkstra') {
      const result = dijkstra(grid.graph, 0, counter)
      return { result, cost: result.distance[target]!, operations: counter.total() }
    }
    const result = aStar(
      grid.graph,
      0,
      target,
      weighted(manhattan(grid, target), weight),
      counter,
    )
    return { result, cost: result.distance[target]!, operations: counter.total() }
  }, [algorithm, grid, target, weight])

  const optimal = useMemo(() => dijkstra(grid.graph, 0).distance[target]!, [grid, target])
  const guess = useMemo(() => manhattan(grid, target)(0), [grid, target])

  const negative = useMemo(() => {
    const graph = new Graph(4)
    graph.addEdge(0, 1, 5)
    graph.addEdge(0, 2, 6)
    graph.addEdge(2, 1, -4)
    graph.addEdge(1, 3, 1)
    const wrong = dijkstraUnchecked(graph, 0)
    const right = bellmanFord(graph, 0)
    return {
      wrong,
      right,
      names: ['0', 'A', 'B', 'C'],
      wrongPath: pathTo(wrong, 3),
      rightPath: pathTo(right, 3),
    }
  }, [])

  const density = useMemo(
    () =>
      DEGREES.map((degree) => {
        const graph = randomGraph(200, degree)
        const heap = new Counter()
        dijkstra(graph, 0, heap)
        const scan = new Counter()
        dijkstraScanning(graph, 0, scan)
        return { degree, heap: heap.total(), scan: scan.total(), edges: graph.size }
      }),
    [],
  )

  const densitySeries: Series[] = [
    {
      name: copy.seriesHeap,
      slot: 0,
      points: density.map((row) => ({ x: row.degree, y: row.heap })),
    },
    {
      name: copy.seriesScan,
      slot: 1,
      points: density.map((row) => ({ x: row.degree, y: row.scan })),
    },
  ]

  const topo = useMemo(() => {
    const mixed = new Graph(5)
    mixed.addEdge(0, 1)
    mixed.addEdge(2, 3)
    mixed.addEdge(3, 4)
    mixed.addEdge(4, 2)
    return topologicalOrder(mixed)
  }, [])

  return (
    <>
      <p>{copy.intro1}</p>
      <p>{copy.intro2}</p>

      <h2>{copy.shapeHead}</h2>
      <p>{copy.shape1}</p>
      <p>{copy.shape2}</p>

      <h2>{copy.orderHead}</h2>
      <p>{copy.order1}</p>
      <p>{copy.order2}</p>

      <DataTable
        caption={copy.orderTable}
        head={[copy.algorithmColumn, copy.meanColumn, copy.maxColumn, copy.opsColumn]}
        rows={orderRows.map((row) => ({
          key: row.name,
          cells: [
            row.name,
            formatValue(row.mean, 4, locale),
            row.max,
            row.operations.toLocaleString(locale),
          ],
          numeric: [false, true, true, true],
        }))}
      />

      <p>{copy.order3}</p>

      <Finding title={copy.findingDepth}>
        <p>{copy.findingDepthBody}</p>
      </Finding>

      <h2>{copy.gridHead}</h2>
      <p>{copy.grid1}</p>

      <Controls>
        <Choices
          label={copy.algorithmLabel}
          value={algorithm}
          options={[
            { value: 'bfs' as const, label: 'BFS' },
            { value: 'dijkstra' as const, label: 'Dijkstra' },
            { value: 'astar' as const, label: 'A*' },
          ]}
          onChange={setAlgorithm}
        />
        <Choices
          label={copy.mazeLabel}
          value={map}
          options={[
            { value: 'open' as const, label: copy.mazeOpen },
            { value: 'maze' as const, label: copy.mazeWalls },
            { value: 'terrain' as const, label: copy.mazeTerrain },
          ]}
          onChange={setMap}
        />
        <Slider
          label={copy.weightLabel}
          value={weight}
          min={1}
          max={10}
          step={0.5}
          onChange={setWeight}
          display={formatValue(weight, 2, locale)}
        />
      </Controls>

      <Readouts>
        <Readout
          label={copy.readoutExpanded}
          value={search.result.expanded.toLocaleString(locale)}
          note={`${search.operations.toLocaleString(locale)} ops`}
        />
        <Readout label={copy.readoutCost} value={formatValue(search.cost, 6, locale)} />
        <Readout label={copy.readoutOptimal} value={formatValue(optimal, 6, locale)} />
        <Readout label={copy.readoutGuess} value={formatValue(guess, 6, locale)} />
      </Readouts>

      <p>{copy.grid2}</p>

      <Finding title={copy.findingMaze}>
        <p>{copy.findingMazeBody}</p>
      </Finding>

      <Finding title={copy.findingWeighted}>
        <p>{copy.findingWeightedBody}</p>
      </Finding>

      <h2>{copy.negativeHead}</h2>
      <p>{copy.negative1}</p>

      <DataTable
        caption={copy.negativeTable}
        head={[copy.vertexColumn, copy.dijkstraColumn, copy.bellmanColumn]}
        rows={negative.names.map((name, index) => ({
          key: name,
          cells: [
            name,
            formatValue(negative.wrong.distance[index]!, 4, locale),
            formatValue(negative.right.distance[index]!, 4, locale),
          ],
          numeric: [false, true, true],
        }))}
      />

      <p>
        <Mono>
          {`dijkstra path to C: ${negative.wrongPath.map((v) => negative.names[v]).join(' → ')} = ${negative.wrong.distance[3]}`}
        </Mono>
        <br />
        <Mono>
          {`bellman-ford path to C: ${negative.rightPath.map((v) => negative.names[v]).join(' → ')} = ${negative.right.distance[3]}`}
        </Mono>
      </p>

      <p>{copy.negative2}</p>

      <Finding title={copy.findingNegative}>
        <p>{copy.findingNegativeBody}</p>
      </Finding>

      <h2>{copy.heapHead}</h2>
      <p>{copy.heap1}</p>

      <LineChart
        title={copy.heapTitle}
        subtitle={copy.heapSubtitle}
        series={densitySeries}
        xLabel={copy.axisDegree}
        yLabel={copy.axisOperations}
        xScale="log"
        yScale="log"
        locale={locale}
        labels={labels}
      />

      <p>{copy.heap2}</p>

      <Finding title={copy.findingHeap}>
        <p>{copy.findingHeapBody}</p>
      </Finding>

      <h2>{copy.topoHead}</h2>
      <p>{copy.topo1}</p>
      <p>
        <Mono>{`order: [${topo.order.join(', ')}]   cyclic: ${topo.cyclic}`}</Mono>
      </p>
      <p>{copy.topo2}</p>

      <h2>{copy.closeHead}</h2>
      <p>{copy.close1}</p>
    </>
  )
}

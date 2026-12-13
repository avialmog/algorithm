import { describe, expect, it } from 'vitest'
import { Counter, timeIt } from './cost'
import {
  Graph,
  GraphError,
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
} from './graphs'

function operations(run: (counter: Counter) => unknown): number {
  const counter = new Counter()
  run(counter)
  return counter.total()
}

describe('the graph itself', () => {
  it('refuses what it cannot hold', () => {
    const graph = new Graph(3)
    expect(graph.order).toBe(3)
    expect(graph.size).toBe(0)
    graph.addEdge(0, 1, 2, true)
    expect(graph.size).toBe(2)
    expect(graph.neighbours(1)).toEqual([{ to: 0, weight: 2 }])

    expect(() => new Graph(-1)).toThrow(GraphError)
    expect(() => new Graph(1.5)).toThrow(GraphError)
    expect(() => graph.addEdge(0, 9)).toThrow(GraphError)
    expect(() => graph.addEdge(0, 1, NaN)).toThrow(GraphError)
    expect(() => graph.neighbours(9)).toThrow(GraphError)
  })

  it('and the generated graph is connected and reproducible', () => {
    const graph = randomGraph(200, 6)
    expect(graph.order).toBe(200)
    expect(breadthFirst(graph, 0).distance.every(Number.isFinite)).toBe(true)
    expect(randomGraph(200, 6).size).toBe(graph.size)
    expect(() => randomGraph(0, 4)).toThrow(GraphError)
  })
})

describe('breadth first, which is Dijkstra when every edge costs the same', () => {
  it('agrees with Dijkstra on unit weights and costs half as much', () => {
    const graph = randomGraph(1000, 6, 1)
    expect(breadthFirst(graph, 0).distance).toEqual(dijkstra(graph, 0).distance)

    // The whole difference is the heap: 5,994 edge inspections either way, plus 14,818 heap
    // comparisons that buy nothing when all the weights are 1. A FIFO queue keeps the frontier in
    // order by itself, because an edge of cost 1 cannot overtake anything.
    expect(operations((counter) => breadthFirst(graph, 0, counter))).toBe(5994)
    const counter = new Counter()
    dijkstra(graph, 0, counter)
    expect(counter.get('edges')).toBe(5994)
    expect(counter.get('heap comparisons')).toBe(14_818)
    expect(timeIt(() => void dijkstra(graph, 0), 20)).toBeGreaterThan(
      timeIt(() => void breadthFirst(graph, 0), 20),
    )
  })

  it('and depth first visits the same vertices in an order that is no use for distance', () => {
    const graph = randomGraph(500, 6, 1)
    const deep = depthFirst(graph, 0)
    const wide = breadthFirst(graph, 0)
    expect(new Set(deep.order)).toEqual(new Set(wide.order))

    // The measured gap is not subtle: the mean depth-first depth is 56.6 against 3.44, and there
    // is a vertex two steps from the source that depth-first search reaches at depth 121. Both
    // searches cost the same — one queue against one stack, the same 3,000 edge inspections — and
    // only one of them answers "how far is it".
    const meanOf = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
    expect(meanOf(deep.distance)).toBeCloseTo(56.59, 1)
    expect(meanOf(wide.distance)).toBeCloseTo(3.44, 1)
    expect(Math.max(...wide.distance)).toBe(5)
    expect(Math.max(...deep.distance)).toBe(125)
    expect(operations((counter) => depthFirst(graph, 0, counter))).toBe(3000)
  })

  it('and a path is rebuilt from the predecessor array rather than stored', () => {
    const graph = new Graph(5)
    graph.addEdge(0, 1, 1, true)
    graph.addEdge(1, 2, 1, true)
    graph.addEdge(2, 3, 1, true)
    const result = breadthFirst(graph, 0)
    expect(pathTo(result, 3)).toEqual([0, 1, 2, 3])
    expect(pathTo(result, 0)).toEqual([0])
    // Unreachable is an empty path rather than a partial one, which a caller can act on.
    expect(pathTo(result, 4)).toEqual([])
    expect(result.distance[4]).toBe(Infinity)
    expect(() => pathTo(result, 9)).toThrow(GraphError)
  })
})

describe('Dijkstra, and the negative edge it cannot take', () => {
  it('finds the cheapest path and refuses a negative weight outright', () => {
    const graph = new Graph(5)
    graph.addEdge(0, 1, 4)
    graph.addEdge(0, 2, 1)
    graph.addEdge(2, 1, 2)
    graph.addEdge(1, 3, 1)
    graph.addEdge(2, 3, 5)
    const result = dijkstra(graph, 0)
    expect(result.distance).toEqual([0, 3, 1, 4, Infinity])
    expect(pathTo(result, 3)).toEqual([0, 2, 1, 3])

    graph.addEdge(3, 4, -1)
    expect(() => dijkstra(graph, 0)).toThrow(GraphError)
  })

  it('and without the guard it returns an answer that contradicts itself', () => {
    // 0→A 5, 0→B 6, B→A −4, A→C 1. The true distances are A = 2 and C = 3.
    //
    // What Dijkstra returns is stranger than "wrong": distance[A] = 2 and distance[C] = 6, and
    // the path it reports for C is 0→B→A→C, which costs 3 by its own numbers. A settles at 5,
    // C is relaxed from that 5, then B improves A to 2 — and A is already settled, so the
    // improvement never propagates. The output disagrees with itself, which is worse than being
    // uniformly wrong: a consistency check on the result would pass on the distances alone.
    const graph = new Graph(4)
    graph.addEdge(0, 1, 5)
    graph.addEdge(0, 2, 6)
    graph.addEdge(2, 1, -4)
    graph.addEdge(1, 3, 1)

    const wrong = dijkstraUnchecked(graph, 0)
    expect(wrong.distance).toEqual([0, 2, 6, 6])
    expect(pathTo(wrong, 3)).toEqual([0, 2, 1, 3])
    expect(wrong.distance[3]).toBe(6)
    expect(wrong.distance[1]! + 1).toBe(3)
    expect(wrong.distance[3]).not.toBe(wrong.distance[1]! + 1)

    const right = bellmanFord(graph, 0)
    expect(right.distance).toEqual([0, 2, 6, 3])
    expect(pathTo(right, 3)).toEqual([0, 2, 1, 3])
  })

  it('and the heap is worth it on a sparse graph and not on a small dense one', () => {
    // V = 1000, degree 4: the heap does 31,040 operations against the scan's 1,004,996, and is
    // fifteen times faster. V = 200, degree 150: the heap does 41,164 against 70,064 and the scan
    // wins on the clock anyway, because a scan of an array is linear memory access and a heap is
    // not. "O(E log V) beats O(V²)" is true and is not the same claim as "the heap is faster".
    const sparse = randomGraph(1000, 4)
    const heapSparse = operations((counter) => dijkstra(sparse, 0, counter))
    const scanSparse = operations((counter) => dijkstraScanning(sparse, 0, counter))
    expect(heapSparse).toBe(31_040)
    expect(scanSparse).toBe(1_004_996)
    expect(timeIt(() => void dijkstraScanning(sparse, 0), 10)).toBeGreaterThan(
      timeIt(() => void dijkstra(sparse, 0), 10),
    )

    const dense = randomGraph(200, 150)
    expect(operations((counter) => dijkstra(dense, 0, counter))).toBe(41_164)
    expect(operations((counter) => dijkstraScanning(dense, 0, counter))).toBe(70_064)
    expect(dijkstra(dense, 0).distance).toEqual(dijkstraScanning(dense, 0).distance)
  })

  it('and the lazy heap leaves stale entries behind, which is cheaper than removing them', () => {
    const graph = randomGraph(1000, 40)
    const counter = new Counter()
    dijkstra(graph, 0, counter)
    // 1,313 stale pops out of a thousand settled vertices: about one duplicate per vertex, each
    // costing one pop. A decrease-key heap avoids them and needs every entry to carry a handle
    // back into the heap, which costs more than 1,313 pops.
    expect(counter.get('stale entries')).toBe(1313)
    expect(counter.get('stale entries')).toBeLessThan(2 * graph.order)
  })
})

describe('Bellman–Ford, which is slower and answers more', () => {
  it('detects the case where there is no answer at all', () => {
    const cyclic = new Graph(3)
    cyclic.addEdge(0, 1, 1)
    cyclic.addEdge(1, 2, -3)
    cyclic.addEdge(2, 1, 1)
    expect(bellmanFord(cyclic, 0).negativeCycle).toBe(true)

    const fine = new Graph(3)
    fine.addEdge(0, 1, 1)
    fine.addEdge(1, 2, -3)
    expect(bellmanFord(fine, 0).negativeCycle).toBe(false)
    expect(bellmanFord(fine, 0).distance).toEqual([0, 1, -2])
  })

  it('and needs nine passes where the bound says 999', () => {
    // The bound is V−1 passes because a shortest path has at most V−1 edges. The measured number
    // is the graph's diameter in relaxation terms, which on these graphs is single digits: 5
    // passes at V = 100, 6 at 500, 9 at 1000. An implementation without the early exit does
    // a hundred times the work for the same answer.
    for (const [order, expected] of [
      [100, 5],
      [500, 6],
      [1000, 9],
    ] as const) {
      const graph = randomGraph(order, 6)
      expect(bellmanFord(graph, 0).passes).toBe(expected)
      expect(bellmanFord(graph, 0).distance).toEqual(dijkstra(graph, 0).distance)
    }

    // And with the early exit it is still slower than Dijkstra, by about half: 59,940 relaxations
    // against 40,038 heap-and-edge operations at V = 1000.
    const graph = randomGraph(1000, 6)
    expect(operations((counter) => bellmanFord(graph, 0, counter))).toBe(59_940)
    expect(operations((counter) => dijkstra(graph, 0, counter))).toBe(40_038)
  })
})

describe('A*, which is Dijkstra plus a guess', () => {
  it('is exactly Dijkstra when the guess is zero', () => {
    const grid = makeGrid(50, 50)
    const target = grid.at(49, 49)
    const zero = aStar(grid.graph, 0, target, () => 0)
    const plain = dijkstra(grid.graph, 0)
    expect(zero.found).toBe(true)
    expect(zero.distance[target]).toBe(plain.distance[target])
    expect(zero.expanded).toBe(plain.expanded)
    expect(() => makeGrid(0, 5)).toThrow(GraphError)
    expect(() => weighted(() => 1, 0)).toThrow(GraphError)
  })

  it('and expands a quarter as many vertices with the Manhattan distance', () => {
    const grid = makeGrid(50, 50)
    const target = grid.at(49, 49)
    const guided = aStar(grid.graph, 0, target, manhattan(grid, target))
    expect(guided.distance[target]).toBe(98)
    expect(guided.expanded).toBe(561)
    expect(dijkstra(grid.graph, 0).expanded).toBe(2500)
    expect(2500 / 561).toBeCloseTo(4.46, 2)
  })

  it('and barely helps in a maze, where the guess is confidently wrong', () => {
    // 100×100 with walls: Dijkstra expands 9,109 and A* expands 8,107, a saving of 11%. The
    // heuristic says the goal is 198 away in a straight line; the real distance is 990, because
    // the path has to zigzag. A heuristic is a model of the problem, and in a maze the model is
    // the thing that is missing.
    const maze = makeGrid(100, 100, 10)
    const target = maze.at(99, 99)
    const guided = aStar(maze.graph, 0, target, manhattan(maze, target))
    expect(guided.distance[target]).toBe(990)
    expect(manhattan(maze, target)(0)).toBe(198)
    expect(guided.expanded).toBe(8107)
    expect(dijkstra(maze.graph, 0).expanded).toBe(9109)
    expect(dijkstra(maze.graph, 0).expanded / guided.expanded).toBeCloseTo(1.12, 2)
  })

  it('and an inflated heuristic trades 5% of the path for 80% of the work', () => {
    // On a *unit* grid this cannot be shown at all, which is the finding behind the terrain grid:
    // there the Manhattan distance is not merely admissible but exact, so inflating it keeps
    // every path optimal and the demonstration demonstrates nothing. With terrain costs the
    // heuristic underestimates and the trade appears:
    //
    //   weight 1   → 440 expanded, cost 78  (optimal)
    //   weight 1.5 → 81 expanded,  cost 80  (2.6% worse, 5.4× less work)
    //   weight 5   → 79 expanded,  cost 86  (10.3% worse)
    //
    // And the theoretical guarantee — the path is within the weight factor of optimal — holds
    // with an enormous margin: at weight 5 the bound allows 390 and the path costs 86.
    const grid = makeTerrainGrid(40, 40)
    const target = grid.at(39, 39)
    const optimal = dijkstra(grid.graph, 0).distance[target]!
    expect(optimal).toBe(78)
    expect(grid.costAt(grid.at(5, 20))).toBe(9)
    expect(grid.costAt(grid.at(38, 20))).toBe(1)

    const at = (weight: number) => {
      const run = aStar(grid.graph, 0, target, weighted(manhattan(grid, target), weight))
      return { expanded: run.expanded, cost: run.distance[target]! }
    }
    expect(at(1)).toEqual({ expanded: 440, cost: 78 })
    expect(at(1.5)).toEqual({ expanded: 81, cost: 80 })
    expect(at(5)).toEqual({ expanded: 79, cost: 86 })
    expect(at(5).cost).toBeLessThanOrEqual(5 * optimal)
    expect(at(1).expanded / at(1.5).expanded).toBeCloseTo(5.43, 1)
    expect(at(1.5).cost / optimal).toBeCloseTo(1.0256, 4)
    expect(() => makeTerrainGrid(1, 1)).toThrow(GraphError)
  })
})

describe('topological order, whose job is to fail usefully', () => {
  it('orders a dependency graph and reports a cycle as a cycle', () => {
    const build = new Graph(6)
    build.addEdge(0, 1)
    build.addEdge(0, 2)
    build.addEdge(1, 3)
    build.addEdge(2, 3)
    build.addEdge(3, 4)
    build.addEdge(4, 5)
    const result = topologicalOrder(build)
    expect(result.cyclic).toBe(false)
    expect(result.order).toHaveLength(6)
    // Not a unique answer — any order respecting the edges is correct — so the assertion is the
    // property rather than the list: every edge goes forwards.
    const position = new Map(result.order.map((vertex, index) => [vertex, index]))
    for (let from = 0; from < build.order; from += 1) {
      for (const edge of build.neighbours(from)) {
        expect(position.get(from)!).toBeLessThan(position.get(edge.to)!)
      }
    }

    const cyclic = new Graph(3)
    cyclic.addEdge(0, 1)
    cyclic.addEdge(1, 2)
    cyclic.addEdge(2, 0)
    expect(topologicalOrder(cyclic)).toEqual({ order: [], cyclic: true })

    // A partial failure is the useful one: the acyclic part comes out and the cycle does not.
    const mixed = new Graph(5)
    mixed.addEdge(0, 1)
    mixed.addEdge(2, 3)
    mixed.addEdge(3, 4)
    mixed.addEdge(4, 2)
    const partial = topologicalOrder(mixed)
    expect(partial.cyclic).toBe(true)
    expect(partial.order).toEqual([0, 1])
    expect(partial.order).not.toContain(3)
  })
})

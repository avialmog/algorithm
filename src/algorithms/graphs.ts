/**
 * Graphs: the data structure most real problems turn out to be.
 *
 * A road network, a dependency tree, a social network, a state space, a set of exchange rates, a
 * pipeline of jobs — all of them are vertices and edges, and the reason graph algorithms are
 * worth learning once is that they then apply to all of those at once.
 *
 * This module carries the five that matter and instruments each one:
 *
 *   - breadth-first search, which finds the fewest hops and nothing else;
 *   - Dijkstra, which finds the cheapest path and refuses negative weights;
 *   - Bellman–Ford, which accepts them and costs V·E for the privilege;
 *   - A*, which is Dijkstra plus a guess, and is only as right as the guess is honest;
 *   - topological order, which is a graph algorithm whose main job is to fail usefully.
 *
 * Everything takes an explicit priority queue or scan so that the cost is visible. A Dijkstra
 * built on a library's sorted set is a Dijkstra whose cost you cannot see.
 */

import type { Counter } from './cost'

export class GraphError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GraphError'
  }
}

export interface Edge {
  to: number
  weight: number
}

/**
 * A graph as an adjacency list: one array of edges per vertex.
 *
 * The other representation is a matrix, and the choice is the first performance decision in any
 * graph program: a list costs O(V + E) space and makes "every neighbour of v" instant, a matrix
 * costs O(V²) and makes "is there an edge from u to v" instant. A road network has about four
 * edges per junction, so a matrix for a city of a million junctions would be a trillion entries
 * of which four million are used.
 */
export class Graph {
  readonly adjacency: Edge[][]

  constructor(readonly order: number) {
    if (!Number.isInteger(order) || order < 0) throw new GraphError(`${order} is not a vertex count`)
    this.adjacency = Array.from({ length: order }, () => [])
  }

  addEdge(from: number, to: number, weight = 1, both = false): this {
    for (const vertex of [from, to]) {
      if (!Number.isInteger(vertex) || vertex < 0 || vertex >= this.order) {
        throw new GraphError(`no vertex ${vertex} in a graph of ${this.order}`)
      }
    }
    if (!Number.isFinite(weight)) throw new GraphError(`${weight} is not a weight`)
    this.adjacency[from]!.push({ to, weight })
    if (both) this.adjacency[to]!.push({ to: from, weight })
    return this
  }

  get size(): number {
    return this.adjacency.reduce((total, edges) => total + edges.length, 0)
  }

  neighbours(vertex: number): readonly Edge[] {
    const edges = this.adjacency[vertex]
    if (!edges) throw new GraphError(`no vertex ${vertex}`)
    return edges
  }
}

export interface SearchResult {
  /** Cost to each vertex, Infinity where unreachable. */
  distance: number[]
  /** The vertex each one was reached from, −1 for the source and the unreachable. */
  from: number[]
  /** The order vertices were settled in, which is what distinguishes these algorithms. */
  order: number[]
  /** How many vertices were taken off the frontier and expanded. */
  expanded: number
}

/** Rebuild a path from the `from` array, which is the only output anybody actually wants. */
export function pathTo(result: SearchResult, target: number): number[] {
  if (result.distance[target] === undefined) throw new GraphError(`no vertex ${target}`)
  if (!Number.isFinite(result.distance[target]!)) return []
  const path = [target]
  let cursor = target
  while (result.from[cursor] !== -1) {
    cursor = result.from[cursor]!
    path.push(cursor)
  }
  return path.reverse()
}

/**
 * Breadth-first search: the fewest *edges*, which is not the cheapest path.
 *
 * Linear in V + E and it needs no priority queue at all — a plain FIFO queue suffices, because
 * every edge costs the same and so the frontier is always already in order. That is the whole
 * difference between this and Dijkstra, and it is worth a factor of log V plus a large constant.
 */
export function breadthFirst(graph: Graph, source: number, counter?: Counter): SearchResult {
  const distance = Array.from<number>({ length: graph.order }).fill(Infinity)
  const from = Array.from<number>({ length: graph.order }).fill(-1)
  const order: number[] = []
  distance[source] = 0
  const queue = [source]
  let head = 0

  while (head < queue.length) {
    const vertex = queue[head++]!
    order.push(vertex)
    for (const edge of graph.neighbours(vertex)) {
      counter?.count('edges')
      if (distance[edge.to] === Infinity) {
        distance[edge.to] = distance[vertex]! + 1
        from[edge.to] = vertex
        queue.push(edge.to)
      }
    }
  }
  return { distance, from, order, expanded: order.length }
}

/** Depth-first search, iterative, so the recursion depth is not the stack's problem. */
export function depthFirst(graph: Graph, source: number, counter?: Counter): SearchResult {
  const distance = Array.from<number>({ length: graph.order }).fill(Infinity)
  const from = Array.from<number>({ length: graph.order }).fill(-1)
  const order: number[] = []
  const stack = [source]
  distance[source] = 0

  while (stack.length > 0) {
    const vertex = stack.pop()!
    if (order.includes(vertex)) continue
    order.push(vertex)
    for (const edge of graph.neighbours(vertex)) {
      counter?.count('edges')
      if (distance[edge.to] === Infinity) {
        distance[edge.to] = distance[vertex]! + 1
        from[edge.to] = vertex
        stack.push(edge.to)
      }
    }
  }
  return { distance, from, order, expanded: order.length }
}

/** A binary heap, written out because Dijkstra's cost is mostly this. */
export class MinHeap {
  private readonly items: { key: number; value: number }[] = []

  constructor(private readonly counter?: Counter) {}

  get length(): number {
    return this.items.length
  }

  push(value: number, key: number): void {
    this.items.push({ key, value })
    let child = this.items.length - 1
    while (child > 0) {
      const parent = (child - 1) >> 1
      this.counter?.count('heap comparisons')
      if (this.items[parent]!.key <= this.items[child]!.key) break
      ;[this.items[parent], this.items[child]] = [this.items[child]!, this.items[parent]!]
      child = parent
    }
  }

  pop(): { key: number; value: number } | undefined {
    if (this.items.length === 0) return undefined
    const top = this.items[0]!
    const last = this.items.pop()!
    if (this.items.length > 0) {
      this.items[0] = last
      let parent = 0
      for (;;) {
        const left = 2 * parent + 1
        if (left >= this.items.length) break
        const right = left + 1
        this.counter?.count('heap comparisons')
        let smallest = left
        if (right < this.items.length) {
          this.counter?.count('heap comparisons')
          if (this.items[right]!.key < this.items[left]!.key) smallest = right
        }
        this.counter?.count('heap comparisons')
        if (this.items[parent]!.key <= this.items[smallest]!.key) break
        ;[this.items[parent], this.items[smallest]] = [this.items[smallest]!, this.items[parent]!]
        parent = smallest
      }
    }
    return top
  }
}

/**
 * Dijkstra's algorithm, 1956, with a binary heap.
 *
 * The lazy variant: a vertex can be pushed more than once and stale entries are discarded when
 * they come off the top. That is what every practical implementation does, because a decrease-key
 * operation needs the heap to hold handles to its own entries and the bookkeeping costs more than
 * the duplicates do.
 *
 * It requires non-negative weights, and the requirement is not a technicality — with a negative
 * edge the algorithm returns a wrong answer rather than failing, because it settles each vertex
 * permanently on first removal and a later negative edge could have improved it. The check here
 * refuses the input instead, and `dijkstraUnchecked` is kept beside it so the wrong answer can be
 * seen rather than described.
 */
export function dijkstra(graph: Graph, source: number, counter?: Counter): SearchResult {
  for (const edges of graph.adjacency) {
    for (const edge of edges) {
      if (edge.weight < 0) {
        throw new GraphError(`Dijkstra cannot take the negative edge of weight ${edge.weight}`)
      }
    }
  }
  return dijkstraUnchecked(graph, source, counter)
}

/** The same without the guard, so the wrong answer on a negative edge can be measured. */
export function dijkstraUnchecked(graph: Graph, source: number, counter?: Counter): SearchResult {
  const distance = Array.from<number>({ length: graph.order }).fill(Infinity)
  const from = Array.from<number>({ length: graph.order }).fill(-1)
  const settled = Array.from<boolean>({ length: graph.order }).fill(false)
  const order: number[] = []
  const heap = new MinHeap(counter)

  distance[source] = 0
  heap.push(source, 0)

  while (heap.length > 0) {
    const top = heap.pop()!
    if (settled[top.value]) {
      counter?.count('stale entries')
      continue
    }
    settled[top.value] = true
    order.push(top.value)
    for (const edge of graph.neighbours(top.value)) {
      counter?.count('edges')
      const candidate = distance[top.value]! + edge.weight
      if (candidate < distance[edge.to]!) {
        distance[edge.to] = candidate
        from[edge.to] = top.value
        heap.push(edge.to, candidate)
      }
    }
  }
  return { distance, from, order, expanded: order.length }
}

/**
 * The same algorithm with a linear scan instead of a heap: O(V²) rather than O(E log V).
 *
 * Kept because the comparison is the point. On a dense graph the scan is *faster* — there are
 * enough edges that the heap's log factor is paid V times for nothing — and the crossover is
 * measurable rather than a matter of opinion.
 */
export function dijkstraScanning(graph: Graph, source: number, counter?: Counter): SearchResult {
  const distance = Array.from<number>({ length: graph.order }).fill(Infinity)
  const from = Array.from<number>({ length: graph.order }).fill(-1)
  const settled = Array.from<boolean>({ length: graph.order }).fill(false)
  const order: number[] = []
  distance[source] = 0

  for (;;) {
    let next = -1
    for (let vertex = 0; vertex < graph.order; vertex += 1) {
      counter?.count('scan steps')
      if (!settled[vertex] && distance[vertex]! < (next === -1 ? Infinity : distance[next]!)) {
        next = vertex
      }
    }
    if (next === -1) break
    settled[next] = true
    order.push(next)
    for (const edge of graph.neighbours(next)) {
      counter?.count('edges')
      const candidate = distance[next]! + edge.weight
      if (candidate < distance[edge.to]!) {
        distance[edge.to] = candidate
        from[edge.to] = next
      }
    }
  }
  return { distance, from, order, expanded: order.length }
}

export interface BellmanFordResult extends SearchResult {
  /** True if a cycle of negative total weight is reachable, in which case there is no answer. */
  negativeCycle: boolean
  /** How many passes it took before nothing changed, which is usually far below V−1. */
  passes: number
}

/**
 * Bellman–Ford: shortest paths with negative edges, in V−1 passes over every edge.
 *
 * Slower than Dijkstra by a factor of about V/log V, and it buys two things worth having —
 * negative weights, and the detection of a negative cycle, which is the case where the question
 * has no answer at all. The early exit matters in practice: the bound is V−1 passes and the
 * measured number is usually a handful.
 */
export function bellmanFord(graph: Graph, source: number, counter?: Counter): BellmanFordResult {
  const distance = Array.from<number>({ length: graph.order }).fill(Infinity)
  const from = Array.from<number>({ length: graph.order }).fill(-1)
  distance[source] = 0
  let passes = 0

  for (let pass = 0; pass < graph.order - 1; pass += 1) {
    passes += 1
    let changed = false
    for (let vertex = 0; vertex < graph.order; vertex += 1) {
      if (!Number.isFinite(distance[vertex]!)) continue
      for (const edge of graph.neighbours(vertex)) {
        counter?.count('relaxations')
        const candidate = distance[vertex]! + edge.weight
        if (candidate < distance[edge.to]!) {
          distance[edge.to] = candidate
          from[edge.to] = vertex
          changed = true
        }
      }
    }
    if (!changed) break
  }

  // One more pass: anything that still improves is reachable from a negative cycle.
  let negativeCycle = false
  for (let vertex = 0; vertex < graph.order && !negativeCycle; vertex += 1) {
    if (!Number.isFinite(distance[vertex]!)) continue
    for (const edge of graph.neighbours(vertex)) {
      counter?.count('relaxations')
      if (distance[vertex]! + edge.weight < distance[edge.to]!) negativeCycle = true
    }
  }

  const order = distance
    .map((value, vertex) => ({ value, vertex }))
    .filter((entry) => Number.isFinite(entry.value))
    .sort((a, b) => a.value - b.value)
    .map((entry) => entry.vertex)

  return { distance, from, order, expanded: order.length, negativeCycle, passes }
}

/**
 * A*: Dijkstra with a guess about how far is left.
 *
 * The guess — the heuristic — has to be *admissible*, meaning it never overestimates, or the
 * answer can be wrong. That condition is usually stated and rarely demonstrated, so both are
 * available here: `heuristic` is whatever you pass, and an inadmissible one produces a shorter
 * search and a longer path, both of which are measured in the tests.
 *
 * With a heuristic that returns zero it *is* Dijkstra, which is the cleanest way to see what the
 * guess is worth: same code, same graph, and the number of expanded vertices falls by whatever
 * the guess knows.
 */
export function aStar(
  graph: Graph,
  source: number,
  target: number,
  heuristic: (vertex: number) => number,
  counter?: Counter,
): SearchResult & { found: boolean } {
  const distance = Array.from<number>({ length: graph.order }).fill(Infinity)
  const from = Array.from<number>({ length: graph.order }).fill(-1)
  const settled = Array.from<boolean>({ length: graph.order }).fill(false)
  const order: number[] = []
  const heap = new MinHeap(counter)

  distance[source] = 0
  heap.push(source, heuristic(source))

  while (heap.length > 0) {
    const top = heap.pop()!
    if (settled[top.value]) {
      counter?.count('stale entries')
      continue
    }
    settled[top.value] = true
    order.push(top.value)
    if (top.value === target) {
      return { distance, from, order, expanded: order.length, found: true }
    }
    for (const edge of graph.neighbours(top.value)) {
      counter?.count('edges')
      const candidate = distance[top.value]! + edge.weight
      if (candidate < distance[edge.to]!) {
        distance[edge.to] = candidate
        from[edge.to] = top.value
        heap.push(edge.to, candidate + heuristic(edge.to))
      }
    }
  }
  return { distance, from, order, expanded: order.length, found: false }
}

export interface TopologicalResult {
  order: number[]
  /** True when the graph has a cycle, in which case there is no order and the list is partial. */
  cyclic: boolean
}

/**
 * Kahn's topological sort, whose most valuable output is the failure.
 *
 * A build system, a spreadsheet, a package manager and a task scheduler all run this, and in all
 * four the interesting case is the cycle: "these things depend on each other" is the message the
 * user needs, and an algorithm that returned an arbitrary order instead would produce a build
 * that is wrong rather than an error that is clear.
 */
export function topologicalOrder(graph: Graph, counter?: Counter): TopologicalResult {
  const incoming = Array.from<number>({ length: graph.order }).fill(0)
  for (const edges of graph.adjacency) {
    for (const edge of edges) incoming[edge.to] += 1
  }

  const ready: number[] = []
  for (let vertex = 0; vertex < graph.order; vertex += 1) {
    if (incoming[vertex] === 0) ready.push(vertex)
  }

  const order: number[] = []
  while (ready.length > 0) {
    const vertex = ready.pop()!
    order.push(vertex)
    for (const edge of graph.neighbours(vertex)) {
      counter?.count('edges')
      incoming[edge.to] -= 1
      if (incoming[edge.to] === 0) ready.push(edge.to)
    }
  }

  return { order, cyclic: order.length !== graph.order }
}

/** A grid as a graph, which is how a map becomes a shortest-path problem. */
export interface Grid {
  width: number
  height: number
  graph: Graph
  /** Vertex index of a cell. */
  at: (x: number, y: number) => number
  /** Cell of a vertex index. */
  cell: (vertex: number) => { x: number; y: number }
  blocked: (x: number, y: number) => boolean
}

/**
 * A grid with walls, four-way movement, and unit edges.
 *
 * `wallEvery` puts a vertical wall with a gap every few columns — the standard obstacle for
 * showing what A* does and does not help with. A heuristic is a guess about open space, and a
 * maze is the case where the guess is confidently wrong.
 */
export function makeGrid(width: number, height: number, wallEvery = 0): Grid {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new GraphError(`a grid of ${width}×${height} is not a grid`)
  }
  const at = (x: number, y: number): number => y * width + x
  const cell = (vertex: number) => ({ x: vertex % width, y: Math.floor(vertex / width) })
  const blocked = (x: number, y: number): boolean => {
    if (wallEvery <= 0) return false
    if (x % wallEvery !== 0 || x === 0) return false
    // One gap per wall, alternating between the top and the bottom, so a path has to zigzag.
    const gap = (x / wallEvery) % 2 === 0 ? 0 : height - 1
    return y !== gap
  }

  const graph = new Graph(width * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (blocked(x, y)) continue
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        if (blocked(nx, ny)) continue
        graph.addEdge(at(x, y), at(nx, ny), 1)
      }
    }
  }
  return { width, height, graph, at, cell, blocked }
}

/** The Manhattan distance: admissible for four-way movement with unit cost, and exactly so. */
export function manhattan(grid: Grid, target: number): (vertex: number) => number {
  const goal = grid.cell(target)
  return (vertex) => {
    const here = grid.cell(vertex)
    return Math.abs(here.x - goal.x) + Math.abs(here.y - goal.y)
  }
}

/**
 * The same heuristic multiplied by a weight, which is the usual way to make one inadmissible.
 *
 * Weighted A* is a real technique and not a mistake — a weight above 1 trades optimality for
 * speed, and the path it returns is guaranteed to be within that factor of the best one. The
 * tests measure both halves of that trade.
 */
export function weighted(
  heuristic: (vertex: number) => number,
  weight: number,
): (vertex: number) => number {
  if (!(weight > 0)) throw new GraphError(`a heuristic weight of ${weight} is not positive`)
  return (vertex) => weight * heuristic(vertex)
}

/**
 * A grid whose cells cost different amounts to enter: the case where a heuristic has to guess.
 *
 * Added because of a measurement. On a grid of unit cost the Manhattan distance is not merely
 * admissible, it is *exact* — it equals the true remaining distance — so inflating it by any
 * factor still produces an optimal path, and the demonstration that an inadmissible heuristic
 * costs you optimality fails to demonstrate anything. With terrain costs the heuristic
 * underestimates, and weighting it then does what the theory says it does.
 *
 * The cost pattern is deterministic: a band of expensive cells across the middle, so the cheap
 * route is round it and a greedy search goes through it.
 */
export function makeTerrainGrid(width: number, height: number, expensive = 9): Grid & {
  costAt: (vertex: number) => number
} {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2) {
    throw new GraphError(`a terrain grid of ${width}×${height} is not a grid`)
  }
  const at = (x: number, y: number): number => y * width + x
  const cell = (vertex: number) => ({ x: vertex % width, y: Math.floor(vertex / width) })
  const band = Math.floor(height / 2)
  const costAt = (vertex: number): number => {
    const { x, y } = cell(vertex)
    // The band is expensive except for a gate near the right edge, so the cheap path is a detour.
    if (y !== band) return 1
    return x === width - 2 ? 1 : expensive
  }

  const graph = new Graph(width * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
        // The weight of an edge is the cost of entering the cell it leads to.
        graph.addEdge(at(x, y), at(nx, ny), costAt(at(nx, ny)))
      }
    }
  }
  return { width, height, graph, at, cell, blocked: () => false, costAt }
}

/** A random-ish graph with a fixed shape, so a count quoted on a page is reproducible. */
export function randomGraph(order: number, averageDegree: number, maxWeight = 10): Graph {
  if (order < 1) throw new GraphError('a graph needs at least one vertex')
  const graph = new Graph(order)
  let state = 0x2545f491
  const random = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  // A ring first, so the graph is always connected and a shortest path always exists.
  for (let vertex = 0; vertex < order; vertex += 1) {
    graph.addEdge(vertex, (vertex + 1) % order, 1 + Math.floor(random() * maxWeight), true)
  }
  const extra = Math.max(0, Math.round((averageDegree - 2) * order) / 2)
  for (let i = 0; i < extra; i += 1) {
    const from = Math.floor(random() * order)
    const to = Math.floor(random() * order)
    if (from !== to) graph.addEdge(from, to, 1 + Math.floor(random() * maxWeight), true)
  }
  return graph
}

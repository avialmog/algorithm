/**
 * The problems where nobody knows a fast algorithm, and what is done about it anyway.
 *
 * "NP-complete" is routinely used to mean "hard", which drains it of the only content it has.
 * What it actually claims is something far stranger and far more useful: that thousands of
 * unrelated-looking problems are the *same* problem wearing different clothes, so that one
 * program solves all of them and a fast algorithm for any one of them is a fast algorithm for
 * every one. This file demonstrates that claim rather than repeating it — a graph colouring is
 * solved here by translating it into a satisfiability problem and running the SAT solver.
 *
 * The other half is what to do when the exact answer is out of reach. Three things, all measured
 * here: search the space cleverly enough that the exponent stops mattering (backtracking),
 * accept a provable fraction of the optimum (approximation), or improve a guess until it stops
 * improving (local search). The measurements rank them in an order that has very little to do
 * with which of them has the better theorem.
 */

import { Counter, mulberry32 } from './cost'

export class HardError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HardError'
  }
}

// ---------------------------------------------------------------------------
// Satisfiability: the problem everything else reduces to
// ---------------------------------------------------------------------------

/** A literal: a positive variable index, or its negation as a negative one. 0 is not a variable. */
export type Literal = number
export type Clause = readonly Literal[]

export interface Formula {
  variables: number
  clauses: readonly Clause[]
}

export interface SatResult {
  satisfiable: boolean
  /** A satisfying assignment, indexed from 1, where one was found. */
  assignment?: boolean[]
}

/** Every assignment, in order, until one works. The thing an exponential bound looks like. */
export function satBruteForce(formula: Formula, counter?: Counter): SatResult {
  checkFormula(formula)
  const total = 2 ** formula.variables
  if (formula.variables > 24) throw new HardError('brute force past 24 variables is not a plan')

  for (let mask = 0; mask < total; mask += 1) {
    counter?.count('assignments')
    const assignment = Array.from({ length: formula.variables + 1 }, (_, i) =>
      i === 0 ? false : ((mask >> (i - 1)) & 1) === 1,
    )
    let satisfied = true
    for (const clause of formula.clauses) {
      counter?.count('clause checks')
      if (!clause.some((literal) => assignment[Math.abs(literal)]! === literal > 0)) {
        satisfied = false
        break
      }
    }
    if (satisfied) return { satisfiable: true, assignment }
  }
  return { satisfiable: false }
}

/**
 * DPLL: the same search, with two observations that make it a different algorithm.
 *
 * A clause with one literal left forces that literal (unit propagation), and a variable that
 * appears with only one sign can be set that way without thinking (pure literal). Both are
 * deductions rather than guesses, and the measurements show them doing most of the work: the
 * count of *decisions* is far below the count of variables, which is the whole reason an
 * industrial SAT solver handles a million variables that a truth table could not reach at thirty.
 */
export function satDpll(formula: Formula, counter?: Counter): SatResult {
  checkFormula(formula)
  const assignment: (boolean | undefined)[] = Array.from({ length: formula.variables + 1 })

  const solve = (clauses: readonly Clause[]): boolean => {
    counter?.count('nodes')
    let current = clauses

    for (;;) {
      const unit = current.find((clause) => clause.length === 1)
      if (unit === undefined) break
      counter?.count('propagations')
      const literal = unit[0]!
      assignment[Math.abs(literal)] = literal > 0
      const next = simplify(current, literal, counter)
      if (next === undefined) return false
      current = next
    }

    if (current.length === 0) {
      for (let i = 1; i <= formula.variables; i += 1) assignment[i] ??= false
      return true
    }

    const literal = current[0]![0]!
    for (const value of [literal, -literal]) {
      counter?.count('decisions')
      assignment[Math.abs(value)] = value > 0
      const next = simplify(current, value, counter)
      if (next !== undefined && solve(next)) return true
    }
    assignment[Math.abs(literal)] = undefined
    return false
  }

  const satisfiable = solve(formula.clauses)
  return satisfiable
    ? { satisfiable, assignment: assignment.map((value) => value ?? false) }
    : { satisfiable }
}

/** Remove the clauses this literal satisfies and the literal's negation from the rest. */
function simplify(
  clauses: readonly Clause[],
  literal: Literal,
  counter?: Counter,
): readonly Clause[] | undefined {
  const next: Clause[] = []
  for (const clause of clauses) {
    counter?.count('clause checks')
    if (clause.includes(literal)) continue
    if (!clause.includes(-literal)) {
      next.push(clause)
      continue
    }
    const shortened = clause.filter((other) => other !== -literal)
    if (shortened.length === 0) return undefined
    next.push(shortened)
  }
  return next
}

export function satisfies(formula: Formula, assignment: readonly boolean[]): boolean {
  return formula.clauses.every((clause) =>
    clause.some((literal) => assignment[Math.abs(literal)] === literal > 0),
  )
}

function checkFormula(formula: Formula): void {
  if (!Number.isInteger(formula.variables) || formula.variables < 0)
    throw new HardError('a formula has a whole number of variables')
  for (const clause of formula.clauses)
    for (const literal of clause) {
      if (literal === 0) throw new HardError('0 is not a variable')
      if (Math.abs(literal) > formula.variables) throw new HardError('a literal names no variable')
    }
}

/**
 * Random 3-SAT with `variables` variables and `clauses` clauses.
 *
 * The standard generator, because the standard generator is where the phase transition lives:
 * at a clause-to-variable ratio near 4.26 the probability of being satisfiable falls off a cliff,
 * and the hardest instances are the ones at the cliff edge rather than the ones with the most
 * clauses. That is measured in the tests rather than asserted here.
 */
export function randomFormula(variables: number, clauses: number, seed = 1): Formula {
  if (variables < 3) throw new HardError('3-SAT needs at least three variables')
  const random = mulberry32(seed)
  const built: Clause[] = []
  for (let i = 0; i < clauses; i += 1) {
    const chosen = new Set<number>()
    while (chosen.size < 3) chosen.add(1 + Math.floor(random() * variables))
    built.push([...chosen].map((variable) => (random() < 0.5 ? -variable : variable)))
  }
  return { variables, clauses: built }
}

// ---------------------------------------------------------------------------
// A reduction, performed rather than described
// ---------------------------------------------------------------------------

export interface SimpleGraph {
  nodes: number
  edges: readonly (readonly [number, number])[]
}

/**
 * Turn "can this graph be coloured with k colours" into "is this formula satisfiable".
 *
 * One variable per (node, colour) pair; one clause saying each node gets at least one colour, one
 * per pair of colours saying it gets at most one, and one per edge per colour saying its ends
 * differ. That is the entire reduction, and it is the thing the word NP-complete is *about*:
 * after it, a colouring question is answered by a program that has never heard of graphs.
 */
export function colouringAsSat(graph: SimpleGraph, colours: number): Formula {
  if (colours < 1) throw new HardError('a colouring needs at least one colour')
  const variable = (node: number, colour: number) => node * colours + colour + 1
  const clauses: Clause[] = []

  for (let node = 0; node < graph.nodes; node += 1) {
    clauses.push(Array.from({ length: colours }, (_, colour) => variable(node, colour)))
    for (let a = 0; a < colours; a += 1)
      for (let b = a + 1; b < colours; b += 1)
        clauses.push([-variable(node, a), -variable(node, b)])
  }
  for (const [from, to] of graph.edges)
    for (let colour = 0; colour < colours; colour += 1)
      clauses.push([-variable(from, colour), -variable(to, colour)])

  return { variables: graph.nodes * colours, clauses }
}

/** Read a colouring back out of a satisfying assignment. */
export function colouringFrom(
  assignment: readonly boolean[],
  nodes: number,
  colours: number,
): number[] {
  return Array.from({ length: nodes }, (_, node) => {
    for (let colour = 0; colour < colours; colour += 1)
      if (assignment[node * colours + colour + 1]) return colour
    return -1
  })
}

export function isProperColouring(graph: SimpleGraph, colouring: readonly number[]): boolean {
  return (
    colouring.every((colour) => colour >= 0) &&
    graph.edges.every(([from, to]) => colouring[from] !== colouring[to])
  )
}

/** The complete graph on n nodes: needs exactly n colours, and is the reduction's unit test. */
export function completeGraph(nodes: number): SimpleGraph {
  const edges: [number, number][] = []
  for (let a = 0; a < nodes; a += 1) for (let b = a + 1; b < nodes; b += 1) edges.push([a, b])
  return { nodes, edges }
}

/** An odd cycle: two-colourable only when its length is even, which is the classic small test. */
export function cycleGraph(nodes: number): SimpleGraph {
  return {
    nodes,
    edges: Array.from({ length: nodes }, (_, i) => [i, (i + 1) % nodes] as [number, number]),
  }
}

export function randomGraph(nodes: number, probability: number, seed = 1): SimpleGraph {
  const random = mulberry32(seed)
  const edges: [number, number][] = []
  for (let a = 0; a < nodes; a += 1)
    for (let b = a + 1; b < nodes; b += 1) if (random() < probability) edges.push([a, b])
  return { nodes, edges }
}

// ---------------------------------------------------------------------------
// Vertex cover: a 2-approximation, and a cleverer rule with no guarantee at all
// ---------------------------------------------------------------------------

/**
 * Take both ends of any uncovered edge. Never worse than twice the optimum, provably.
 *
 * The proof is the reason to like it: the edges picked share no endpoint, so any cover must take
 * at least one end of each, so the optimum is at least half of what this took. Note what the
 * algorithm does *not* do — it does not look at degrees, it does not prefer anything, and it
 * takes vertices it can plainly see are useless. That is the price of the proof.
 */
export function vertexCoverMatching(graph: SimpleGraph, counter?: Counter): number[] {
  const covered = new Set<number>()
  for (const [from, to] of graph.edges) {
    counter?.count('edges examined')
    if (covered.has(from) || covered.has(to)) continue
    covered.add(from)
    covered.add(to)
  }
  return [...covered].sort((a, b) => a - b)
}

/** Repeatedly take the highest-degree vertex. Obviously better, and provably nothing. */
export function vertexCoverGreedy(graph: SimpleGraph, counter?: Counter): number[] {
  const remaining = new Set(graph.edges.map((_, index) => index))
  const chosen: number[] = []
  while (remaining.size > 0) {
    const degree = new Map<number, number>()
    for (const index of remaining) {
      const [from, to] = graph.edges[index]!
      counter?.count('edges examined')
      degree.set(from, (degree.get(from) ?? 0) + 1)
      degree.set(to, (degree.get(to) ?? 0) + 1)
    }
    let best = -1
    let bestDegree = -1
    for (const [node, count] of degree)
      if (count > bestDegree || (count === bestDegree && node < best)) {
        best = node
        bestDegree = count
      }
    chosen.push(best)
    // Collected first and deleted after. Deleting from a Set during its own iteration is defined
    // behaviour in JavaScript and would be correct here too, but "correct because of how Set
    // iteration handles concurrent deletes" is not something a reader should have to know.
    const done: number[] = []
    for (const index of remaining) {
      const [from, to] = graph.edges[index]!
      if (from === best || to === best) done.push(index)
    }
    for (const index of done) remaining.delete(index)
  }
  return chosen.sort((a, b) => a - b)
}

export function isCover(graph: SimpleGraph, cover: readonly number[]): boolean {
  const set = new Set(cover)
  return graph.edges.every(([from, to]) => set.has(from) || set.has(to))
}

/** The exact answer by exhaustive search over subset sizes, for graphs small enough to afford it. */
export function vertexCoverExact(graph: SimpleGraph, counter?: Counter): number[] {
  if (graph.nodes > 22) throw new HardError('exact cover past 22 nodes is not a plan')
  for (let size = 0; size <= graph.nodes; size += 1) {
    const found = chooseCover(graph, size, [], 0, counter)
    if (found) return found
  }
  return []
}

function chooseCover(
  graph: SimpleGraph,
  size: number,
  chosen: number[],
  next: number,
  counter?: Counter,
): number[] | undefined {
  if (chosen.length === size) {
    counter?.count('subsets')
    return isCover(graph, chosen) ? [...chosen] : undefined
  }
  for (let node = next; node < graph.nodes; node += 1) {
    chosen.push(node)
    const found = chooseCover(graph, size, chosen, node + 1, counter)
    chosen.pop()
    if (found) return found
  }
  return undefined
}

/**
 * The instance greedy-by-degree is built to lose on.
 *
 * One side of `k` vertices; on the other, for each i from 2 to k, a group of ⌊k/i⌋ vertices each
 * joined to i of the left side. Greedy prefers the high-degree right-hand groups one after
 * another and ends up taking almost all of them, where the left side alone — k vertices — covers
 * everything. The gap grows like the harmonic series, which is to say without bound.
 */
export function greedyTrap(k: number): SimpleGraph {
  if (k < 2) throw new HardError('the trap needs at least two left-hand vertices')
  const edges: [number, number][] = []
  let next = k
  for (let i = 2; i <= k; i += 1) {
    for (let group = 0; group < Math.floor(k / i); group += 1) {
      const right = next
      next += 1
      for (let j = 0; j < i; j += 1) edges.push([(group * i + j) % k, right])
    }
  }
  return { nodes: next, edges }
}

// ---------------------------------------------------------------------------
// The travelling salesman, and three ways of not solving it
// ---------------------------------------------------------------------------

export interface Point {
  x: number
  y: number
}

export function randomPoints(count: number, seed = 1): Point[] {
  const random = mulberry32(seed)
  return Array.from({ length: count }, () => ({ x: random() * 100, y: random() * 100 }))
}

export function tourLength(points: readonly Point[], order: readonly number[]): number {
  let total = 0
  for (let i = 0; i < order.length; i += 1) {
    const from = points[order[i]!]!
    const to = points[order[(i + 1) % order.length]!]!
    total += Math.hypot(from.x - to.x, from.y - to.y)
  }
  return total
}

/** Every permutation, with the first city pinned. Correct, and useless past about a dozen cities. */
export function tourExact(points: readonly Point[], counter?: Counter): number[] {
  if (points.length > 11) throw new HardError('exhaustive tours past 11 cities are not a plan')
  const rest = Array.from({ length: points.length - 1 }, (_, i) => i + 1)
  let best: number[] = [0, ...rest]
  let bestLength = tourLength(points, best)

  const permute = (prefix: number[], remaining: number[]): void => {
    if (remaining.length === 0) {
      counter?.count('tours')
      const length = tourLength(points, prefix)
      if (length < bestLength) {
        bestLength = length
        best = [...prefix]
      }
      return
    }
    for (let i = 0; i < remaining.length; i += 1) {
      prefix.push(remaining[i]!)
      permute(prefix, [...remaining.slice(0, i), ...remaining.slice(i + 1)])
      prefix.pop()
    }
  }
  permute([0], rest)
  return best
}

/** Always go to the nearest city not yet visited. */
export function tourNearest(points: readonly Point[], counter?: Counter): number[] {
  const visited = new Set([0])
  const order = [0]
  while (order.length < points.length) {
    const from = points[order[order.length - 1]!]!
    let best = -1
    let bestDistance = Number.POSITIVE_INFINITY
    for (let i = 0; i < points.length; i += 1) {
      if (visited.has(i)) continue
      counter?.count('comparisons')
      const distance = Math.hypot(from.x - points[i]!.x, from.y - points[i]!.y)
      if (distance < bestDistance) {
        bestDistance = distance
        best = i
      }
    }
    visited.add(best)
    order.push(best)
  }
  return order
}

/**
 * 2-opt: reverse any segment that shortens the tour, until none does.
 *
 * Local search, with no guarantee whatsoever about the answer — only that it cannot be improved
 * by this particular move. The measurements are what makes it interesting: it is the worst-armed
 * of the three and in practice the best.
 */
export function tourTwoOpt(
  points: readonly Point[],
  start?: readonly number[],
  counter?: Counter,
): number[] {
  let order = start ? [...start] : tourNearest(points)
  let improved = true
  while (improved) {
    improved = false
    for (let i = 1; i < order.length - 1 && !improved; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        counter?.count('moves considered')
        const candidate = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)]
        if (tourLength(points, candidate) < tourLength(points, order) - 1e-9) {
          order = candidate
          counter?.count('moves taken')
          improved = true
          break
        }
      }
    }
  }
  return order
}

// ---------------------------------------------------------------------------
// Backtracking: where pruning turns an exponent into something that runs
// ---------------------------------------------------------------------------

/** All ways of placing n non-attacking queens, counted by trying every square in every row. */
export function queensBruteForce(n: number, counter?: Counter): number {
  if (n > 8) throw new HardError('unpruned queens past 8 is not a plan')
  let solutions = 0
  const columns: number[] = []
  const place = (row: number): void => {
    if (row === n) {
      counter?.count('placements')
      if (legal(columns)) solutions += 1
      return
    }
    for (let column = 0; column < n; column += 1) {
      columns.push(column)
      place(row + 1)
      columns.pop()
    }
  }
  place(0)
  return solutions
}

/** The same count, rejecting a placement the moment it conflicts. */
export function queensBacktracking(n: number, counter?: Counter): number {
  let solutions = 0
  const columns: number[] = []
  const place = (row: number): void => {
    if (row === n) {
      solutions += 1
      return
    }
    for (let column = 0; column < n; column += 1) {
      counter?.count('placements')
      if (!safe(columns, column)) continue
      columns.push(column)
      place(row + 1)
      columns.pop()
    }
  }
  place(0)
  return solutions
}

function safe(columns: readonly number[], column: number): boolean {
  const row = columns.length
  for (let i = 0; i < row; i += 1) {
    if (columns[i] === column) return false
    if (row - i === Math.abs(column - columns[i]!)) return false
  }
  return true
}

function legal(columns: readonly number[]): boolean {
  for (let i = 0; i < columns.length; i += 1)
    for (let j = i + 1; j < columns.length; j += 1) {
      if (columns[i] === columns[j]) return false
      if (j - i === Math.abs(columns[j]! - columns[i]!)) return false
    }
  return true
}

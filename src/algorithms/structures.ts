/**
 * The four structures that make the fast algorithms possible, instrumented.
 *
 * An algorithm's cost is usually the cost of the structure underneath it: Dijkstra is a heap with
 * a loop round it, and a hash table is what turns "is this in the set" from a search into a
 * lookup. So the four here are the ones whose behaviour is worth measuring directly.
 *
 *   - A hash table, where the cost is the collisions and the collisions depend on the hash.
 *   - A growable array, where the cost per operation is a lie and the cost per n operations is
 *     the truth. This is amortised analysis, and it is the one piece of complexity theory that
 *     changes how you write ordinary code.
 *   - Union–find, whose cost per operation is a function nobody can write down in closed form and
 *     which is, in practice, 1.
 *   - A binary search tree, which is logarithmic on the data you tested and linear on the data
 *     your users have.
 */

import type { Counter } from './cost'

export class StructureError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StructureError'
  }
}

/* ------------------------------------------------------------------ hashing */

/** The hash every tutorial writes: the key modulo the table size. */
export function modHash(key: number, slots: number): number {
  return ((key % slots) + slots) % slots
}

/**
 * A mixing hash, in the Fibonacci style: multiply by 2³²/φ and take the high bits.
 *
 * The difference from the modulo hash is what it does with *structured* keys. Real keys are
 * almost never random — they are identifiers, timestamps, multiples of a page size, offsets in a
 * grid — and the modulo hash maps any key pattern that shares a factor with the table size onto a
 * fraction of the slots. Multiplying first spreads the pattern out.
 */
export function mixHash(key: number, slots: number): number {
  // Math.imul so the multiplication stays 32-bit rather than silently becoming a double, and
  // `>>> 0` after *every* xor, not only after the multiplications.
  //
  // That last part is not fussiness; it was a bug here. `^` in JavaScript yields a *signed*
  // 32-bit result, so `x ^= x >>> 13` turns a perfectly good unsigned hash negative about half
  // the time, `x % slots` is then negative, and the table lookup reads a slot that does not
  // exist. It crashed on the first input it was given — which is the good case. A hash that
  // returned a negative index into a Map rather than an array would have produced a table that
  // silently never found anything.
  let x = Math.imul(key, 0x9e3779b1) >>> 0
  x = (x ^ (x >>> 15)) >>> 0
  x = Math.imul(x, 0x85ebca6b) >>> 0
  x = (x ^ (x >>> 13)) >>> 0
  return x % slots
}

export interface TableReport {
  slots: number
  stored: number
  load: number
  /** The longest chain, which is what the worst lookup costs. */
  longest: number
  /** The mean chain length over non-empty slots. */
  meanChain: number
  empty: number
  /** Total comparisons to look every stored key up once. */
  lookupCost: number
}

/**
 * A hash table with chaining, reported on rather than used.
 *
 * Chaining rather than open addressing because the failure mode is easier to see: a chain is a
 * number, and a cluster in an open-addressed table is a thing you have to go looking for. The
 * open-addressed version is below, where the clustering is the subject.
 */
export function chainedTable(
  keys: readonly number[],
  slots: number,
  hash: (key: number, slots: number) => number,
  counter?: Counter,
): TableReport {
  if (!Number.isInteger(slots) || slots < 1) throw new StructureError(`${slots} is not a table size`)
  const chains: number[][] = Array.from({ length: slots }, () => [])
  for (const key of keys) {
    counter?.count('hashes')
    chains[hash(key, slots)]!.push(key)
  }

  let lookupCost = 0
  for (const key of keys) {
    const chain = chains[hash(key, slots)]!
    for (const candidate of chain) {
      lookupCost += 1
      counter?.count('comparisons')
      if (candidate === key) break
    }
  }

  const lengths = chains.map((chain) => chain.length)
  const used = lengths.filter((length) => length > 0)
  return {
    slots,
    stored: keys.length,
    load: keys.length / slots,
    longest: Math.max(0, ...lengths),
    meanChain: used.length === 0 ? 0 : used.reduce((a, b) => a + b, 0) / used.length,
    empty: lengths.filter((length) => length === 0).length,
    lookupCost,
  }
}

/**
 * Open addressing with linear probing, which is where load factor stops being an abstraction.
 *
 * Knuth's analysis says the expected number of probes for an unsuccessful search is
 * ½(1 + 1/(1−α)²) — at a load factor of 0.5 that is 2.5 probes, and at 0.9 it is 50.5. The curve
 * is not gentle and it is not linear: the last 10% of the table costs twenty times what the first
 * half did, which is why every real implementation grows at 0.7 or so and never fills up.
 */
export function linearProbing(
  keys: readonly number[],
  slots: number,
  hash: (key: number, slots: number) => number,
  counter?: Counter,
): { probes: number; longest: number; failedProbes: number } {
  if (keys.length > slots) throw new StructureError('open addressing cannot store more than it has slots')
  const table = Array.from<number | undefined>({ length: slots }).fill(undefined)
  let probes = 0
  let longest = 0

  for (const key of keys) {
    let index = hash(key, slots)
    let used = 1
    while (table[index] !== undefined) {
      index = (index + 1) % slots
      used += 1
      counter?.count('probes')
    }
    table[index] = key
    probes += used
    if (used > longest) longest = used
  }

  // The unsuccessful search, which is the case the formula is about and the case a lookup of a
  // missing key actually takes.
  let failedProbes = 0
  for (let i = 0; i < slots; i += 1) {
    const missing = 1_000_000 + i
    let index = hash(missing, slots)
    let used = 1
    while (table[index] !== undefined) {
      index = (index + 1) % slots
      used += 1
    }
    failedProbes += used
  }

  return { probes, longest, failedProbes: failedProbes / slots }
}

/** Knuth's expected probe count for an unsuccessful search in a linearly probed table. */
export function expectedFailedProbes(load: number): number {
  if (load < 0 || load >= 1) throw new StructureError(`a load factor of ${load} is not in [0, 1)`)
  return 0.5 * (1 + 1 / (1 - load) ** 2)
}

/**
 * The birthday problem, which is why hash collisions start much earlier than people expect.
 *
 * With k keys in a table of n slots the chance of at least one collision passes a half at about
 * 1.177√n — twenty-three keys in three hundred and sixty-five slots. A table that is 6% full is
 * already more likely than not to have a collision, so "collisions are rare" is false at every
 * useful load factor and an implementation has to handle them as the normal case.
 */
export function collisionChance(keys: number, slots: number): number {
  if (keys > slots) return 1
  let noCollision = 1
  for (let i = 0; i < keys; i += 1) noCollision *= (slots - i) / slots
  return 1 - noCollision
}

/* ----------------------------------------------------------- growable array */

export interface GrowthReport {
  /** Elements appended. */
  appended: number
  /** Elements copied across all the reallocations. */
  copied: number
  /** How many times the backing array was replaced. */
  reallocations: number
  /** Copies per append: the amortised cost, which is the number that matters. */
  perAppend: number
  /** The largest single copy, which is the latency spike a user sees. */
  worstCopy: number
}

/**
 * Appending n times to an array that grows by a factor, counting every element ever copied.
 *
 * This is amortised analysis made concrete. Doubling copies about n elements in total for n
 * appends — two per append, by the geometric series — so the per-append cost is constant even
 * though one append in log n is expensive. Growing by a fixed amount instead copies n²/(2k)
 * elements, which is quadratic, and quadratic is what "it got slow once the list got big" is.
 */
export function growByFactor(appends: number, factor: number, counter?: Counter): GrowthReport {
  if (factor <= 1) throw new StructureError(`growing by ${factor} never grows`)
  let capacity = 1
  let copied = 0
  let reallocations = 0
  let worstCopy = 0

  for (let size = 0; size < appends; size += 1) {
    if (size === capacity) {
      const next = Math.max(capacity + 1, Math.floor(capacity * factor))
      copied += size
      counter?.count('copies', size)
      if (size > worstCopy) worstCopy = size
      reallocations += 1
      capacity = next
    }
    counter?.count('appends')
  }

  return {
    appended: appends,
    copied,
    reallocations,
    perAppend: appends === 0 ? 0 : copied / appends,
    worstCopy,
  }
}

/** The same with a fixed growth step, which is the version that is quietly quadratic. */
export function growByStep(appends: number, step: number, counter?: Counter): GrowthReport {
  if (!Number.isInteger(step) || step < 1) throw new StructureError(`a step of ${step} is not a step`)
  let capacity = step
  let copied = 0
  let reallocations = 0
  let worstCopy = 0

  for (let size = 0; size < appends; size += 1) {
    if (size === capacity) {
      copied += size
      counter?.count('copies', size)
      if (size > worstCopy) worstCopy = size
      reallocations += 1
      capacity += step
    }
    counter?.count('appends')
  }

  return {
    appended: appends,
    copied,
    reallocations,
    perAppend: appends === 0 ? 0 : copied / appends,
    worstCopy,
  }
}

/* --------------------------------------------------------------- union–find */

export interface UnionFindOptions {
  compress?: boolean
  byRank?: boolean
}

/**
 * Union–find: the structure behind Kruskal's algorithm, connected components, and every
 * "are these two things already in the same group" question.
 *
 * Two optimisations, both one line, and the tests measure each separately because the combination
 * is the famous result: with both, m operations cost O(m α(n)), where α is the inverse Ackermann
 * function — a function that is below 5 for every n that will ever be stored in a computer, and
 * which is therefore constant in every sense except the mathematical one.
 */
export class UnionFind {
  private readonly parent: number[]
  private readonly rank: number[]
  private readonly compress: boolean
  private readonly byRank: boolean

  constructor(
    readonly size: number,
    { compress = true, byRank = true }: UnionFindOptions = {},
    private readonly counter?: Counter,
  ) {
    if (!Number.isInteger(size) || size < 1) throw new StructureError(`${size} is not a size`)
    this.parent = Array.from({ length: size }, (_, i) => i)
    this.rank = Array.from<number>({ length: size }).fill(0)
    this.compress = compress
    this.byRank = byRank
  }

  find(item: number): number {
    if (!Number.isInteger(item) || item < 0 || item >= this.size) {
      throw new StructureError(`no item ${item} in a structure of ${this.size}`)
    }
    let root = item
    while (this.parent[root] !== root) {
      this.counter?.count('hops')
      root = this.parent[root]!
    }
    if (this.compress) {
      let cursor = item
      while (this.parent[cursor] !== root) {
        const next = this.parent[cursor]!
        this.parent[cursor] = root
        this.counter?.count('rewrites')
        cursor = next
      }
    }
    return root
  }

  union(a: number, b: number): boolean {
    const rootA = this.find(a)
    const rootB = this.find(b)
    if (rootA === rootB) return false
    if (!this.byRank) {
      this.parent[rootA] = rootB
      return true
    }
    if (this.rank[rootA]! < this.rank[rootB]!) this.parent[rootA] = rootB
    else if (this.rank[rootA]! > this.rank[rootB]!) this.parent[rootB] = rootA
    else {
      this.parent[rootB] = rootA
      this.rank[rootA] += 1
    }
    return true
  }

  connected(a: number, b: number): boolean {
    return this.find(a) === this.find(b)
  }

  /** The deepest chain still in the structure, which is what the next `find` might cost. */
  depth(): number {
    let deepest = 0
    for (let item = 0; item < this.size; item += 1) {
      let depth = 0
      let cursor = item
      while (this.parent[cursor] !== cursor) {
        cursor = this.parent[cursor]!
        depth += 1
      }
      if (depth > deepest) deepest = depth
    }
    return deepest
  }
}

/** The worst case for union–find without the optimisations: union everything into a chain. */
export function chainUnions(size: number, options: UnionFindOptions, counter?: Counter): UnionFind {
  const structure = new UnionFind(size, options, counter)
  for (let i = 1; i < size; i += 1) structure.union(i - 1, i)
  // Then ask about every element, which is where the shape of the tree is paid for.
  for (let i = 0; i < size; i += 1) structure.find(i)
  return structure
}

/* ------------------------------------------------------------- search trees */

export interface TreeNode {
  key: number
  left?: TreeNode
  right?: TreeNode
}

/** An unbalanced binary search tree: the structure whose cost is decided by its input order. */
export function insertAll(keys: readonly number[], counter?: Counter): TreeNode | undefined {
  let root: TreeNode | undefined
  for (const key of keys) {
    if (!root) {
      root = { key }
      continue
    }
    let cursor = root
    for (;;) {
      counter?.count('comparisons')
      if (key < cursor.key) {
        if (!cursor.left) {
          cursor.left = { key }
          break
        }
        cursor = cursor.left
      } else {
        if (!cursor.right) {
          cursor.right = { key }
          break
        }
        cursor = cursor.right
      }
    }
  }
  return root
}

/**
 * The height of a tree, measured with an explicit stack.
 *
 * The recursive version is below and is kept because of what it does: on a tree built from sorted
 * input — the degenerate case this module exists to show — it recurses once per element and
 * overflows the stack at ten thousand keys. The input that makes a search tree pathological also
 * breaks the function that measures how pathological it is, which is a fair warning about
 * recursive tree code in general: the shape that breaks your algorithm breaks your instrumentation
 * at the same moment.
 */
export function treeHeight(node: TreeNode | undefined): number {
  let height = 0
  const stack: { node: TreeNode; depth: number }[] = node ? [{ node, depth: 1 }] : []
  while (stack.length > 0) {
    const { node: current, depth } = stack.pop()!
    if (depth > height) height = depth
    if (current.left) stack.push({ node: current.left, depth: depth + 1 })
    if (current.right) stack.push({ node: current.right, depth: depth + 1 })
  }
  return height
}

/** The same in the obvious form, which cannot measure the tree this module is about. */
export function treeHeightRecursive(node: TreeNode | undefined): number {
  if (!node) return 0
  return 1 + Math.max(treeHeightRecursive(node.left), treeHeightRecursive(node.right))
}

/** The cost of looking every key up: the number the user actually experiences. */
export function searchAll(root: TreeNode | undefined, keys: readonly number[], counter?: Counter): number {
  let total = 0
  for (const key of keys) {
    let cursor = root
    while (cursor) {
      total += 1
      counter?.count('comparisons')
      if (key === cursor.key) break
      cursor = key < cursor.key ? cursor.left : cursor.right
    }
  }
  return total
}

/** A deterministic shuffle, so every count on the page is the count a reader sees. */
export function shuffled(n: number, seed = 0x9e3779b9): number[] {
  const values = Array.from({ length: n }, (_, i) => i)
  let state = seed
  const random = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[values[i], values[j]] = [values[j]!, values[i]!]
  }
  return values
}

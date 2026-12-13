import { describe, expect, it } from 'vitest'
import { Counter } from './cost'
import {
  HardError,
  colouringAsSat,
  colouringFrom,
  completeGraph,
  cycleGraph,
  greedyTrap,
  isCover,
  isProperColouring,
  queensBacktracking,
  queensBruteForce,
  randomFormula,
  randomGraph,
  randomPoints,
  satBruteForce,
  satDpll,
  satisfies,
  tourExact,
  tourLength,
  tourNearest,
  tourTwoOpt,
  vertexCoverExact,
  vertexCoverGreedy,
  vertexCoverMatching,
} from './hard'

describe('satisfiability, and two algorithms for it', () => {
  it('agree, and the clever one loses on small instances', () => {
    // At ten variables the truth table wins: 114 operations against DPLL's 646. Propagation and
    // bookkeeping cost more than simply trying all 1,024 rows. The crossover is not far away —
    // at twenty variables it is 4,102,730 against 1,290, a factor of 3,180 — but the fact that
    // the sophisticated algorithm is *slower* on the instances most people test with is how a
    // benchmark comes to recommend the wrong thing.
    const small = randomFormula(10, 43, 5)
    const bruteSmall = new Counter()
    const dpllSmall = new Counter()
    expect(satBruteForce(small, bruteSmall).satisfiable).toBe(true)
    expect(satDpll(small, dpllSmall).satisfiable).toBe(true)
    expect(bruteSmall.total()).toBe(114)
    expect(dpllSmall.total()).toBe(646)
    expect(bruteSmall.total()).toBeLessThan(dpllSmall.total())

    const large = randomFormula(20, 85, 5)
    const bruteLarge = new Counter()
    const dpllLarge = new Counter()
    expect(satBruteForce(large, bruteLarge).satisfiable).toBe(true)
    const solved = satDpll(large, dpllLarge)
    expect(solved.satisfiable).toBe(true)
    expect(bruteLarge.total()).toBe(4_102_730)
    expect(dpllLarge.total()).toBe(1290)
    expect(bruteLarge.total() / dpllLarge.total()).toBeCloseTo(3180.4, 1)

    // Ten decisions for twenty variables: deduction set the other half. That ratio is the whole
    // reason a production solver reaches a million variables.
    expect(dpllLarge.get('decisions')).toBe(10)
    expect(dpllLarge.get('propagations')).toBe(26)
    expect(satisfies(large, solved.assignment!)).toBe(true)
  })

  it('and the hardest formulas are the ones that barely have an answer', () => {
    // The phase transition, measured. At forty variables, satisfiability falls from certain to
    // impossible between a clause-to-variable ratio of 3.5 and 6, and the *work* peaks inside
    // that window rather than at the end of it. A formula with eight clauses per variable is
    // massively over-constrained and therefore easy: 35.7 nodes, because almost any branch
    // contradicts itself immediately. The expensive instances are the ambiguous ones.
    const sample = (ratio: number) => {
      let satisfiable = 0
      let nodes = 0
      for (let seed = 1; seed <= 60; seed += 1) {
        const counter = new Counter()
        if (satDpll(randomFormula(40, Math.round(40 * ratio), seed), counter).satisfiable)
          satisfiable += 1
        nodes += counter.get('nodes')
      }
      return { satisfiable: satisfiable / 60, nodes: nodes / 60 }
    }

    const easy = sample(2)
    const edge = sample(4.26)
    const over = sample(8)

    expect(easy.satisfiable).toBe(1)
    expect(edge.satisfiable).toBeCloseTo(0.58, 2)
    expect(over.satisfiable).toBe(0)

    expect(easy.nodes).toBeCloseTo(23.5, 1)
    expect(edge.nodes).toBeCloseTo(128.4, 1)
    expect(over.nodes).toBeCloseTo(35.7, 1)
    expect(edge.nodes).toBeGreaterThan(easy.nodes)
    expect(edge.nodes).toBeGreaterThan(over.nodes)

    // The peak of the work is near the transition but, in this sample, not exactly on the famous
    // 4.26 — it is at 4.5, where 38% of instances are satisfiable. Quoting 4.26 as the hardest
    // ratio is quoting the threshold, which is a statement about the *answer*, as though it were
    // a statement about the cost.
    expect(sample(4.5).nodes).toBeGreaterThan(edge.nodes)
    expect(sample(4.5).satisfiable).toBeCloseTo(0.38, 2)
  }, 60_000)

  it('refuses a formula that is not one', () => {
    expect(() => satDpll({ variables: 2, clauses: [[0]] })).toThrow(HardError)
    expect(() => satDpll({ variables: 2, clauses: [[3]] })).toThrow(HardError)
    expect(() => satBruteForce(randomFormula(30, 100))).toThrow(HardError)
    expect(() => randomFormula(2, 5)).toThrow(HardError)
    expect(satDpll({ variables: 1, clauses: [] }).satisfiable).toBe(true)
    expect(satDpll({ variables: 1, clauses: [[1], [-1]] }).satisfiable).toBe(false)
  })
})

describe('the reduction, performed rather than described', () => {
  it('answers a colouring question with a program that has never heard of graphs', () => {
    // This is what "NP-complete" actually claims, and it is checkable. The complete graph on four
    // nodes is not three-colourable and is four-colourable; the five-cycle is not two-colourable
    // and the six-cycle is. Every one of those answers below is produced by a SAT solver reading
    // a list of clauses, and the colouring is read back out of the satisfying assignment.
    const solve = (graph: { nodes: number; edges: readonly (readonly [number, number])[] }, k: number) => {
      const formula = colouringAsSat(graph, k)
      const result = satDpll(formula)
      return {
        formula,
        satisfiable: result.satisfiable,
        colouring: result.assignment ? colouringFrom(result.assignment, graph.nodes, k) : undefined,
      }
    }

    const threeOnK4 = solve(completeGraph(4), 3)
    expect(threeOnK4.satisfiable).toBe(false)
    expect(threeOnK4.formula.variables).toBe(12)
    expect(threeOnK4.formula.clauses).toHaveLength(34)

    const fourOnK4 = solve(completeGraph(4), 4)
    expect(fourOnK4.satisfiable).toBe(true)
    expect(isProperColouring(completeGraph(4), fourOnK4.colouring!)).toBe(true)
    expect(new Set(fourOnK4.colouring!).size).toBe(4)

    expect(solve(cycleGraph(5), 2).satisfiable).toBe(false)
    expect(solve(cycleGraph(5), 3).satisfiable).toBe(true)
    expect(solve(cycleGraph(6), 2).satisfiable).toBe(true)
    expect(solve(cycleGraph(7), 2).satisfiable).toBe(false)

    // An odd cycle is the smallest obstruction to two colours, and the reduction finds that out
    // without being told: every odd cycle below fails and every even one succeeds.
    for (const n of [3, 4, 5, 6, 7, 8, 9]) expect(solve(cycleGraph(n), 2).satisfiable).toBe(n % 2 === 0)
  })

  it('and produces a proper colouring whenever it says there is one', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const graph = randomGraph(8, 0.4, seed)
      for (const k of [2, 3, 4]) {
        const result = satDpll(colouringAsSat(graph, k))
        if (!result.satisfiable) continue
        const colouring = colouringFrom(result.assignment!, graph.nodes, k)
        expect(isProperColouring(graph, colouring)).toBe(true)
        expect(Math.max(...colouring)).toBeLessThan(k)
      }
    }
    expect(() => colouringAsSat(completeGraph(3), 0)).toThrow(HardError)
    expect(isProperColouring(cycleGraph(4), [0, 1, 0, 1])).toBe(true)
    expect(isProperColouring(cycleGraph(4), [0, 0, 0, 1])).toBe(false)
  })
})

describe('vertex cover, where the proved algorithm is the worse one', () => {
  it('reaches its factor of two exactly, and the unproved rule stays near the optimum', () => {
    // The matching algorithm's guarantee is 2, and over twenty random graphs it averages 1.618
    // and *attains* 2.000 — the bound is not pessimism, it is reached. Greedy-by-degree, which
    // has no constant guarantee at all, averages 1.032 and never exceeds 1.143.
    const measure = (nodes: number, p: number) => {
      let exact = 0
      let matching = 0
      let greedy = 0
      let matchingWorst = 0
      let greedyWorst = 0
      for (let seed = 1; seed <= 20; seed += 1) {
        const graph = randomGraph(nodes, p, seed)
        const best = vertexCoverExact(graph).length
        const byMatching = vertexCoverMatching(graph)
        const byGreedy = vertexCoverGreedy(graph)
        expect(isCover(graph, byMatching)).toBe(true)
        expect(isCover(graph, byGreedy)).toBe(true)
        expect(byMatching.length).toBeLessThanOrEqual(2 * best)
        exact += best
        matching += byMatching.length
        greedy += byGreedy.length
        if (best > 0) {
          matchingWorst = Math.max(matchingWorst, byMatching.length / best)
          greedyWorst = Math.max(greedyWorst, byGreedy.length / best)
        }
      }
      return { exact, matching, greedy, matchingWorst, greedyWorst }
    }

    const sparse = measure(16, 0.2)
    expect(sparse.exact).toBe(157)
    expect(sparse.matching).toBe(254)
    expect(sparse.greedy).toBe(162)
    expect(sparse.matching / sparse.exact).toBeCloseTo(1.618, 3)
    expect(sparse.greedy / sparse.exact).toBeCloseTo(1.032, 3)
    expect(sparse.matchingWorst).toBe(2)
    expect(sparse.greedyWorst).toBeCloseTo(1.143, 3)

    const dense = measure(16, 0.4)
    expect(dense.matching / dense.exact).toBeCloseTo(1.362, 3)
    expect(dense.greedy / dense.exact).toBeCloseTo(1.024, 3)
  }, 60_000)

  it('and on the instance built against it, the unproved rule loses without bound', () => {
    // The whole reason to want the theorem. On the harmonic trap, the left-hand k vertices cover
    // every edge, and greedy-by-degree takes 2.95k of them at k = 40 and keeps climbing; the
    // matching algorithm takes exactly 2k and cannot ever take more. Somewhere around k = 20 the
    // rule that is better on every random graph becomes the worse of the two, and after that it
    // is unboundedly worse.
    const ratios = [4, 6, 8, 12, 20, 40].map((k) => {
      const graph = greedyTrap(k)
      const left = Array.from({ length: k }, (_, i) => i)
      expect(isCover(graph, left)).toBe(true)
      const greedy = vertexCoverGreedy(graph).length
      const matching = vertexCoverMatching(graph).length
      expect(matching).toBeLessThanOrEqual(2 * k)
      return { k, greedy: greedy / k, matching: matching / k }
    })

    expect(ratios.map((row) => Number(row.greedy.toFixed(2)))).toEqual([1, 1.33, 1.5, 1.92, 2.3, 2.95])
    expect(ratios.every((row) => row.matching <= 2)).toBe(true)

    // The crossover: at k = 12 greedy is still the better of the two, at k = 20 it is worse.
    expect(ratios[3]!.greedy).toBeLessThan(ratios[3]!.matching)
    expect(ratios[4]!.greedy).toBeGreaterThan(ratios[4]!.matching)
    expect(() => greedyTrap(1)).toThrow(HardError)
    expect(() => vertexCoverExact(randomGraph(30, 0.2))).toThrow(HardError)
  })
})

describe('the travelling salesman, and three ways of not solving it', () => {
  it('examines exactly (n−1)! tours when it insists on the answer', () => {
    // Eleven cities, one city pinned: 3,628,800 tours, which is 10! to the digit. Twelve cities
    // would be eleven times that and thirteen a hundred and thirty times. This is the measurement
    // that makes the rest of the section necessary rather than lazy.
    const counter = new Counter()
    tourExact(randomPoints(11, 1), counter)
    expect(counter.get('tours')).toBe(3_628_800)
    expect(counter.get('tours')).toBe(Array.from({ length: 10 }, (_, i) => i + 1).reduce((a, b) => a * b, 1))
    expect(() => tourExact(randomPoints(12, 1))).toThrow(HardError)
  }, 60_000)

  it('and the heuristic with no guarantee beats the heuristic with one', () => {
    // Over ten random instances of ten cities, against the exact optimum: nearest-neighbour is
    // 14.4% long and 2-opt is 1.4% long. Nearest-neighbour has a proved bound that grows with n;
    // 2-opt has no approximation guarantee at all and is ten times closer. Which is the ordinary
    // state of affairs in this corner of the subject, and the reason the practical literature and
    // the theoretical one disagree about what to use.
    let exact = 0
    let nearest = 0
    let twoOpt = 0
    for (let seed = 1; seed <= 10; seed += 1) {
      const points = randomPoints(10, seed)
      const best = tourLength(points, tourExact(points))
      const byNearest = tourLength(points, tourNearest(points))
      const byTwoOpt = tourLength(points, tourTwoOpt(points))
      exact += best
      nearest += byNearest
      twoOpt += byTwoOpt
      // 2-opt starts from the nearest-neighbour tour, so it can never be the longer of the two.
      expect(byTwoOpt).toBeLessThanOrEqual(byNearest + 1e-9)
    }
    expect(exact).toBeCloseTo(2840.5, 1)
    expect(nearest).toBeCloseTo(3250.5, 1)
    expect(twoOpt).toBeCloseTo(2880, 1)
    expect((100 * (nearest - exact)) / exact).toBeCloseTo(14.4, 1)
    expect((100 * (twoOpt - exact)) / exact).toBeCloseTo(1.4, 1)

    // Every tour visits every city exactly once, which is the only part of this a test can
    // actually verify at a size where the optimum is unknown.
    const many = randomPoints(200, 2)
    const byNearest = tourNearest(many)
    const byTwoOpt = tourTwoOpt(many, byNearest)
    for (const tour of [byNearest, byTwoOpt]) {
      expect(new Set(tour).size).toBe(200)
      expect(tour).toHaveLength(200)
    }
    expect(tourLength(many, byTwoOpt)).toBeLessThan(tourLength(many, byNearest))
  }, 120_000)

  it('and a better starting tour does not reliably give a better finish', () => {
    // I expected local search to reward a good start. Over forty instances of fourteen cities it
    // lands on the identical tour 19 times; of the rest, starting from nearest-neighbour wins 13
    // and starting from an arbitrary order wins 8, with gaps of up to 12.2%. So the start matters
    // and does not matter in a predictable direction — which is what "no guarantee" means when it
    // is spelled out, and why a local search is run several times from several starts.
    let identical = 0
    let nearestWins = 0
    let arbitraryWins = 0
    let worstGap = 0
    for (let seed = 1; seed <= 40; seed += 1) {
      const points = randomPoints(14, seed)
      const fromNearest = tourLength(points, tourTwoOpt(points))
      const fromArbitrary = tourLength(
        points,
        tourTwoOpt(points, Array.from({ length: 14 }, (_, i) => i)),
      )
      if (Math.abs(fromNearest - fromArbitrary) < 1e-9) identical += 1
      else if (fromNearest < fromArbitrary) nearestWins += 1
      else arbitraryWins += 1
      worstGap = Math.max(
        worstGap,
        Math.abs(fromNearest - fromArbitrary) / Math.min(fromNearest, fromArbitrary),
      )
    }
    expect(identical).toBe(19)
    expect(nearestWins).toBe(13)
    expect(arbitraryWins).toBe(8)
    expect(100 * worstGap).toBeCloseTo(12.2, 1)
  }, 60_000)
})

describe('backtracking, where a rejection turns an exponent into a program', () => {
  it('turns 16,777,216 placements into 15,720', () => {
    // The unpruned version builds every one of the n^n placements and checks each at the end;
    // the pruned one rejects a queen the moment it is attacked. At n = 8 that is 16,777,216
    // against 15,720 — a factor of 1,067 — and both count the same 92 solutions.
    for (const [n, brute, pruned] of [
      [6, 46_656, 894],
      [7, 823_543, 3584],
      [8, 16_777_216, 15_720],
    ] as const) {
      const bruteCounter = new Counter()
      const prunedCounter = new Counter()
      const bruteSolutions = queensBruteForce(n, bruteCounter)
      const prunedSolutions = queensBacktracking(n, prunedCounter)
      expect(bruteSolutions).toBe(prunedSolutions)
      expect(bruteCounter.total()).toBe(brute)
      expect(bruteCounter.total()).toBe(n ** n)
      expect(prunedCounter.total()).toBe(pruned)
    }
    expect(queensBacktracking(8)).toBe(92)
    expect(queensBacktracking(1)).toBe(1)
    expect(queensBacktracking(2)).toBe(0)
    expect(queensBacktracking(3)).toBe(0)
    expect(() => queensBruteForce(9)).toThrow(HardError)
  }, 60_000)

  it('and the saving grows with the problem, which is the only kind that matters', () => {
    // 10,103,868 placements at twelve queens against 8,916,100,448,256 — a factor of 882,000.
    // Pruning does not change the exponential; it changes the base, and the base is what decides
    // whether a program returns today. The counts also *are* the known solution counts, which is
    // the only real check available on a search that nobody can verify by hand.
    const counts = [9, 10, 11, 12].map((n) => {
      const counter = new Counter()
      return { n, solutions: queensBacktracking(n, counter), placements: counter.total() }
    })
    expect(counts.map((row) => row.solutions)).toEqual([352, 724, 2680, 14_200])
    expect(counts.map((row) => row.placements)).toEqual([72_378, 348_150, 1_806_706, 10_103_868])
    expect(12 ** 12 / counts[3]!.placements).toBeCloseTo(882_444, 0)
  }, 120_000)
})

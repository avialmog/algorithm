import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Reporter, TestModule } from 'vitest/node'

/**
 * A reporter that writes down how many tests ran, and how many findings the lessons carry.
 *
 * The About page states both, and a number on a page is a claim like any other: unverified, it
 * is the first thing in a project to go stale and the one a reader is least able to check. Two
 * routes to keeping the test count true were tried before this one, in the sibling project this
 * reporter was written for — the measurements below are that project's suite, not this one's.
 *
 * Counting test declarations in the source does not work. A `.each` block is one declaration and
 * many tests, and a loop around `it` — which is how every lesson is rendered in two languages —
 * is one declaration and twice as many tests. A scanner that handled the first still reported
 * 440 where the suite ran 472.
 *
 * `vitest list --json` does not work either: it collects without running, and returned 431
 * against the same 472, because the loop that generates the tests has not executed yet.
 *
 * So the count comes from the run. This reporter writes `src/pages/test-count.json`, the page
 * imports it, and the number cannot drift because nobody maintains it. The file is committed, so
 * a reader cloning the repository sees the count of the last run rather than a zero, and a change
 * to it in a diff is a real change in the suite.
 *
 * The findings count *is* a source scan, and is sound in a way the test count is not: a `Finding`
 * box is one JSX element written once per lesson, with no loop or generation anywhere near it.
 *
 * The C# count is also taken from the source, for the same reason: xUnit has no loop-generated
 * tests in these projects, so a [Fact] is one test and a [Theory] is one per [InlineData] row,
 * and those two patterns are exactly countable.
 */

const OUTPUT = join(import.meta.dirname, '..', 'src', 'pages', 'test-count.json')
const CSHARP = join(import.meta.dirname, '..', 'csharp')
const LESSONS = join(import.meta.dirname, '..', 'src', 'lessons')

function everyFileUnder(directory: string, suffix: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) out.push(...everyFileUnder(path, suffix))
    else if (entry.name.endsWith(suffix)) out.push(path)
  }
  return out
}

function countCSharpTests(): number {
  // The C# port follows the TypeScript side a module at a time, so for part of this project's
  // life the directory did not exist. Reporting zero was right then; throwing would make the whole
  // suite fail on a count, which is the least important thing in it. The check stays because a
  // clone that has never built the port is the same situation.
  if (!existsSync(CSHARP)) return 0
  let total = 0
  for (const path of everyFileUnder(CSHARP, 'Tests.cs')) {
    const source = readFileSync(path, 'utf8')
    total += source.match(/\[Fact\]/g)?.length ?? 0
    total += source.match(/\[InlineData/g)?.length ?? 0
  }
  return total
}

/** Every `<Finding>` box across the lessons: the measurements that contradicted the prose. */
function countFindings(): number {
  let total = 0
  for (const path of everyFileUnder(LESSONS, 'Lesson.tsx'))
    total += readFileSync(path, 'utf8').match(/<Finding\s/g)?.length ?? 0
  return total
}

export default class CountTests implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]) {
    let typescript = 0
    for (const module of modules) {
      for (const _test of module.children.allTests()) typescript += 1
    }

    // Only a whole-suite run knows the whole suite. A filtered run — one file, one test name —
    // would otherwise overwrite the count with its own fragment, which is worse than not
    // writing at all, because the number would look maintained and be wrong.
    const files = everyFileUnder(join(import.meta.dirname, '..', 'src'), '.test.ts').length
    const tsx = everyFileUnder(join(import.meta.dirname, '..', 'src'), '.test.tsx').length
    if (modules.length < files + tsx) return

    const counts = {
      typescript,
      csharp: countCSharpTests(),
      files: modules.length,
      findings: countFindings(),
    }
    writeFileSync(OUTPUT, `${JSON.stringify(counts, null, 2)}\n`)
  }
}

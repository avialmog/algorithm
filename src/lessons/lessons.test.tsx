import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import { LANGUAGES, type Language, i18n, setupI18n } from '../i18n'
import {
  LESSONS,
  SECTIONS,
  lessonAt,
  lessonsOf,
  neighbours,
  populatedSections,
} from './registry'

/**
 * Every lesson, rendered once in each language.
 *
 * The type checker proves a lesson compiles and the algorithm suite proves the counts are right.
 * Neither of those runs a lesson, and almost everything that goes wrong in one is a runtime fault
 * the compiler cannot see: an index past the end of an array, a slider position that divides by
 * zero, a chart handed a series with no drawable point. Rendering is the only check for those.
 *
 * Static markup rather than a DOM: these lessons do their counting in `useMemo` at first render,
 * so a server render exercises exactly the work that could throw. What it does not cover is
 * interaction — a control moved somewhere the first render never visits — and that limit is worth
 * stating rather than implying.
 */

async function renderLesson(id: string, language: Language): Promise<string> {
  const entry = lessonAt(id)
  if (!entry) throw new Error(`no lesson ${id}`)
  await i18n.changeLanguage(language)
  // `component` is a lazy import; awaiting the module gives the component to render directly,
  // which keeps Suspense out of a test that is not about Suspense.
  const module = await entry.load()
  return renderToStaticMarkup(
    createElement(I18nextProvider, { i18n }, createElement(module.default)),
  )
}

beforeAll(async () => {
  await setupI18n('he')
})

describe('the lesson registry', () => {
  it('declares every lesson under a section that exists', () => {
    for (const lesson of LESSONS) expect(SECTIONS).toContain(lesson.section)
  })

  it('puts every lesson in exactly one section listing', () => {
    const listed = SECTIONS.flatMap((section) => lessonsOf(section)).map((lesson) => lesson.id)
    expect([...listed].sort()).toEqual(LESSONS.map((lesson) => lesson.id).sort())
  })

  it('offers the navigation only the sections that have something in them', () => {
    // The sections are declared up front, in reading order, and fill up as the site is written.
    // A heading with nothing under it is a promise to the reader that the page does not keep, so
    // the navigation asks for the populated ones — and this test is what keeps the two in step.
    const populated = populatedSections()
    expect(populated.length).toBeGreaterThan(0)
    for (const section of populated) expect(lessonsOf(section).length).toBeGreaterThan(0)
    for (const section of SECTIONS) {
      if (!populated.includes(section)) expect(lessonsOf(section)).toEqual([])
    }
  })

  it('chains the lessons without a gap or a cycle', () => {
    const first = LESSONS[0]!
    const last = LESSONS.at(-1)!
    expect(neighbours(first.id).previous).toBeUndefined()
    expect(neighbours(last.id).next).toBeUndefined()
    expect(neighbours('not a lesson')).toEqual({})

    const walked: string[] = [first.id]
    let cursor = neighbours(first.id).next
    while (cursor && walked.length <= LESSONS.length) {
      walked.push(cursor.id)
      cursor = neighbours(cursor.id).next
    }
    expect(walked).toEqual(LESSONS.map((lesson) => lesson.id))
  })

  it('gives every lesson a title and a summary in both languages', () => {
    for (const language of LANGUAGES) {
      for (const lesson of LESSONS) {
        const t = i18n.getFixedT(language)
        expect(t(`lessons.${lesson.id}.title`)).not.toBe(`lessons.${lesson.id}.title`)
        expect(t(`lessons.${lesson.id}.summary`)).not.toBe(`lessons.${lesson.id}.summary`)
      }
    }
  })

  it('and names every section in both languages, including the empty ones', () => {
    // The empty ones especially: a section named in the registry and missing from the locale
    // files renders as a raw key the first time a lesson lands in it, which is the worst moment
    // to find out.
    for (const language of LANGUAGES) {
      for (const section of SECTIONS) {
        expect(i18n.getFixedT(language)(`nav.sections.${section}`)).not.toBe(
          `nav.sections.${section}`,
        )
      }
    }
  })
})

/**
 * The lessons that print a NaN or the word "undefined" on purpose.
 *
 * Both are almost always a value that leaked out of a computation into the prose, so the
 * assertions below stay strict and exempt lessons by name. An entry here is a claim that the
 * value was measured and written about — and the claim is checked by the counter-assertions at
 * the end, so a stale entry fails as loudly as a leak would.
 */
const SHOWS_NAN_DELIBERATELY = new Set<string>()
const SHOWS_UNDEFINED_DELIBERATELY = new Set<string>()

describe('every lesson renders', () => {
  for (const lesson of LESSONS) {
    for (const language of LANGUAGES) {
      // 30 seconds rather than the default 5: each case lazily imports a lesson module, which Vite
      // must transform on first use, and every lesson runs its own algorithms on render. A render
      // that takes seconds is the honest cost of these pages, not a fault to hide by asserting
      // less.
      it(`${lesson.id} in ${language}`, { timeout: 30_000 }, async () => {
        const markup = await renderLesson(lesson.id, language)
        // A lesson that renders nothing passes a smoke test that only checks for a throw, so the
        // assertions are on what has to be there: prose, a heading, and no unresolved key.
        expect(markup.length).toBeGreaterThan(2000)
        expect(markup).toContain('<h2>')
        expect(markup).not.toContain('lessons.')
        if (!SHOWS_UNDEFINED_DELIBERATELY.has(lesson.id)) expect(markup).not.toContain('undefined')
        if (!SHOWS_NAN_DELIBERATELY.has(lesson.id)) expect(markup).not.toContain('NaN')
      })
    }
  }

  it('and every lesson on either exemption list actually shows one', () => {
    return Promise.all([
      ...[...SHOWS_UNDEFINED_DELIBERATELY].map(async (id) => {
        expect(await renderLesson(id, 'en')).toContain('undefined')
      }),
      ...[...SHOWS_NAN_DELIBERATELY].map(async (id) => {
        expect(await renderLesson(id, 'en')).toContain('NaN')
      }),
    ])
  })
})

import { lazy, type LazyExoticComponent } from 'react'

/**
 * The lessons, in reading order.
 *
 * One list, used for the navigation, the routes, and the previous/next links at the foot of each
 * page — so a lesson cannot be in the menu and unroutable, or reachable and missing from the
 * menu. Those two drifting apart is the usual failure of a hand-maintained site and it is
 * invisible until a reader follows a link.
 *
 * The order is the order to read them in. It starts with what an algorithm is and what it costs,
 * because every later page measures a cost; then the problems, roughly from the ones with a
 * settled best answer towards the ones without; and it ends with the problems that have no
 * algorithm at all. Then two pages that are not about a problem: one algorithm measured against a
 * deadline rather than a cost, because post-quantum cryptography is the one subject here where the
 * question is what a machine nobody has built would do; and last, a page about the site's own
 * instruments rather than about algorithms, which is why it comes after the ending and not inside
 * it.
 *
 * Each component is loaded on demand. Every lesson runs its own measurements in the browser, so
 * the bundle for all of them at once would be paid for by a reader who opens one.
 */

export type SectionId =
  | 'definition'
  | 'cost'
  | 'structures'
  | 'graphs'
  | 'strings'
  | 'dynamic'
  | 'hard'
  | 'random'
  | 'limits'
  | 'frontier'
  | 'kem'
  | 'ports'

/** What a lesson module looks like: a default-exported component and nothing else. */
type LessonModule = { default: () => React.JSX.Element }

export interface Lesson {
  /** The route segment, and the key under `lessons` in the locale files. */
  id: string
  section: SectionId
  /**
   * The dynamic import, kept beside the lazy component rather than hidden inside it.
   *
   * `component` is what the router renders; `load` is the same import, callable directly. The
   * smoke test renders every lesson, and a lazy component can only be rendered through Suspense
   * — so without this the test would either import each module by hand, which stops testing the
   * registry, or drive Suspense, which tests React.
   */
  load: () => Promise<LessonModule>
  component: LazyExoticComponent<() => React.JSX.Element>
}

/** Build an entry from one import, so the lazy component and `load` cannot disagree. */
function lesson(id: string, section: SectionId, load: () => Promise<LessonModule>): Lesson {
  return { id, section, load, component: lazy(load) }
}

export const SECTIONS: readonly SectionId[] = [
  'definition',
  'cost',
  'structures',
  'graphs',
  'strings',
  'dynamic',
  'hard',
  'random',
  'limits',
  'frontier',
  'kem',
  'ports',
]

export const LESSONS: readonly Lesson[] = [
  lesson('whatis', 'definition', () => import('./WhatIsLesson')),
  lesson('cost', 'cost', () => import('./CostLesson')),
  lesson('structures', 'structures', () => import('./StructuresLesson')),
  lesson('graphs', 'graphs', () => import('./GraphsLesson')),
  lesson('strings', 'strings', () => import('./StringsLesson')),
  lesson('dynamic', 'dynamic', () => import('./DynamicLesson')),
  lesson('hard', 'hard', () => import('./HardLesson')),
  lesson('random', 'random', () => import('./RandomLesson')),
  lesson('limits', 'limits', () => import('./LimitsLesson')),
  lesson('frontier', 'frontier', () => import('./FrontierLesson')),
  lesson('kem', 'kem', () => import('./KemLesson')),
  lesson('ports', 'ports', () => import('./PortsLesson')),
]

/** The lessons of one section, in reading order. */
export function lessonsOf(section: SectionId): Lesson[] {
  return LESSONS.filter((lesson) => lesson.section === section)
}

export function lessonAt(id: string | undefined): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id)
}

/**
 * The lesson before and after this one, for the foot of the page.
 *
 * Reading order rather than section order, so the sequence runs through the whole site: the last
 * lesson of one section leads into the first of the next rather than dead-ending.
 */
export function neighbours(id: string): { previous?: Lesson; next?: Lesson } {
  const index = LESSONS.findIndex((lesson) => lesson.id === id)
  if (index < 0) return {}
  return {
    previous: index > 0 ? LESSONS[index - 1] : undefined,
    next: index < LESSONS.length - 1 ? LESSONS[index + 1] : undefined,
  }
}

/** The sections that have at least one lesson, for a navigation that shows no empty headings. */
export function populatedSections(): SectionId[] {
  return SECTIONS.filter((section) => lessonsOf(section).length > 0)
}

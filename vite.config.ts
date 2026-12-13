import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/**
 * The base path is the repository name, because the site is served from GitHub Pages under
 * /algorithm/ rather than at a domain root. Getting this wrong produces no error: the HTML
 * loads and every asset 404s, which looks like a broken site rather than a one-word mistake.
 */
export default defineConfig({
  base: '/algorithm/',
  plugins: [react()],
  test: {
    // Node by default, and jsdom only in the files that need a document, which is the lesson
    // render test and the chart tests. Each test file gets its own environment, so defaulting
    // to jsdom costs about a second of setup per file for the algorithm modules, which never
    // touch the DOM. A file opts in with a docblock of its own:
    //
    //     // @vitest-environment jsdom
    environment: 'node',
    reporters: ['default', new URL('./scripts/count-tests.ts', import.meta.url).pathname],
  },
})

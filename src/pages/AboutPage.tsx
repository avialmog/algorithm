import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import bundles from './source-bundles.json'
import counts from './test-count.json'

/**
 * The test counts, generated rather than written down.
 *
 * `test-count.json` is produced by the reporter in `scripts/count-tests.ts` on every full test
 * run and committed, so this page cannot claim a number the suite does not have. Counting the
 * declarations in the source does not work: a lesson render test is one `it` inside two loops
 * and many tests, so a source scan and `vitest list` both undercount. The number has to come
 * from the run.
 */
export const TEST_COUNTS: {
  typescript: number
  csharp: number
  files: number
  findings: number
} = counts

export function AboutPage() {
  const { t } = useTranslation()

  useEffect(() => {
    document.title = `${t('about.title')} — ${t('site.name')}`
  }, [t])

  return (
    <div className="prose">
      <h1>{t('about.title')}</h1>
      <p className="lead">{t('site.description')}</p>

      <h2>{t('about.method.title')}</h2>
      <p>{t('about.method.body')}</p>

      <h2>{t('about.counting.title')}</h2>
      <p>{t('about.counting.body')}</p>
      <p>
        <strong>{t('about.tests', TEST_COUNTS)}</strong>
      </p>

      <h2>{t('about.source.title')}</h2>
      <p>{t('about.source.body')}</p>
      <ul>
        {SOURCE_BUNDLES.map((bundle) => (
          <li key={bundle.file}>
            {/*
              A plain anchor and not a router link. These are files in the published output rather
              than routes, and the router would swallow the click and render a missing page — which
              is exactly what the first version of this list did.
            */}
            <a href={`${import.meta.env.BASE_URL}${bundle.file}`} download>
              {t(bundle.label)}
            </a>{' '}
            <span className="muted">
              {t('about.source.detail', { files: bundle.files, kilobytes: bundle.kilobytes })}
            </span>
          </li>
        ))}
      </ul>
      <p>{t('about.source.caution')}</p>
    </div>
  )
}

/**
 * The two source archives, labelled from the manifest the bundler writes.
 *
 * `scripts/bundle-sources.mjs` builds the zips and records their contents, so the file count and
 * the size on this page are measured from the archives rather than typed beside them. Rounding is
 * `Math.round` on purpose and not `toFixed`: this is a label, not a count that has to match across
 * the port.
 */
export const SOURCE_BUNDLES = [
  {
    file: 'algorithm-typescript.zip',
    label: 'about.source.typescript',
    files: bundles.typescript.files,
    kilobytes: Math.round(bundles.typescript.bytes / 1024),
  },
  {
    file: 'algorithm-csharp.zip',
    label: 'about.source.csharp',
    files: bundles.csharp.files,
    kilobytes: Math.round(bundles.csharp.bytes / 1024),
  },
] as const

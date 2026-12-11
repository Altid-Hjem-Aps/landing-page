import type { Comparison } from '@/lib/elselskaber'
import CompareChart from './CompareChart'
import { DECEMBER_PAGE } from './copy'

// Under the voices on the December page: altidenergi.dk's "Sammenlign med andre elselskaber"
// 1:1 in our colours (Thor 11 Dec 2026), with Strømligning's prices, which the page reads on the server for
// every home and add-on (getComparison), so a choice shows at once and the visitor's browser asks
// no one else. Left out when Strømligning cannot be read, rather than shown in part.
export default function DecemberCompare({ comparison }: { comparison: Comparison | null }) {
  if (!comparison) return null
  const readOn = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Copenhagen' }).format(comparison.readAt)
  const copy = DECEMBER_PAGE.compare
  return (
    <section data-b="compare" className="cmp" aria-labelledby="cmp-title">
      <h2 id="cmp-title" className="t-h2 cmp-title">
        {copy.title}
      </h2>
      <CompareChart prices={comparison.prices} />
      <p className="cmp-done">
        {copy.done} <strong>{readOn}</strong> {copy.source}{' '}
        <a href={copy.sourceUrl} target="_blank" rel="noopener noreferrer">
          {copy.sourceName}
        </a>
      </p>
      <details className="cmp-fold">
        <summary>
          <span>{copy.fold.title}</span>
          <svg viewBox="0 0 14 14" width="14" height="14" fill="none" aria-hidden="true">
            <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </summary>
        <p className="cmp-fold-body">{copy.fold.body}</p>
      </details>
    </section>
  )
}

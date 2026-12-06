import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import NpsAnswer from '@/components/NpsAnswer'
import { dmSans } from '@/components/site/fonts'
import { parseScore } from '@/lib/nps'

// Where a number in the NPS mail n1 lands (the question "Hvor sandsynligt er det, at du vil
// anbefale Altid Hjem?", one link per number from 0 to 10). proxy.ts has already
// moved the mail's token into a cookie; the page records the answer from the browser, so a mail
// scanner that only fetches the link never answers for anyone. Only reached from a mail: noindex.
//
// Static, one page per number: the render reads nothing but the number in the path (no cookie,
// header or query: proxy.ts handles the token before the page, and the answer is sent from the
// browser), so all eleven are built ahead and served from the CDN when a mail goes out.

export const metadata: Metadata = {
  // Neutral: the tab shows it while the answer is on its way, and when it could not be stored.
  title: 'Dit svar | Altid Hjem',
  robots: { index: false, follow: false },
}

export function generateStaticParams(): Array<{ n: string }> {
  return Array.from({ length: 11 }, (_, n) => ({ n: String(n) }))
}

/** Any other /anbefal/<n> is a 404 without a render. */
export const dynamicParams = false

export default async function AnbefalPage({ params }: { params: Promise<{ n: string }> }) {
  const score = parseScore((await params).n)
  if (score === null) notFound()
  return (
    <div className={dmSans.variable}>
      <NpsAnswer score={score} />
    </div>
  )
}

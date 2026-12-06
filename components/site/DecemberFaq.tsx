'use client'

import { DECEMBER_FAQ } from './copy'
import FaqSection from './FaqSection'
import { useDecemberOn } from './useDecemberOffer'

// The December page's FAQ: the campaign's own questions until 31 December 23:59, then the front
// page's, as the campaign's answers no longer hold (also on a page left open over midnight).
export default function DecemberFaq({ serverSeconds }: { serverSeconds: number }) {
  const december = useDecemberOn(serverSeconds)
  return december ? <FaqSection key="december" copy={DECEMBER_FAQ} /> : <FaqSection key="standing" />
}

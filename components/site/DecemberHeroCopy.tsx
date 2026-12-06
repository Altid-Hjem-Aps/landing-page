'use client'

import type { ReactNode } from 'react'
import { countEvent } from '@/lib/count'
import { DECEMBER_PAGE, ENERGI_OFFER } from './copy'
import OfferClock from './OfferClock'
import { useDecemberOffer } from './useDecemberOffer'

// The words of the December page's hero (DecemberHero), which follow the clock: until 31 December
// 23:59 the 3 months, the deadline, the countdown and the link to Altid Energi's own sign-up form
// (the ads' terms are in the FAQ, Thor 6 Dec 2026); from then on the standing offer with its fine
// print, also on a page left open over midnight. The
// store pills and the stars come in as children, between the countdown and the fine print.
export default function DecemberHeroCopy({ serverSeconds, children }: { serverSeconds: number; children: ReactNode }) {
  const left = useDecemberOffer(serverSeconds)
  return (
    <>
      <h1 id="dh-title" className="t-h1 h-title dh-title" data-rise="0">
        {left ? DECEMBER_PAGE.title : ENERGI_OFFER.badge}
      </h1>
      <p className="t-body h-line dh-line" data-rise="1">
        {left ? DECEMBER_PAGE.deadline : ENERGI_OFFER.line}
      </p>
      {left ? (
        <div className="dh-clock" data-rise="2">
          <OfferClock left={left} short />
        </div>
      ) : null}
      {children}
      {left ? (
        <p className="dh-direct">
          {DECEMBER_PAGE.direct.question}{' '}
          <a href={DECEMBER_PAGE.direct.href} onClick={() => countEvent('Direct Signup Clicked', { position: 'hero' })}>
            {DECEMBER_PAGE.direct.link}
          </a>
        </p>
      ) : null}
      {left ? null : <p className="dh-terms">{ENERGI_OFFER.fine}</p>}
    </>
  )
}

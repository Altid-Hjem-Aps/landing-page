'use client'

import { useEffect, useRef } from 'react'
import { qrImage } from '@/lib/store-links'
import { DECEMBER_OFFER, ENERGI_OFFER, QR } from './copy'
import Float from './Float'
import { useMotionPrefs } from './MotionPrefs'
import ServiceIcon from './ServiceIcon'
import { OfferTimeText } from './OfferClock'
import PillQr from './PillQr'
import StoreLink from './StoreLink'
import { useComputer } from './useComputer'
import { useDecemberOffer } from './useDecemberOffer'

// Altid Energi's first month free, over the Energi card's phone where the app's own floating
// "Bliv kunde" element sits in the screenshot, covering it (Thor 13/11): a light sky card turned
// a little over a paler one, the bulb in a white circle, a round Deep forest button, a honey
// badge over the corner and the offer's fine print. It floats gently while on screen (Float),
// and grows as the card scrolls up through the window (Thor 13/11): SMALL as the card comes in
// at the bottom, LARGE once the card's middle has reached the upper third, then it holds. One
// frame per scroll, the scale property only (it composes with the tilt and the float). With
// reduced motion it stays at its own size. On a phone it leads to the visitor's app store; on a
// computer it opens into the QR code for both stores (Thor 15/11). MadDark puts it in the
// phone's group, so it moves with the phone.

/** Its own size: the smallest that still covers the screenshot's own element, so that never
 * shows. LARGE keeps the growth asked for (0.85 to 1.12 is about a third) from there. */
const SMALL = 1
const LARGE = 1.3

export default function EnergiOffer() {
  const { reduced } = useMotionPrefs()
  const computer = useComputer()
  const offer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = offer.current as HTMLDivElement
    if (reduced) {
      element.style.scale = ''
      return
    }
    const card = element.closest('.d-card')
    if (!card) throw new Error('EnergiOffer needs to sit in a .d-card')
    let frame = 0
    const draw = () => {
      frame = 0
      const box = card.getBoundingClientRect()
      const h = window.innerHeight
      // 0 when the card's top is at the bottom of the window, 1 when its middle is at a third.
      const start = h
      const end = h / 3 - box.height / 2
      const p = Math.max(0, Math.min(1, (start - box.top) / (start - end)))
      element.style.scale = (SMALL + (LARGE - SMALL) * p).toFixed(3)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    draw()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [reduced])

  return (
    <div className="ek">
      <Float className="ek-float">
        <div ref={offer} className="ek-offer">
          {computer ? (
            // A computer (Thor 15/11): the offer turns into the one QR code for both stores,
            // as the store pills turn into theirs, instead of opening a store's web page.
            <span className="sp-slot">
              <PillQr code={{ src: qrImage('energi'), alt: QR.alt, title: QR.title, label: QR.alt }} variant="energi" className="ek-link" card={{ width: 210, height: 273 }}>
                <OfferBody />
              </PillQr>
            </span>
          ) : (
            <>
              {/* The visitor's own store (data-platform): Google Play on Android, else the App Store. */}
              <StoreLink store="appstore" position="energi" className="ek-link for-appstore">
                <OfferBody />
              </StoreLink>
              <StoreLink store="play" position="energi" className="ek-link for-play">
                <OfferBody />
              </StoreLink>
            </>
          )}
        </div>
      </Float>
    </div>
  )
}

// Until 31 December 2026 the 3 free months with the time left (useDecemberOffer), else the first
// month free.
function OfferBody() {
  const left = useDecemberOffer()
  return (
    <>
      <span className="ek-mark">
        <ServiceIcon name="energi" size={24} />
      </span>
      <span className="ek-text">
        <span className="ek-title">{ENERGI_OFFER.title}</span>
        {left ? (
          <span className="ek-line">
            <span>{DECEMBER_OFFER.ends}</span> <OfferTimeText left={left} />
          </span>
        ) : (
          <span className="ek-line">{ENERGI_OFFER.line}</span>
        )}
        <span className="ek-fine">{left ? DECEMBER_OFFER.fine : ENERGI_OFFER.fine}</span>
      </span>
      <span className="ek-go" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="m9.5 6 6 6-6 6" />
        </svg>
      </span>
      <span className="ek-badge">{left ? DECEMBER_OFFER.badge : ENERGI_OFFER.badge}</span>
    </>
  )
}

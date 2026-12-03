'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { qrImage } from '@/lib/store-links'
import { DECEMBER_OFFER, ENERGI_OFFER, QR } from './copy'
import { keepBrands } from './brand'
import OfferClock from './OfferClock'
import ServiceIcon from './ServiceIcon'
import { useDecemberOffer } from './useDecemberOffer'

// Altid Energi's first month free as a slim card on the right (Thor 13/11), with the app's one
// QR code, since the offer is had by becoming a customer through Altid Hjem. It comes in as the
// Energi card's floating "Bliv kunde" offer starts to leave the top of the window, and goes as
// soon as the "Hent appen" buttons in the steps come up into view, and so also once the reader
// is past them. Computers only, and only in the free strip right of the colour blocks (CSS), so
// it never covers them. All its words are the offer's and the QR card's own. Until 31 December
// 2026 it carries the 3 free months and their countdown instead of the first month free
// (useDecemberOffer).

/** The floating offer. It sits in the Energi card's fixed phone and is seen through that card's
 * clip, so it starts to leave the window when the card's bottom edge passes its own bottom. */
const OFFER = '.ek'
const CARD = '#energi'
/** The steps' store buttons whose arrival sends it away. */
const BUTTONS = '[data-b="steps"] .st-pills'
/** Where the card is shown at all (the CSS for .es): only then is the scroll watched. */
const SHOWN_ON = '(min-width: 1680px) and (hover: hover) and (pointer: fine)'

export default function EnergiSticky() {
  const [shown, setShown] = useState(false)
  const left = useDecemberOffer()

  useEffect(() => {
    const offer = document.querySelector(OFFER)
    const card = document.querySelector(CARD)
    const buttons = document.querySelector(BUTTONS)
    if (!offer) throw new Error(`EnergiSticky needs ${OFFER} on the page`)
    if (!card) throw new Error(`EnergiSticky needs ${CARD} on the page`)
    if (!buttons) throw new Error(`EnergiSticky needs ${BUTTONS} on the page`)
    const wide = window.matchMedia(SHOWN_ON)
    let frame = 0
    const read = () => {
      frame = 0
      const leaving = card.getBoundingClientRect().bottom < offer.getBoundingClientRect().bottom
      const buttonsReached = buttons.getBoundingClientRect().top < window.innerHeight
      setShown(leaving && !buttonsReached)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    let listening = false
    const watch = () => {
      if (wide.matches && !listening) {
        listening = true
        read()
        window.addEventListener('scroll', schedule, { passive: true })
        window.addEventListener('resize', schedule)
      } else if (!wide.matches && listening) {
        listening = false
        window.removeEventListener('scroll', schedule)
        window.removeEventListener('resize', schedule)
        setShown(false)
      }
    }
    watch()
    wide.addEventListener('change', watch)
    return () => {
      cancelAnimationFrame(frame)
      wide.removeEventListener('change', watch)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [])

  return (
    <aside className="es" data-shown={shown} aria-label={ENERGI_OFFER.title}>
      <span className="es-badge">{left ? DECEMBER_OFFER.side.badge : ENERGI_OFFER.badge}</span>
      <span className="es-mark">
        <ServiceIcon name="energi" size={20} />
      </span>
      <span className="es-title">{left ? keepBrands(DECEMBER_OFFER.side.title) : ENERGI_OFFER.title}</span>
      {left ? <OfferClock left={left} short /> : <span className="es-line">{ENERGI_OFFER.line}</span>}
      <span className="es-tile">
        <Image src={qrImage('side-offer')} alt={QR.alt} width={74} height={74} />
      </span>
      <span className="es-scan">{QR.title}</span>
      {left ? <span className="es-fine">{DECEMBER_OFFER.fine}</span> : null}
    </aside>
  )
}

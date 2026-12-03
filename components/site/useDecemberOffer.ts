'use client'

import { useSyncExternalStore } from 'react'
import { decemberOfferMinutesLeft, splitMinutes, type TimeLeft } from '@/lib/energi-offer'

// The time left of Altid Energi's December offer, or null when it is over. The server always says
// null: a page saved or cached in December must not promise 3 months in January, so the HTML
// carries the standing offer and the browser's own clock brings the December one in.

// The snapshot only changes once a minute, so looking every second draws nothing extra and lets a
// laptop woken after midnight put the old offer away at once.
function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 1000)
  return () => window.clearInterval(timer)
}
const read = () => decemberOfferMinutesLeft(Date.now())
const onServer = () => 0

export function useDecemberOffer(): TimeLeft | null {
  const minutes = useSyncExternalStore(subscribe, read, onServer)
  return minutes === 0 ? null : splitMinutes(minutes)
}

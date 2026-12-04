'use client'

import { useSyncExternalStore } from 'react'
import { decemberOfferSecondsLeft, splitSeconds, type TimeLeft } from '@/lib/energi-offer'

// The time left of Altid Energi's December offer, or null when it is over. The server always says
// null: a page saved or cached in December must not promise 3 months in January, so the HTML
// carries the standing offer and the browser's own clock brings the December one in.

// The snapshot changes once a second. Looking four times a second draws nothing extra and keeps
// the figures even: a timer of one second drifts and would now and then skip one.
function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 250)
  return () => window.clearInterval(timer)
}
const read = () => decemberOfferSecondsLeft(Date.now())
const onServer = () => 0

export function useDecemberOffer(): TimeLeft | null {
  const seconds = useSyncExternalStore(subscribe, read, onServer)
  return seconds === 0 ? null : splitSeconds(seconds)
}

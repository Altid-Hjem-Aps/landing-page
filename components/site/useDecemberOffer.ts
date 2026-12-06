'use client'

import { useSyncExternalStore } from 'react'
import { DECEMBER_OFFER_ENDS, decemberOfferSecondsLeft, splitSeconds, type TimeLeft } from '@/lib/energi-offer'

// The time left of Altid Energi's December offer, or null when it is over. The server says null by
// default: a page saved or cached in December must not promise 3 months in January, so the HTML
// carries the standing offer and the browser's own clock brings the December one in. A page
// rendered for each request (the Meta ads' page, /december) passes the server's own seconds left,
// so its first paint already shows the offer the visitor came for. From then on the server's time
// wins only where it ends the offer sooner: a visitor whose clock is behind is never promised 3
// months in January, and a page fetched before midnight and opened after it (an in-app browser
// can load an ad's page ahead of the tap) cannot stretch the offer either.

/** A visitor's clock this far behind the server's is taken as right: the time the page took to arrive. */
const SKEW_TOLERANCE_MS = 120_000

/** How far the server's clock is ahead of the visitor's, in ms (never negative); set once, from
 * the first page rendered on the server that this visit hydrates. Null until then, and on pages
 * that pass none. */
let skew: number | null = null

function settle(serverSeconds: number) {
  if (skew !== null) return
  const own = Date.now()
  if (serverSeconds === 0) {
    // The server says it is over: if this clock still says December, move it to the deadline.
    skew = own < DECEMBER_OFFER_ENDS ? DECEMBER_OFFER_ENDS - own : 0
    return
  }
  const serverNow = DECEMBER_OFFER_ENDS - serverSeconds * 1000
  skew = serverNow - own > SKEW_TOLERANCE_MS ? serverNow - own : 0
}

/** Seconds left by the visitor's clock, corrected by the server's when the page passed it. */
function secondsLeft(serverSeconds: number | undefined): number {
  if (serverSeconds !== undefined) settle(serverSeconds)
  return decemberOfferSecondsLeft(Date.now() + (skew ?? 0))
}

// The snapshot changes once a second. Looking four times a second draws nothing extra and keeps
// the figures even: a timer of one second drifts and would now and then skip one.
function subscribe(onChange: () => void) {
  const timer = window.setInterval(onChange, 250)
  return () => window.clearInterval(timer)
}

/** `serverSeconds`: the server's seconds left for a page rendered per request; leave it out where
 * the HTML may be cached. */
export function useDecemberOffer(serverSeconds?: number): TimeLeft | null {
  const seconds = useSyncExternalStore(
    subscribe,
    () => secondsLeft(serverSeconds),
    () => serverSeconds ?? 0,
  )
  return seconds === 0 ? null : splitSeconds(seconds)
}

/** Only whether the offer still runs: a component that does not show the countdown re-renders
 * once, when the offer ends, instead of every second. */
export function useDecemberOn(serverSeconds?: number): boolean {
  return useSyncExternalStore(
    subscribe,
    () => secondsLeft(serverSeconds) > 0,
    () => (serverSeconds ?? 0) > 0,
  )
}

/** For tests: forget the server's clock, as a new visit would. */
export function resetDecemberClock() {
  skew = null
}

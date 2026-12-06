'use client'

import { createContext, createElement, useContext, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react'

// The Meta ad this visit to the December page came from (lib/store-links.ts decemberAdCode). The
// server reads it from the request's utm_content (app/december/page.tsx renders per request) and
// hands it down here, so the first HTML already links with it. The browser keeps the last one in
// memory for the page's life, kept defensively for a move within the site back to the bare
// address (nothing on the site links there today). An address naming a source that is no ad of ours
// (another utm_content) ends it. Every store link on the page must sit inside DecemberAdProvider:
// outside it the links read the visit's ad and are never told when it changes.
// Nothing is stored in the browser (no cookie, no storage): the site stores
// nothing without consent beyond what it needs to work. The code goes only into the Google Play
// link and the cookie-free store-tap count.

/** The last ad the server read on this page load. */
let visitAd: string | null = null

/** The ad code for this visit, or null when the page was opened without one of ours: what the
 * store-tap count sends, the same value the links show once the page has woken up. */
export function readDecemberAd(): string | null {
  return visitAd
}

/** For tests: a new page load. */
export function resetDecemberAd() {
  visitAd = null
}

const noChange = () => () => {}

/** What the server read from the request: the ad code, or null, and whether the address named a
 * source at all (utm_content), so a bare address keeps the visit's ad and any other source ends it. */
const ServerAd = createContext<{ ad: string | null; named: boolean }>({ ad: null, named: false })

export function DecemberAdProvider({ ad, named, children }: { ad: string | null; named: boolean; children: ReactNode }) {
  // The request's answer is the visit's before the page is painted awake, so no tap can come
  // before it and the count and the links agree. It must stay a layout effect: a plain effect runs
  // after paint, and a tap in between would count without the ad the link carries.
  useLayoutEffect(() => {
    if (named) visitAd = ad
  }, [ad, named])
  return createElement(ServerAd.Provider, { value: { ad, named } }, children)
}

/** The ad code for the December page's links, null on every other page: the request's whenever its
 * address named a source, else the visit's. */
export function useDecemberAd(onDecemberPage: boolean): string | null {
  const server = useContext(ServerAd)
  return useSyncExternalStore(
    noChange,
    () => (onDecemberPage ? (server.named ? server.ad : visitAd) : null),
    () => (onDecemberPage ? server.ad : null),
  )
}

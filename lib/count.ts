import type { SiteCount, SiteCountProps } from '@/lib/site-counts'

// An anonymous count from the browser (lib/site-counts.ts says what may be counted and why).
// sendBeacon outlives a navigation and never holds up the page; the server answers and logs
// whatever it refuses.
// A December page visit may also carry the Meta ad it came from (lib/site-counts.ts parseSiteCount).
export function countEvent<E extends SiteCount>(event: E, props: SiteCountProps<E> & (E extends 'Page Visited' ? { ad?: string } : unknown)) {
  navigator.sendBeacon?.('/api/forside/count', new Blob([JSON.stringify({ event, props })], { type: 'application/json' }))
}

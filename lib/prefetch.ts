// No imports: proxy.ts runs this on every NPS mail link, and the mail-link and QR routes use it
// too, so it must not pull in the database client (lib/db) or anything else with it.

/** A browser fetching a page ahead of a tap (Chrome or Safari prefetch, a Chrome prerender) says
 * so in Sec-Purpose or Purpose. */
export function isPrefetch(headers: Headers): boolean {
  const purpose = `${headers.get('sec-purpose') ?? ''} ${headers.get('purpose') ?? ''}`.toLowerCase()
  return purpose.includes('prefetch') || purpose.includes('prerender')
}

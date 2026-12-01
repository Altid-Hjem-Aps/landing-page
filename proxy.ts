import { NextResponse, type NextRequest } from 'next/server'
import {
  NPS_COOKIE,
  NPS_COOKIE_MARK,
  NPS_COOKIE_MARK_OPTIONS,
  NPS_COOKIE_MAX_AGE,
  NPS_COOKIE_OPTIONS,
  NPS_DEAD_LINK_FRAGMENT,
  isTokenShape,
  newNpsLinkId,
  npsLinkCookie,
  parseScore,
} from '@/lib/nps'
import { isPrefetch } from '@/lib/prefetch'

// The NPS links in news mail n1: https://www.altidhjem.dk/anbefal/<n>?t=<token>.
//
// Moves the token, with the number tapped and a new link id for this tap, into an httpOnly cookie
// and answers 303 to /anbefal/<n>#<link id>, with no query. The page sends the id from its URL
// fragment with every call, and the routes refuse any other: a tab that has not answered yet
// (a background tab, or one waiting to be shown) cannot answer with the token of a later tap on
// this device, which may be another person's mail with the same number (lib/nps.ts, NPS_COOKIE).
//
// It records NOTHING: corporate mail scanners (Safe Links, Proofpoint) open every link in a mail
// before a person does, so a GET that recorded the score would answer for them. The page records
// the answer from the browser (POST /api/nps/answer), which a scanner that only fetches never
// runs, and only the number in the cookie (lib/nps.ts, NPS_COOKIE). Same split as /api/bekraeft
// (the consent link).
//
// The token leaves the address bar so the page's own URL never carries it: Amplitude autocapture
// sends page views with the URL, and the page's referrer headers would too. It does not keep the
// token out of every log: the first request, the one this proxy answers, still carries ?t=, so it
// sits in Vercel's request logs, in the browser history entry of that request, and in Resend's
// click log if click tracking is on for the mail.
//
// The page cannot do this itself: a page and a route handler cannot share /anbefal/<n>, and a page
// cannot set cookies.

export function proxy(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('t')
  if (token === null || (req.method !== 'GET' && req.method !== 'HEAD')) return NextResponse.next()

  // Every tap on a link with a token goes back to the path alone, so the token never stays in the
  // URL, not even on a 404 for a score that is not 0 to 10. A prefetch gets no page at all (below).
  const to = (fragment: string) => {
    const res = NextResponse.redirect(new URL(`${req.nextUrl.pathname}${fragment}`, req.nextUrl.origin), 303)
    // A cached 303 with Set-Cookie would hand one person's token to the next visitor.
    res.headers.set('Cache-Control', 'private, no-store')
    res.headers.set('Referrer-Policy', 'no-referrer')
    return res
  }

  // A browser fetching the link ahead of a tap (Chrome or Safari prefetch, a prerender) is not a
  // tap: no cookie, so it never replaces the cookie of a real tap on this device. Nor a redirect:
  // a prefetched 303 to the bare path, used for the real tap later, would land the person on a
  // page with no link id and no cookie ("Tryk på tallet i mailen igen"). A 503 with no Location,
  // no Set-Cookie and no-store is a prefetch the browser throws away (Chrome discards any
  // prefetch or prerender that is not a 2xx; a 204 would be a 2xx it might keep and hand to the
  // tap as "no content"), so the real tap comes through here as a tap. Same rule as the other
  // mail-link entries (app/m/[mail]/[link]/route.ts, app/qr/route.ts): a prefetch is never a tap.
  if (isPrefetch(req.headers)) {
    return new NextResponse(null, { status: 503, headers: { 'Cache-Control': 'private, no-store' } })
  }

  const score = parseScore(req.nextUrl.pathname.slice('/anbefal/'.length))
  if (score === null) return to('')

  if (!isTokenShape(token)) {
    console.error('anbefal: refused a mangled NPS token')
    // The person clicked THIS dead link: expire a cookie from an earlier mail, so the page never
    // answers for the old token, and say the link no longer works (#dead). "Tap the number in the
    // mail again" would only send them back through the same mangled link.
    const res = to(`#${NPS_DEAD_LINK_FRAGMENT}`)
    res.cookies.set(NPS_COOKIE, '', { ...NPS_COOKIE_OPTIONS, maxAge: 0 })
    return res
  }

  // Every tap is a new link id, also a ?t= URL opened again from the browser history: the person
  // chose that number again, so it is stored again (lib/nps.ts, NPS_COOKIE).
  // Decided: the token is the member's signed one-click link, as in any NPS tool, so whoever holds
  // the mail can answer for that member: a forwarded n1 lets the recipient change the score (the
  // last answer wins), write a comment, or tap the store (which skips the member's n1t). Accepted;
  // tying a token to the first device that answers would be an API change.
  const link = newNpsLinkId()
  const res = to(`#${link}`)
  res.cookies.set(NPS_COOKIE, npsLinkCookie(score, token, link), { ...NPS_COOKIE_OPTIONS, maxAge: NPS_COOKIE_MAX_AGE })
  // The page cannot read the httpOnly cookie, so it reads this mark to tell a browser that keeps
  // no cookies from a lost tap (lib/nps.ts, NPS_COOKIE_MARK).
  res.cookies.set(NPS_COOKIE_MARK, '1', { ...NPS_COOKIE_MARK_OPTIONS, maxAge: NPS_COOKIE_MAX_AGE })
  return res
}

// Only a link from the mail (with ?t=) runs the proxy: a plain /anbefal/<n> load, a reload or
// the page's own navigation skip it.
export const config = {
  matcher: [{ source: '/anbefal/:n', has: [{ type: 'query', key: 't' }] }],
}

import { isIPv6 } from 'node:net'
import { NextResponse, type NextRequest } from 'next/server'
import { overHourlyLimit, readCappedBody } from '@/lib/anonymous-count.server'
import { ipRateKey } from '@/lib/mail-links'
import { NPS_ANSWERED_COOKIE, NPS_COOKIE, NPS_ERROR, NPS_UPSTREAM_TIMEOUT_MS, jsonField, parseAnsweredLinks, parseNpsLinkCookie } from '@/lib/nps'
import { clientIp } from '@/lib/referral'

// What app/api/nps/answer, comment and store-click share: reading the request, the per-IP limit,
// and the call to the Hjem API's public NPS endpoints (POST /api/nps/answer, comment and
// store-click, each taking the mail link's token; the Hjem API limits each token itself).

/** The Hjem API, from NEXT_PUBLIC_API_URL (the variable app/api/waitlist/route.ts reads). Read
 * per call, so a test can point it elsewhere. Throws when it is not set, like the site's other
 * required server variables (lib/resend.ts, lib/amplitude.server.ts): never a silent default to
 * production from a preview or a test. */
function hjemApiUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL
  if (!url) throw new Error('NEXT_PUBLIC_API_URL is not set')
  return url
}

/** The Hjem API's answer to one call: its status, and its body as JSON (null when the body is
 * empty or not JSON). */
export type HjemNpsReply = { status: number; ok: boolean; body: unknown }

/** POST {HJEM_API}/api/nps/<endpoint> with a JSON body, and its answer with the body read. Rejects
 * when NEXT_PUBLIC_API_URL is not set, when the API cannot be reached, when it answers with a
 * redirect (redirect: 'error', so the token in the body never follows a Location anywhere), or
 * when it has not answered AND sent its whole body within NPS_UPSTREAM_TIMEOUT_MS (a timer, not
 * AbortSignal.timeout, so the test clock can run it): the body is read inside the same window, so
 * an API that sends its headers and then stalls is a failure too, never a route that waits on it. */
async function postHjemNps(endpoint: 'answer' | 'comment' | 'store-click', body: Record<string, unknown>): Promise<HjemNpsReply> {
  const url = `${hjemApiUrl()}/api/nps/${endpoint}`
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(new Error(`the Hjem API did not answer within ${NPS_UPSTREAM_TIMEOUT_MS} ms`)),
    NPS_UPSTREAM_TIMEOUT_MS,
  )
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    })
    // fetch errors the body stream once the signal aborts, but a body that never settles must
    // not outlive the timer either way: the read races the abort.
    const text = await new Promise<string>((resolve, reject) => {
      if (controller.signal.aborted) return reject(controller.signal.reason)
      controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true })
      res.text().then(resolve, reject)
    })
    return { status: res.status, ok: res.ok, body: parseJson(text) }
  } finally {
    clearTimeout(timer)
  }
}

/** A body as JSON, or null when it is empty or not JSON: the callers treat a body without the
 * fields they need as a broken contract (a logged 502), whatever the reason. */
function parseJson(text: string): unknown {
  if (text === '') return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function npsAnswer(status: number, body?: Record<string, unknown>): NextResponse {
  const headers = { 'Cache-Control': 'no-store' }
  return body ? NextResponse.json(body, { status, headers }) : new NextResponse(null, { status, headers })
}

/** The Hjem API's refusals the page has a state for, by status and the code in its body
 * ({error: <code>}), each with the site's code (lib/nps.ts NPS_ERROR): 400 invalid_score /
 * invalid_comment / comment_too_long, 404 unknown_token (the page shows "Linket virker ikke
 * længere"), 409 not_answered, 409 score_changed (the comment carries another number than the one
 * the Hjem API now holds for the token, and that number was not answered in the last 60 minutes:
 * the person answered again since), 409 busy (the Hjem API
 * met another write for the token on each of its 5 tries and wrote nothing: passed on as a 409,
 * so the page offers "Prøv igen" by its code, never the dead-link or relink card), 429
 * too_many_requests (the per-token limit). One list for the three routes: the store tap no longer
 * gets score_changed (the Hjem API records it with the number sent), and it stays here because
 * the comment still gets it and a store tap's refusal is only logged on the page either way. The
 * code is checked too, so a 404 from a route the API does not have, or the bare 429 of its per-IP
 * limiter, is not mistaken for a dead link or the person's own tries: those and anything else are
 * a 502, and logged. */
const REFUSALS: Readonly<Record<number, Readonly<Record<string, string>>>> = {
  400: { invalid_score: NPS_ERROR.invalid, invalid_comment: NPS_ERROR.invalid, comment_too_long: NPS_ERROR.invalid },
  404: { unknown_token: NPS_ERROR.unknownToken },
  409: { not_answered: NPS_ERROR.notAnswered, score_changed: NPS_ERROR.scoreChanged, busy: NPS_ERROR.busy },
  429: { too_many_requests: NPS_ERROR.tooManyRequests },
}

function relayRefusal(route: string, upstream: HjemNpsReply): NextResponse {
  const { status } = upstream
  // A refusal without a JSON body (a bare 429 or 404) is not one the page has a state for: it
  // falls through to the 502 below with the status in the log.
  const raw = jsonField(upstream.body, 'error')
  const code = typeof raw === 'string' ? raw : undefined
  const codes = Object.hasOwn(REFUSALS, status) ? REFUSALS[status] : undefined
  if (codes && code !== undefined && Object.hasOwn(codes, code)) {
    if (status !== 404) console.warn(`${route}: the Hjem API answered ${status} ${code}`)
    return npsAnswer(status, { error: codes[code] })
  }
  console.error(`${route}: the Hjem API answered ${status}${code === undefined ? '' : ` ${code}`}`)
  return npsAnswer(502, { error: NPS_ERROR.upstream })
}

/** The Hjem API could not be reached: logged, and a 502 for the page. fetch's own failures are
 * all "fetch failed", so the log adds the cause it carries ("unexpected redirect" for a redirect,
 * a connection error, and so on). */
function relayFailure(route: string, e: unknown): NextResponse {
  console.error(`${route}: the Hjem API could not be reached`, failureText(e))
  return npsAnswer(502, { error: NPS_ERROR.upstream })
}

function failureText(e: unknown): unknown {
  if (!(e instanceof Error)) return e
  return e.cause instanceof Error ? `${e.message} (${e.cause.message})` : e.message
}

/**
 * One call to the Hjem API's NPS endpoint, as every NPS route makes it: `upstream` is its 2xx
 * answer, body already read. Anything else is already the page's answer in
 * `refusal`: the Hjem API could not be reached or did not answer in time (502, logged), or it
 * refused (passed on by code, or a logged 502, as REFUSALS says). The log lines never carry the
 * request body, so a comment never reaches the logs.
 */
export async function callHjemNps(
  route: string,
  endpoint: 'answer' | 'comment' | 'store-click',
  body: Record<string, unknown>,
): Promise<{ upstream: HjemNpsReply } | { refusal: NextResponse }> {
  let upstream: HjemNpsReply
  try {
    upstream = await postHjemNps(endpoint, body)
  } catch (e) {
    return { refusal: relayFailure(route, e) }
  }
  if (!upstream.ok) return { refusal: relayRefusal(route, upstream) }
  return { upstream }
}

/** Calls per IP (an IPv6 address: its /64) and hour on each route. Only a ceiling against a flood
 * of made-up tokens: a carrier's CGNAT, iCloud Private Relay or an office can put many members
 * behind one address, and the Hjem API already limits each mail link's token (30 calls an hour,
 * the three routes together). The table only sees a keyed hash. */
const NPS_REQUESTS_PER_IP_PER_HOUR = 1000

/** What the per-IP limit counts: an IPv4 address as it is, an IPv6 address by its /64 (one
 * home or phone gets a whole /64, so the full address would let one device count as many). An
 * IPv4-mapped IPv6 address counts as its IPv4 address. Anything else (no IP, not an IP) as it is. */
export function rateLimitSubject(ip: string | null): string | null {
  if (ip === null || !isIPv6(ip)) return ip
  const addr = ip.split('%')[0].toLowerCase()
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(addr)
  if (mapped) return mapped[1]
  // An embedded IPv4 tail fills the last two groups, so it never reaches the first four.
  const groups = (part: string) => (part === '' ? [] : part.split(':').flatMap((g) => (g.includes('.') ? ['0', '0'] : [g])))
  let all: string[]
  if (addr.includes('::')) {
    const [head, tail] = addr.split('::')
    const h = groups(head)
    const t = groups(tail)
    all = [...h, ...Array<string>(8 - h.length - t.length).fill('0'), ...t]
  } else {
    all = groups(addr)
  }
  return `${all
    .slice(0, 4)
    .map((g) => parseInt(g, 16).toString(16))
    .join(':')}::/64`
}

/**
 * The page's `score` against the number tapped in the mail (the cookie): 400 when it is not a whole
 * number from 0 to 10, 409 other-number when it is another number. Only the number tapped is
 * stored, and a comment or a store tap lands on that answer only: another bare /anbefal/<n>
 * opened without the token (history, autocomplete, a link from another site), or a tab left open
 * from an earlier tap in the mail, would otherwise overwrite the answer or write onto another one.
 * Answers the refusal, or null when the score is the tapped one.
 */
function refuseOtherNumber(score: unknown, linkScore: number): NextResponse | null {
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 10) {
    return npsAnswer(400, { error: NPS_ERROR.invalid })
  }
  if (score !== linkScore) return npsAnswer(409, { error: NPS_ERROR.otherNumber })
  return null
}

/** The page's `link` (the id in its URL fragment, lib/nps.ts NPS_COOKIE) against the cookie's:
 * 400 when it is missing, 409 other-number when the cookie now holds another tap's link (someone
 * tapped a number in a mail on this device since, maybe another person with their own token).
 * Answers the refusal, or null when it is the same link. */
function refuseOtherLink(link: unknown, cookieLink: string): NextResponse | null {
  if (typeof link !== 'string' || link === '') return npsAnswer(400, { error: NPS_ERROR.invalid })
  if (link !== cookieLink) return npsAnswer(409, { error: NPS_ERROR.otherNumber })
  return null
}

/** A request every NPS route may pass on, from the cookies: the mail's token, the number tapped
 * in the mail (the body's score is that number), the tap's link id (the body's link is that id),
 * all from NPS_COOKIE, the link ids NPS_ANSWERED_COOKIE lists (parsed once, here), and whether
 * the answer for this link id is already stored (it is among them). Plus the parsed body. */
type NpsRequest = { token: string; score: number; linkId: string; answeredLinks: string[]; answered: boolean; body: Record<string, unknown> }

/**
 * The checks every NPS route makes before it calls the Hjem API: a JSON body (a cross-site form
 * cannot send one without a CORS preflight, which these routes never grant) of at most
 * `maxBytes`, the mail link's cookie, the per-IP limit, and the body's `score` and `link` against
 * the cookie's number and link id (refuseOtherNumber, refuseOtherLink). Answers the refusal
 * itself, or hands back what the cookie holds (NpsRequest) and the parsed body.
 */
export async function readNpsRequest(req: NextRequest, route: string, maxBytes: number): Promise<NpsRequest | NextResponse> {
  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') return npsAnswer(415)
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) return npsAnswer(413)
  const text = await readCappedBody(req, maxBytes)
  if (text === null) return npsAnswer(413)

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return npsAnswer(400, { error: NPS_ERROR.invalid })
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return npsAnswer(400, { error: NPS_ERROR.invalid })
  const fields = body as Record<string, unknown>

  // No cookie: the page was opened without the mail's link, or the cookie ran out. The page
  // shows the relink state: a new tap on the number in the mail fixes it (unlike 404
  // unknown-token, a token the Hjem API does not know, which shows the dead-link state).
  const link = parseNpsLinkCookie(req.cookies.get(NPS_COOKIE)?.value ?? '')
  if (!link) return npsAnswer(401, { error: NPS_ERROR.noToken })

  // Throws without REFERRAL_IP_SALT: a 500, never an unlimited route.
  //
  // Fails closed, like the site's other limited routes: when the limit cannot be checked
  // (Supabase down or slow), the call is refused with a logged 502 and the page offers "Prøv
  // igen". Deliberately no fail-open: a route that waved calls through whenever the limiter
  // failed would hide the outage behind answers that look fine, and would drop the only ceiling
  // against a flood of made-up tokens exactly when the limiter is down.
  const rateKey = ipRateKey(route, rateLimitSubject(clientIp(req.headers)), process.env.REFERRAL_IP_SALT)
  try {
    if (await overHourlyLimit(rateKey, NPS_REQUESTS_PER_IP_PER_HOUR)) {
      console.warn(`${route}: over the per-IP limit`)
      return npsAnswer(429, { error: NPS_ERROR.tooManyRequests })
    }
  } catch (e) {
    console.error(`${route}: rate limit unavailable`, e instanceof Error ? e.message : e)
    return npsAnswer(502, { error: NPS_ERROR.upstream })
  }

  // A tab left open from an earlier tap in the mail, or from another person's mail on this
  // device: 409 other-number, never onto another answer.
  const refused = refuseOtherNumber(fields.score, link.score) ?? refuseOtherLink(fields.link, link.link)
  if (refused) return refused
  const answeredLinks = parseAnsweredLinks(req.cookies.get(NPS_ANSWERED_COOKIE)?.value ?? '')
  return { token: link.token, score: link.score, linkId: link.link, answeredLinks, answered: answeredLinks.includes(link.link), body: fields }
}

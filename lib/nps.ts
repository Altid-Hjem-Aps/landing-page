import { APP_STORE_REVIEW_APP_URL, PLAY_STORE_URL } from '@/lib/store-links'

// The NPS question in news mail n1 (sent from Dec 2026, answers stored by the Hjem API in
// nps_response): "Hvor sandsynligt er det, at du vil anbefale Altid Hjem?" with one link per number,
// https://www.altidhjem.dk/anbefal/<n>?t=<token>. proxy.ts moves the token into a cookie, the page
// (app/anbefal/[n]) records the answer from the browser, and app/api/nps/* pass it on to the Hjem
// API. Browser safe: no node imports, so the page's client component can use it.

/** The httpOnly cookie that carries the mail link: `<score>.<token>.<link>`, the number tapped,
 * the mail's token and the tap's link id (newNpsLinkId). Scoped to /api/nps, the only path that
 * reads it: the page itself never needs the token, and a narrower path keeps it out of every other
 * request. Only proxy.ts writes it (set on a tap, expired on a mangled link); every writer of it
 * and of NPS_ANSWERED_COOKIE uses NPS_COOKIE_OPTIONS.
 *
 * The score rides along so only the number the person tapped in the mail can be stored: a later
 * visit to another bare /anbefal/<n>, without the token (history, autocomplete, a link from
 * another site), sends its own score, which the answer route refuses instead of overwriting the
 * answer. That covers the bare URL only: a ?t= URL opened again from the history or autocomplete
 * goes through proxy.ts like a tap in the mail, and counts as a new tap (the person chose that
 * number again), so its number is stored.
 *
 * The link id rides along so a page answers, comments and taps the store only for the tap that
 * opened it: proxy.ts puts the same id in the page's URL fragment (/anbefal/<n>#<link>), the page
 * sends it with every call, and the routes refuse any other (409 other-number). The number alone
 * cannot tell two people apart on one device who both tapped the same number in their own mails:
 * a tab of the first, still waiting to be shown, would otherwise answer with the second's token. */
export const NPS_COOKIE = 'nps_link'

/** The httpOnly cookie that lists the link ids whose answer the Hjem API has stored, written by
 * the answer route (app/api/nps/answer) only: `<link>.<link>...`, the newest last, at most
 * NPS_ANSWERED_MAX_LINKS of them (33 bytes each). Each tap stores its answer once: a reloaded or
 * restored tab of the same tap must never send its number again, as it would overwrite a newer
 * answer given on another device. A new tap in the mail is a new link id, so tapping a number
 * again does store it.
 *
 * A cookie of its own, not a mark on NPS_COOKIE: the answer route would have to write NPS_COOKIE
 * back from its request, and a late answer for an earlier tap would then overwrite the cookie a
 * newer tap set in the meantime, so the newer tap's page got 409 other-number. */
export const NPS_ANSWERED_COOKIE = 'nps_answered'

/** The cookie the page reads to know the browser kept this tap's cookies: proxy.ts sets it next
 * to NPS_COOKIE on every tap, with the value 1 and nothing else (never the token or the link id).
 * Not httpOnly, so the page's script can read it; path /anbefal, the page's own path, the only
 * one that reads it.
 *
 * A missing mark does NOT mean the browser keeps no cookies: the page may be open in another
 * browser than the one the tap's 303 set it in (Gmail's in-app browser, then "Open in Safari";
 * Handoff to another device), or the cookies were cleared or ran out since. So a page opened from
 * a tap (a link id in its fragment) that finds no mark writes a short-lived probe cookie
 * (NPS_COOKIE_PROBE) and reads it back. Only when the probe does not stick does the page say the
 * browser keeps no cookies, since "tap the number in the mail again" could never help there.
 * When it sticks, the page sends the answer as usual, and the answer route's 401 no-token (no
 * NPS_COOKIE in this browser) leads to "Tryk på tallet i mailen igen", which a new tap in this
 * browser fixes. */
export const NPS_COOKIE_MARK = 'nps_cookies'

/** The cookie the page writes, reads back and deletes at once to learn whether this browser keeps
 * cookies at all, when NPS_COOKIE_MARK is missing (above). Value 1, nothing else. */
export const NPS_COOKIE_PROBE = 'nps_probe'

/** The attributes of NPS_COOKIE_PROBE, as a document.cookie suffix: the page's own path, Secure
 * and SameSite=Lax like NPS_COOKIE_MARK, and a minute's life in case the delete is lost. */
export const NPS_COOKIE_PROBE_ATTRIBUTES = 'path=/anbefal; secure; samesite=lax'
export const NPS_COOKIE_PROBE_MAX_AGE = 60

/** The attributes of NPS_COOKIE_MARK (proxy.ts). */
export const NPS_COOKIE_MARK_OPTIONS = { httpOnly: false, secure: true, sameSite: 'lax', path: '/anbefal' } as const

/** Whether a `document.cookie` string holds the cookie `name` with the value 1. */
function hasCookieOne(cookies: string, name: string): boolean {
  return cookies.split(';').some((c) => c.trim() === `${name}=1`)
}

/** Whether a `document.cookie` string holds NPS_COOKIE_MARK. */
export function hasNpsCookieMark(cookies: string): boolean {
  return hasCookieOne(cookies, NPS_COOKIE_MARK)
}

/** Whether a `document.cookie` string holds NPS_COOKIE_PROBE. */
export function hasNpsCookieProbe(cookies: string): boolean {
  return hasCookieOne(cookies, NPS_COOKIE_PROBE)
}

/** How many answered link ids NPS_ANSWERED_COOKIE keeps: the oldest drop out first. */
export const NPS_ANSWERED_MAX_LINKS = 10

/** How long the cookies (NPS_COOKIE, NPS_ANSWERED_COOKIE, NPS_COOKIE_MARK) live: a person may leave the tab open and write the comment later. The
 * token itself only lets someone answer this one question. */
export const NPS_COOKIE_MAX_AGE = 7 * 24 * 60 * 60

/** The attributes of NPS_COOKIE and NPS_ANSWERED_COOKIE, the same for every writer (proxy.ts, the
 * answer route) on set and on expire: a delete under another path or without Secure silently
 * no-ops in the browser. Path /api/nps, the only path that reads them. */
export const NPS_COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/nps' } as const

/** The cookie's value for a tapped number, the mail's token and the tap's link id. */
export function npsLinkCookie(score: number, token: string, link: string): string {
  return `${score}.${token}.${link}`
}

/** The cookie's score, token and link id, or null when it is not `<0-10>.<token>.<link>`. A
 * base64url or hex token has no dot, so the dots split them. */
export function parseNpsLinkCookie(value: string): { score: number; token: string; link: string } | null {
  const parts = value.split('.')
  if (parts.length !== 3) return null
  const [rawScore, token, link] = parts
  const score = parseScore(rawScore)
  if (score === null || !isTokenShape(token) || !isNpsLinkId(link)) return null
  return { score, token, link }
}

/** The link ids in NPS_ANSWERED_COOKIE's value. Anything that is not a link id is left out, so a
 * cookie the route did not write marks nothing as answered. */
export function parseAnsweredLinks(value: string): string[] {
  return value.split('.').filter(isNpsLinkId).slice(-NPS_ANSWERED_MAX_LINKS)
}

/** NPS_ANSWERED_COOKIE's new value: the link ids it lists (parseAnsweredLinks) with `link` added
 * as the newest, once, and only the newest NPS_ANSWERED_MAX_LINKS kept. */
export function answeredLinksCookie(links: readonly string[], link: string): string {
  return [...links.filter((l) => l !== link), link].slice(-NPS_ANSWERED_MAX_LINKS).join('.')
}

/** The fragment proxy.ts sends a mail link with a mangled token to (/anbefal/<n>#dead): the page
 * shows "Linket virker ikke længere" at once, as a new tap on the same link can never work. */
export const NPS_DEAD_LINK_FRAGMENT = 'dead'

/** A new link id for one tap on a number in the mail: 16 random bytes as hex. Random, not derived
 * from the token: it sits in the page's URL fragment, which Amplitude's page views record (with
 * the visitor's consent), so it must not lead back to the member. It proves nothing on its own:
 * the routes only take it together with the httpOnly cookie that holds the same id. */
export function newNpsLinkId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** A link id as newNpsLinkId makes it: 32 lowercase hex characters. */
export function isNpsLinkId(link: string): boolean {
  return /^[0-9a-f]{32}$/.test(link)
}

/** The score in the page path, or null for anything that is not exactly 0 to 10 (no leading
 * zero, no sign, no decimals), so /anbefal/09 or /anbefal/1e1 is a 404 and never a score. */
export function parseScore(raw: string): number | null {
  return /^(?:[0-9]|10)$/.test(raw) ? Number(raw) : null
}

/** A token as the Hjem API mints it: 32 random bytes as hex or base64url. Only a shape check, so
 * a mangled link never plants a cookie; the Hjem API decides whether it is a real one. */
export function isTokenShape(token: string): boolean {
  return /^[A-Za-z0-9_-]{32,128}$/.test(token)
}

/** One field of a JSON body read as `unknown`, or undefined when the body is not an object. */
export function jsonField(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>)[key] : undefined
}

/** How long the NPS routes give the Hjem API before they tell the page it failed (502). */
export const NPS_UPSTREAM_TIMEOUT_MS = 8000

/** How long the page waits for the answer route, or the comment route, before it says it failed
 * and offers "Prøv igen": longer than NPS_UPSTREAM_TIMEOUT_MS, so the route's own 502 arrives
 * first. */
export const NPS_ANSWER_TIMEOUT_MS = 15000

/** The Amplitude event an NPS answer is counted with (app/api/nps/answer), besides the mail-link
 * tap: {score, band} of a person's FIRST answer only. The NPS figure comes from the Hjem API's
 * database (nps_response, the latest score per person), never from this event: someone who
 * answers again with another number changes the database, not Amplitude. Read the event as
 * "how many answered, and what they tapped first".
 *
 * Known gap: an answer the Hjem API stored but whose reply never reached the answer route (past
 * NPS_UPSTREAM_TIMEOUT_MS) is never counted here. The person is told it failed and taps "Prøv
 * igen", and the retry comes back firstAnswer: false, so neither call counts it. The database
 * figure stays right; Amplitude undercounts by those few.
 *
 * Answers are stored when the page opens (the approved flow), so anything that opens the page and
 * runs its script stores the number the link carries: an iOS Mail long-press preview of the link,
 * or a mail scanner that runs JavaScript in a browser that does not show itself as automated
 * (the page and the answer route turn away the ones that do). The Hjem API logs every answer and
 * counts the latest one that does not look like a mail scanner's (many different numbers within
 * seconds), or one a comment or store tap confirmed. A real tap a minute or more after such an
 * open decides the figure; a tap inside a scanner's run counts once the person comments or taps
 * Kopiér og bedøm, and without either the person's answer is left out of the figure. */
export const NPS_ANSWERED_EVENT = 'NPS Answered'

/** The `error` codes /api/nps/* answer the page with: one list for the routes (lib/nps.server.ts)
 * and the page (components/NpsAnswer.tsx), so the two cannot drift apart. */
export const NPS_ERROR = {
  /** 400: the body or the score is not what the route takes, or the Hjem API refused it as such. */
  invalid: 'invalid',
  /** 401: no mail-link cookie (the page was opened without the link, or the cookie ran out). */
  noToken: 'no-token',
  /** 404: the Hjem API does not know the token (a dead link). */
  unknownToken: 'unknown-token',
  /** 409: the page's number or link id is not the one in the cookie (another tap since). */
  otherNumber: 'other-number',
  /** 409: a comment or store tap before the Hjem API has the answer. */
  notAnswered: 'not-answered',
  /** 409: the answer for this tap's link id is already stored (NPS_ANSWERED_COOKIE says so), so
   * it is not sent again: the page shows it as stored. */
  answered: 'answered',
  /** 409: the Hjem API holds another number for the token than the one this page sends with the
   * words (the person answered again since, maybe on another device), so they are not put on the
   * newer answer. A new tap on the number in the mail lets them write to it. The store tap never
   * gets it: the Hjem API records the tap with the number the page sends. */
  scoreChanged: 'score-changed',
  /** 409: the Hjem API met another write for the same mail link at the same moment on each of its
   * 5 tries, and wrote nothing. Nothing is wrong with the link: the page offers "Prøv igen" for the
   * answer and keeps the words for Send; a store tap is only logged. */
  busy: 'busy',
  /** 429: past the per-IP limit here, or the Hjem API's per-token limit. */
  tooManyRequests: 'too-many-requests',
  /** 502: the Hjem API failed, could not be reached, or the rate limit could not be checked. */
  upstream: 'upstream',
} as const

/** The standard NPS bands: 0-6 detractor (kritiker), 7-8 passive, 9-10 promoter. */
export function npsBand(score: number): 'detractor' | 'passive' | 'promoter' {
  if (score <= 6) return 'detractor'
  if (score <= 8) return 'passive'
  return 'promoter'
}

export type Tone = 'red' | 'yellow' | 'green'

/** What the page shows for a score, as the Figma pages (12549:9659) draw it. Not the NPS band:
 * a 6 is a detractor, but gets the yellow page. */
export function pageCopy(score: number): { title: string; question: string; tone: Tone } {
  if (score <= 5) return { title: 'Åh nej!', question: 'Vi skal blive bedre. Hvordan bliver vi det?', tone: 'red' }
  if (score === 6) return { title: 'Tak for dit svar!', question: 'Vi skal blive bedre. Hvordan bliver vi det?', tone: 'yellow' }
  if (npsBand(score) !== 'promoter') return { title: 'Tak for dit svar!', question: 'Hvad mangler der, før du giver os et 10-tal?', tone: 'yellow' }
  return { title: `${score}-tusind tak!`, question: 'Hvad er det bedste ved Altid Hjem?', tone: 'green' }
}

/** The longest comment the Hjem API keeps (nps_response.comment is varchar(2000)), counted as
 * cleanNpsComment(...).length: UTF-16 code units, what both the comment route and the page count. */
export const COMMENT_MAX_LENGTH = 2000

/** A lone surrogate (half an emoji), or a whole pair, which is kept. */
const SURROGATES = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g

/** What the Hjem API's String.Trim() takes off the ends (.NET Char.IsWhiteSpace) and what
 * String.prototype.trim does, together: \s is trim's set, and U+0085 (NEL) is the one .NET adds.
 * trim's own extra, U+FEFF, goes too: a comment with no white space of either kind at its ends is
 * one the Hjem API's Trim() leaves as it is, so both sides count the same length. */
const EDGE_SPACE = /[\s\u0085]/

/** `s` without EDGE_SPACE at either end. A loop, not a regex with `+$`, which backtracks over a
 * long run of spaces in the middle of the words. */
function trimEnds(s: string): string {
  let start = 0
  let end = s.length
  while (start < end && EDGE_SPACE.test(s[start])) start++
  while (end > start && EDGE_SPACE.test(s[end - 1])) end--
  return s.slice(start, end)
}

/**
 * The comment as the comment route (app/api/nps/comment) passes it on, and as the page measures it
 * before Send: one function, so the page counts exactly what the route counts. A NUL is refused or
 * cut off by many databases, and a lone surrogate (half an emoji, cut by a paste) has no
 * UTF-8 form: NULs go, a lone surrogate becomes U+FFFD (what
 * String.prototype.toWellFormed does, written out because the page runs in browsers older than
 * it), and the ends are trimmed as the Hjem API trims them (EDGE_SPACE). Empty means no words.
 */
export function cleanNpsComment(raw: string): string {
  return trimEnds(raw.replaceAll('\u0000', '').replace(SURROGATES, (s) => (s.length === 2 ? s : '\uFFFD')))
}

/** Where "Kopiér og bedøm" goes: the App Store's write-a-review sheet, or the Play listing (Play
 * has no review deep link). */
export const APP_STORE_REVIEW_URL = APP_STORE_REVIEW_APP_URL
export const PLAY_REVIEW_URL = PLAY_STORE_URL

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { NextRequest } from 'next/server'
import { answeredLinksCookie, parseAnsweredLinks } from '@/lib/nps'

// /api/nps/answer, comment and store-click. Boundaries faked: the Hjem API (fetch), the Supabase
// rate limit, the Amplitude client and next/server's after(). Risks: the token not reaching the
// Hjem API, an unknown token not turning into the broken-link answer, a repeat answer counted
// again in Amplitude (only firstAnswer: true counts), the comment text reaching Amplitude, the
// Hjem API's 409 and 429 lost on the way to the page, or a route without a limit.

const tracked: Array<{ event: string; props: Record<string, unknown> }> = []
const trackMock = vi.fn(async (event: string, props: Record<string, unknown>) => {
  tracked.push({ event, props })
})
vi.mock('@/lib/amplitude.server', () => ({
  trackAnonymousServer: (event: string, props: Record<string, unknown>) => trackMock(event, props),
}))

let limited = false
const rateLimit = vi.fn(async (key: string, max: number, windowSeconds: number) => {
  void key
  void max
  void windowSeconds
  return limited
})
vi.mock('@/lib/db', () => ({
  checkRateLimitStrict: (key: string, max: number, windowSeconds: number) => rateLimit(key, max, windowSeconds),
}))

const afterTasks: Array<Promise<unknown>> = []
vi.mock('next/server', async () => {
  const actual = await vi.importActual<typeof import('next/server')>('next/server')
  return {
    ...actual,
    after: (task: () => Promise<unknown> | unknown) => {
      afterTasks.push(Promise.resolve().then(task))
    },
  }
})

const answerRoute = await import('@/app/api/nps/answer/route')
const commentRoute = await import('@/app/api/nps/comment/route')
const storeClickRoute = await import('@/app/api/nps/store-click/route')
const { rateLimitSubject } = await import('@/lib/nps.server')
const { proxy } = await import('@/proxy')
const { looksLikeCrawler } = await import('@/lib/referral')

const TOKEN = 'k3Zb9QxWq0sT2vYn8LmR4pJc6HdF1gAe5uIo7yKtXwE'
const OTHER_TOKEN = 'Zq7Wm2Xr9Tb4Kc1Vn8Ld5Hs3Gf6Jp0Ya-Ue_Io9yKtXwE'
/** The tap's link id, as proxy.ts puts it in the cookie and the page's URL fragment. */
const LINK = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const OTHER_LINK = '0f9e8d7c6b5a49382716f5e4d3c2b1a0'
const COMMENT_MAX = 2000
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

type Call = { url: string; body: Record<string, unknown> }
let calls: Call[] = []
let upstream: () => Promise<Response> = async () => new Response(null, { status: 204 })

/** The Hjem API's answer to POST /api/nps/answer, and its error body. */
const stored = (score: number, band: string, firstAnswer: boolean) => async () =>
  Response.json({ score, band, firstName: 'Lise', firstAnswer })
const apiError = (status: number, error: string) => async () => Response.json({ error }, { status })

function request(path: string, body: unknown, opts: { cookie?: string; ua?: string; type?: string; ip?: string } = {}) {
  const headers: Record<string, string> = {
    'content-type': opts.type ?? 'application/json',
    'user-agent': opts.ua ?? IPHONE,
    'x-forwarded-for': opts.ip ?? '203.0.113.7',
  }
  // The mail link's cookie as proxy.ts sets it: the number tapped (the body's score when it is
  // one, else 9), the token and the tap's link id.
  const score = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).score : undefined
  const tapped = typeof score === 'number' && Number.isInteger(score) && score >= 0 && score <= 10 ? score : 9
  const cookie = opts.cookie ?? `nps_link=${tapped}.${TOKEN}.${LINK}`
  if (cookie) headers.cookie = cookie
  return new NextRequest(`https://www.altidhjem.dk${path}`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

/** The page's answer: an object body gets the tap's link id unless the test sets its own. */
async function answer(body: unknown, opts?: Parameters<typeof request>[2]) {
  const sent = typeof body === 'object' && body !== null && !Array.isArray(body) ? { link: LINK, ...body } : body
  const res = await answerRoute.POST(request('/api/nps/answer', sent, opts))
  await Promise.all(afterTasks.splice(0))
  return res
}

beforeEach(() => {
  vi.stubEnv('REFERRAL_IP_SALT', 'test-only-salt')
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  tracked.length = 0
  trackMock.mockClear()
  rateLimit.mockClear()
  limited = false
  calls = []
  upstream = stored(9, 'promoter', true)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) })
      return upstream()
    }),
  )
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('POST /api/nps/answer', () => {
  it('sends the cookie token and the score to the Hjem API, and answers 204 with nothing the page does not read', async () => {
    const res = await answer({ score: 9 })
    expect(res.status).toBe(204)
    expect(await res.text()).toBe('')
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/answer', body: { token: TOKEN, score: 9 } }])
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('adds the link id to the answered cookie once the Hjem API has the answer, with the attributes proxy.ts sets the link cookie with, and never writes the link cookie', async () => {
    const res = await answer({ score: 9 })
    const cookie = res.headers.get('set-cookie') ?? ''
    expect(cookie).toMatch(new RegExp(`^nps_answered=${LINK};`))
    expect(cookie).not.toContain('nps_link')
    expect(cookie).not.toContain(TOKEN)
    expect(cookie).toContain('Path=/api/nps')
    expect(cookie).toMatch(/Max-Age=604800/)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/Secure/i)
    expect(cookie).toMatch(/SameSite=lax/i)
    expect(cookie).not.toContain('Lise')
  })

  it('refuses a second answer for the same tap (409 answered) without calling the Hjem API, so a reloaded or restored tab never overwrites a newer answer', async () => {
    const answered = `nps_link=9.${TOKEN}.${LINK}; nps_answered=${OTHER_LINK}.${LINK}`
    const res = await answer({ score: 9 }, { cookie: answered })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'answered' })
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(calls).toHaveLength(0)
    expect(trackMock).not.toHaveBeenCalled()
    // Another tap's tab still gets other-number (tap the number again), not "already answered".
    const other = await answer({ score: 9, link: OTHER_LINK }, { cookie: answered })
    expect(await other.json()).toEqual({ error: 'other-number' })
    expect(calls).toHaveLength(0)
  })

  it('does not mark the cookie when the answer was not stored', async () => {
    upstream = apiError(500, 'internal')
    expect((await answer({ score: 9 })).headers.get('set-cookie')).toBeNull()
    upstream = async () => Response.json({ score: 9, band: 'promoter', firstName: 'Lise' })
    expect((await answer({ score: 9 })).headers.get('set-cookie')).toBeNull()
  })

  it('keeps the answered cookie to the newest 10 link ids, once each, and leaves out what is not a link id', async () => {
    const older = Array.from({ length: 10 }, (_, i) => i.toString(16).repeat(32))
    const res = await answer({ score: 9 }, { cookie: `nps_link=9.${TOKEN}.${LINK}; nps_answered=junk.${older.join('.')}.${LINK.toUpperCase()}` })
    expect(res.status).toBe(204)
    const value = /^nps_answered=([^;]*);/.exec(res.headers.get('set-cookie') ?? '')?.[1]
    expect(value?.split('.')).toEqual([...older.slice(1), LINK])
    expect(value?.length).toBeLessThanOrEqual(10 * 33)
    // A link id already in the list is answered, so the route refuses it and never lists it again
    // (below). How answeredLinksCookie moves one to the newest place, once: the answeredLinksCookie
    // tests at the end of this file.
    const again = await answer({ score: 9, link: OTHER_LINK }, { cookie: `nps_link=9.${TOKEN}.${OTHER_LINK}; nps_answered=${OTHER_LINK}.${LINK}` })
    // OTHER_LINK is answered already: 409, the cookie is not touched.
    expect(again.status).toBe(409)
    expect(again.headers.get('set-cookie')).toBeNull()
  })

  it('lets a newer tap answer when an earlier tap\'s answer lands after it: the late reply never rewrites the link cookie the newer tap set', async () => {
    // A cookie jar as the browser keeps it, for the cookies under /api/nps.
    const jar = new Map<string, string>()
    const store = (res: Response) => {
      for (const line of res.headers.getSetCookie()) {
        const [pair] = line.split(';')
        const eq = pair.indexOf('=')
        const name = pair.slice(0, eq)
        const value = pair.slice(eq + 1)
        if (/Max-Age=0/i.test(line)) jar.delete(name)
        else jar.set(name, value)
      }
    }
    const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ')
    const linkIn = (res: Response) => /#([0-9a-f]{32})$/.exec(res.headers.get('location') ?? '')![1]

    // Tap 3 in the mail: the proxy sets the cookie for L1, and its page sends the answer.
    const tap1 = proxy(new NextRequest(`https://www.altidhjem.dk/anbefal/3?t=${TOKEN}`))
    store(tap1)
    const l1 = linkIn(tap1)
    let releaseL1: (r: Response) => void = () => {}
    vi.mocked(fetch).mockImplementationOnce(async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) })
      return new Promise<Response>((res) => (releaseL1 = res))
    })
    const l1Pending = answer({ score: 3, link: l1 }, { cookie: cookieHeader() })
    await vi.waitFor(() => expect(calls).toHaveLength(1))

    // Tap 10 in the same mail meanwhile: the proxy sets the cookie for L2.
    const tap2 = proxy(new NextRequest(`https://www.altidhjem.dk/anbefal/10?t=${TOKEN}`))
    store(tap2)
    const l2 = linkIn(tap2)

    // L1's reply lands last, and its Set-Cookie with it.
    releaseL1(Response.json({ score: 3, band: 'detractor', firstName: 'Lise', firstAnswer: true }))
    const l1Res = await l1Pending
    expect(l1Res.status).toBe(204)
    store(l1Res)
    expect(jar.get('nps_link')).toBe(`10.${TOKEN}.${l2}`)

    // The 10's page still answers, with the 10.
    upstream = stored(10, 'promoter', false)
    const l2Res = await answer({ score: 10, link: l2 }, { cookie: cookieHeader() })
    expect(l2Res.status).toBe(204)
    expect(calls.map((c) => c.body)).toEqual([
      { token: TOKEN, score: 3 },
      { token: TOKEN, score: 10 },
    ])
    store(l2Res)
    expect(jar.get('nps_answered')).toBe(`${l1}.${l2}`)
  })

  it('counts the first answer as the mail-link tap and as NPS Answered, with no token or name', async () => {
    upstream = stored(6, 'detractor', true)
    const res = await answer({ score: 6 })
    expect(res.status).toBe(204)
    expect(tracked).toEqual([
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'nps', mail: 'n1', link: 'svar-6', mail_link: 'n1/svar-6', store: 'web', valid: true, env: 'production' },
      },
      { event: 'NPS Answered', props: { score: 6, band: 'detractor' } },
    ])
    expect(JSON.stringify(tracked)).not.toContain(TOKEN)
    expect(JSON.stringify(tracked)).not.toContain('Lise')
  })

  it('stores but does not count an answer the Hjem API says is not the first (reload, second number, second device)', async () => {
    upstream = stored(10, 'promoter', false)
    const res = await answer({ score: 10 })
    expect(res.status).toBe(204)
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^nps_answered=${LINK};`))
    expect(calls).toHaveLength(1)
    expect(trackMock).not.toHaveBeenCalled()
  })

  it.each([
    ['the string "true"', 'true'],
    ['the number 1', 1],
    ['null', null],
  ])('answers 502, counts nothing and marks nothing when firstAnswer is %s, not a boolean', async (_, firstAnswer) => {
    upstream = async () => Response.json({ score: 9, band: 'promoter', firstName: 'Lise', firstAnswer })
    const res = await answer({ score: 9 })
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'upstream' })
    expect(trackMock).not.toHaveBeenCalled()
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API answered 200 without firstAnswer')
  })

  it('answers 502 and counts nothing when the Hjem API leaves out firstAnswer', async () => {
    upstream = async () => Response.json({ score: 9, band: 'promoter', firstName: 'Lise' })
    const res = await answer({ score: 9 })
    expect(res.status).toBe(502)
    expect(trackMock).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API answered 200 without firstAnswer')
  })

  it.each([
    [0, 'detractor'],
    [6, 'detractor'],
    [7, 'passive'],
    [8, 'passive'],
    [9, 'promoter'],
    [10, 'promoter'],
  ])('counts %i in the %s band', async (score, band) => {
    upstream = stored(score, band, true)
    await answer({ score })
    expect(tracked.find((t) => t.event === 'NPS Answered')?.props).toEqual({ score, band })
  })

  it('refuses a waiting tab whose tap was replaced by another person\'s tap of the same number on this device (409), and never answers with their token', async () => {
    // Member A's tab (link LINK) is shown only after member B tapped 9 in their own mail in the
    // same browser: the cookie now holds B's token and B's link id.
    const res = await answer({ score: 9, link: LINK }, { cookie: `nps_link=9.${OTHER_TOKEN}.${OTHER_LINK}` })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'other-number' })
    expect(calls).toHaveLength(0)
    expect(trackMock).not.toHaveBeenCalled()
    // B's own tab answers with B's token.
    expect((await answer({ score: 9, link: OTHER_LINK }, { cookie: `nps_link=9.${OTHER_TOKEN}.${OTHER_LINK}` })).status).toBe(204)
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/answer', body: { token: OTHER_TOKEN, score: 9 } }])
  })

  it('refuses an answer without the tap\'s link id (400), and never calls the Hjem API', async () => {
    for (const link of [undefined, '', 42]) {
      expect((await answer({ score: 9, link })).status, String(link)).toBe(400)
    }
    expect(calls).toHaveLength(0)
  })

  it('answers 401 without the cookie, or with one that is not <0-10>.<token>.<link id>, and never calls the Hjem API', async () => {
    for (const cookie of [
      '',
      'nps_link=short',
      `nps_link=${TOKEN}`,
      `nps_link=11.${TOKEN}.${LINK}`,
      `nps_link=9.short.${LINK}`,
      `nps_link=9.${TOKEN}`,
      `nps_link=9.${TOKEN}.short`,
      `nps_link=9.${TOKEN}.${LINK.toUpperCase()}`,
      `nps_link=9.${TOKEN}.${LINK}.x`,
      `nps_link=9.${TOKEN}.${LINK}.answered`,
      `nps_answered=${LINK}`,
      `nps_token=${TOKEN}`,
    ]) {
      const res = await answer({ score: 9 }, { cookie })
      expect(res.status, cookie).toBe(401)
    }
    expect(calls).toHaveLength(0)
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('refuses another number than the one tapped in the mail (the page opened again without the link)', async () => {
    const res = await answer({ score: 0 }, { cookie: `nps_link=9.${TOKEN}.${LINK}` })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'other-number' })
    expect(calls).toHaveLength(0)
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('answers 404 for a token the Hjem API does not know, and counts nothing', async () => {
    upstream = apiError(404, 'unknown_token')
    const res = await answer({ score: 9 })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'unknown-token' })
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('passes on the Hjem API\'s 429 (too many calls for the token) and 400 (invalid score)', async () => {
    upstream = apiError(429, 'too_many_requests')
    const limitedRes = await answer({ score: 9 })
    expect(limitedRes.status).toBe(429)
    expect(await limitedRes.json()).toEqual({ error: 'too-many-requests' })
    upstream = apiError(400, 'invalid_score')
    expect((await answer({ score: 9 })).status).toBe(400)
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('passes on the Hjem API\'s 409 busy (nothing written) by name, marks nothing and counts nothing, so the page can send it again', async () => {
    upstream = apiError(409, 'busy')
    const res = await answer({ score: 9 })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'busy' })
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(trackMock).not.toHaveBeenCalled()
    expect(console.warn).toHaveBeenCalledWith('nps-answer: the Hjem API answered 409 busy')
    expect(console.error).not.toHaveBeenCalled()
  })

  it('does not take a 404 or 429 without its code for a dead link or the person\'s tries: 502, and logged', async () => {
    // A 404 from a route the API does not have yet, and the bare 429 of the API's per-IP limiter.
    for (const [status, body, logged] of [
      [404, null, 'nps-answer: the Hjem API answered 404'],
      [404, { error: 'not_found' }, 'nps-answer: the Hjem API answered 404 not_found'],
      [429, null, 'nps-answer: the Hjem API answered 429'],
      [409, { error: 'conflict' }, 'nps-answer: the Hjem API answered 409 conflict'],
    ] as const) {
      upstream = async () => (body === null ? new Response(null, { status }) : Response.json(body, { status }))
      const res = await answer({ score: 9 })
      expect(res.status).toBe(502)
      expect(await res.json()).toEqual({ error: 'upstream' })
      expect(console.error).toHaveBeenCalledWith(logged)
    }
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('answers 502 when the Hjem API fails or cannot be reached, and says so in the log', async () => {
    upstream = apiError(500, 'internal')
    expect((await answer({ score: 9 })).status).toBe(502)
    expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API answered 500 internal')
    upstream = async () => {
      throw new Error('connect ECONNREFUSED')
    }
    expect((await answer({ score: 9 })).status).toBe(502)
    expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API could not be reached', 'connect ECONNREFUSED')
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('refuses a score that is not a whole number from 0 to 10', async () => {
    for (const score of [11, -1, 7.5, '9', null]) {
      expect((await answer({ score })).status).toBe(400)
    }
    expect(calls).toHaveLength(0)
  })

  it('refuses a body that is not JSON, so a cross-site form cannot post an answer', async () => {
    expect((await answer('score=9', { type: 'application/x-www-form-urlencoded' })).status).toBe(415)
    expect(calls).toHaveLength(0)
  })

  it('refuses a JSON body that is not an object, or does not parse', async () => {
    for (const text of ['[9]', 'null', '9', '{']) {
      expect((await answer(text)).status, text).toBe(400)
    }
    expect(calls).toHaveLength(0)
  })

  it('refuses a body over its size, by Content-Length and by what arrives', async () => {
    // Content-Length alone: a small body that says it is 300 bytes is refused before it is read.
    const declared = new NextRequest('https://www.altidhjem.dk/api/nps/answer', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '300', 'user-agent': IPHONE, cookie: `nps_link=9.${TOKEN}.${LINK}` },
      body: JSON.stringify({ score: 9, link: LINK }),
    })
    expect(declared.headers.get('content-length')).toBe('300')
    expect((await answerRoute.POST(declared)).status).toBe(413)
    const big = JSON.stringify({ score: 9, pad: 'x'.repeat(300) })
    expect((await answer(big)).status).toBe(413)
    const streamed = new NextRequest('https://www.altidhjem.dk/api/nps/answer', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': IPHONE, cookie: `nps_link=9.${TOKEN}.${LINK}` },
      body: new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode(big))
          c.close()
        },
      }),
      duplex: 'half',
    } as ConstructorParameters<typeof NextRequest>[1])
    expect((await answerRoute.POST(streamed)).status).toBe(413)
    expect(calls).toHaveLength(0)
  })

  it('fails closed when the rate limit cannot be checked: 502, and no call', async () => {
    rateLimit.mockRejectedValueOnce(new Error('supabase down'))
    const res = await answer({ score: 9 })
    expect(res.status).toBe(502)
    expect(calls).toHaveLength(0)
    expect(console.error).toHaveBeenCalledWith('nps-answer: rate limit unavailable', 'supabase down')
  })

  it('fails closed without REFERRAL_IP_SALT: never an unlimited route', async () => {
    vi.stubEnv('REFERRAL_IP_SALT', '')
    await expect(answer({ score: 9 })).rejects.toThrow()
    expect(calls).toHaveLength(0)
  })

  it('refuses a scanner that runs the page\'s script, and known crawlers', async () => {
    for (const ua of [
      'Mozilla/5.0 (compatible; HeadlessChrome) bot',
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
      'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
      'Mozilla/5.0 (Linux; Android 7.0;) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; PetalBot;+https://webmaster.petalsearch.com/site/petalbot)',
      'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
      'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/145.0 Safari/537.36',
      'facebookexternalhit/1.1',
      'curl/8.4.0',
    ]) {
      expect((await answer({ score: 9 }, { ua })).status, ua).toBe(403)
    }
    expect((await answerRoute.POST(new NextRequest('https://www.altidhjem.dk/api/nps/answer', { method: 'POST', body: '{}' }))).status).toBe(403)
    expect(calls).toHaveLength(0)
  })

  it('takes an answer from a phone whose model name ends in "bot" (a Cubot), which is a person', async () => {
    for (const ua of [
      'Mozilla/5.0 (Linux; Android 13; CUBOT KINGKONG 9 Build/TP1A.220624.014) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Linux; Android 10; Cubot_Note_20) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (Linux; Android 12; CUBOT P80) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36',
    ]) {
      expect((await answer({ score: 9 }, { ua })).status, ua).toBe(204)
    }
    expect(calls).toHaveLength(3)
  })

  // Browsers people open the mail's link in. The in-app browsers of Gmail and Outlook are a
  // WebView (Android, "; wv"), Chrome Custom Tabs (the Chrome user agent) or a WKWebView (iOS,
  // Safari's user agent without "Version/" and "Safari/").
  it.each([
    ['Android WebView', 'Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36'],
    ['Samsung Internet', 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36'],
    ['Firefox on iOS (FxiOS)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15'],
    ['Edge on iOS (EdgiOS)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 EdgiOS/125.2535.60 Mobile/15E148 Safari/605.1.15'],
    ['Gmail in-app browser on iOS (WKWebView)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'],
    ['Gmail in-app browser on Android (Chrome Custom Tabs)', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'],
    ['Outlook in-app browser on iOS (WKWebView)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'],
    ['Outlook in-app browser on Android (WebView)', 'Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A.230805.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/127.0.6533.103 Mobile Safari/537.36'],
  ])('takes an answer from %s, which is a person', async (_, ua) => {
    expect(looksLikeCrawler(ua)).toBe(false)
    expect((await answer({ score: 9 }, { ua })).status).toBe(204)
    expect(calls).toHaveLength(1)
  })

  it('rate-limits per keyed IP hash, and answers 429 past the limit', async () => {
    await answer({ score: 9 })
    const [key, max, windowSeconds] = rateLimit.mock.calls[0]
    expect(key).toMatch(/^nps-answer:[0-9a-f]{32}$/)
    expect(key).not.toContain('203.0.113.7')
    // A ceiling, not a person's limit: CGNAT, iCloud Private Relay or an office put many members
    // behind one address, and the Hjem API limits each token.
    expect([max, windowSeconds]).toEqual([1000, 3600])
    limited = true
    calls = []
    const res = await answer({ score: 9 })
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: 'too-many-requests' })
    expect(calls).toHaveLength(0)
  })

  it('counts an IPv6 address by its /64, so one phone cannot spread over its own block, and other blocks apart', async () => {
    const keyFor = async (ip: string) => {
      rateLimit.mockClear()
      await answer({ score: 9 }, { ip })
      return rateLimit.mock.calls[0][0]
    }
    const block = await keyFor('2001:db8:aa:bb:1:2:3:4')
    expect(await keyFor('2001:db8:aa:bb:ffff::9')).toBe(block)
    expect(await keyFor('2001:0db8:00aa:00bb::1')).toBe(block)
    expect(await keyFor('2001:db8:aa:bc::1')).not.toBe(block)
    // IPv4, and IPv4 written as IPv6, by the whole address.
    expect(await keyFor('::ffff:203.0.113.7')).toBe(await keyFor('203.0.113.7'))
    expect(await keyFor('203.0.113.8')).not.toBe(await keyFor('203.0.113.7'))
  })

  it('gives the Hjem API 8 s, then tells the page it failed (502) and logs it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      let signal: AbortSignal | undefined
      vi.mocked(fetch).mockImplementationOnce(
        (_url, init) =>
          new Promise<Response>((_, reject) => {
            signal = init?.signal ?? undefined
            signal?.addEventListener('abort', () => reject(signal?.reason))
          }),
      )
      let settled: Response | undefined
      const pending = answer({ score: 9 }).then((r) => (settled = r))
      await vi.advanceTimersByTimeAsync(7999)
      expect(settled).toBeUndefined()
      await vi.advanceTimersByTimeAsync(1)
      await pending
      expect(settled?.status).toBe(502)
      expect(signal?.aborted).toBe(true)
      expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API could not be reached', 'the Hjem API did not answer within 8000 ms')
      expect(trackMock).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives the Hjem API 8 s for its headers and its body together: a body that stalls is a 502 at 8 s, never a route that waits on it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      let signal: AbortSignal | undefined
      // Headers at once, then a body that never ends; fetch errors the body when its signal aborts.
      vi.mocked(fetch).mockImplementationOnce(async (_url, init) => {
        signal = init?.signal ?? undefined
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(new TextEncoder().encode('{"score":9,'))
            signal?.addEventListener('abort', () => c.error(signal?.reason))
          },
        })
        return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })
      })
      let settled: Response | undefined
      const pending = answer({ score: 9 }).then((r) => (settled = r))
      await vi.advanceTimersByTimeAsync(7999)
      expect(settled).toBeUndefined()
      await vi.advanceTimersByTimeAsync(1)
      await pending
      expect(settled?.status).toBe(502)
      expect(signal?.aborted).toBe(true)
      expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API could not be reached', 'the Hjem API did not answer within 8000 ms')
      expect(settled?.headers.get('set-cookie')).toBeNull()
      expect(trackMock).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives a refusal\'s body the same 8 s: a stalled error body is a 502 at 8 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      vi.mocked(fetch).mockImplementationOnce(async (_url, init) => {
        const signal = init?.signal ?? undefined
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            signal?.addEventListener('abort', () => c.error(signal?.reason))
          },
        })
        return new Response(body, { status: 404, headers: { 'content-type': 'application/json' } })
      })
      let settled: Response | undefined
      const pending = answer({ score: 9 }).then((r) => (settled = r))
      await vi.advanceTimersByTimeAsync(7999)
      expect(settled).toBeUndefined()
      await vi.advanceTimersByTimeAsync(1)
      await pending
      expect(settled?.status).toBe(502)
      expect(await settled?.json()).toEqual({ error: 'upstream' })
      expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API could not be reached', 'the Hjem API did not answer within 8000 ms')
    } finally {
      vi.useRealTimers()
    }
  })

  it('stops waiting on a body that never settles even when fetch does not error it on abort', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      vi.mocked(fetch).mockImplementationOnce(async () => new Response(new ReadableStream<Uint8Array>({ start() {} }), { status: 200 }))
      let settled: Response | undefined
      const pending = answer({ score: 9 }).then((r) => (settled = r))
      await vi.advanceTimersByTimeAsync(8000)
      await pending
      expect(settled?.status).toBe(502)
    } finally {
      vi.useRealTimers()
    }
  })

  it('never follows a redirect from the Hjem API with the token: a 302 is a 502, and the log says why', async () => {
    // A real server and the real fetch: what redirect: 'error' does is fetch's own behaviour.
    vi.unstubAllGlobals()
    const hits: string[] = []
    const server: Server = createServer((req, res) => {
      hits.push(req.url ?? '')
      if (req.url === '/api/nps/answer') {
        res.writeHead(302, { location: '/elsewhere' })
        res.end()
      } else {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ score: 9, band: 'promoter', firstName: 'Lise', firstAnswer: true }))
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      vi.stubEnv('NEXT_PUBLIC_API_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`)
      const res = await answer({ score: 9 })
      expect(res.status).toBe(502)
      expect(await res.json()).toEqual({ error: 'upstream' })
      expect(hits).toEqual(['/api/nps/answer'])
      expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API could not be reached', 'fetch failed (unexpected redirect)')
      expect(res.headers.get('set-cookie')).toBeNull()
      expect(trackMock).not.toHaveBeenCalled()
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  it('never calls the production Hjem API by default: without NEXT_PUBLIC_API_URL it fails and logs why', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', '')
    const res = await answer({ score: 9 })
    expect(res.status).toBe(502)
    expect(calls).toHaveLength(0)
    expect(console.error).toHaveBeenCalledWith('nps-answer: the Hjem API could not be reached', 'NEXT_PUBLIC_API_URL is not set')
  })

  it('answers the person even when Amplitude fails, and still sends NPS Answered when the mail-link event fails first', async () => {
    trackMock.mockRejectedValueOnce(new Error('Amplitude answered 400'))
    const res = await answer({ score: 9 })
    expect(res.status).toBe(204)
    expect(trackMock.mock.calls.map(([event]) => event)).toEqual(['Launch Mail Link Clicked', 'NPS Answered'])
    expect(tracked).toEqual([{ event: 'NPS Answered', props: { score: 9, band: 'promoter' } }])
    expect(console.error).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledWith('nps answer not counted in Amplitude: Launch Mail Link Clicked', 'Amplitude answered 400')
  })

  it('logs each Amplitude event that fails on its own line', async () => {
    trackMock.mockRejectedValueOnce(new Error('first down')).mockRejectedValueOnce(new Error('second down'))
    expect((await answer({ score: 9 })).status).toBe(204)
    expect(tracked).toEqual([])
    expect(vi.mocked(console.error).mock.calls).toEqual([
      ['nps answer not counted in Amplitude: Launch Mail Link Clicked', 'first down'],
      ['nps answer not counted in Amplitude: NPS Answered', 'second down'],
    ])
  })

  it('never records on a GET', async () => {
    expect(answerRoute.GET().status).toBe(405)
  })
})

describe('POST /api/nps/comment', () => {
  // The page sends its own number and the answer's link id with the words; the default cookie
  // (9 and TOKEN) matches them.
  const comment = (body: Record<string, unknown>, opts?: Parameters<typeof request>[2]) =>
    commentRoute.POST(request('/api/nps/comment', { score: 9, link: LINK, ...body }, opts))

  it('sends the trimmed comment with the cookie token and the tapped number to the Hjem API, and nothing to Amplitude', async () => {
    // A body the route does not need is still released, so the connection goes back to the pool.
    const hjem = Response.json({ ok: true })
    upstream = async () => hjem
    const res = await comment({ comment: '  Overblikket over el og forsikring.  ' })
    expect(res.status).toBe(204)
    expect(hjem.bodyUsed).toBe(true)
    expect(calls).toEqual([
      { url: 'https://api.test/api/nps/comment', body: { token: TOKEN, score: 9, comment: 'Overblikket over el og forsikring.' } },
    ])
    expect(trackMock).not.toHaveBeenCalled()
    expect(rateLimit.mock.calls[0][0]).toMatch(/^nps-comment:[0-9a-f]{32}$/)
  })

  it('refuses words from a tab left open on another number than the one last tapped, or with no number', async () => {
    const stale = await comment({ score: 9, comment: 'Det bedste er overblikket' }, { cookie: `nps_link=3.${TOKEN}.${LINK}` })
    expect(stale.status).toBe(409)
    expect(await stale.json()).toEqual({ error: 'other-number' })
    expect((await comment({ score: undefined, comment: 'Godt' })).status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('refuses words from a tab whose mail link was replaced by another person\'s tap of the same number on this device, or with no link', async () => {
    const other = await comment({ comment: 'Det bedste er overblikket' }, { cookie: `nps_link=9.${OTHER_TOKEN}.${OTHER_LINK}` })
    expect(other.status).toBe(409)
    expect(await other.json()).toEqual({ error: 'other-number' })
    expect((await comment({ link: undefined, comment: 'Godt' })).status).toBe(400)
    expect((await comment({ link: '', comment: 'Godt' })).status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('drops NUL characters and turns a lone surrogate into U+FFFD before the words go to the Hjem API', async () => {
    const res = await comment({ comment: 'Go\u0000dt \uD83D svar \uDE00 👍\u0000' })
    expect(res.status).toBe(204)
    const sent = calls[0].body.comment as string
    expect(sent).toBe('Godt \uFFFD svar \uFFFD 👍')
    expect(sent.isWellFormed()).toBe(true)
    expect(sent).not.toContain('\u0000')
    // Only NULs is no words at all.
    expect((await comment({ comment: '\u0000\u0000' })).status).toBe(400)
    expect(calls).toHaveLength(1)
  })

  it('trims what the Hjem API\'s .NET Trim() trims: U+0085 (NEL) around the words goes, and words of only NEL are no words', async () => {
    upstream = async () => new Response(null, { status: 204 })
    expect((await comment({ comment: '\u0085 Godt svar\u0085\u2028' })).status).toBe(204)
    expect(calls[0].body.comment).toBe('Godt svar')
    // NEL inside the words stays: Trim() only takes the ends.
    expect((await comment({ comment: 'Godt\u0085svar' })).status).toBe(204)
    expect(calls[1].body.comment).toBe('Godt\u0085svar')
    const only = await comment({ comment: '\u0085\u0085 \u0085' })
    expect(only.status).toBe(400)
    expect(await only.json()).toEqual({ error: 'invalid' })
    expect(calls).toHaveLength(2)
  })

  it('takes exactly 2000 characters after the trim, and Danish letters and emoji as they are', async () => {
    upstream = async () => new Response(null, { status: 204 })
    expect((await comment({ comment: 'x'.repeat(2000) })).status).toBe(204)
    expect((await comment({ comment: ` ${'x'.repeat(2000)} ` })).status).toBe(204)
    expect((await comment({ comment: 'Blåbærgrød 👍' })).status).toBe(204)
    expect(calls.map((c) => (c.body.comment as string).length)).toEqual([2000, 2000, 'Blåbærgrød 👍'.length])
    expect(calls[2].body.comment).toBe('Blåbærgrød 👍')
  })

  it('never records on a GET', () => {
    expect(commentRoute.GET().status).toBe(405)
    expect(calls).toHaveLength(0)
  })

  it('takes 2000 characters that each arrive as a \\uXXXX escape (the worst case) within its 16 KB, and refuses a body past 16 KB', async () => {
    upstream = async () => new Response(null, { status: 204 })
    // JSON.stringify writes a control character as \u0001: 6 bytes for one character, the most
    // any character of the 2000 can take (an emoji is two \uXXXX, but also two characters).
    const worst = JSON.stringify({ score: 9, link: LINK, comment: '\u0001'.repeat(COMMENT_MAX) })
    expect(worst).toContain('\\u0001')
    expect(new TextEncoder().encode(worst).length).toBeGreaterThan(6 * COMMENT_MAX)
    expect((await commentRoute.POST(request('/api/nps/comment', worst))).status).toBe(204)
    expect((calls[0].body.comment as string).length).toBe(COMMENT_MAX)
    const over = JSON.stringify({ score: 9, link: LINK, comment: 'Godt', pad: ' '.repeat(16 * 1024) })
    expect((await commentRoute.POST(request('/api/nps/comment', over))).status).toBe(413)
    expect(calls).toHaveLength(1)
  })

  it('never puts the words in console.error or console.warn, whatever happens to them', async () => {
    const words = 'Mit hemmelige svar om økonomien'
    const outcomes: Array<() => Promise<Response>> = [
      apiError(500, 'internal'),
      apiError(409, 'not_answered'),
      apiError(429, 'too_many_requests'),
      apiError(400, 'comment_too_long'),
      apiError(404, 'unknown_token'),
      apiError(418, 'teapot'),
      async () => new Response(null, { status: 404 }),
      async () => Response.json({ ok: true }, { status: 201 }),
      async () => {
        throw new Error('connect ECONNREFUSED')
      },
    ]
    for (const outcome of outcomes) {
      upstream = outcome
      await comment({ comment: words })
    }
    rateLimit.mockRejectedValueOnce(new Error('supabase down'))
    await comment({ comment: words })
    limited = true
    await comment({ comment: words })
    const logged = [...vi.mocked(console.error).mock.calls, ...vi.mocked(console.warn).mock.calls]
      .flat()
      .map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : typeof arg === 'string' ? arg : JSON.stringify(arg)))
      .join('\n')
    // The failures were logged, just never with the words.
    expect(logged).toContain('nps-comment: the Hjem API answered 500 internal')
    expect(logged).toContain('nps-comment: over the per-IP limit')
    expect(logged).not.toContain('hemmelige')
  })

  it('refuses an empty or too long comment', async () => {
    for (const text of ['   ', 'x'.repeat(2001), 42]) {
      expect((await comment({ comment: text })).status).toBe(400)
    }
    expect(calls).toHaveLength(0)
  })

  it('passes on the Hjem API\'s 409, 429, 400 and 404 by name', async () => {
    const cases: Array<[number, string, string]> = [
      [409, 'not_answered', 'not-answered'],
      [409, 'score_changed', 'score-changed'],
      [409, 'busy', 'busy'],
      [429, 'too_many_requests', 'too-many-requests'],
      [400, 'comment_too_long', 'invalid'],
      [404, 'unknown_token', 'unknown-token'],
    ]
    for (const [status, code, ours] of cases) {
      upstream = apiError(status, code)
      const res = await comment({ comment: 'Godt' })
      expect(res.status).toBe(status)
      expect(await res.json()).toEqual({ error: ours })
    }
  })

  it('sends the number tapped in the mail, whatever number it is, and passes on 409 score_changed when the Hjem API holds another one since', async () => {
    upstream = apiError(409, 'score_changed')
    const res = await comment({ score: 3, comment: 'Godt' }, { cookie: `nps_link=3.${TOKEN}.${LINK}` })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'score-changed' })
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/comment', body: { token: TOKEN, score: 3, comment: 'Godt' } }])
    expect(console.warn).toHaveBeenCalledWith('nps-comment: the Hjem API answered 409 score_changed')
  })

  it('does not take a 409 score_changed under another status for the new state: a 502, and logged', async () => {
    upstream = apiError(400, 'score_changed')
    const res = await comment({ comment: 'Godt' })
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'upstream' })
    expect(console.error).toHaveBeenCalledWith('nps-comment: the Hjem API answered 400 score_changed')
  })

  it('answers 401 without the cookie', async () => {
    expect((await comment({ comment: 'Godt' }, { cookie: '' })).status).toBe(401)
    expect(calls).toHaveLength(0)
  })

  it('takes the words once the answered cookie lists the tap (the usual case: the answer came first)', async () => {
    const res = await comment({ comment: 'Godt' }, { cookie: `nps_link=9.${TOKEN}.${LINK}; nps_answered=${LINK}` })
    expect(res.status).toBe(204)
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/comment', body: { token: TOKEN, score: 9, comment: 'Godt' } }])
  })
})

describe('rateLimitSubject', () => {
  it('leaves no IP, an IPv4 address and anything that is not an IP as it is', () => {
    expect(rateLimitSubject(null)).toBeNull()
    expect(rateLimitSubject('203.0.113.7')).toBe('203.0.113.7')
    expect(rateLimitSubject('unknown')).toBe('unknown')
  })

  it('counts loopback ::1 by its /64', () => {
    expect(rateLimitSubject('::1')).toBe('0:0:0:0::/64')
  })

  it('drops a zone id, so one link-local block counts once on every interface', () => {
    expect(rateLimitSubject('fe80::1%en0')).toBe('fe80:0:0:0::/64')
    expect(rateLimitSubject('fe80::2%eth1')).toBe('fe80:0:0:0::/64')
  })

  it('counts an IPv4-mapped address as its IPv4 address, in any case', () => {
    expect(rateLimitSubject('::ffff:203.0.113.7')).toBe('203.0.113.7')
    expect(rateLimitSubject('::FFFF:203.0.113.7')).toBe('203.0.113.7')
  })

  it('counts a NAT64 address by its /64: the embedded IPv4 tail never reaches the first four groups', () => {
    expect(rateLimitSubject('64:ff9b::203.0.113.7')).toBe('64:ff9b:0:0::/64')
    expect(rateLimitSubject('64:ff9b::198.51.100.1')).toBe('64:ff9b:0:0::/64')
    expect(rateLimitSubject('1:2:3:4:5:6:1.2.3.4')).toBe('1:2:3:4::/64')
  })

  it('writes one block the same way however the address is spelt', () => {
    expect(rateLimitSubject('2001:0DB8:00AA:00BB::1')).toBe('2001:db8:aa:bb::/64')
    expect(rateLimitSubject('2001:db8:aa:bb:1:2:3:4')).toBe('2001:db8:aa:bb::/64')
    expect(rateLimitSubject('2001:db8::')).toBe('2001:db8:0:0::/64')
  })
})

describe('POST /api/nps/store-click', () => {
  const click = (opts?: Parameters<typeof request>[2], score: unknown = 9, link: unknown = LINK) =>
    storeClickRoute.POST(request('/api/nps/store-click', { score, link }, opts))

  it('sends the cookie token and the tapped number to the Hjem API, and releases its answer\'s body', async () => {
    const hjem = Response.json({ ok: true })
    upstream = async () => hjem
    expect((await click()).status).toBe(204)
    expect(hjem.bodyUsed).toBe(true)
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/store-click', body: { token: TOKEN, score: 9 } }])
    expect(rateLimit.mock.calls[0][0]).toMatch(/^nps-store-click:[0-9a-f]{32}$/)
  })

  it('answers 401 without the cookie, passes on 409 before an answer, and 502 when the Hjem API fails', async () => {
    expect((await click({ cookie: '' })).status).toBe(401)
    upstream = apiError(409, 'not_answered')
    expect((await click()).status).toBe(409)
    upstream = async () => new Response(null, { status: 503 })
    expect((await click()).status).toBe(502)
  })

  it('sends the number tapped in the mail, and passes on 409 busy (nothing recorded) by name', async () => {
    upstream = apiError(409, 'busy')
    const res = await click({ cookie: `nps_link=10.${TOKEN}.${LINK}` }, 10)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'busy' })
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/store-click', body: { token: TOKEN, score: 10 } }])
    expect(console.warn).toHaveBeenCalledWith('nps-store-click: the Hjem API answered 409 busy')
  })

  it('still passes on a 409 score_changed by name, though the Hjem API no longer answers it for a store tap: the refusal codes are one list for the three routes', async () => {
    upstream = apiError(409, 'score_changed')
    const res = await click({ cookie: `nps_link=10.${TOKEN}.${LINK}` }, 10)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'score-changed' })
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/store-click', body: { token: TOKEN, score: 10 } }])
  })

  it('refuses a tap from a tab left open on another number than the one last tapped', async () => {
    const res = await click({ cookie: `nps_link=3.${TOKEN}.${LINK}` }, 10)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'other-number' })
    expect((await click(undefined, null)).status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('refuses a tap from a tab whose mail link was replaced by another person\'s mail on this device, or with no link', async () => {
    const res = await click({ cookie: `nps_link=9.${OTHER_TOKEN}.${OTHER_LINK}` })
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: 'other-number' })
    expect((await click(undefined, 9, null)).status).toBe(400)
    expect(calls).toHaveLength(0)
  })

  it('never records on a GET', () => {
    expect(storeClickRoute.GET().status).toBe(405)
    expect(calls).toHaveLength(0)
  })

  it('takes the tap once the answered cookie lists it', async () => {
    expect((await click({ cookie: `nps_link=9.${TOKEN}.${LINK}; nps_answered=${LINK}` })).status).toBe(204)
    expect(calls).toEqual([{ url: 'https://api.test/api/nps/store-click', body: { token: TOKEN, score: 9 } }])
  })
})

describe('answeredLinksCookie', () => {
  const A = 'a'.repeat(32)
  const B = 'b'.repeat(32)

  it('moves a link id already listed to the newest place, once', () => {
    expect(answeredLinksCookie(parseAnsweredLinks(`${A}.${B}`), A)).toBe(`${B}.${A}`)
  })

  it('adds a new link id as the newest', () => {
    expect(answeredLinksCookie(parseAnsweredLinks(A), B)).toBe(`${A}.${B}`)
    expect(answeredLinksCookie(parseAnsweredLinks(''), A)).toBe(A)
  })
})

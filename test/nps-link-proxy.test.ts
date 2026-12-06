import { describe, it, expect, vi, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { config, proxy } from '@/proxy'
import { isTokenShape } from '@/lib/nps'

// The NPS links in mail n1 (/anbefal/<n>?t=<token>): the token must leave the URL, land in an
// httpOnly cookie only the NPS routes get, and nothing may be recorded on the GET (mail scanners
// open every link). Risks: a token left in the address bar (Amplitude page views), a cookie any
// page can read, or a mangled link planting a cookie.

const TOKEN = 'k3Zb9QxWq0sT2vYn8LmR4pJc6HdF1gAe5uIo7yKtXwE'

function open(path: string, method = 'GET', headers: Record<string, string> = {}) {
  return proxy(new NextRequest(`https://www.altidhjem.dk${path}`, { method, headers }))
}

/** The Set-Cookie line for one cookie, or undefined. */
function setCookie(res: Response, name: string): string | undefined {
  return res.headers.getSetCookie().find((line) => line.startsWith(`${name}=`))
}

/** The link id in the 303's fragment, checked against the one in the cookie. */
function linkOf(res: Response, score: number): string {
  const location = res.headers.get('location') ?? ''
  const match = new RegExp(`^https://www\\.altidhjem\\.dk/anbefal/${score}#([0-9a-f]{32})$`).exec(location)
  expect(match, location).not.toBeNull()
  const link = match![1]
  expect(res.headers.get('set-cookie')).toContain(`nps_link=${score}.${TOKEN}.${link};`)
  return link
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('/anbefal/<n>?t=<token>', () => {
  it('runs on /anbefal/<n> with a token and nowhere else, so a plain load or reload of the page skips it', () => {
    for (const url of [`/anbefal/9?t=${TOKEN}`, `/anbefal/0?utm_source=mail&t=${TOKEN}`, '/anbefal/abc?t=x', '/anbefal/7?t=short']) {
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(true)
    }
    for (const url of ['/anbefal/9', '/anbefal/0', `/anbefal/9#${'a'.repeat(32)}`, '/anbefal', `/anbefal/9/x?t=${TOKEN}`, `/api/nps/answer?t=${TOKEN}`, '/', '/m/n1/open']) {
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(false)
    }
    // An empty token never reaches the proxy (a `has` needs a value): the page itself reads the
    // ?t= left in its address as a dead link (test/nps-page.test.tsx).
    expect(unstable_doesMiddlewareMatch({ config, url: '/anbefal/7?t=' })).toBe(false)
  })

  it('moves the number, the token and a link id into a Secure httpOnly cookie for /api/nps and answers 303 to the path with the link id in the fragment', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const res = open(`/anbefal/9?t=${TOKEN}&utm_source=mail`)
    expect(res.status).toBe(303)
    const link = linkOf(res, 9)
    // The fragment never carries the token or anything worked out from it.
    expect(res.headers.get('location')).not.toContain(TOKEN)
    expect(link).not.toContain(TOKEN.slice(0, 8))
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
    const cookie = setCookie(res, 'nps_link') ?? ''
    expect(cookie).toContain('Path=/api/nps')
    expect(cookie).toMatch(/Max-Age=604800/)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/Secure/i)
    expect(cookie).toMatch(/SameSite=lax/i)
    // GET never writes: no call to the Hjem API.
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sets a readable mark for the page next to the httpOnly cookie, on the page\'s path, with nothing from the link in it', () => {
    const res = open(`/anbefal/9?t=${TOKEN}`)
    const link = linkOf(res, 9)
    const mark = setCookie(res, 'nps_cookies') ?? ''
    expect(mark).toMatch(/^nps_cookies=1;/)
    expect(mark).toContain('Path=/anbefal')
    expect(mark).toMatch(/Max-Age=604800/)
    expect(mark).toMatch(/Secure/i)
    expect(mark).toMatch(/SameSite=lax/i)
    // The page's script reads it, so it is not httpOnly, and it carries neither the token nor the link id.
    expect(mark).not.toMatch(/HttpOnly/i)
    expect(mark).not.toContain(TOKEN)
    expect(mark).not.toContain(link)
    expect(res.headers.getSetCookie()).toHaveLength(2)
  })

  it.each([
    ['Sec-Purpose: prefetch (Chrome)', { 'sec-purpose': 'prefetch' }],
    ['Sec-Purpose: prefetch;prerender (Chrome)', { 'sec-purpose': 'prefetch;prerender' }],
    ['Purpose: prefetch (Safari)', { purpose: 'prefetch' }],
  ])('answers a browser prefetch (%s) with an uncacheable 503 and no redirect or cookie, so the real tap later goes through as a tap', (_, headers) => {
    const res = open(`/anbefal/9?t=${TOKEN}`, 'GET', headers)
    // Not a 2xx: a browser throws such a prefetch away instead of handing it to the tap.
    expect(res.status).toBe(503)
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(res.headers.get('x-middleware-next')).toBeNull()
    // The real tap after it gets the cookie and its link id as usual.
    linkOf(open(`/anbefal/9?t=${TOKEN}`), 9)
  })

  it('takes every score from 0 to 10', () => {
    for (let n = 0; n <= 10; n++) linkOf(open(`/anbefal/${n}?t=${TOKEN}`), n)
  })

  it('gives every tap its own link id, so a tab of an earlier tap cannot answer for a later one', () => {
    // Two people with the same number on one device, or one person tapping twice.
    const first = linkOf(open(`/anbefal/9?t=${TOKEN}`), 9)
    const second = linkOf(open(`/anbefal/9?t=${TOKEN}`), 9)
    expect(second).not.toBe(first)
  })

  it('plants no cookie for a score outside 0 to 10, and still takes the token out of the URL', () => {
    for (const n of ['11', '-1', '09', 'abc']) {
      const res = open(`/anbefal/${n}?t=${TOKEN}`)
      expect(res.status).toBe(303)
      expect(res.headers.get('location')).toBe(`https://www.altidhjem.dk/anbefal/${n}`)
      expect(res.headers.get('set-cookie')).toBeNull()
      expect(res.headers.get('cache-control')).toBe('private, no-store')
    }
  })

  it('sets no readable mark for a mangled token: the page goes to #dead and never reads it', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(setCookie(open('/anbefal/7?t=short'), 'nps_cookies')).toBeUndefined()
  })

  it('expires an older cookie when the link\'s token is mangled, and sends the page to #dead: the link no longer works, and tapping it again cannot help', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const bad of ['', 'short', `${TOKEN}<script>`]) {
      const res = open(`/anbefal/7?t=${encodeURIComponent(bad)}`)
      expect(res.headers.get('location')).toBe('https://www.altidhjem.dk/anbefal/7#dead')
      const cookie = res.headers.get('set-cookie') ?? ''
      expect(res.headers.get('cache-control')).toBe('private, no-store')
      expect(cookie).toMatch(/^nps_link=;/)
      expect(cookie).toContain('Path=/api/nps')
      expect(cookie).toMatch(/Max-Age=0/i)
    }
  })

  it('takes a token of 32 to 128 characters, and treats 31 or 129 as mangled', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const [length, ok] of [
      [31, false],
      [32, true],
      [128, true],
      [129, false],
    ] as const) {
      const token = 'a'.repeat(length)
      expect(isTokenShape(token), String(length)).toBe(ok)
      const res = open(`/anbefal/9?t=${token}`)
      if (ok) {
        expect(res.headers.get('set-cookie'), String(length)).toContain(`nps_link=9.${token}.`)
        expect(res.headers.get('location'), String(length)).toMatch(/#[0-9a-f]{32}$/)
      } else {
        expect(res.headers.get('set-cookie'), String(length)).toMatch(/^nps_link=;/)
        expect(res.headers.get('location'), String(length)).toBe('https://www.altidhjem.dk/anbefal/9#dead')
      }
    }
  })

  it('treats a HEAD like a GET (scanners often send one): 303 to the path alone, and the cookie', () => {
    const res = open(`/anbefal/9?t=${TOKEN}`, 'HEAD')
    expect(res.status).toBe(303)
    linkOf(res, 9)
  })

  it('lets any other method through untouched, even with a token', () => {
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const res = open(`/anbefal/9?t=${TOKEN}`, method)
      expect(res.headers.get('location'), method).toBeNull()
      expect(res.headers.get('set-cookie'), method).toBeNull()
      expect(res.headers.get('x-middleware-next'), method).toBe('1')
    }
  })

  it('lets the page through untouched without a token', () => {
    const res = open('/anbefal/7')
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(res.headers.get('x-middleware-next')).toBe('1')
  })
})

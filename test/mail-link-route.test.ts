import { createHash } from 'node:crypto'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { LINK_CODES, MAIL_CODES, NPS_ANSWER_LINK_CODES, npsAnswerLinkCode } from '@/lib/mail-links'

// The Amplitude client is the boundary: the route must hand it exactly the
// allowlisted values, and it must not matter to the person when it fails.
const tracked: Array<{ event: string; props: Record<string, unknown> }> = []
const trackMock = vi.fn(async (event: string, props: Record<string, unknown>) => {
  tracked.push({ event, props })
})
vi.mock('@/lib/amplitude.server', () => ({
  trackAnonymousServer: (event: string, props: Record<string, unknown>) => trackMock(event, props),
}))

// The rate limit lives in Supabase (our adapter is the boundary).
let limited = false
let limitError: Error | null = null
const rateLimit = vi.fn(async (key: string, max: number, windowSeconds: number) => {
  void key
  void max
  void windowSeconds
  if (limitError) throw limitError
  return limited
})
vi.mock('@/lib/db', () => ({
  checkRateLimitStrict: (key: string, max: number, windowSeconds: number) => rateLimit(key, max, windowSeconds),
}))

// next/server's after() needs a request context we do not have in unit tests.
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

const { GET, HEAD } = await import('@/app/m/[mail]/[link]/route')

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

const APP_STORE = 'https://apps.apple.com/dk/app/altid-hjem/id6794330094'
const PLAY = 'https://play.google.com/store/apps/details?id=dk.altidhjem.app'

function appStore(mail: string) {
  return `${APP_STORE}?pt=129212732&ct=ah_1_mail_${mail}&mt=8`
}
function play(mail: string, link: string) {
  const referrer =
    mail === 'invite'
      ? `utm_source=invite&utm_medium=share&utm_campaign=invite&utm_content=${link}`
      : `utm_source=mail_${mail}&utm_medium=email&utm_campaign=ah_1_mail_${mail}&utm_content=${link}`
  return `${PLAY}&referrer=${encodeURIComponent(referrer)}`
}

async function get(
  mail: string,
  link: string,
  ua: string | null = IPHONE,
  method: 'GET' | 'HEAD' = 'GET',
  extra: Record<string, string> = {},
) {
  const headers: Record<string, string> = { 'x-forwarded-for': '203.0.113.7', ...extra, ...(ua ? { 'user-agent': ua } : {}) }
  const req = new NextRequest(`https://www.altidhjem.dk/m/${mail}/${link}`, { method, headers })
  const ctx = { params: Promise.resolve({ mail, link }) }
  const res = method === 'GET' ? await GET(req, ctx) : await HEAD(req, ctx)
  await Promise.all(afterTasks.splice(0))
  return res
}

beforeEach(() => {
  vi.stubEnv('REFERRAL_IP_SALT', 'test-only-salt')
  tracked.length = 0
  trackMock.mockClear()
  rateLimit.mockClear()
  limited = false
  limitError = null
  vi.stubEnv('VERCEL_ENV', 'production')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('/m/<mail>/<link>', () => {
  it('sends every known code to its store with that mail campaign', async () => {
    for (const mail of MAIL_CODES) {
      // li-werner is covered by its own tests below, with literal URLs.
      if (mail === 'li-werner') continue
      for (const link of LINK_CODES) {
        const res = await get(mail, link, IPHONE)
        expect(res.status).toBe(302)
        expect(res.headers.get('x-altid-mail-link')).toBe('valid')
        const expected = link.includes('play') ? play(mail, link) : appStore(mail)
        expect(res.headers.get('location'), `${mail}/${link}`).toBe(expected)
      }
    }
  })

  it('gives the Altid Forsikring follow-up (m2f) its own campaign on both stores', async () => {
    const iphone = await get('m2f', 'intro-appstore')
    expect(iphone.headers.get('location')).toBe('https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_m2f&mt=8')
    expect(iphone.headers.get('x-altid-mail-link')).toBe('valid')
    expect((await get('m2f', 'qr-play')).headers.get('location')).toBe(play('m2f', 'qr-play'))
  })

  it('gives the Altid Forsikring mail its own App Store campaign, and keeps the dropped notice codes working', async () => {
    expect((await get('a1f', 'intro-appstore')).headers.get('location')).toBe(
      'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_a1f&mt=8',
    )
    for (const old of ['a1b', 'a1d']) {
      const res = await get(old, 'qr-play', ANDROID)
      expect(res.headers.get('x-altid-mail-link')).toBe('valid')
      expect(res.headers.get('location')).toBe(play(old, 'qr-play'))
    }
  })

  it('sends a shared invite (/app -> invite/header) to the store of the phone with the invite campaign', async () => {
    const iphone = await get('invite', 'header', IPHONE)
    expect(iphone.headers.get('location')).toBe(`${APP_STORE}?pt=129212732&ct=ah_1_mail_invite&mt=8`)
    expect(iphone.headers.get('x-altid-mail-link')).toBe('valid')
    const android = await get('invite', 'header', ANDROID)
    // A share, not an email: Play must not file it under utm_medium=email.
    expect(android.headers.get('location')).toBe(
      `${PLAY}&referrer=${encodeURIComponent('utm_source=invite&utm_medium=share&utm_campaign=invite&utm_content=header')}`,
    )
  })

  it('sends Werner\'s LinkedIn post (/hent -> li-werner/header) to the store of the phone with its own campaign', async () => {
    for (const ua of [IPHONE, IPAD]) {
      const res = await get('li-werner', 'header', ua)
      expect(res.status).toBe(302)
      expect(res.headers.get('x-altid-mail-link')).toBe('valid')
      expect(res.headers.get('location')).toBe(
        'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_linkedin_werner&mt=8',
      )
    }
    const android = await get('li-werner', 'header', ANDROID)
    expect(android.headers.get('location')).toBe(
      `${PLAY}&referrer=${encodeURIComponent('utm_source=linkedin&utm_medium=social&utm_campaign=ah_1_linkedin_werner&utm_content=header')}`,
    )
    const referrer = new URLSearchParams(new URL(android.headers.get('location')!).searchParams.get('referrer')!)
    expect(Object.fromEntries(referrer)).toEqual({
      utm_source: 'linkedin',
      utm_medium: 'social',
      utm_campaign: 'ah_1_linkedin_werner',
      utm_content: 'header',
    })
  })

  it('counts the LinkedIn post under the hard-launch campaign, and the invite and mails still under alt605', async () => {
    await get('li-werner', 'header', IPHONE)
    await get('invite', 'header', IPHONE)
    await get('m2h', 'header', ANDROID)
    expect(tracked).toEqual([
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'hard-launch', mail: 'li-werner', link: 'header', mail_link: 'li-werner/header', store: 'appstore', valid: true, env: 'production' },
      },
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'alt605', mail: 'invite', link: 'header', mail_link: 'invite/header', store: 'appstore', valid: true, env: 'production' },
      },
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'alt605', mail: 'm2h', link: 'header', mail_link: 'm2h/header', store: 'play', valid: true, env: 'production' },
      },
    ])
  })

  it('still sends an unknown link on the LinkedIn post to the store, under its own campaign, counted as invalid', async () => {
    const res = await get('li-werner', 'foo', ANDROID)
    expect(res.status).toBe(302)
    expect(res.headers.get('x-altid-mail-link')).toBe('invalid')
    expect(res.headers.get('location')).toBe(
      'https://play.google.com/store/apps/details?id=dk.altidhjem.app&referrer=utm_source%3Dlinkedin%26utm_medium%3Dsocial%26utm_campaign%3Dah_1_linkedin_werner%26utm_content%3Dunknown',
    )
    expect(tracked).toEqual([
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'hard-launch', mail: 'li-werner', link: 'unknown', mail_link: 'li-werner/unknown', store: 'play', valid: false, env: 'production' },
      },
    ])
  })

  it('counts a tap from the LinkedIn app\'s own browser, and not LinkedIn\'s crawler', async () => {
    const linkedinApp =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30.1'
    const app = await get('li-werner', 'header', linkedinApp)
    expect(app.status).toBe(302)
    expect(tracked).toEqual([
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'hard-launch', mail: 'li-werner', link: 'header', mail_link: 'li-werner/header', store: 'appstore', valid: true, env: 'production' },
      },
    ])
    trackMock.mockClear()
    const crawler = await get('li-werner', 'header', 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)')
    expect(crawler.status).toBe(302)
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('keeps the existing codes\' store URLs exactly as before the LinkedIn code', async () => {
    const before: Record<string, string> = {
      a1a: 'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_a1a&mt=8',
      m2h: 'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_m2h&mt=8',
      invite: 'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_invite&mt=8',
    }
    for (const [mail, url] of Object.entries(before)) {
      expect((await get(mail, 'header', IPHONE)).headers.get('location')).toBe(url)
    }
    expect((await get('m2h', 'header', ANDROID)).headers.get('location')).toBe(
      `${PLAY}&referrer=${encodeURIComponent('utm_source=mail_m2h&utm_medium=email&utm_campaign=ah_1_mail_m2h&utm_content=header')}`,
    )
    expect((await get('invite', 'header', ANDROID)).headers.get('location')).toBe(
      `${PLAY}&referrer=${encodeURIComponent('utm_source=invite&utm_medium=share&utm_campaign=invite&utm_content=header')}`,
    )
  })

  it('sends the welcome mail open button (m0/open) to the store of the phone with the m0 campaign, and counts it', async () => {
    const iphone = await get('m0', 'open', IPHONE)
    expect(iphone.status).toBe(302)
    expect(iphone.headers.get('x-altid-mail-link')).toBe('valid')
    expect(iphone.headers.get('location')).toBe(`${APP_STORE}?pt=129212732&ct=ah_1_mail_m0&mt=8`)
    const android = await get('m0', 'open', ANDROID)
    expect(android.headers.get('location')).toBe(
      `${PLAY}&referrer=${encodeURIComponent('utm_source=mail_m0&utm_medium=email&utm_campaign=ah_1_mail_m0&utm_content=open')}`,
    )
    expect(tracked).toEqual([
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'alt605', mail: 'm0', link: 'open', mail_link: 'm0/open', store: 'appstore', valid: true, env: 'production' },
      },
      {
        event: 'Launch Mail Link Clicked',
        props: { campaign: 'alt605', mail: 'm0', link: 'open', mail_link: 'm0/open', store: 'play', valid: true, env: 'production' },
      },
    ])
  })

  it('sends the hard launch buttons and QR codes (h1a, h1b: open, end, qr, header) to the store of the phone, counted as hard-launch', async () => {
    for (const mail of ['h1a', 'h1b']) {
      for (const link of ['open', 'end', 'qr', 'header']) {
        tracked.length = 0
        const iphone = await get(mail, link, IPHONE)
        expect(iphone.status).toBe(302)
        expect(iphone.headers.get('x-altid-mail-link'), `${mail}/${link}`).toBe('valid')
        expect(iphone.headers.get('location')).toBe(`${APP_STORE}?pt=129212732&ct=ah_1_mail_${mail}&mt=8`)
        const android = await get(mail, link, ANDROID)
        expect(android.headers.get('location')).toBe(
          `${PLAY}&referrer=${encodeURIComponent(`utm_source=mail_${mail}&utm_medium=email&utm_campaign=ah_1_mail_${mail}&utm_content=${link}`)}`,
        )
        expect(tracked).toEqual([
          {
            event: 'Launch Mail Link Clicked',
            props: { campaign: 'hard-launch', mail, link, mail_link: `${mail}/${link}`, store: 'appstore', valid: true, env: 'production' },
          },
          {
            event: 'Launch Mail Link Clicked',
            props: { campaign: 'hard-launch', mail, link, mail_link: `${mail}/${link}`, store: 'play', valid: true, env: 'production' },
          },
        ])
      }
    }
  })

  // n1 is sliced into one picture per block (header, open, budget, navigation, tryg, energi,
  // end), each with its own code. header is the generic code every mail has (LINK_CODES).
  const N1_LINKS = ['header', 'open', 'qr', 'budget', 'navigation', 'tryg', 'energi', 'end']

  it('sends every picture of the NPS news mail (n1: header, open, the desktop QR code, budget, navigation, tryg, energi, end) to the store of the phone, counted as nps', async () => {
    for (const link of N1_LINKS) {
      tracked.length = 0
      const iphone = await get('n1', link, IPHONE)
      expect(iphone.status).toBe(302)
      expect(iphone.headers.get('x-altid-mail-link'), `n1/${link}`).toBe('valid')
      // Never the write-a-review sheet: that is the thank-you mail's bedom only.
      expect(iphone.headers.get('location')).toBe('https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_n1&mt=8')
      const android = await get('n1', link, ANDROID)
      expect(android.headers.get('location')).toBe(
        `${PLAY}&referrer=${encodeURIComponent(`utm_source=mail_n1&utm_medium=email&utm_campaign=ah_1_mail_n1&utm_content=${link}`)}`,
      )
      expect(tracked).toEqual([
        {
          event: 'Launch Mail Link Clicked',
          props: { campaign: 'nps', mail: 'n1', link, mail_link: `n1/${link}`, store: 'appstore', valid: true, env: 'production' },
        },
        {
          event: 'Launch Mail Link Clicked',
          props: { campaign: 'nps', mail: 'n1', link, mail_link: `n1/${link}`, store: 'play', valid: true, env: 'production' },
        },
      ])
    }
  })

  // svar-0 to svar-10 are n1's answer codes, counted by app/api/nps/answer once an answer is
  // stored. The numbers in the mail link to /anbefal/<n>, never to /m, so /m/n1/svar-<n> stays an
  // unknown link: the send script's preflight flags a number pointed at /m by mistake, and a tap
  // on one is never counted as an answer.
  it('defines the NPS answer codes svar-0 to svar-10, one per number, and nothing else', () => {
    expect(NPS_ANSWER_LINK_CODES).toEqual(['svar-0', 'svar-1', 'svar-2', 'svar-3', 'svar-4', 'svar-5', 'svar-6', 'svar-7', 'svar-8', 'svar-9', 'svar-10'])
    for (let n = 0; n <= 10; n++) expect(npsAnswerLinkCode(n)).toBe(`svar-${n}`)
    for (const bad of [-1, 11, 7.5, Number.NaN]) expect(() => npsAnswerLinkCode(bad), String(bad)).toThrow()
  })

  it('keeps the answer codes off /m: /m/n1/svar-<n> is an unknown link, still to the store of the phone, never counted as an answer', async () => {
    for (const link of NPS_ANSWER_LINK_CODES) {
      const res = await get('n1', link, IPHONE)
      expect(res.status, `n1/${link}`).toBe(302)
      expect(res.headers.get('x-altid-mail-link'), `n1/${link}`).toBe('invalid')
      expect(res.headers.get('location')).toBe('https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_n1&mt=8')
    }
    expect(new Set(tracked.map((t) => t.props.mail_link))).toEqual(new Set(['n1/unknown']))
    expect(tracked.map((t) => t.event).filter((e) => e !== 'Launch Mail Link Clicked')).toEqual([])
  })

  it('keeps n1\'s block codes to n1: budget, navigation and energi are unknown links on the other mails, and tryg is n1\'s and the Forsikring mails\' own', async () => {
    for (const mail of ['h1a', 'h1b', 'af1', 'af2', 'm0']) {
      for (const link of ['budget', 'navigation', 'energi']) {
        expect((await get(mail, link, IPHONE)).headers.get('x-altid-mail-link'), `${mail}/${link}`).toBe('invalid')
      }
    }
    // af1 and af2 have a Tryg card of their own (AF-142); the launch mails have none.
    for (const mail of ['h1a', 'h1b', 'm0']) {
      expect((await get(mail, 'tryg', IPHONE)).headers.get('x-altid-mail-link'), `${mail}/tryg`).toBe('invalid')
    }
    for (const mail of ['af1', 'af2', 'n1']) {
      expect((await get(mail, 'tryg', IPHONE)).headers.get('x-altid-mail-link'), `${mail}/tryg`).toBe('valid')
    }
  })

  it('sends the NPS thank-you mail\'s rate button (n1t/bedom) to the store of the phone, on iPhone to the write-a-review sheet, and its share button (n1t/del) to /del?via=nps', async () => {
    const iphone = await get('n1t', 'bedom', IPHONE)
    expect(iphone.headers.get('x-altid-mail-link')).toBe('valid')
    expect(iphone.status).toBe(302)
    expect(iphone.headers.get('location')).toBe('itms-apps://apps.apple.com/app/id6794330094?action=write-review')
    // A Mac user agent (a computer, or an iPad that reports one) gets the web listing.
    const mac = await get('n1t', 'bedom', IPAD)
    expect(mac.headers.get('location')).toBe('https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_n1t&mt=8&action=write-review')
    const android = await get('n1t', 'bedom', ANDROID)
    expect(android.headers.get('location')).toBe(
      `${PLAY}&referrer=${encodeURIComponent('utm_source=mail_n1t&utm_medium=email&utm_campaign=ah_1_mail_n1t&utm_content=bedom')}`,
    )
    // The QR code on a computer: the phone that scans it gets the same review sheet.
    const qr = await get('n1t', 'qr', IPHONE)
    expect(qr.headers.get('x-altid-mail-link')).toBe('valid')
    expect(qr.headers.get('location')).toBe('itms-apps://apps.apple.com/app/id6794330094?action=write-review')
    for (const ua of [IPHONE, ANDROID]) {
      const del = await get('n1t', 'del', ua)
      expect(del.headers.get('x-altid-mail-link')).toBe('valid')
      expect(del.headers.get('location')).toBe('https://www.altidhjem.dk/del?via=nps')
    }
    expect(tracked.map((t) => [t.props.campaign, t.props.mail_link, t.props.store])).toEqual([
      ['nps', 'n1t/bedom', 'appstore'],
      ['nps', 'n1t/bedom', 'appstore'],
      ['nps', 'n1t/bedom', 'play'],
      ['nps', 'n1t/qr', 'appstore'],
      ['nps', 'n1t/del', 'web'],
      ['nps', 'n1t/del', 'web'],
    ])
  })

  it('sends the waitlist mail\'s blocks to the store of the phone with its own campaign, its share block to /del, and counts them as venteliste-dec', async () => {
    const links = ['header', 'open', 'qr', 'budget', 'mad', 'navigation', 'tryg', 'energi', 'end']
    for (const link of links) {
      const iphone = await get('vl1', link, IPHONE)
      expect(iphone.headers.get('x-altid-mail-link'), link).toBe('valid')
      expect(iphone.headers.get('location'), link).toBe('https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_vl1&mt=8')
    }
    const android = await get('vl1', 'open', ANDROID)
    expect(android.headers.get('location')).toBe(
      `${PLAY}&referrer=${encodeURIComponent('utm_source=mail_vl1&utm_medium=email&utm_campaign=ah_1_mail_vl1&utm_content=open')}`,
    )
    const del = await get('vl1', 'del', IPHONE)
    expect(del.headers.get('location')).toBe('https://www.altidhjem.dk/del?via=venteliste-dec')
    expect(tracked.map((t) => [t.props.campaign, t.props.mail_link, t.props.store])).toEqual([
      ...links.map((link) => ['venteliste-dec', `vl1/${link}`, 'appstore']),
      ['venteliste-dec', 'vl1/open', 'play'],
      ['venteliste-dec', 'vl1/del', 'web'],
    ])
  })

  it('sends the food-only waitlist mail\'s links to the store of the phone with its own campaign, and has none of the other services\' links', async () => {
    const links = ['header', 'open', 'qr', 'madplan', 'indkob', 'mad', 'end']
    for (const link of links) {
      const iphone = await get('vm1', link, IPHONE)
      expect(iphone.headers.get('x-altid-mail-link'), link).toBe('valid')
      expect(iphone.headers.get('location'), link).toBe('https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_mail_vm1&mt=8')
    }
    expect(tracked.map((t) => [t.props.campaign, t.props.mail_link, t.props.store])).toEqual(
      links.map((link) => ['venteliste-dec', `vm1/${link}`, 'appstore']),
    )
    for (const link of ['budget', 'navigation', 'tryg', 'energi', 'del']) {
      expect((await get('vm1', link, IPHONE)).headers.get('x-altid-mail-link'), `vm1/${link}`).toBe('invalid')
    }
  })

  it('sends the relaunch mail\'s links to the store of the phone with its own campaign, counted apart as venteliste-genstart', async () => {
    const links = ['header', 'open', 'qr', 'saving', 'tryg', 'budget', 'expenses', 'mad', 'indkob', 'energi', 'goal', 'end']
    for (const link of links) {
      const iphone = await get('vl2', link, IPHONE)
      expect(iphone.headers.get('x-altid-mail-link'), link).toBe('valid')
      expect(iphone.headers.get('location'), link).toBe(appStore('vl2'))
    }
    expect((await get('vl2', 'goal', ANDROID)).headers.get('location')).toBe(play('vl2', 'goal'))
    expect(tracked.map((t) => [t.props.campaign, t.props.mail_link, t.props.store])).toEqual([
      ...links.map((link) => ['venteliste-genstart', `vl2/${link}`, 'appstore']),
      ['venteliste-genstart', 'vl2/goal', 'play'],
    ])
  })

  it('keeps each NPS mail\'s links to that mail: n1 has no bedom or del, n1t none of n1\'s blocks', async () => {
    for (const link of ['bedom', 'del']) {
      expect((await get('n1', link, IPHONE)).headers.get('x-altid-mail-link'), `n1/${link}`).toBe('invalid')
    }
    for (const link of N1_LINKS.filter((l) => l !== 'header' && l !== 'qr')) {
      expect((await get('n1t', link, IPHONE)).headers.get('x-altid-mail-link'), `n1t/${link}`).toBe('invalid')
    }
  })

  it('keeps the hard launch buttons to the mails that have them: m0 has no qr or end of its own', async () => {
    for (const link of ['end', 'qr']) {
      const res = await get('m0', link, ANDROID)
      expect(res.headers.get('x-altid-mail-link'), `m0/${link}`).toBe('invalid')
    }
  })

  it('sends the Forsikring waitlist mails (af1, af2: open, qr, steps, tryg, header) to the store of the phone, counted as forsikringstjek-igen', async () => {
    for (const mail of ['af1', 'af2']) {
      for (const link of ['open', 'qr', 'steps', 'tryg', 'header']) {
        tracked.length = 0
        const iphone = await get(mail, link, IPHONE)
        expect(iphone.status).toBe(302)
        expect(iphone.headers.get('x-altid-mail-link'), `${mail}/${link}`).toBe('valid')
        expect(iphone.headers.get('location')).toBe(`${APP_STORE}?pt=129212732&ct=ah_1_mail_${mail}&mt=8`)
        const android = await get(mail, link, ANDROID)
        expect(android.headers.get('location')).toBe(
          `${PLAY}&referrer=${encodeURIComponent(`utm_source=mail_${mail}&utm_medium=email&utm_campaign=ah_1_mail_${mail}&utm_content=${link}`)}`,
        )
        expect(tracked).toEqual([
          {
            event: 'Launch Mail Link Clicked',
            props: { campaign: 'forsikringstjek-igen', mail, link, mail_link: `${mail}/${link}`, store: 'appstore', valid: true, env: 'production' },
          },
          {
            event: 'Launch Mail Link Clicked',
            props: { campaign: 'forsikringstjek-igen', mail, link, mail_link: `${mail}/${link}`, store: 'play', valid: true, env: 'production' },
          },
        ])
      }
    }
  })

  // Figma section G: "Åbn gaven", "Se din personlige besparelse i appen" and the desktop QR code of
  // the Altid Energi December mails, whose QR codes encode /m/ed1/qr and /m/ed2/qr. Risk: a sent
  // mail's button or QR counted as invalid, or under another campaign than the mails' own Resend tag.
  it('sends the Altid Energi December mails (ed1, ed2: open, saving, qr, header) to the store of the phone, counted as energi-december', async () => {
    for (const mail of ['ed1', 'ed2']) {
      for (const link of ['open', 'saving', 'qr', 'header']) {
        tracked.length = 0
        const iphone = await get(mail, link, IPHONE)
        expect(iphone.headers.get('x-altid-mail-link'), `${mail}/${link}`).toBe('valid')
        expect(iphone.headers.get('location')).toBe(appStore(mail))
        const android = await get(mail, link, ANDROID)
        expect(android.headers.get('location')).toBe(play(mail, link))
        expect(tracked.map((t) => [t.props.campaign, t.props.mail_link, t.props.store])).toEqual([
          ['energi-december', `${mail}/${link}`, 'appstore'],
          ['energi-december', `${mail}/${link}`, 'play'],
        ])
      }
      expect((await get(mail, 'end', IPHONE)).headers.get('x-altid-mail-link'), `${mail}/end`).toBe('invalid')
    }
  })

  // Figma section G: the button and the desktop QR code of the Altid Energi sign-up receipt, whose
  // QR code encodes /m/ed3/qr. Risk: a sent mail's button or QR counted as invalid, or
  // under the December campaign.
  it('sends the Altid Energi sign-up receipt (ed3: open, qr, header) to the store of the phone, counted as energi-signup', async () => {
    for (const mail of ['ed3']) {
      for (const link of ['open', 'qr', 'header']) {
        tracked.length = 0
        const iphone = await get(mail, link, IPHONE)
        expect(iphone.headers.get('x-altid-mail-link'), `${mail}/${link}`).toBe('valid')
        expect(iphone.headers.get('location')).toBe(appStore(mail))
        const android = await get(mail, link, ANDROID)
        expect(android.headers.get('location')).toBe(play(mail, link))
        expect(tracked.map((t) => [t.props.campaign, t.props.mail_link, t.props.store])).toEqual([
          ['energi-signup', `${mail}/${link}`, 'appstore'],
          ['energi-signup', `${mail}/${link}`, 'play'],
        ])
      }
      expect((await get(mail, 'saving', IPHONE)).headers.get('x-altid-mail-link'), `${mail}/saving`).toBe('invalid')
    }
  })

  it('keeps af1 and af2 to their own links: no end button, and no af code on the hard launch campaign', async () => {
    for (const mail of ['af1', 'af2']) {
      const res = await get(mail, 'end', ANDROID)
      expect(res.headers.get('x-altid-mail-link'), `${mail}/end`).toBe('invalid')
    }
    expect(tracked.map((t) => t.props.campaign)).toEqual(['forsikringstjek-igen', 'forsikringstjek-igen'])
  })

  it('sends the welcome mail share button (m0/del) to /del with via=hjem-welcome on every phone, and counts it', async () => {
    for (const ua of [IPHONE, ANDROID, IPAD]) {
      const res = await get('m0', 'del', ua)
      expect(res.status).toBe(302)
      expect(res.headers.get('x-altid-mail-link')).toBe('valid')
      expect(res.headers.get('location')).toBe('https://www.altidhjem.dk/del?via=hjem-welcome')
      expect(res.headers.get('cache-control')).toBe('no-store')
    }
    expect(tracked).toHaveLength(3)
    expect(tracked[0]).toEqual({
      event: 'Launch Mail Link Clicked',
      props: { campaign: 'alt605', mail: 'm0', link: 'del', mail_link: 'm0/del', store: 'web', valid: true, env: 'production' },
    })
  })

  it('reads m0/del as typed with capitals or a full stop, and answers HEAD without counting', async () => {
    const typed = await get('M0', 'Del.', IPHONE)
    expect(typed.headers.get('location')).toBe('https://www.altidhjem.dk/del?via=hjem-welcome')
    expect(tracked[0].props.mail_link).toBe('m0/del')
    trackMock.mockClear()
    const head = await get('m0', 'del', IPHONE, 'HEAD')
    expect(head.status).toBe(302)
    expect(head.headers.get('location')).toBe('https://www.altidhjem.dk/del?via=hjem-welcome')
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('keeps open and del to the welcome mail: on another mail they are unknown links that go to a store', async () => {
    for (const link of ['open', 'del']) {
      const res = await get('a1a', link, ANDROID)
      expect(res.headers.get('x-altid-mail-link')).toBe('invalid')
      expect(res.headers.get('location')).toBe(play('a1a', 'unknown'))
    }
    // An unknown mail never reaches the override, even with a known override link.
    const res = await get('m9', 'del', IPHONE)
    expect(res.headers.get('location')).toBe(appStore('unknown'))
    expect(tracked.map((t) => t.props.mail_link)).toEqual(['a1a/unknown', 'a1a/unknown', 'unknown/unknown'])
  })

  it('never resolves an inherited object key as an override', async () => {
    for (const link of ['constructor', 'tostring', '__proto__']) {
      const res = await get('m0', link, IPHONE)
      expect(res.headers.get('x-altid-mail-link')).toBe('invalid')
      expect(res.headers.get('location')).toBe(appStore('m0'))
    }
  })

  it('encodes the Play referrer once, so the store reads utm_content back', async () => {
    const res = await get('a1c', 'intro-play-wide', ANDROID)
    const location = new URL(res.headers.get('location')!)
    const referrer = new URLSearchParams(location.searchParams.get('referrer')!)
    expect(Object.fromEntries(referrer)).toEqual({
      utm_source: 'mail_a1c',
      utm_medium: 'email',
      utm_campaign: 'ah_1_mail_a1c',
      utm_content: 'intro-play-wide',
    })
  })

  it('sends the header image to the store of the phone', async () => {
    expect((await get('a1a', 'header', ANDROID)).headers.get('location')).toBe(play('a1a', 'header'))
    expect((await get('a1a', 'header', IPHONE)).headers.get('location')).toBe(appStore('a1a'))
    expect((await get('a1a', 'header', IPAD)).headers.get('location')).toBe(appStore('a1a'))
  })

  it('still sends a person to a store on an unknown code, and counts it as invalid with no raw text', async () => {
    const res = await get('peter@example.com', 'intro-appstor', ANDROID)
    expect(res.status).toBe(302)
    expect(res.headers.get('x-altid-mail-link')).toBe('invalid')
    expect(res.headers.get('location')).toBe(play('unknown', 'unknown'))
    expect(tracked).toEqual([
      {
        event: 'Launch Mail Link Clicked',
        props: {
          campaign: 'alt605',
          mail: 'unknown',
          link: 'unknown',
          mail_link: 'unknown/unknown',
          store: 'play',
          valid: false,
          env: 'production',
        },
      },
    ])
  })

  it('counts a tap by a person with exactly the allowlisted values', async () => {
    await get('m2h', 'qr-play', IPHONE)
    expect(tracked).toEqual([
      {
        event: 'Launch Mail Link Clicked',
        props: {
          campaign: 'alt605',
          mail: 'm2h',
          link: 'qr-play',
          mail_link: 'm2h/qr-play',
          store: 'play',
          valid: true,
          env: 'production',
        },
      },
    ])
  })

  it('tells preview clicks apart from production ones', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    await get('a1a', 'intro-appstore', IPHONE)
    expect(tracked[0].props.env).toBe('preview')
  })

  it('does not count bots, scripts or a missing user agent, and still redirects them', async () => {
    for (const ua of ['Slackbot-LinkExpanding 1.0', 'curl/8.7.1', null]) {
      const res = await get('a1a', 'intro-appstore', ua)
      expect(res.status).toBe(302)
    }
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('never counts a HEAD request, and answers it like the GET', async () => {
    const res = await get('a1b', 'end-play', IPHONE, 'HEAD')
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(play('a1b', 'end-play'))
    expect(res.headers.get('x-altid-mail-link')).toBe('valid')
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('redirects even when Amplitude fails', async () => {
    trackMock.mockRejectedValueOnce(new Error('Amplitude answered 400'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await get('a1d', 'qr-appstore', IPHONE)
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(appStore('a1d'))
    expect(error).toHaveBeenCalledWith('mail link click not recorded', 'Amplitude answered 400')
    error.mockRestore()
  })

  it('counts a tap per IP up to the hourly limit, and still redirects past it', async () => {
    await get('a1a', 'intro-appstore', IPHONE)
    const [key, max, windowSeconds] = rateLimit.mock.calls[0]
    expect([max, windowSeconds]).toEqual([120, 3600])
    expect(trackMock).toHaveBeenCalledTimes(1)
    // A keyed hash, the same for the same IP, never the IP itself.
    expect(key).toMatch(/^mail-link:[0-9a-f]{32}$/)
    expect(key).not.toContain('203.0.113.7')
    expect(key).not.toBe(`mail-link:${createHash('sha256').update('203.0.113.7').digest('hex').slice(0, 32)}`)
    await get('a1c', 'qr-play', IPHONE)
    expect(rateLimit.mock.calls[1][0]).toBe(key)
    await get('a1c', 'qr-play', IPHONE, 'GET', { 'x-forwarded-for': '198.51.100.9' })
    expect(rateLimit.mock.calls[2][0]).not.toBe(key)
    trackMock.mockClear()
    limited = true
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await get('a1a', 'intro-appstore', IPHONE)
    expect(res.status).toBe(302)
    expect(trackMock).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('does not count a tap when the rate limit cannot be checked, and says so', async () => {
    limitError = new Error('rate limit unavailable: boom')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await get('a1a', 'intro-appstore', IPHONE)
    expect(res.status).toBe(302)
    expect(trackMock).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith('mail link click not recorded', 'rate limit unavailable: boom')
    error.mockRestore()
  })

  it('does not count a tap without the IP secret, rather than store an unkeyed IP hash', async () => {
    vi.stubEnv('REFERRAL_IP_SALT', '')
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await get('a1a', 'intro-appstore', IPHONE)
    expect(res.status).toBe(302)
    expect(rateLimit).not.toHaveBeenCalled()
    expect(trackMock).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith(
      'mail link click not recorded',
      'REFERRAL_IP_SALT is not set: will not rate-limit on an unkeyed IP',
    )
    error.mockRestore()
  })

  it('gives a hung rate-limit check up after 3 s and counts nothing', async () => {
    vi.useFakeTimers()
    rateLimit.mockImplementationOnce(() => new Promise(() => {}))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const req = new NextRequest('https://www.altidhjem.dk/m/a1a/intro-appstore', {
      headers: { 'user-agent': IPHONE, 'x-forwarded-for': '203.0.113.7' },
    })
    const res = await GET(req, { params: Promise.resolve({ mail: 'a1a', link: 'intro-appstore' }) })
    expect(res.status).toBe(302)
    const done = Promise.all(afterTasks.splice(0))
    await vi.advanceTimersByTimeAsync(3000)
    await done
    expect(trackMock).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith('mail link click not recorded', 'rate limit check did not answer within 3000 ms')
    error.mockRestore()
    vi.useRealTimers()
  })

  it('does not count a browser prefetch', async () => {
    await get('a1a', 'intro-appstore', IPHONE, 'GET', { 'sec-purpose': 'prefetch' })
    await get('a1a', 'intro-appstore', IPHONE, 'GET', { purpose: 'prefetch' })
    expect(trackMock).not.toHaveBeenCalled()
  })

  it('reads a code that a mail program capitalised or glued a full stop onto', async () => {
    const res = await get('A1A', 'qr-play).', IPHONE)
    expect(res.headers.get('x-altid-mail-link')).toBe('valid')
    expect(res.headers.get('location')).toBe(play('a1a', 'qr-play'))
    expect(tracked[0].props.mail_link).toBe('a1a/qr-play')
  })

  it('is never cached, so every tap reaches the counter', async () => {
    const res = await get('a1a', 'intro-appstore', IPHONE)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('vary')).toBe('User-Agent')
  })
})

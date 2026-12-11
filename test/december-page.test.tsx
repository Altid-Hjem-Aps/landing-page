import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DecemberPage, { generateMetadata } from '@/app/december/page'
import StoreBadges from '@/components/StoreBadges'
import DecemberHero from '@/components/site/DecemberHero'
import DecemberHeroCopy from '@/components/site/DecemberHeroCopy'
import DecemberSteps from '@/components/site/DecemberSteps'
import { HERO } from '@/components/site/copy'
import { readUserCount } from '@/lib/user-count'
import { MotionPrefs } from '@/components/site/MotionPrefs'
import BillCheck from '@/components/site/BillCheck'
import QrImage from '@/components/site/QrImage'
import SiteNav from '@/components/site/SiteNav'
import { DecemberAdProvider, resetDecemberAd } from '@/components/site/useDecemberAd'
import { resetDecemberClock } from '@/components/site/useDecemberOffer'
import { decemberOfferSecondsLeft } from '@/lib/energi-offer'
import { DECEMBER_FOOTER_QR, decemberQrImage, STORES } from '@/lib/store-links'

// The Meta ads' page for Altid Energi's December offer (/december). The risks: an ad visitor's
// first screen without the offer (the server's HTML saying the standing offer), 3 months promised
// after 31 December, the ads' terms changed, the comparison showing other figures than
// altidenergi.dk, and the ads' downloads and taps mixed into the front page's because a link or a
// count lost the page's own campaign.
// Faked at the boundary only: the clock, the route (next/navigation), matchMedia, sendBeacon, and
// the App Store rating lookup (test/app-rating.test.tsx covers that).

let pathname = '/december'
let computer = false
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))
// connection() needs a request scope that a unit test does not have; the page awaits it first.
vi.mock('next/server', async () => ({ ...(await vi.importActual<typeof import('next/server')>('next/server')), connection: async () => {} }))
// The bill reader talks to pdf.js and tesseract.js in the browser: the test hands it a bill's text.
const readBill = vi.hoisted(() => vi.fn<(file: File) => Promise<string>>())
vi.mock('@/lib/bill-reader', () => ({ readBill: (file: File) => readBill(file) }))
// The user count reads the admin snapshot over the network (lib/user-count has its own test).
vi.mock('@/lib/user-count', async (original) => ({
  ...(await original<typeof import('@/lib/user-count')>()),
  readUserCount: vi.fn(async () => 10000),
}))
// The price comparison reads Strømligning over the network (lib/elselskaber has its own test):
// the same six prices for every consumption here.
vi.mock('@/lib/elselskaber', async (original) => {
  const real = await original<typeof import('@/lib/elselskaber')>()
  const rows = real.COMPANIES.map((c, i) => ({ slug: c.slug, name: c.name, product: c.name, price: 216 * (i + 1), ours: c.ours }))
  return { ...real, getComparison: async () => ({ prices: Object.fromEntries(real.allConsumptions().map((kwh) => [kwh, rows])), readAt: Date.now() }) }
})
vi.mock('@/components/site/AppRating', async (original) => {
  const { RatingLine } = await original<typeof import('@/components/site/AppRating')>()
  return { default: () => <RatingLine rating={{ average: 4.5 }} users={5000} /> }
})

const beacon = vi.fn((url: string, data: Blob) => {
  void url
  void data
  return true
})

// Literal on purpose: what App Store Connect and Play Console will show for the ads.
const APP_STORE = 'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_meta_dec&mt=8'
const PLAY = 'https://play.google.com/store/apps/details?id=dk.altidhjem.app&referrer=utm_source%3Daltidhjem_dk%26utm_campaign%3Dah_1_meta_dec'
const TERMS =
  'Tilbud fra Altid Energi til nye elkunder, der tilmelder sig via Altid Hjem senest 31. december 2026. Gælder elabonnementet de første 3 måneder. Herefter fra 18 kr. om måneden afhængigt af forbrug. Du betaler fortsat for strøm, nettarif, afgifter og moms.'
// "3 måneder" in words and "3 mdr." on the saving screen's sticker.
const THREE_MONTHS = /3\s*(måneder|mdr)/
const DIRECT = 'https://tilmeld.altidenergi.dk/signup/altid-hjem-3m-saeraftale'

beforeEach(() => {
  vi.useFakeTimers()
  computer = false
  window.matchMedia = ((query: string) => ({ matches: query.includes('pointer: fine') ? computer : false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { sendBeacon: beacon }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  // jsdom plays no video and its play() returns nothing; a browser's returns a promise. The ads'
  // film phone (FilmPhone) starts its film when a visit from an ad renders.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  beacon.mockClear()
})

// Set per test or per describe below; put back after each, so nothing leaks into the next test.
const realMatchMedia = window.matchMedia
const realScrollIntoView = Element.prototype.scrollIntoView

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.matchMedia = realMatchMedia
  Element.prototype.scrollIntoView = realScrollIntoView
  resetDecemberAd()
  resetDecemberClock()
  window.history.replaceState(null, '', '/')
  pathname = '/december'
})

const plain = (text: string) => text.replaceAll(' ', ' ')
const pageText = () => plain(document.body.textContent as string)
// The h1's words, its marked part (DecemberHeroCopy) included.
const heading = (html: string) => plain(html).match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '')
const secondsNow = () => decemberOfferSecondsLeft(Date.now())

/** The hero on its own, inside the page's ad provider when the server read an ad, with its two
 * store links (App Store, Google Play). */
function renderHero(serverAd: string | null = null, named = serverAd !== null) {
  const view = render(
    <DecemberAdProvider ad={serverAd} named={named}>
      <MotionPrefs>
        <DecemberHero serverSeconds={secondsNow()} />
      </MotionPrefs>
    </DecemberAdProvider>,
  )
  const [appStore, play] = screen.getAllByRole('link', { name: 'Hent appen gratis' })
  return { appStore, play, unmount: view.unmount }
}

/** Taps a link without leaving the page, and returns what the store-click count said. */
async function tap(link: HTMLElement) {
  link.addEventListener('click', (e) => e.preventDefault())
  fireEvent.click(link)
  const call = beacon.mock.calls.findLast(([sent]) => sent === '/api/forside/store-click')
  expect(call?.[0]).toBe('/api/forside/store-click')
  return JSON.parse(await (call as [string, Blob])[1].text())
}

describe('the December page', () => {
  it('is rendered with the request’s own clock: the offer, the deadline and the countdown in December, the terms only in the FAQ, the standing offer from 1 January', async () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    vi.mocked(readUserCount).mockClear()
    const december = plain(renderToString(await DecemberPage({ searchParams: Promise.resolve({}) })))
    // Its voices' title has no user count, so the page never waits on the admin for one.
    expect(readUserCount).not.toHaveBeenCalled()
    expect(heading(december)).toBe('3 måneders gratis elabonnement')
    expect(december).toContain('Hent Altid Hjem-appen gratis og bliv kunde hos Altid Energi gennem appen senest 31. december. Så får du 3 måneders gratis elabonnement.')
    expect(december).toContain('Tilbuddet slutter om')
    // altidenergi.dk's hero on our page (Thor 10 Dec 2026): the 3 months marked, and the film card that
    // ends on them, with sound a tap away.
    expect(december).toContain('<mark class="dh-mark">3 måneders gratis</mark>')
    expect(december).toContain('src="/site/december/hero-film.mp4"')
    expect(december).toContain('Se filmen')
    // altidenergi.dk's price comparison right under the voices (Thor 11 Dec 2026), with the day it was made.
    const voices = december.indexOf('Hør, hvorfor over 15.000 danskere har Altid Energi')
    const compare = december.indexOf('Sammenlign med andre elselskaber')
    expect(voices).toBeGreaterThan(-1)
    expect(compare).toBeGreaterThan(voices)
    expect(compare).toBeLessThan(december.indexOf('data-b="steps"'))
    expect(december.slice(compare)).toMatch(/Sammenligning foretaget(<!-- -->)? <strong>6\. december 2026<\/strong>/)
    // The ads' terms are in the FAQ, not printed under the hero (Thor 6 Dec 2026).
    expect(december).not.toContain(TERMS)
    expect(december).toContain('Du betaler fortsat for strøm, nettarif, afgifter og moms.')
    expect(december).toContain('Hent Altid Hjem og få 3 måneders gratis elabonnement')
    expect(december).toContain('Tjek din elregning')
    expect(december).toContain('Vi læser regningen her i din browser. Den sendes ikke til os eller andre, og den gemmes ikke.')
    expect(december).toContain('Altid Hjem er skabt af teamet bag Altid Energi')
    expect(december).toContain('Spørgsmål om tilbuddet')
    expect(december).toContain('Hvordan bliver jeg kunde?')
    // The copy rules for the whole page, the ads' words included. The final block's gallery is the
    // front page's, its Energi alt text included, and stays as it is there.
    const campaignCopy = december.replaceAll(HERO.secondScreens[2].alt, '')
    expect(campaignCopy.match(/.{60}(billigst|gratis strøm|kun i december|\u2014|\u2013).{40}/i)?.[0]).toBeUndefined()
    expect((await generateMetadata()).title).toBe('Altid Energi: 3 måneders gratis elabonnement med Altid Hjem')

    vi.setSystemTime('2027-01-01T00:00:01+01:00')
    const january = renderToString(await DecemberPage({ searchParams: Promise.resolve({}) }))
    expect(heading(january)).toBe('Første måned gratis')
    // The film ends on the 3 months, so it goes with them.
    expect(january).not.toContain('hero-film.mp4')
    expect(plain(january)).not.toMatch(THREE_MONTHS)
    expect(plain(january)).not.toContain(TERMS)
    expect(plain(january)).not.toContain('Spørgsmål om tilbuddet')
    expect(plain(january)).toContain('Ofte stillede spørgsmål')
    expect((await generateMetadata()).title).toBe('Altid Energi: Første måned gratis med Altid Hjem')
  })

  it('opens with the offer for every visit, each ad’s own film or picture for its visitors, and the clay figure for the price ads', async () => {
    vi.setSystemTime('2026-12-10T12:00:00+01:00')
    const raw = async (utm_content?: string) => renderToString(await DecemberPage({ searchParams: Promise.resolve(utm_content ? { utm_content } : {}) }))
    const page = async (utm_content?: string) => plain(await raw(utm_content))
    // Each ad's own creative on the big phone (Thor 10 Dec 2026), in any ad set: a film with its
    // sound button (f11 has no sound), or a picture. The price ads also get the clay figure.
    const cases: [string, string, { sound?: boolean; clay?: boolean }][] = [
      ['s1_f2_saadan-lyder-elprisen', 'annonce/f2.mp4', { sound: true, clay: true }],
      ['s1_f22_juleaften', 'annonce/f22.mp4', { sound: true, clay: true }],
      ['s1_f23', 'annonce/f23.mp4', { sound: true, clay: true }],
      ['s2_b3', 'annonce/b3.webp', { clay: true }],
      ['s1_b5_hvornaar-dyrest', 'annonce/b5.webp', { clay: true }],
      ['s1_f20_alt-for-mange-regninger', 'annonce/f20.mp4', { sound: true }],
      ['s1_j12_julelysene', 'annonce/j12.mp4', { sound: true }],
      ['s2_f11_swipe', 'annonce/f11.mp4', {}],
      ['s1_b1', 'annonce/b1.webp', {}],
    ]
    for (const [ad, creative, { sound, clay }] of cases) {
      const markup = await raw(ad)
      const html = plain(markup)
      // The same offer heading as every other visit (Thor 10 Dec 2026: no headline of our own).
      expect(heading(html), ad).toBe('3 måneders gratis elabonnement')
      expect(html, ad).toContain('bliv kunde hos Altid Energi gennem appen senest 31. december')
      expect(html, ad).toContain('Tilbuddet slutter om')
      expect(html, ad).toContain('15.000+ danskere har allerede skiftet til Altid Energi')
      // A film by its own address, a picture through the image optimiser (next/image).
      expect(markup.includes(`/site/december/${creative}`) || markup.includes(encodeURIComponent(`/site/december/${creative}`)), ad).toBe(true)
      expect(markup, ad).toContain('class="h-phones" data-ad=')
      expect(markup, ad).toContain('h-second')
      expect(html.includes('Tænd lyd'), ad).toBe(Boolean(sound))
      if (clay) {
        // Its picture sheets load when it first looks in (test/clay-peek-sheets), not with the page.
        expect(markup, ad).toContain('class="h-peeks" data-side="none"')
        expect(markup, ad).not.toContain('ler-kik-')
      } else {
        expect(markup, ad).not.toContain('h-peeks')
      }
      // The copy rules, as for the page above (the final block's gallery is the front page's).
      expect(html.replaceAll(HERO.secondScreens[2].alt, '').match(/.{60}(billigst|gratis strøm|kun i december|\u2014|\u2013).{40}/i)?.[0], ad).toBeUndefined()
    }
    // An ad with no creative of its own, no ad and a source that is no ad of ours get the page's
    // own phones, with the same offer heading.
    for (const ad of ['s1_g15', 's1_f200', 'nyhedsbrev', undefined]) {
      const markup = await raw(ad)
      const html = plain(markup)
      expect(heading(html), ad).toBe('3 måneders gratis elabonnement')
      expect(html, ad).toContain('bliv kunde hos Altid Energi gennem appen senest 31. december')
      // Altid Energi's promises and customer count are on every December visit, and no App Store
      // stars or app user count beside them (Thor 10 Dec 2026: two counts confuse).
      expect(html, ad).toContain('15.000+ danskere har allerede skiftet til Altid Energi')
      expect(html, ad).toContain('Intet spottillæg')
      expect(html, ad).toContain('Ingen gebyrer')
      expect(html, ad).toContain('Ingen binding')
      expect(html, ad).not.toContain('5.000+ danskere har allerede appen')
      expect(markup, ad).not.toContain('h-rating')
      expect(markup, ad).not.toMatch(/site(\/|%2F)december(\/|%2F)annonce/)
      expect(markup, ad).not.toContain('data-ad=')
      expect(markup, ad).not.toContain('h-peeks')
      expect(markup, ad).toContain('h-second')
    }
    // The steps come before the bill check, which almost no visit used right under the hero.
    const order = await raw()
    // App of the Day and the testimonials come right after the hero, before the steps.
    expect(order.indexOf('data-b="proof"')).toBeGreaterThan(order.indexOf('data-b="hero"'))
    expect(order.indexOf('data-b="proof"')).toBeLessThan(order.indexOf('data-b="steps"'))
    expect(plain(order)).toContain('App of the Day')
    // Altid Energi customers' words from Trustpilot here, not the app users' quotes from the front page.
    expect(plain(order)).toContain('Hør, hvorfor over 15.000 danskere har Altid Energi')
    expect(plain(order)).not.toContain('Hør, hvorfor over 5.000 danskere har appen')
    expect(plain(order)).toContain('strøm til indkøbspris')
    expect(plain(order)).toContain('Trustpilot, november 2026')
    expect(plain(order)).not.toContain('Optometrist')
    expect(order.indexOf('data-b="steps"')).toBeGreaterThan(0)
    expect(order.indexOf('data-b="steps"')).toBeLessThan(order.indexOf('data-b="billcheck"'))
    // From 1 January every visit gets the standing offer, the price ads' too.
    vi.setSystemTime('2027-01-01T00:00:01+01:00')
    expect(heading(await page('s1_f2_saadan-lyder-elprisen'))).toBe('Første måned gratis')
    expect(await raw('s1_f2_saadan-lyder-elprisen')).not.toContain('elpris-skaerm.mp4')
  })

  it('drops the 3 months, the countdown, the terms and the direct sign-up on a page left open over midnight', () => {
    vi.setSystemTime('2026-12-31T23:59:59+01:00')
    render(
      <DecemberHeroCopy serverSeconds={secondsNow()}>
        <span />
      </DecemberHeroCopy>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('3 måneders gratis elabonnement')
    expect(screen.getByRole('link', { name: 'Gå til tilmeldingen' }).getAttribute('href')).toBe(DIRECT)
    expect(pageText()).not.toContain(TERMS)

    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Første måned gratis')
    expect(pageText()).not.toMatch(THREE_MONTHS)
    expect(pageText()).not.toContain('Tilbuddet slutter om')
    expect(pageText()).not.toContain(TERMS)
    expect(screen.queryByRole('link', { name: 'Gå til tilmeldingen' })).not.toBeInTheDocument()
    expect(pageText()).toContain('100 % rabat på elabonnementet den første måned')
  })

  it('sends the hero’s store tap to the store with the ads’ own campaign, and counts it under the page', async () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    window.history.replaceState(null, '', '/december')
    const { appStore, play } = renderHero()
    expect(appStore.getAttribute('href')).toBe(APP_STORE)
    expect(play.getAttribute('href')).toBe(PLAY)
    expect(await tap(play)).toEqual({ store: 'play', position: 'hero', slug: 'december' })
  })

  it('carries the Meta ad the server read to Google Play and the tap count, and keeps it on a move back to the bare address', async () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    window.history.replaceState(null, '', '/december')
    const first = renderHero('s1_f20')
    // The App Store keeps the page's one campaign: Apple drops a campaign's rows under 5 devices.
    expect(first.appStore.getAttribute('href')).toBe(APP_STORE)
    expect(first.play.getAttribute('href')).toBe(`${PLAY}%26utm_content%3Ds1_f20`)
    expect(await tap(first.play)).toEqual({ store: 'play', position: 'hero', slug: 'december', ad: 's1_f20' })
    expect(await tap(first.appStore)).toEqual({ store: 'appstore', position: 'hero', slug: 'december', ad: 's1_f20' })
    first.unmount()
    // A move within the site back to the bare address: the ad stays with the visit.
    window.history.replaceState(null, '', '/december')
    expect(renderHero().play.getAttribute('href')).toBe(`${PLAY}%26utm_content%3Ds1_f20`)
  })

  it('links with the newest ad the server read, and counts that one', async () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    window.history.replaceState(null, '', '/december')
    renderHero('s1_f20').unmount()
    const { play } = renderHero('s2_j13')
    expect(play.getAttribute('href')).toBe(`${PLAY}%26utm_content%3Ds2_j13`)
    expect(await tap(play)).toEqual({ store: 'play', position: 'hero', slug: 'december', ad: 's2_j13' })
  })

  it('ends the visit’s ad when a later address names a source that is no ad of ours', async () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    window.history.replaceState(null, '', '/december')
    renderHero('s1_f20').unmount()
    const { appStore, play } = renderHero(null, true)
    expect(appStore.getAttribute('href')).toBe(APP_STORE)
    expect(play.getAttribute('href')).toBe(PLAY)
    expect(await tap(play)).toEqual({ store: 'play', position: 'hero', slug: 'december' })
  })

  it('takes the ad from the server only, never from the browser’s address', () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    window.history.replaceState(null, '', '/december?utm_content=s2_x1')
    const { appStore, play } = renderHero()
    expect(appStore.getAttribute('href')).toBe(APP_STORE)
    expect(play.getAttribute('href')).toBe(PLAY)
  })

  it('puts the ad in the server’s first HTML, so a tap before the page wakes up keeps it, and only an ad code of ours', async () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    const html = async (utm_content?: string | string[]) => renderToString(await DecemberPage({ searchParams: Promise.resolve({ utm_content }) }))
    expect(await html('s1_f20_alt-for-mange-regninger')).toContain('utm_content%3Ds1_f20')
    // A repeated parameter: the first one counts.
    expect(await html(['s1_f20_x', 's2_j13'])).toContain('utm_content%3Ds1_f20')
    // Which values are an ad code is test/store-links.test.ts's table; here only that the page uses it.
    for (const none of [undefined, 'brand']) expect(await html(none)).not.toContain('utm_content%3D')
  })

  it('counts the visit with the Meta ad the server read, the same one its store taps send', async () => {
    const visits = async () =>
      (await Promise.all(beacon.mock.calls.filter(([url]) => url === '/api/forside/count').map(async ([, body]) => JSON.parse(await body.text())))).filter((c) => c.event === 'Page Visited')
    // jsdom has no layout: the nav's light-or-dark read finds nothing under it.
    document.elementsFromPoint = () => []
    window.history.replaceState(null, '', '/december?utm_content=s1_f6_smid-gebyrerne-ud')
    render(
      <DecemberAdProvider ad="s1_f6" named>
        <SiteNav base="/" />
      </DecemberAdProvider>,
    ).unmount()
    expect(await visits()).toEqual([{ event: 'Page Visited', props: { page: 'december', slug: 'december', ad: 's1_f6' } }])

    // Opened without an ad of ours: the visit is counted without one.
    beacon.mockClear()
    window.history.replaceState(null, '', '/december?utm_content=brand')
    render(
      <DecemberAdProvider ad={null} named>
        <SiteNav base="/" />
      </DecemberAdProvider>,
    ).unmount()
    expect(await visits()).toEqual([{ event: 'Page Visited', props: { page: 'december', slug: 'december' } }])
  })

  it('counts the visit with the ad when the server’s HTML wakes up, as a visitor from an ad opens the page', async () => {
    document.elementsFromPoint = () => []
    window.history.replaceState(null, '', '/december?utm_content=s1_f6_smid-gebyrerne-ud')
    const tree = (
      <DecemberAdProvider ad="s1_f6" named>
        <SiteNav base="/" />
      </DecemberAdProvider>
    )
    const host = document.createElement('div')
    host.innerHTML = renderToString(tree)
    document.body.append(host)
    const root = await act(async () => hydrateRoot(host, tree))
    const visits = (await Promise.all(beacon.mock.calls.filter(([url]) => url === '/api/forside/count').map(async ([, body]) => JSON.parse(await body.text())))).filter((c) => c.event === 'Page Visited')
    expect(visits).toEqual([{ event: 'Page Visited', props: { page: 'december', slug: 'december', ad: 's1_f6' } }])
    act(() => root.unmount())
    host.remove()
  })

  it('sends no ad with a visit off the December page, even after a visit from an ad', async () => {
    document.elementsFromPoint = () => []
    window.history.replaceState(null, '', '/december')
    renderHero('s1_f20').unmount()
    pathname = '/'
    window.history.replaceState(null, '', '/')
    render(<SiteNav />)
    const [visit] = await Promise.all(beacon.mock.calls.filter(([url]) => url === '/api/forside/count').map(async ([, body]) => JSON.parse(await body.text())))
    expect(visit).toEqual({ event: 'Page Visited', props: { page: 'front', slug: 'front' } })
  })

  it('sends no ad with a store tap off the December page, even after a visit from an ad', async () => {
    window.history.replaceState(null, '', '/december?utm_content=s1_f20_x')
    renderHero('s1_f20').unmount()
    pathname = '/'
    window.history.replaceState(null, '', '/')
    render(<StoreBadges position="hero" variant="cream" size="lg" />)
    const link = screen.getAllByRole('link')[0]
    expect(link.getAttribute('href')).toContain('ct=ah_1_altidhjem_dk')
    expect(await tap(link)).toEqual({ store: 'appstore', position: 'hero', slug: 'front' })
  })

  it('shows only Energi in the hero: Energi and the bill saving on the two phones, Energi’s icon circling and the app’s tips about cheap hours coming in', () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    const { container } = render(
      <MotionPrefs>
        <DecemberHero serverSeconds={secondsNow()} />
      </MotionPrefs>,
    )
    expect([...container.querySelectorAll('.h-orb img')].map((img) => img.getAttribute('src'))).toEqual(['/site/services/strom.svg'])
    const screens = [...container.querySelectorAll('.ph-cycle-screen')].map((img) => decodeURIComponent(img.getAttribute('src') as string).match(/\/site\/app\/[\w-]+\.webp/)?.[0])
    // The small phone shows only the bill with the 3 months as a gift, against an average of three
    // of the largest companies so no single company is named (Thor 11 Dec 2026).
    expect(screens).toEqual(['/site/app/energi-home-hub.webp', '/site/app/energi-saldo.webp', '/site/app/energi-besparelse-gennemsnit.webp'])
    const note = plain(container.querySelector('.dh-notes .hl-note-body')?.textContent as string)
    expect(['Tænd opvaskemaskinen kl. 14, spar 4 kr.', 'Vi siger til kl. 14.']).toContain(note)
  })

  it('swaps the bill check’s saving screen with its 3-month sticker for the standing offer’s from 1 January', () => {
    vi.setSystemTime('2026-12-31T23:59:59+01:00')
    const { container } = render(
      <MotionPrefs>
        <BillCheck serverSeconds={secondsNow()} />
      </MotionPrefs>,
    )
    const screens = () => [...new Set([...container.querySelectorAll('.bc-photo .st-screens image')].map((img) => decodeURIComponent(img.getAttribute('href') as string).match(/\/site\/app\/[\w-]+\.webp/)?.[0]).filter(Boolean))]
    expect(screens()).toEqual(['/site/app/energi-besparelse.webp'])
    act(() => vi.advanceTimersByTime(1000))
    expect(screens()).toEqual(['/site/app/energi-besparelse-standing.webp'])
  })

  it('tells the step guide around the offer, without the front page’s Psst, and step 04 says the standing offer from 1 January', () => {
    vi.setSystemTime('2026-12-31T23:59:59+01:00')
    const { container } = render(<DecemberSteps serverSeconds={secondsNow()} />)
    const shown = () => [...new Set([...container.querySelectorAll('.st-visual image')].map((img) => decodeURIComponent(img.getAttribute('href') as string).match(/\/site\/app\/[\w-]+\.webp/)?.[0]).filter(Boolean))]
    const titles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => plain(h.textContent as string).replace(/^\d\d/, ''))
    expect(plain(screen.getByRole('heading', { level: 2 }).textContent as string)).toBe('Fire trin til 3 måneders gratis elabonnement')
    expect(titles()).toEqual(['Hent appen', 'Forbind banken', 'Se din personlige besparelse', 'Få 3 måneders gratis elabonnement'])
    expect(pageText()).not.toContain('Psst')
    expect(shown()).toEqual(['/site/app/energi-forbind-banken.webp', '/site/app/energi-besparelse.webp'])
    // Step 04's photo has Energi baked in, one phone (Thor 6 Dec 2026).
    expect(container.querySelector('.st-visual img[src*="trin-4-energi"]')).not.toBeNull()

    act(() => vi.advanceTimersByTime(1000))
    expect(titles()[3]).toBe('Bliv kunde hos Altid Energi')
    expect(shown()).toContain('/site/app/energi-besparelse-standing.webp')
    expect(shown()).not.toContain('/site/app/energi-besparelse.webp')
    expect(pageText()).not.toMatch(THREE_MONTHS)
  })

  it('draws no screen masks on step 04’s own photo, whose screen is baked in', () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    const { container } = render(<DecemberSteps serverSeconds={secondsNow()} />)
    const photo = container.querySelector('.st-visual img[src*="trin-4-energi"]')?.closest('.st-frame')
    expect(photo).not.toBeNull()
    expect(photo?.querySelector('svg')).toBeNull()
    expect([...container.querySelectorAll('image')].filter((img) => !img.getAttribute('href'))).toEqual([])
  })

  it('takes the server’s time on the December page where it ends the offer sooner than the visitor’s clock', () => {
    // The visitor's clock is a day behind; the server rendered the page with a minute left.
    vi.setSystemTime('2026-12-30T23:59:00+01:00')
    const { unmount } = render(
      <DecemberHeroCopy serverSeconds={60}>
        <span />
      </DecemberHeroCopy>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('3 måneders gratis elabonnement')
    act(() => vi.advanceTimersByTime(60 * 1000))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Første måned gratis')
    unmount()
    resetDecemberClock()
    // And the other way: a clock in December on a page the server rendered after the deadline.
    vi.setSystemTime('2026-12-20T12:00:00+01:00')
    const { unmount: unmount2 } = render(
      <DecemberHeroCopy serverSeconds={0}>
        <span />
      </DecemberHeroCopy>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Første måned gratis')
    unmount2()
    resetDecemberClock()
    // A page fetched at 23:55 and opened at 00:02 (an in-app browser loading the ad's page ahead of
    // the tap) does not stretch the offer past midnight.
    vi.setSystemTime('2027-01-01T00:02:00+01:00')
    render(
      <DecemberHeroCopy serverSeconds={300}>
        <span />
      </DecemberHeroCopy>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Første måned gratis')
  })

  it('opens the ads’ own QR code from a store pill on a computer', () => {
    computer = true
    render(
      <div className="site">
        <StoreBadges position="hero" variant="cream" size="lg" motion qr />
      </div>,
    )
    fireEvent.click(screen.getAllByRole('button')[0])
    expect(screen.getByRole('img', { name: /App Store/ }).getAttribute('src')).toBe(decemberQrImage('appstore'))
  })

  it('has QR codes for a computer that say the same campaign links, the footer’s through /qr with the page', () => {
    const links: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), 'test/fixtures/december-qr-links.json'), 'utf8'))
    expect(links).toEqual({ 'december-appstore': APP_STORE, 'december-play': PLAY, 'december-footer': 'https://www.altidhjem.dk/qr?src=footer&p=december' })
    for (const store of STORES) expect(existsSync(join(process.cwd(), 'public', decemberQrImage(store))), store).toBe(true)
    expect(existsSync(join(process.cwd(), 'public', DECEMBER_FOOTER_QR))).toBe(true)
  })

  it('shows the footer’s own code on the December page, and the site’s anywhere else', () => {
    const { unmount } = render(<QrImage source="footer" size={104} />)
    expect(screen.getByRole('img').getAttribute('src')).toBe(DECEMBER_FOOTER_QR)
    unmount()
    pathname = '/'
    render(<QrImage source="footer" size={104} />)
    expect(screen.getByRole('img').getAttribute('src')).toBe('/site/qr/app-footer.svg')
  })
})

// The bill check (BillCheck): the bill is read on the device (the reader is faked here with a
// bill's text), the calculator is the manual route and the result. The risks: a bill read that does
// not reach the calculator, a period question that makes the wrong year, a saving shown where Altid
// Energi costs more, a failed read that says nothing, and the store buttons losing the campaign.
describe('the bill check on the December page', () => {
  const NORLYS_BILL = 'Norlys Energi A/S\nAfregningsperiode 01.08.2026 - 31.08.2026\nForbrug 211 kWh\nStrøm 211 kWh\nRadius Elnet A/S'
  const pick = (text: string) => {
    readBill.mockResolvedValueOnce(text)
    fireEvent.change(screen.getByLabelText('Vælg din regning'), { target: { files: [new File(['%PDF'], 'regning.pdf', { type: 'application/pdf' })] } })
  }
  const select = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement
  const yearly = () => (screen.getByRole('textbox', { name: /Mit årlige forbrug/ }) as HTMLInputElement).value
  const openCalculator = () => fireEvent.click(screen.getByRole('button', { name: 'Beregn manuelt' }))

  beforeEach(() => {
    vi.useRealTimers()
    readBill.mockReset()
    // jsdom has no layout: a read bill scrolls to the result.
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('says the bill is read on the device, shows the photo until "Beregn manuelt" puts the calculator in its place, and asks for a company before it prices anything', () => {
    const { container } = render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    expect(pageText()).toContain('Vi læser regningen her i din browser. Den sendes ikke til os eller andre, og den gemmes ikke.')
    expect(screen.queryByRole('combobox', { name: 'Vælg selskab' })).not.toBeInTheDocument()
    expect(container.querySelector('.bc-photo')).toBeVisible()
    openCalculator()
    expect(container.querySelector('.bc-photo')).not.toBeVisible()
    expect(screen.getByRole('button', { name: 'Beregn manuelt' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Vælg dit elselskab, så regner vi efter.')).toBeVisible()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('opens the calculator on the bill’s result: a year at the company against Altid Energi', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick(NORLYS_BILL)
    expect(await screen.findByRole('table')).toBeVisible()
    expect(select('Vælg selskab').value).toBe('Norlys')
    expect(select('Vælg produkt').value).toBe('FlexEl')
    expect(yearly()).toBe('2.484')
    expect(pageText()).toContain('211 kWh på 31 dage, regnet om til et år')
    expect(pageText()).toContain('Vi kunne ikke læse produktet, så vi har valgt det mest almindelige.')
    const rows = within(screen.getByRole('table')).getAllByRole('row').map((r) => plain(r.textContent as string))
    expect(rows.at(-1)).toBe('I alt670 kr.216 kr.')
    expect(plain(screen.getByText('Du sparer ca.').closest('p')?.textContent as string)).toBe('Du sparer ca.454 kr. om året')
  })

  it('asks how long the consumption covers when the bill has no period, prices nothing until it is answered, and makes a year of the answer', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick('Andel Energi\nFlexEnergi\nForbrug 265 kWh')
    const month = await screen.findByRole('button', { name: '1 måned' })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(yearly()).toBe('')
    fireEvent.click(month)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(yearly()).toBe('3.180')
    expect(pageText()).toContain('265 kWh for 1 måned, regnet om til et år')
  })

  it('says so honestly where Altid Energi is not cheaper', () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    openCalculator()
    fireEvent.change(select('Vælg selskab'), { target: { value: 'Budget Energi' } })
    fireEvent.change(screen.getByRole('slider'), { target: { value: '2000' } })
    expect(pageText()).toContain('Med dit forbrug er Altid Energi ikke billigere end Budget Energi på tillæg og abonnement.')
    expect(pageText()).not.toContain('Du sparer ca.')
  })

  it('works by hand too: a home’s consumption, a company and a product', () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    openCalculator()
    fireEvent.change(select('Vælg forbrug'), { target: { value: '12000' } })
    fireEvent.change(select('Vælg selskab'), { target: { value: 'Norlys' } })
    fireEvent.change(select('Vælg produkt'), { target: { value: 'FlexEl' } })
    expect(yearly()).toBe('12.000')
    expect(within(screen.getByRole('table')).getAllByRole('row').map((r) => plain(r.textContent as string)).at(-1)).toMatch(/^I alt.*696 kr\.$/)
  })

  it('clears an earlier bill’s result when a file cannot be read, and opens the calculator to set it by hand', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick(NORLYS_BILL)
    expect(await screen.findByRole('table')).toBeInTheDocument()
    readBill.mockRejectedValueOnce(new Error('unreadable'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fireEvent.change(screen.getByLabelText('Vælg din regning'), { target: { files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] } })
    expect(await screen.findByText(/Vi kunne ikke læse filen/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(select('Vælg selskab')).toBeVisible()
    expect(select('Vælg selskab').value).toBe('')
  })

  it('opens the calculator when the first file cannot be read', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    readBill.mockRejectedValueOnce(new Error('unreadable'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fireEvent.change(screen.getByLabelText('Vælg din regning'), { target: { files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] } })
    expect(await screen.findByText(/Vi kunne ikke læse filen/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Beregn manuelt' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('says when it is an Altid Energi bill, and prices nothing', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick('Altid Energi A/S\nAltid Energi\nStrøm til indkøbspris 300 kWh')
    expect(await screen.findByText(/Det ligner en regning fra Altid Energi/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('takes a typed consumption as a Danish number, beyond the slider’s 20.000 up to Altid Energi’s last step at 50.000', () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    openCalculator()
    const field = screen.getByRole('textbox', { name: /Mit årlige forbrug/ })
    fireEvent.change(field, { target: { value: '25.000' } })
    expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('20000')
    fireEvent.blur(field)
    expect(yearly()).toBe('25.000')
    fireEvent.change(field, { target: { value: '2.500,5' } })
    fireEvent.blur(field)
    expect(yearly()).toBe('2.501')
    fireEvent.change(field, { target: { value: '90000' } })
    expect(yearly()).toBe('50.000')
    fireEvent.blur(field)
    expect(yearly()).toBe('50.000')
  })

  it('says what it could not see: a bill without a known company, and one without any consumption', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick('Elregning\nForbrug 2.484 kWh\nÅrsforbrug 2.484 kWh')
    expect(await screen.findByText('Vi kunne ikke se selskabet. Vælg det her.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    pick('Norlys Energi A/S\nFlexEl\nTak for din betaling')
    expect(await screen.findByText('Vi kunne ikke se dit forbrug. Brug skyderen, eller vælg din bolig.')).toBeInTheDocument()
    expect(select('Vælg selskab').value).toBe('Norlys')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('takes no year above 50.000 or below 500 kWh from a bill or a period answer as a home’s, and shows no saving for it', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick('Norlys Energi A/S\nFlexEl\nForbrug 9.000 kWh')
    fireEvent.click(await screen.findByRole('button', { name: '1 måned' }))
    expect(pageText()).toContain('Forbruget ligner ikke et års forbrug i et hjem')
    expect(yearly()).toBe('')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('reads a dropped file, reads one file at a time, and prices nothing under 100 kWh', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    let finish: (text: string) => void = () => {}
    readBill.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    const file = new File(['%PDF'], 'regning.pdf', { type: 'application/pdf' })
    fireEvent.drop(document.querySelector('.bc-drop') as Element, { dataTransfer: { files: [file] } })
    fireEvent.change(screen.getByLabelText('Vælg din regning'), { target: { files: [file] } })
    expect(readBill).toHaveBeenCalledTimes(1)
    await act(async () => finish(NORLYS_BILL))
    expect(await screen.findByRole('table')).toBeVisible()
    fireEvent.change(screen.getByRole('textbox', { name: /Mit årlige forbrug/ }), { target: { value: '50' } })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText('Vælg dit forbrug, så regner vi efter.')).toBeVisible()
  })

  it('keeps what the visitor sets by hand while a bill is still being read, and fills in the rest from the bill', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    let finish: (text: string) => void = () => {}
    readBill.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)))
    fireEvent.change(screen.getByLabelText('Vælg din regning'), { target: { files: [new File(['%PDF'], 'regning.pdf', { type: 'application/pdf' })] } })
    openCalculator()
    fireEvent.change(select('Vælg selskab'), { target: { value: 'Budget Energi' } })
    await act(async () => finish(NORLYS_BILL))
    expect(select('Vælg selskab').value).toBe('Budget Energi')
    expect(yearly()).toBe('2.484')
  })

  it('asks for the product when the bill names one it cannot price, and prices nothing until it is picked', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick('Osmund Energi A/S\nRolig 210 – 500 kWh/md.\nÅrsforbrug 4.000 kWh')
    expect(await screen.findByText('Vi kunne ikke se, hvilket produkt du har. Vælg det her.')).toBeInTheDocument()
    expect(select('Vælg selskab').value).toBe('Osmund Energi')
    expect(select('Vælg produkt').value).toBe('')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('takes the year from the period, as a guess, when the bill’s yearly figure does not fit its own period', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick('Norlys Energi A/S\nFlexEl\nAfregningsperiode 01.08.2026 - 31.08.2026\nForbrug 211 kWh\nÅrsforbrug 900 kWh')
    expect(await screen.findByText(/Regningen viser to tal, der ikke passer sammen, så vi har regnet året ud fra 211 kWh på 31 dage/)).toBeInTheDocument()
    expect(yearly()).toBe('2.484')
  })

  it('takes a monthly figure read as a year (under 500 kWh) as misread', async () => {
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    pick('Norlys Energi A/S\nFlexEl\nÅrsforbrug 300 kWh')
    expect(await screen.findByText(/Forbruget ligner ikke et års forbrug i et hjem/)).toBeInTheDocument()
    expect(yearly()).toBe('')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('keeps what the calculator shows out of analytics, and counts only how the bill check was used', async () => {
    const { container } = render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    expect(container.querySelector('.bc-calc')).toHaveAttribute('data-amp-mask')
    expect(container.querySelector('.bc-status')).toHaveAttribute('data-amp-mask')
    const counted = async () => Promise.all(beacon.mock.calls.filter(([url]) => url === '/api/forside/count').map(async ([, body]) => JSON.parse(await body.text())))
    pick(NORLYS_BILL)
    await screen.findByRole('table')
    readBill.mockRejectedValueOnce(new Error('unreadable'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fireEvent.change(screen.getByLabelText('Vælg din regning'), { target: { files: [new File(['x'], 'foto.jpg', { type: 'image/jpeg' })] } })
    await screen.findByText(/Vi kunne ikke læse filen/)
    expect(await counted()).toEqual([
      { event: 'Bill Check Used', props: { result: 'read' } },
      { event: 'Bill Check Used', props: { result: 'failed' } },
    ])
  })

  it('counts a manual start and a tap on Altid Energi’s own sign-up', async () => {
    vi.setSystemTime('2026-12-06T09:00:00+01:00')
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    openCalculator()
    const link = screen.getByRole('link', { name: 'Gå til tilmeldingen' })
    link.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(link)
    const counted = await Promise.all(beacon.mock.calls.filter(([url]) => url === '/api/forside/count').map(async ([, body]) => JSON.parse(await body.text())))
    expect(counted).toEqual([
      { event: 'Bill Check Used', props: { result: 'manual' } },
      { event: 'Direct Signup Clicked', props: { position: 'calculator' } },
    ])
  })

  it('leads to the stores with the ads’ campaign, counted under the calculator, and drops the 3 months and the direct sign-up in January', async () => {
    vi.useFakeTimers()
    vi.setSystemTime('2026-12-31T23:59:59+01:00')
    window.history.replaceState(null, '', '/december')
    render(<MotionPrefs><BillCheck serverSeconds={secondsNow()} /></MotionPrefs>)
    openCalculator()
    expect(pageText()).toContain('Hent Altid Hjem og få 3 måneders gratis elabonnement')
    expect(screen.getByRole('link', { name: 'Gå til tilmeldingen' }).getAttribute('href')).toBe(DIRECT)
    const [appStore] = screen.getAllByRole('link', { name: 'Hent appen gratis' })
    expect(appStore.getAttribute('href')).toBe(APP_STORE)
    expect(await tap(appStore)).toEqual({ store: 'appstore', position: 'calculator', slug: 'december' })

    act(() => vi.advanceTimersByTime(1000))
    expect(pageText()).not.toMatch(THREE_MONTHS)
    expect(pageText()).toContain('Hent Altid Hjem og få den første måned gratis')
    expect(screen.queryByRole('link', { name: 'Gå til tilmeldingen' })).not.toBeInTheDocument()
  })
})

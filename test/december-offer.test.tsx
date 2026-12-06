import { act, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EnergiOffer from '@/components/site/EnergiOffer'
import EnergiSticky from '@/components/site/EnergiSticky'
import { MotionPrefs } from '@/components/site/MotionPrefs'
import OfferPopup from '@/components/site/OfferPopup'
import { startNewPageLoad } from '@/lib/popup-memory'

// Altid Energi's December offer: 3 free months until 31 December 2026 at 23:59 Danish time, then
// the first month free again by itself. The risk is a promise Altid Energi no longer keeps: 3
// months shown in January, or still standing on a page left open over midnight.
// Faked at the boundary only: the clock, matchMedia, IntersectionObserver and sendBeacon.

const LAST_MINUTE = '2026-12-31T23:59:30+01:00'
let computer: boolean

beforeEach(() => {
  vi.useFakeTimers()
  computer = false
  window.localStorage.setItem('ah-cookie-consent', JSON.stringify({ choice: 'necessary', at: Date.parse('2026-12-01') }))
  startNewPageLoad()
  window.matchMedia = ((query: string) => ({
    matches: query.includes('pointer: fine') ? computer : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: () => true })
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

/** The Energi card with its offer, the slim card at the side, and the steps it looks for. */
const page = (
  <MotionPrefs>
    <article className="d-card" id="energi">
      <EnergiOffer />
    </article>
    <section data-b="steps">
      <div className="st-pills" />
    </section>
    <EnergiSticky />
  </MotionPrefs>
)

function openPopup() {
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 3000 })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1000 })
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 1200 })
  render(<OfferPopup after={0.3} proof="10.000+ danskere har allerede appen" />)
  act(() => vi.advanceTimersByTime(11_000))
}

const text = () => (document.body.textContent as string).replaceAll(' ', ' ')
const THREE_MONTHS = /3 mdr\.|3 måneder/

describe('the December offer on the front page', () => {
  it('shows 3 months and the time left in the card and at the side, and goes back at midnight on an open page', () => {
    vi.setSystemTime('2026-12-03T13:39:40+01:00')
    render(page)
    expect(text()).toContain('3 mdr. gratis elabonnement')
    expect(text()).toContain('Slutter om 28 dage 10 timer 20 min. 20 sek.')
    const side = screen.getByRole('complementary')
    expect(side).toHaveTextContent('3 måneder gratis')
    expect(side).toHaveTextContent('28 dage10 timer20 min.20 sek.')
    expect(side).toHaveTextContent('Derefter fra 18 kr. om måneden.')

    vi.setSystemTime(LAST_MINUTE)
    act(() => vi.advanceTimersByTime(1000))
    expect(text()).toContain('Slutter om 0 dage 0 timer 0 min. 29 sek.')
    act(() => vi.advanceTimersByTime(28_000))
    expect(text()).toMatch(THREE_MONTHS)
    act(() => vi.advanceTimersByTime(1000))
    expect(text()).not.toMatch(THREE_MONTHS)
    expect(text()).not.toContain('Slutter om')
    expect(side).toHaveTextContent('Første måned gratis')
    expect(text()).toContain('100 % rabat på elabonnementet den første måned')
  })

  it('is not in the HTML from the server, so a page cached in December promises nothing in January', () => {
    vi.setSystemTime('2026-12-03T12:00:00+01:00')
    const html = renderToString(page)
    expect(html).toContain('Første måned gratis')
    expect(html).not.toMatch(THREE_MONTHS)
  })
})

describe('the December offer in the pop-up', () => {
  it.each([
    ['phone', false],
    ['computer', true],
  ])('on a %s says 3 months, the time left and the terms, and goes back at midnight while open', (_, isComputer) => {
    computer = isComputer
    vi.setSystemTime('2026-12-30T22:58:40+01:00')
    openPopup()
    expect(text()).toContain('Altid Energi: 3 måneders gratis elabonnement med appen')
    expect(text()).toContain(isComputer ? '1 dag1 time1 minut09 sekunder' : '1 dag1 time1 min.09 sek.')
    expect(text()).toContain('senest 31. december 2026. Derefter fra 18 kr. om måneden.')
    if (isComputer) expect(screen.getByRole('img', { name: /353 kr/ }).getAttribute('src')).toContain('galleri-kvittering-3-mdr')

    vi.setSystemTime('2027-01-01T00:00:00+01:00')
    act(() => vi.advanceTimersByTime(1000))
    expect(text()).toContain('Altid Energi: Første måned gratis med appen')
    expect(text()).not.toMatch(THREE_MONTHS)
    expect(text()).not.toContain('Tilbuddet slutter om')
    if (isComputer) expect(screen.getByRole('img', { name: /353 kr/ }).getAttribute('src')).not.toContain('3-mdr')
  })
})

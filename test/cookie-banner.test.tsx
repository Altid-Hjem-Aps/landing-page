import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import CookieBanner from '@/components/CookieBanner'
import CookieSettingsLink from '@/components/CookieSettingsLink'
import { readCookieChoice, saveCookieChoice } from '@/lib/cookie-consent'

const analytics = vi.hoisted(() => ({ startAnalytics: vi.fn(), stopAnalytics: vi.fn() }))
vi.mock('@/lib/analytics', () => analytics)
let pathname = '/'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

beforeEach(() => {
  window.localStorage.clear()
  analytics.startAnalytics.mockClear()
  analytics.stopAnalytics.mockClear()
})
afterEach(() => {
  window.localStorage.clear()
  pathname = '/'
})

describe('cookie banner', () => {
  it('asks a first-time visitor and starts nothing before an answer', () => {
    render(<CookieBanner />)
    expect(screen.getByRole('dialog', { name: 'Må vi bruge cookies?' })).toBeInTheDocument()
    expect(analytics.startAnalytics).not.toHaveBeenCalled()
  })

  it('stops statistics when another tab withdraws, and only then', () => {
    saveCookieChoice('all')
    render(<CookieBanner />)
    analytics.stopAnalytics.mockClear()
    const stored = (key: string) => act(() => void window.dispatchEvent(new StorageEvent('storage', { key })))
    stored('something-else')
    stored('ah-cookie-consent')
    expect(analytics.stopAnalytics).not.toHaveBeenCalled()
    window.localStorage.setItem('ah-cookie-consent', JSON.stringify({ choice: 'necessary', at: Date.now() }))
    stored('ah-cookie-consent')
    expect(analytics.stopAnalytics).toHaveBeenCalledTimes(1)
  })

  it('offers both answers with identical styling', () => {
    render(<CookieBanner />)
    const no = screen.getByRole('button', { name: 'Kun nødvendige' })
    const yes = screen.getByRole('button', { name: 'Accepter alle' })
    expect(no.className).toBe(yes.className)
    expect(no.getAttribute('style')).toBe(yes.getAttribute('style'))
  })

  it('"Accepter alle" saves the answer, starts statistics and closes', () => {
    render(<CookieBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Accepter alle' }))
    expect(readCookieChoice()).toBe('all')
    expect(analytics.startAnalytics).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('"Kun nødvendige" saves the answer, never starts statistics and closes', () => {
    render(<CookieBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Kun nødvendige' }))
    expect(readCookieChoice()).toBe('necessary')
    expect(analytics.startAnalytics).not.toHaveBeenCalled()
    expect(analytics.stopAnalytics).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays closed for a visitor who already answered', () => {
    saveCookieChoice('necessary')
    render(<CookieBanner />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('reopens from Cookieindstillinger, and a withdrawn yes stops statistics', () => {
    saveCookieChoice('all')
    render(
      <>
        <CookieBanner />
        <CookieSettingsLink />
      </>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cookieindstillinger' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Kun nødvendige' }))
    expect(readCookieChoice()).toBe('necessary')
    expect(analytics.stopAnalytics).toHaveBeenCalledTimes(1)
  })

  it('links to the cookie section of the privacy policy', () => {
    render(<CookieBanner />)
    expect(screen.getByRole('link', { name: 'privatlivspolitik' })).toHaveAttribute('href', '/privatlivspolitik#cookies')
  })

  it('ignores answers given while unmounted', () => {
    const { unmount } = render(<CookieBanner />)
    unmount()
    act(() => saveCookieChoice('all'))
    expect(analytics.startAnalytics).not.toHaveBeenCalled()
  })
})

// On the Meta ads' page the banner is shorter so it does not hide the offer on a phone. The risk:
// a shorter banner that drops one of the answers, or information a visitor can no longer reach.
describe('cookie banner on the December page', () => {
  const FULL = 'De cookies, siden skal bruge for at virke, bruger vi altid.'

  it('asks the same question with both answers, says what for and that only on a yes, and the full text is one tap away', async () => {
    pathname = '/december'
    render(<CookieBanner />)
    const banner = screen.getByRole('dialog', { name: 'Må vi bruge cookies?' })
    expect(banner).toHaveTextContent('Til statistik og til at huske, hvilke pop-up-beskeder du har set. Kun hvis du siger ja.')
    expect(banner).not.toHaveTextContent(FULL)
    expect(screen.getByRole('button', { name: 'Kun nødvendige' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Accepter alle' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Læs mere' }))
    expect(banner).toHaveTextContent('Vi vil gerne bruge cookies til statistik, så vi kan se, hvordan siden bliver brugt')
    expect(banner).toHaveTextContent(FULL)
    expect(screen.getByRole('link', { name: 'privatlivspolitik' }).getAttribute('href')).toBe('/privatlivspolitik#cookies')
    // The button is gone: focus moves to the text it opened, not to the page.
    await waitFor(() => expect(document.activeElement?.tagName).toBe('P'))
    expect(document.activeElement).toHaveTextContent(FULL)
    expect(analytics.startAnalytics).not.toHaveBeenCalled()
  })

  it('answers from the short banner as from the full one: a yes starts statistics, a no saves without', () => {
    pathname = '/december'
    const { unmount } = render(<CookieBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Accepter alle' }))
    expect(readCookieChoice()).toBe('all')
    expect(analytics.startAnalytics).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    unmount()
    localStorage.clear()
    analytics.startAnalytics.mockClear()
    render(<CookieBanner />)
    fireEvent.click(screen.getByRole('button', { name: 'Kun nødvendige' }))
    expect(readCookieChoice()).toBe('necessary')
    expect(analytics.startAnalytics).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the full text from the start on every other page', () => {
    render(<CookieBanner />)
    expect(screen.getByRole('dialog')).toHaveTextContent(FULL)
    expect(screen.queryByRole('button', { name: 'Læs mere' })).not.toBeInTheDocument()
  })
})

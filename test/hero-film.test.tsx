import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FilmPhone from '@/components/site/FilmPhone'
import HeroFilm from '@/components/site/HeroFilm'
import { MotionPrefs } from '@/components/site/MotionPrefs'

// The film card at the top of the December page (HeroFilm). jsdom plays no video, so play and pause
// are watched, and the count's beacon too.
let play: ReturnType<typeof vi.fn>
let pause: ReturnType<typeof vi.fn>
let beacon: ReturnType<typeof vi.fn>
// The on-screen watchers, so a test can bring the film near the screen.
let seen: ((entries: { isIntersecting: boolean }[]) => void)[]
const comeNear = () => act(() => seen.forEach((report) => report([{ isIntersecting: true }])))

function card(serverSeconds = 3600, withAdFilm = false) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
  const view = render(
    <MotionPrefs>
      <HeroFilm serverSeconds={serverSeconds} />
      {withAdFilm ? <FilmPhone src="/ad.mp4" poster="/ad.webp" label="Annoncen" sound="f2" /> : null}
    </MotionPrefs>,
  )
  comeNear()
  return view
}
const video = () => document.querySelector('video') as HTMLVideoElement

beforeEach(() => {
  vi.setSystemTime('2026-12-10T12:00:00+01:00')
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn()
  beacon = vi.fn(() => true)
  vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as never)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause as never)
  seen = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(report: (entries: { isIntersecting: boolean }[]) => void) {
        seen.push(report)
      }
      observe() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('HeroFilm', () => {
  it('plays the film muted and on a loop until the offer ends, and is gone after it', () => {
    const { unmount } = card()
    expect(video().muted).toBe(true)
    expect(video().loop).toBe(true)
    expect(video().getAttribute('src')).toBe('/site/december/hero-film.mp4')
    expect(play).toHaveBeenCalled()
    expect(video().preload).toBe('none')
    unmount()
    vi.setSystemTime('2027-01-01T00:00:01+01:00')
    card(0)
    expect(document.querySelector('video')).toBeNull()
  })

  it('"Se filmen" plays it from its start with sound, once, counted once; a tap mutes it and the end brings back the muted loop', async () => {
    card()
    video().currentTime = 9
    fireEvent.click(screen.getByRole('button', { name: 'Se filmen' }))
    expect(video().muted).toBe(false)
    expect(video().loop).toBe(false)
    expect(video().currentTime).toBe(0)
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    expect(beacon).toHaveBeenCalledTimes(1)
    const [, body] = beacon.mock.calls[0] as [string, Blob]
    expect(JSON.parse(await body.text())).toMatchObject({ event: 'Film Sound On', props: { film: 'hero', device: 'computer' } })

    fireEvent.click(screen.getByRole('button', { name: 'Slå lyden fra' }))
    expect(video().muted).toBe(true)
    expect(video().loop).toBe(true)
    await screen.findByRole('button', { name: 'Se filmen' })

    // Heard to its end: back to the muted loop, and a second listen is not counted again.
    fireEvent.click(screen.getByRole('button', { name: 'Se filmen' }))
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    fireEvent.ended(video())
    await screen.findByRole('button', { name: 'Se filmen' })
    expect(video().muted).toBe(true)
    expect(video().loop).toBe(true)
    expect(beacon).toHaveBeenCalledTimes(1)
  })

  it('a film the browser will not play with sound stays muted and is not counted', async () => {
    card()
    play.mockImplementation(() => Promise.reject(new Error('NotAllowedError')))
    fireEvent.click(screen.getByRole('button', { name: 'Se filmen' }))
    await vi.waitFor(() => expect(video().muted).toBe(true))
    expect(video().loop).toBe(true)
    expect(screen.getByRole('button', { name: 'Se filmen' })).toBeTruthy()
    expect(beacon).not.toHaveBeenCalled()
  })

  it('loads nothing before it comes near the screen', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    render(
      <MotionPrefs>
        <HeroFilm serverSeconds={3600} />
      </MotionPrefs>,
    )
    expect(play).not.toHaveBeenCalled()
    comeNear()
    expect(play).toHaveBeenCalled()
  })

  it('stopped by the browser while heard, it goes back to the muted loop instead of standing still with its sound on', async () => {
    card()
    fireEvent.click(screen.getByRole('button', { name: 'Se filmen' }))
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    fireEvent.pause(video())
    await screen.findByRole('button', { name: 'Se filmen' })
    expect(video().muted).toBe(true)
    expect(video().loop).toBe(true)
  })

  it('one film heard at a time: the ad film’s sound mutes the hero’s, and the other way round', async () => {
    card(3600, true)
    const ad = screen.getByLabelText('Annoncen') as HTMLVideoElement
    fireEvent.click(screen.getByRole('button', { name: 'Se filmen' }))
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    fireEvent.click(screen.getByRole('button', { name: 'Tænd lyd' }))
    await screen.findByRole('button', { name: 'Se filmen' })
    expect(video().muted).toBe(true)
    expect(ad.muted).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Se filmen' }))
    await screen.findByRole('button', { name: 'Tænd lyd' })
    expect(ad.muted).toBe(true)
    expect(video().muted).toBe(false)
  })
})

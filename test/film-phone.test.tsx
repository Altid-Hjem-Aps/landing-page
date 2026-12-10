import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FilmPhone from '@/components/site/FilmPhone'
import { MotionPrefs } from '@/components/site/MotionPrefs'

// The phone playing the ad film a visitor clicked on (DecemberPhones). jsdom plays no video, so
// play and pause are watched, and the count's beacon too.
let play: ReturnType<typeof vi.fn>
let pause: ReturnType<typeof vi.fn>

let beacon: ReturnType<typeof vi.fn>

function phone(reduced = false, sound = false) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query === '(prefers-reduced-motion: reduce)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  render(
    <MotionPrefs>
      <FilmPhone src="/film.mp4" poster="/film.webp" label="Filmen" sound={sound ? 'f2' : undefined} />
    </MotionPrefs>,
  )
  return screen.getByLabelText('Filmen') as HTMLVideoElement
}

beforeEach(() => {
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn()
  beacon = vi.fn(() => true)
  vi.stubGlobal('navigator', { ...navigator, sendBeacon: beacon, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as never)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause as never)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('FilmPhone', () => {
  it('plays the film muted and on a loop; a film without sound has no button', () => {
    const video = phone()
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(play).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('a film with sound plays from its start with sound on a tap, counted once, and goes quiet on the next', async () => {
    const video = phone(false, true)
    video.currentTime = 5
    fireEvent.click(screen.getByRole('button', { name: 'Tænd lyd' }))
    expect(video.muted).toBe(false)
    expect(video.currentTime).toBe(0)
    expect(play).toHaveBeenCalledTimes(2)
    // On once the film plays.
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    expect(beacon).toHaveBeenCalledTimes(1)
    const body = JSON.parse(await (beacon.mock.calls[0][1] as Blob).text())
    expect(body).toEqual({ event: 'Film Sound On', props: { film: 'f2', device: 'ios' } })
    fireEvent.click(screen.getByRole('button', { name: 'Slå lyden fra' }))
    expect(video.muted).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Tænd lyd' }))
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    expect(beacon).toHaveBeenCalledTimes(1)
  })

  it('with sound the film plays once, then goes back to the muted loop by itself', async () => {
    const video = phone(false, true)
    fireEvent.click(screen.getByRole('button', { name: 'Tænd lyd' }))
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    expect(video.loop).toBe(false)
    fireEvent.ended(video)
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(screen.getByRole('button', { name: 'Tænd lyd' })).toBeTruthy()
  })

  it('a film stopped while heard (off screen, the pause control) is muted, so it never starts again with sound by itself', async () => {
    const video = phone(false, true)
    fireEvent.click(screen.getByRole('button', { name: 'Tænd lyd' }))
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    fireEvent.pause(video)
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(screen.getByRole('button', { name: 'Tænd lyd' })).toBeTruthy()
  })

  it('of two films started at once, only one is heard: the first to play', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
    render(
      <MotionPrefs>
        <FilmPhone src="/a.mp4" poster="/a.webp" label="A" sound="f2" />
        <FilmPhone src="/b.mp4" poster="/b.webp" label="B" sound="f2" />
      </MotionPrefs>,
    )
    const [a, b] = screen.getAllByRole('button', { name: 'Tænd lyd' })
    fireEvent.click(a)
    fireEvent.click(b)
    await screen.findByRole('button', { name: 'Slå lyden fra' })
    await Promise.resolve()
    expect((screen.getByLabelText('A') as HTMLVideoElement).muted).toBe(false)
    expect((screen.getByLabelText('B') as HTMLVideoElement).muted).toBe(true)
    expect(screen.getAllByRole('button', { name: 'Slå lyden fra' })).toHaveLength(1)
  })

  it('a film that will not play stays muted, the button unchanged and nothing counted', async () => {
    const video = phone(false, true)
    play.mockImplementation(() => Promise.reject(new Error('NotSupportedError')))
    fireEvent.click(screen.getByRole('button', { name: 'Tænd lyd' }))
    await Promise.resolve()
    await Promise.resolve()
    expect(video.muted).toBe(true)
    expect(screen.getByRole('button', { name: 'Tænd lyd' })).toBeTruthy()
    expect(beacon).not.toHaveBeenCalled()
  })

  it('under reduced motion a tap plays the film, since the visitor asked, and the next stops it again', async () => {
    phone(true, true)
    fireEvent.click(screen.getByRole('button', { name: 'Tænd lyd' }))
    expect(play).toHaveBeenCalledTimes(1)
    fireEvent.click(await screen.findByRole('button', { name: 'Slå lyden fra' }))
    expect(pause).toHaveBeenCalledTimes(2)
  })

  it('holds still under reduced motion, where the poster stands in its place', () => {
    const video = phone(true)
    expect(play).not.toHaveBeenCalled()
    expect(pause).toHaveBeenCalledTimes(1)
    expect(video.getAttribute('poster')).toBe('/film.webp')
  })

  it('a browser that refuses to play leaves the poster and no error', async () => {
    play.mockImplementation(() => Promise.reject(new Error('NotAllowedError')))
    const video = phone()
    await Promise.resolve()
    expect(video.paused).toBe(true)
  })
})

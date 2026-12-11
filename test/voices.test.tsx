import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Voices from '@/components/site/Voices'

// The testimonial slider (Proof). On the front page it slides by itself; on the December page it
// stands still under the hero (Thor 10 Dec 2026), as it does for anyone who asks for reduced motion.
const PAUSE = 'Sæt automatisk visning på pause'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private fn: IntersectionObserverCallback) {}
      observe() {
        this.fn([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      disconnect() {}
      unobserve() {}
    },
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// The slider's own 5 s autoplay timer: jsdom lays out nothing, so a glide itself cannot be seen,
// but the timer that would start it can.
const autoplayTimers = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter((call) => call[1] === 5000).length

describe('Voices', () => {
  it('slides by itself every 5 s with a pause button on the front page', () => {
    const timers = vi.spyOn(globalThis, 'setTimeout')
    render(<Voices />)
    expect(screen.getByRole('button', { name: PAUSE })).toBeTruthy()
    expect(autoplayTimers(timers)).toBeGreaterThan(0)
  })

  it('stands still with no pause button when still, and the visitor can still pick a card', () => {
    const timers = vi.spyOn(globalThis, 'setTimeout')
    render(<Voices still />)
    act(() => {
      vi.advanceTimersByTime(20_000)
    })
    expect(screen.queryByRole('button', { name: PAUSE })).toBeNull()
    expect(autoplayTimers(timers)).toBe(0)
    expect(screen.getByRole('button', { name: 'Gå til udtalelse 2' })).toBeTruthy()
  })
})

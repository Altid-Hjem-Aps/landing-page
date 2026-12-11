import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ClayPeek from '@/components/site/ClayPeek'
import { MotionPrefs } from '@/components/site/MotionPrefs'

// The clay figure's picture sheets load when it first looks in, not with the page, so a phone on a
// slow line gets the hero first. Faked at the boundary only: matchMedia and IntersectionObserver.
class QuietObserver {
  observe() {}
  disconnect() {}
}

function peeks(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {} }))
  const { container } = render(
    <MotionPrefs>
      <ClayPeek left="/left.webp" right="/right.webp" />
    </MotionPrefs>,
  )
  const left = container.querySelector<HTMLElement>('.h-peek-left')!
  const right = container.querySelector<HTMLElement>('.h-peek-right')!
  return { left, right, root: container.querySelector<HTMLElement>('.h-peeks')! }
}

describe('the clay figure’s picture sheets', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('IntersectionObserver', QuietObserver)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('are not asked for before the figure first looks in', () => {
    const { left, right, root } = peeks(false)
    expect(root.dataset.side).toBe('none')
    expect(left.style.backgroundImage).toBe('')
    expect(right.style.backgroundImage).toBe('')
  })

  it('load as soon as it looks in from the left', () => {
    const { left, right, root } = peeks(false)
    act(() => vi.advanceTimersByTime(70))
    expect(root.dataset.side).toBe('left')
    expect(left.style.backgroundImage).toBe('url("/left.webp")')
    expect(right.style.backgroundImage).toBe('url("/right.webp")')
  })

  it('show at once, standing still on the left, under reduced motion', () => {
    const { left, root } = peeks(true)
    expect(root.dataset.side).toBe('left')
    expect(left.style.backgroundImage).toBe('url("/left.webp")')
  })
})

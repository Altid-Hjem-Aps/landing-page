import { describe, expect, it } from 'vitest'
import { peekRound } from '@/components/site/ClayPeek'

// The clay figure's round on the price ads' hero (Thor 10 Dec 2026): in from the left and wave,
// back out the way it came; in from the right, look at the Spar button, blink, back out; a pause.
describe('the clay figure’s peek round', () => {
  const round = peekRound()
  const sides = round.map((s) => s.side)

  it('looks in from the left first, then from the right, then pauses', () => {
    const order = sides.filter((s, i) => s !== sides[i - 1])
    expect(order).toEqual(['left', null, 'right', null])
  })

  it('waves from the left and leaves the way it came in', () => {
    const left = round.filter((s) => s.side === 'left').map((s) => s.picture)
    expect(left.slice(0, 8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(left.slice(-8)).toEqual([7, 6, 5, 4, 3, 2, 1, 0])
    expect(left.filter((p) => p >= 8).length).toBe(24)
  })

  it('looks at the button and blinks on the right, and leaves the way it came in', () => {
    const right = round.filter((s) => s.side === 'right').map((s) => s.picture)
    expect(right.slice(0, 8)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(right.slice(-8)).toEqual([7, 6, 5, 4, 3, 2, 1, 0])
    expect(right).toContain(14)
  })
})

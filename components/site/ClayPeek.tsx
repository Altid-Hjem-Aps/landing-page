'use client'

import { useEffect, useRef, useState } from 'react'
import { useMotionPiece, useMotionPrefs } from './MotionPrefs'

// The clay figure from the price ads peeks in from the sides of the screen (Thor 10 Dec 2026):
// first from the left, where it leans in beside the headline and waves, with the rest of it
// hidden beyond the edge; then from the right, where it leans in and looks down at the small
// phone's "Skift på 1 minut" button. Then a pause, and round again while the hero is in
// view. The pictures are drawn from the films' own 3D clay figure, 15 a second like the films.
// It holds with the page's pause control and off screen; under reduced motion it only stands
// waving at the left edge.

const PICTURE_MS = 1000 / 15
const COLS = 4
const ROWS = 4
// Left sheet: 0-7 leaning in (arm coming up), 8-15 one wave. Right sheet: 0-7 leaning in,
// 8-12 looking down at the button, 13-14 a blink.
const LEAN_IN = [0, 1, 2, 3, 4, 5, 6, 7]
const WAVE = [8, 9, 10, 11, 12, 13, 14, 15]
const LOOK = [8, 9, 10, 11, 12]
const BLINK = [13, 14, 13]
const STILL = 7

export type Shot = { side: 'left' | 'right' | null; picture: number }

const hold = (side: Shot['side'], picture: number, n: number): Shot[] => Array.from({ length: n }, () => ({ side, picture }))
const play = (side: Shot['side'], pictures: number[]): Shot[] => pictures.map((picture) => ({ side, picture }))

/** One round: in from the left and wave, out; in from the right and look at the button, out; a pause. */
export function peekRound(): Shot[] {
  const out = (p: number[]) => [...p].reverse()
  return [
    ...play('left', LEAN_IN),
    ...play('left', [...WAVE, ...WAVE, ...WAVE]),
    ...play('left', out(LEAN_IN)),
    ...hold(null, 0, 12),
    ...play('right', LEAN_IN),
    ...play('right', LOOK),
    ...hold('right', 12, 9),
    ...play('right', BLINK),
    ...hold('right', 12, 9),
    ...play('right', out(LOOK)),
    ...play('right', out(LEAN_IN)),
    ...hold(null, 0, 45),
  ]
}

function sheetPosition(picture: number) {
  return `${((picture % COLS) / (COLS - 1)) * 100}% ${(Math.floor(picture / COLS) / (ROWS - 1)) * 100}%`
}

export default function ClayPeek({ left, right }: { left: string; right: string }) {
  const { ref, running } = useMotionPiece<HTMLDivElement>()
  const { paused, reduced } = useMotionPrefs()
  const round = useRef(peekRound())
  const at = useRef(-1)
  const [shot, setShot] = useState<Shot>({ side: null, picture: -1 })

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      at.current = (at.current + 1) % round.current.length
      setShot(round.current[at.current])
    }, PICTURE_MS)
    return () => window.clearInterval(timer)
  }, [running])

  // Under reduced motion, or paused before it first looked in, it waves still from the left.
  const shown: Shot = shot.picture < 0 && (reduced || paused) ? { side: 'left', picture: STILL } : shot
  // The sheets load when the figure first looks in, not with the page: until then nothing of it
  // shows, and a phone on a slow line gets the hero first.
  const style = (src: string, side: 'left' | 'right') => ({
    backgroundImage: shown.picture < 0 ? undefined : `url(${src})`,
    backgroundPosition: sheetPosition(shown.side === side ? shown.picture : STILL),
  })
  return (
    <div ref={ref} className="h-peeks" data-side={shown.side ?? 'none'} aria-hidden="true">
      <div className="h-peek h-peek-left" style={style(left, 'left')} />
      <div className="h-peek h-peek-right" style={style(right, 'right')} />
    </div>
  )
}

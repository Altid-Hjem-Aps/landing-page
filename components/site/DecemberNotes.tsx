'use client'

import { useEffect, useState } from 'react'
import { DECEMBER_PAGE } from './copy'
import { useMotionPiece } from './MotionPrefs'

// The December hero's notifications (Thor 5 Dec 2026): the app's tips about when power costs
// least come in from the left to beside the big phone, clear of both phones (Thor 11 Dec 2026),
// one at a time, in the front page's notification card
// (HeroLanes, without its bills). Each comes in, its action is tapped, it turns into what was
// done and leaves before the next. It stops with the pause button and off screen; with reduced
// motion the first one simply rests in its done state. Not on a phone's screen, where there is
// no room beside the phones. Wording in copy.ts (DECEMBER_PAGE.notes).

type Phase = 'note' | 'tap' | 'done' | 'leave'

// How long each phase lasts, in ms.
const TIMES: Record<Phase, number> = { note: 2600, tap: 600, done: 2200, leave: 900 }
const NEXT: Record<Phase, Phase> = { note: 'tap', tap: 'done', done: 'leave', leave: 'note' }

export default function DecemberNotes() {
  const { ref, running } = useMotionPiece<HTMLDivElement>()
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('note')

  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => {
      if (phase === 'leave') setIndex((i) => (i + 1) % DECEMBER_PAGE.notes.length)
      setPhase(NEXT[phase])
    }, TIMES[phase])
    return () => window.clearTimeout(timer)
  }, [running, phase])

  // Paused or reduced motion before it ever ran: the first notification, done.
  const shown: Phase = !running && phase === 'note' && index === 0 ? 'done' : phase
  const note = DECEMBER_PAGE.notes[index]
  const done = shown === 'done' || shown === 'leave'

  return (
    <div ref={ref} className="h-lanes dh-notes" data-running={running ? 'true' : 'false'} aria-hidden="true">
      <div key={`note-${index}`} className="hl-note-fly" data-phase={shown}>
        <div className="hl-note" data-done={done ? 'true' : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/app-badge.png" alt="" width={36} height={36} />
          <span className="hl-text">
            <span className="hl-note-top">
              <b>Altid Hjem</b>
              <small>nu</small>
            </span>
            <span className="hl-note-body">{done ? note.done : note.note}</span>
            {done ? (
              <span className="hl-done">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                  <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Klaret
              </span>
            ) : (
              <span className="hl-actions">
                <span className="hl-action" data-pressed={shown === 'tap' ? 'true' : undefined}>
                  {note.action}
                </span>
                <span className="hl-action hl-action-quiet">Senere</span>
              </span>
            )}
          </span>
        </div>
      </div>
    </div>
  )
}

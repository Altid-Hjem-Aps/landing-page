'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { countEvent } from '@/lib/count'
import { deviceKind } from '@/lib/site-counts'
import type { AdSoundFilm } from '@/lib/store-links'
import { DECEMBER_PAGE } from './copy'
import { announceSound, onOtherSound } from './filmSound'
import { useMotionPiece } from './MotionPrefs'
import PhoneBody from './PhoneBody'

// A phone that plays the ad film a visitor clicked on (DecemberPhones, Thor 10 Dec 2026: the ad
// plays again on the page). It starts muted, as a browser only lets a page start a film without
// sound; a film with sound has a button on the screen's top that turns it on and plays the film
// from its start, so the visitor hears all of it (Thor 10 Dec 2026), and turns it off again. Like
// CyclingPhone it holds still with the page's pause control, off screen and under reduced motion,
// where the poster stands in its place; a tap on the button plays it all the same, since the
// visitor asked for it, and the next tap stops it again there. With sound it plays once, then goes
// back to the muted loop, as does a film stopped while heard (off screen, the page's pause
// control), so it never starts again with sound by itself. The sound only counts as on once the
// film plays: a film that will not play goes back to the muted loop, the button unchanged.
export default function FilmPhone({ src, poster, label, sound }: { src: string; poster: string; label: string; sound?: AdSoundFilm }) {
  const { ref, running } = useMotionPiece<HTMLDivElement>()
  const video = useRef<HTMLVideoElement>(null)
  const [heard, setHeard] = useState(false)
  const counted = useRef(false)

  useEffect(() => {
    const v = video.current as HTMLVideoElement
    if (running) {
      // A browser may refuse to start a film by itself (data saver, low power): the poster stays.
      v.play().catch(() => {})
    } else {
      v.pause()
    }
  }, [running])

  function quiet() {
    // A play refused after the visitor has left the page finds no film to quiet.
    const v = video.current
    if (!v) return
    v.muted = true
    v.loop = true
    setHeard(false)
    if (running) {
      v.play().catch(() => {})
    } else {
      v.pause()
    }
  }

  // The hero's film turning its sound on mutes this one: one film heard at a time. The film itself
  // says whether it is heard, as two films started at once both announce before either re-renders.
  const otherSound = useEffectEvent(() => {
    if (video.current && !video.current.muted) quiet()
  })
  useEffect(() => onOtherSound(video.current as HTMLVideoElement, () => otherSound()), [])

  function toggleSound(film: AdSoundFilm) {
    const v = video.current as HTMLVideoElement
    if (heard) {
      quiet()
      return
    }
    v.muted = false
    v.loop = false
    v.currentTime = 0
    v.play().then(
      () => {
        // Another film's sound came on while this one was starting: that one is heard.
        if (v.muted) return
        setHeard(true)
        announceSound(v)
        if (!counted.current) {
          counted.current = true
          countEvent('Film Sound On', { film, device: deviceKind(navigator.userAgent, navigator.maxTouchPoints) })
        }
      },
      () => quiet(),
    )
  }

  return (
    <div ref={ref} className="ph-cycle" data-running={running}>
      <div className="ph" data-staged="true">
        <PhoneBody />
        <div className="ph-screen">
          <video
            ref={video}
            className="ph-film"
            src={src}
            poster={poster}
            muted
            loop
            playsInline
            preload="metadata"
            aria-label={label}
            onEnded={quiet}
            onPause={() => heard && !video.current?.ended && quiet()}
          />
          {sound ? (
            <button type="button" className="ph-sound" onClick={() => toggleSound(sound)}>
              <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                <path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor" />
                {heard ? (
                  <path d="M13 7a4.2 4.2 0 0 1 0 6M15.4 4.8a7.4 7.4 0 0 1 0 10.4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                ) : (
                  <path d="M13 7.5l5 5M18 7.5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                )}
              </svg>
              {heard ? DECEMBER_PAGE.sound.off : DECEMBER_PAGE.sound.on}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

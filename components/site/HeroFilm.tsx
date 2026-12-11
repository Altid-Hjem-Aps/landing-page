'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { countEvent } from '@/lib/count'
import { deviceKind } from '@/lib/site-counts'
import { DECEMBER_PAGE } from './copy'
import { announceSound, onOtherSound } from './filmSound'
import { useMotionPiece } from './MotionPrefs'
import { useDecemberOn } from './useDecemberOffer'

// The film card at the top of the December page (DecemberHero, Thor 10 Dec 2026: altidenergi.dk's hero
// on our page): Altid Energi's own film to "nul gebyrer", then our ads' ending with the 3 months and the
// app, where a finger presses Bliv kunde. It plays muted on a loop like the phones' films, and holds still
// with the page's pause control, off screen and under reduced motion. "Se filmen" plays it from its start
// with sound, once, then goes back to the muted loop; a tap while it plays turns the sound off again,
// as does the page's pause control, scrolling it away, the browser stopping it, or the ad film's sound. The first time the
// sound plays counts as 'Film Sound On' for 'hero'. The film ends on the 3 months, so it goes with them on
// 1 January and the hero is the page's words alone.
export default function HeroFilm({ serverSeconds }: { serverSeconds: number }) {
  return useDecemberOn(serverSeconds) ? <FilmCard /> : null
}

function FilmCard() {
  const { ref, running } = useMotionPiece<HTMLDivElement>()
  const video = useRef<HTMLVideoElement>(null)
  const [heard, setHeard] = useState(false)
  const [near, setNear] = useState(false)
  const counted = useRef(false)
  const film = DECEMBER_PAGE.heroFilm
  const live = running && near

  // Nothing of the film loads before it first comes near the screen: on a phone it sits under the offer.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setNear(true)
        observer.disconnect()
      },
      { rootMargin: '200px' },
    )
    observer.observe(ref.current as HTMLDivElement)
    return () => observer.disconnect()
  }, [ref])

  // It plays while it may move and stops when it may not, with its sound on too (then onPause brings
  // back the muted loop). Under reduced motion a tap still plays it, since the visitor asked for it.
  useEffect(() => {
    const v = video.current as HTMLVideoElement
    if (live) {
      // A browser may refuse to start a film by itself (data saver, low power): the poster stays.
      v.play().catch(() => {})
    } else {
      v.pause()
    }
  }, [live])

  // Back to the muted loop: after the film with sound has ended or been stopped (by the page, the
  // browser or another film's sound), or on the next tap.
  function quiet() {
    // A play refused after the visitor has left the page finds no film to quiet.
    const v = video.current
    if (!v) return
    v.muted = true
    v.loop = true
    setHeard(false)
    if (live) {
      v.play().catch(() => {})
    } else {
      v.pause()
    }
  }

  // The film itself says whether it is heard, as two films started at once both announce before
  // either re-renders.
  const otherSound = useEffectEvent(() => {
    if (video.current && !video.current.muted) quiet()
  })
  useEffect(() => onOtherSound(video.current as HTMLVideoElement, () => otherSound()), [])

  function toggleSound() {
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
          countEvent('Film Sound On', { film: 'hero', device: deviceKind(navigator.userAgent, navigator.maxTouchPoints) })
        }
      },
      () => quiet(),
    )
  }

  return (
    <div ref={ref} className="dh-media" data-rise="0">
      <div className="dh-film" data-heard={heard}>
        <video
          ref={video}
          className="dh-film-video"
          src={film.src}
          poster={film.poster}
          muted
          loop
          playsInline
          preload="none"
          aria-label={film.label}
          onEnded={quiet}
          onPause={() => heard && !video.current?.ended && quiet()}
        />
        <button type="button" className="dh-film-play" onClick={toggleSound}>
          <span className="dh-film-pill">
            <span className="dh-film-icon" aria-hidden="true">
              {heard ? (
                <svg viewBox="0 0 24 24" width="14" height="14">
                  <path d="M4 9.5h4l5-4.2v13.4l-5-4.2H4z" fill="currentColor" />
                  <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="14" height="14">
                  <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
                </svg>
              )}
            </span>
            {heard ? film.mute : film.play}
          </span>
        </button>
        <span className="dh-film-length" aria-hidden="true">
          {film.length}
        </span>
      </div>
    </div>
  )
}

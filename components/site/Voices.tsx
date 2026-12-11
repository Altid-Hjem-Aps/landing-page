'use client'

import { CarouselPagination, useAutoCarousel, useCarouselReveal } from '@/components/useAutoCarousel'
import { TESTIMONIALS, type Testimonial } from '@/components/sections/Testimonials'
import { PROOF } from './copy'

// The testimonial slider from the old front page (components/sections/Testimonials.tsx), in
// the new look: one store colour per card, a large quote mark and the person's initials. No
// stars: these are people's own words, not App Store ratings. By default the app users' quotes
// (components/sections/Testimonials.tsx); the December page passes Altid Energi customers'.
const TONES = ['honey', 'sky', 'lavender', 'mint', 'rose']

// still: the cards wait for the visitor's swipe or a dot, nothing moves by itself (the December page).
// voices: other quotes than the app users' (the December page shows Altid Energi customers').
export default function Voices({ still = false, voices = TESTIMONIALS }: { still?: boolean; voices?: readonly Testimonial[] }) {
  const N = voices.length
  const LOOP = [...voices, ...voices, ...voices]
  const carousel = useAutoCarousel(N, still ? 0 : undefined)
  const { trackRef, onScroll, cancelGlide } = carousel
  const reveal = useCarouselReveal(trackRef, carousel.reduced, N, carousel.demoNudge)

  return (
    <div className="v">
      <div
        ref={trackRef}
        role="region"
        aria-label={PROOF.voicesLabel}
        tabIndex={0}
        onScroll={onScroll}
        onPointerDown={cancelGlide}
        onWheel={cancelGlide}
        onTouchStart={cancelGlide}
        className="v-track"
      >
        {LOOP.map((t, i) => {
          // The clone sets exist only for the seamless loop.
          const clone = i < N || i >= 2 * N
          return (
            <figure key={`${t.name}-${i}`} aria-hidden={clone || undefined} className="v-card" data-tone={TONES[i % N % TONES.length]} style={reveal(i)}>
              <span className="v-mark" aria-hidden="true">
                “
              </span>
              <blockquote className="v-quote">{t.quote}</blockquote>
              <figcaption className="v-who">
                <span className="v-avatar" aria-hidden="true">
                  {t.initials}
                </span>
                <span>
                  <span className="v-name">{t.name}</span>
                  <span className="v-job">{t.job}</span>
                </span>
              </figcaption>
            </figure>
          )
        })}
      </div>
      <CarouselPagination count={N} carousel={carousel} itemLabel={PROOF.voiceLabel} />
    </div>
  )
}

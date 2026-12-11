'use client'

import { useEffect } from 'react'
import { trackEvent } from '@/lib/analytics'
import { countEvent } from '@/lib/count'
import { DECEMBER_SECTIONS, deviceKind } from '@/lib/site-counts'
import { isDecemberPage } from '@/lib/store-links'

// How far a visitor reads, for visitors who accepted statistics (lib/analytics.ts): "Section
// Reached" {section, path} the first time a block (its data-b name) comes into the top half of
// the window, and "Page Scrolled" {percent, path} at 25, 50, 75 and 100 % of the page. Each once
// per page view. Time on the site is Amplitude's own session length (sessions autocapture); these
// events also mark activity in a visit that has no click. An event not sent because the visitor
// had not accepted yet goes out once it is reached again after accepting.
// On the December page every block also counts once as "Section Seen" {section, device} when it
// comes into view, with no cookie and no person (lib/site-counts.ts), for every visitor.

const DEPTHS = [25, 50, 75, 100] as const
/** The bottom of the page is never reached to the pixel on some phones. */
const BOTTOM_SLACK_PX = 40

export default function EngagementTracker() {
  useEffect(() => {
    const path = window.location.pathname
    const sections = new Set<string>()
    const depths = new Set<number>()

    // One observer per block, so each knows its own name.
    const observers = Array.from(document.querySelectorAll<HTMLElement>('[data-b]'), (el) => {
      const section = el.dataset.b as string
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting || sections.has(section)) return
          if (trackEvent('Section Reached', { section, path })) sections.add(section)
        },
        { rootMargin: '0px 0px -50% 0px' },
      )
      observer.observe(el)
      return observer
    })

    // The December page's free count: a block counts once it comes into the window at all, so the
    // footer, which never reaches the top half, counts too. The device is read only here: every
    // other page leaves the browser's name alone.
    if (isDecemberPage(path)) {
      const device = deviceKind(navigator.userAgent, navigator.maxTouchPoints)
      const counted = new Set<string>()
      for (const el of document.querySelectorAll<HTMLElement>('[data-b]')) {
        const section = DECEMBER_SECTIONS.find((name) => name === el.dataset.b)
        if (!section) continue
        const observer = new IntersectionObserver(([entry]) => {
          if (!entry.isIntersecting || counted.has(section)) return
          counted.add(section)
          observer.disconnect()
          countEvent('Section Seen', { section, device })
        })
        observer.observe(el)
        observers.push(observer)
      }
    }

    let frame = 0
    const read = () => {
      frame = 0
      const page = document.documentElement.scrollHeight
      const seen = window.scrollY + window.innerHeight
      for (const percent of DEPTHS) {
        if (depths.has(percent)) continue
        const reached = percent === 100 ? seen >= page - BOTTOM_SLACK_PX : seen >= (page * percent) / 100
        if (reached && trackEvent('Page Scrolled', { percent, path })) depths.add(percent)
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read)
    }
    window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      observers.forEach((observer) => observer.disconnect())
      window.removeEventListener('scroll', schedule)
    }
  }, [])

  return null
}

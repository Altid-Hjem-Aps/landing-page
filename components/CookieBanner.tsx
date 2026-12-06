'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { COOKIE_CONSENT_CHANGED, COOKIE_CONSENT_KEY, OPEN_COOKIE_SETTINGS, hasCookieChoice, readCookieChoice, saveCookieChoice, subscribeCookieChoice, type CookieChoice } from '@/lib/cookie-consent'
import { startAnalytics, stopAnalytics } from '@/lib/analytics'
import { forgetStoredPopups, storeThisPageLoad } from '@/lib/popup-memory'
import { isDecemberPage } from '@/lib/store-links'

// Both answers get the same button, size and colour on purpose: Datatilsynet
// requires saying no to be as easy as saying yes, so neither may be nudged.
const BUTTON_BASE =
  'flex-1 rounded-[14px] text-[15px] font-medium transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#90ff7c]'
// The December page's short banner: the same button, a little tighter so both fit side by side.
const button = (short: boolean) => `${BUTTON_BASE} ${short ? 'px-3 py-[11px]' : 'px-5 py-3'}`
const BUTTON_STYLE: React.CSSProperties = { background: '#90ff7c', color: '#003c16' }

// The stored answer is external state (localStorage), read through
// useSyncExternalStore so the server render and hydration agree: the server
// snapshot counts as answered, so the banner renders nothing there.
const answeredOnServer = () => true

// On the Meta ads' page (/december) the banner must not hide the offer and its store buttons on a
// phone's first screen (5 Dec 2026). There it starts short: the same question, what the cookies
// are for and that it only happens on a yes, the same two answers side by side, and the full text
// one tap away under "Læs mere". Nothing is set before an answer.
const SHORT_TEXT = 'Til statistik og til at huske, hvilke pop-up-beskeder du har set. Kun hvis du siger ja.'

export default function CookieBanner() {
  const hasAnswer = useSyncExternalStore(subscribeCookieChoice, hasCookieChoice, answeredOnServer)
  const [reopened, setReopened] = useState(false)
  const [more, setMore] = useState(false)
  const shortPage = isDecemberPage(usePathname())
  const short = shortPage && !more
  const text = useRef<HTMLParagraphElement>(null)
  const open = !hasAnswer || reopened

  useEffect(() => {
    // No valid yes (a no, no answer yet, or a yes older than 12 months): remove the pop-up keys
    // an earlier yes or the older site stored.
    if (readCookieChoice() !== 'all') forgetStoredPopups()
    const reopen = () => setReopened(true)
    const apply = (e: Event) => {
      const choice = (e as CustomEvent<CookieChoice>).detail
      if (choice === 'all') {
        startAnalytics()
        storeThisPageLoad()
      } else {
        stopAnalytics()
        forgetStoredPopups()
      }
    }
    // A withdrawal in another open tab holds here too.
    const otherTab = (e: StorageEvent) => {
      if (e.key === COOKIE_CONSENT_KEY && readCookieChoice() !== 'all') {
        stopAnalytics()
        forgetStoredPopups()
      }
    }
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen)
    window.addEventListener(COOKIE_CONSENT_CHANGED, apply)
    window.addEventListener('storage', otherTab)
    return () => {
      window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen)
      window.removeEventListener(COOKIE_CONSENT_CHANGED, apply)
      window.removeEventListener('storage', otherTab)
    }
  }, [])

  if (!open) return null

  const choose = (choice: CookieChoice) => {
    setReopened(false)
    saveCookieChoice(choice)
  }

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-banner-title"
      className={`fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-[560px] rounded-[20px] sm:p-6 shadow-2xl ${shortPage ? 'px-4 py-3.5' : 'p-5'}`}
      style={{ background: '#163223', color: '#ffffff' }}
    >
      <h2 id="cookie-banner-title" className={shortPage ? 'text-[16px] font-medium' : 'text-[17px] font-medium'}>
        Må vi bruge cookies?
      </h2>
      {short ? (
        <p className="mt-1 text-[14px] leading-[1.5]" style={{ color: 'rgba(255,255,255,0.8)' }}>
          {SHORT_TEXT}{' '}
          <button
            type="button"
            className="underline underline-offset-2"
            style={{ color: '#ffffff' }}
            aria-expanded="false"
            onClick={() => {
              setMore(true)
              // The button goes away with the short text: focus moves to the full text it opened.
              requestAnimationFrame(() => text.current?.focus())
            }}
          >
            Læs mere
          </button>
        </p>
      ) : (
        <p
          ref={shortPage ? text : undefined}
          tabIndex={shortPage ? -1 : undefined}
          className={`mt-2 text-[14px] leading-[1.6]${shortPage ? ' outline-none' : ''}`}
          style={{ color: 'rgba(255,255,255,0.8)' }}
        >
          Vi vil gerne bruge cookies til statistik, så vi kan se, hvordan siden bliver brugt, og til at huske, hvilke pop-up-beskeder du har set, så du ikke får dem igen. Det sker kun, hvis du siger
          ja. De cookies, siden skal bruge for at virke, bruger vi altid. Du kan ændre dit valg under Cookieindstillinger nederst på siden. Læs mere i vores{' '}
          <Link href="/privatlivspolitik#cookies" className="underline underline-offset-2" style={{ color: '#ffffff' }}>
            privatlivspolitik
          </Link>
          .
        </p>
      )}
      <div className={shortPage ? 'mt-3 flex flex-row gap-2' : 'mt-4 flex flex-col gap-2 sm:flex-row'}>
        <button type="button" className={button(shortPage)} style={BUTTON_STYLE} onClick={() => choose('necessary')}>
          Kun nødvendige
        </button>
        <button type="button" className={button(shortPage)} style={BUTTON_STYLE} onClick={() => choose('all')}>
          Accepter alle
        </button>
      </div>
    </div>
  )
}

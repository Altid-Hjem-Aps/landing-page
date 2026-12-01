'use client'

import Image from 'next/image'
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { navigateTo } from '@/lib/navigate'
import {
  APP_STORE_REVIEW_URL,
  COMMENT_MAX_LENGTH,
  NPS_ANSWER_TIMEOUT_MS,
  NPS_COOKIE_PROBE,
  NPS_COOKIE_PROBE_ATTRIBUTES,
  NPS_COOKIE_PROBE_MAX_AGE,
  NPS_DEAD_LINK_FRAGMENT,
  NPS_ERROR,
  PLAY_REVIEW_URL,
  cleanNpsComment,
  hasNpsCookieMark,
  hasNpsCookieProbe,
  isNpsLinkId,
  jsonField,
  pageCopy,
  type Tone,
  npsBand,
} from '@/lib/nps'
import { detectPlatform, type Platform } from '@/lib/platform'

// The /anbefal/<n> page (app/anbefal/[n]/page.tsx): design, copy and states as the Figma pages
// (12549:9659) and the approved test page. It records the answer when it opens, asks for a few
// words, and for a 9 or 10 offers to copy those words into a review in the store.
//
// States: ask (the question) -> thanks (0-8, or "Nej tak") or rate (9-10, copy-and-rate). Until
// the answer route has confirmed the answer, the page thanks no one and shows no "Du svarede":
// a neutral title, and Send reads "Gemmer dit svar …". The link's token sits in an httpOnly
// cookie the page cannot read; proxy.ts puts the tap's link id in the URL fragment
// (/anbefal/<n>#<id>), which the answer, the comment and the store tap send along. No id in the
// URL, no cookie, or a cookie that now holds another number or another tap than this page's
// (relink): tap the number in the mail again. A token the Hjem API does not know, or a mangled
// token in the link (proxy.ts sends it to #dead) (dead): the link no longer works. Words or a
// store tap for a number the Hjem API no longer holds, since the person answered again (maybe
// another number on another device) (changed): a new tap on the number in the mail lets them
// write to it. All three keep the words, and so do the cards that say the answer was not stored
// (limited, refused). A page opened
// from a tap whose browser keeps no cookies (blocked: no NPS_COOKIE_MARK next to the link id, and
// a probe cookie that does not stick) says so at once: a new tap would meet the same browser. No
// mark but a probe that sticks is another browser than the tap's, or cookies cleared since: the
// answer goes as usual, and the answer route's 401 no-token leads to relink (lib/nps.ts).
//
// Each tap stores its answer once: after the answer route confirms it, this tab marks the link id
// as answered (sessionStorage, which a reload and a restored tab keep), and the answer route adds
// it to its answered cookie (lib/nps.ts NPS_ANSWERED_COOKIE; 409 answered for a second try). A
// reloaded or restored tab then shows the answer as stored without sending its number again,
// which would overwrite a newer answer from another device. Within one document, an answer on its
// way is never sent a second time either (answersOnTheirWay).
//
// Each change of state moves focus to the new card's heading, so a screen reader says what
// happened and a keyboard user is not left on <body>. <main> carries data-amp-mask: Amplitude's
// browser autocapture (lib/analytics.ts) must never read the comment out of the textarea or the
// quote, since free text never goes to Amplitude.

/** The same file the NPS mails show (public/email/nps), which must stay put for mails already sent. */
const ICON = '/email/nps/app-icon.png'
const DEAD_TITLE = 'Linket virker ikke længere'
const RELINK_TITLE = 'Tryk på tallet i mailen igen'
const CHANGED_TITLE = 'Dit svar er ændret'
/** The title while the answer is on its way: nobody is thanked before it is stored. */
const PENDING_TITLE = 'Et øjeblik …'
/** The title of the static HTML, before the script runs: without JavaScript nothing is on its way,
 * so it must not say "Et øjeblik". The same as the tab title (app/anbefal/[n]/page.tsx). */
const NEUTRAL_TITLE = 'Dit svar'
/** The title over a card that says the answer was not stored. */
const NOT_STORED_TITLE = 'Hov!'
/** The per-IP limit counts an hour (lib/nps.server.ts), the Hjem API's per-token limit too. */
const LIMITED = 'Du har prøvet for mange gange. Vent en time, og prøv så igen.'
const SEND_ERRORS: Record<Exclude<SendError, null>, string> = {
  // The number is stored by now (Send waits for it): only the words did not get through.
  failed: 'Dine ord blev ikke sendt. Prøv igen.',
  limited: LIMITED,
  'not-answered': 'Vi har ikke fået dit tal endnu. Tryk på tallet i mailen igen.',
  // Checked before Send as the comment route counts (cleanNpsComment), and what its 400 invalid
  // means: shorter words do get through, so never "Prøv igen" with the same words.
  'too-long': 'Dine ord er for lange. Gør dem lidt kortere, og prøv igen.',
}

const TONE_BG: Record<Tone, string> = { red: 'bg-[#ffe1de]', yellow: 'bg-[#ffe9bf]', green: 'bg-[#d7f2ce]' }
/** Cards that say something did not work: neutral, never a score's colour (a 9-10 is green). */
const NOTICE_BG = 'bg-[#efe9de]'

const CARD = 'flex flex-col gap-4 rounded-[32px] px-6 py-7 motion-safe:animate-[nps-in_.25s_ease-out]'
const H2 = 'm-0 text-[24px] leading-[1.15] font-bold [text-wrap:balance] focus:outline-none'
const P = 'm-0 text-[16px] leading-[1.45]'
const FOCUS = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#003c16]'
/** aria-disabled fades the green only, never the label: #163223 stays at full strength (11:1 or
 * more on the faded green over every card colour), so "Gemmer dit svar …" reads as well as Send. */
const BUTTON = `flex h-[52px] items-center justify-center rounded-[20px] border-0 bg-[#90ff7c] text-[16px] font-medium text-[#163223] no-underline cursor-pointer hover:bg-[#7cf068] aria-disabled:cursor-default aria-disabled:bg-[#90ff7c]/60 aria-disabled:hover:bg-[#90ff7c]/60 ${FOCUS}`
/** A line under Send that says why it did not get through: the size of the page's other small
 * text (the text buttons, "Du svarede"), in red (5.3:1 or more on every card colour). */
const SEND_ERROR = 'm-0 text-[15px] leading-[1.4] font-medium text-[#b3261e]'
/** A text button, with a 44px tap target. */
const LINK = `self-center min-h-[44px] border-0 bg-transparent px-3 text-[15px] font-medium text-[#163223] underline cursor-pointer hover:no-underline ${FOCUS}`

/** `relink`: no cookie, or the cookie holds another tap (401 no-token, 409 other-number), so a new
 * tap on the number in the mail fixes it. `dead`: the Hjem API does not know the token (404).
 * `changed`: the Hjem API holds another number for the token than this page's, and this page's
 * was not answered in the last 60 minutes (409 score-changed): the person answered again since,
 * so the words are not put on that answer.
 * `blocked`: opened from a tap, but the browser keeps no cookies (no NPS_COOKIE_MARK, and the
 * probe cookie does not stick), so neither this page nor a new tap in the same browser can
 * answer. */
type Phase = 'ask' | 'thanks' | 'rate' | 'relink' | 'dead' | 'changed' | 'blocked'
/** The answer's trip to the Hjem API, started when the page opens. `limited`: 429, too many
 * calls from this IP or for this token. `refused`: 403, the browser reads as a bot to the answer
 * route, or it is an automated browser (navigator.webdriver) that never sends the answer, so
 * trying again here cannot help. */
type Answer = 'pending' | 'saved' | 'failed' | 'limited' | 'refused'
/** Why Send did not get through: 409 means the Hjem API has no answer for the token yet. */
type SendError = 'failed' | 'limited' | 'not-answered' | 'too-long' | null
type Toast = 'copied' | 'manual' | null
/** What the page shows: the phase, or in the ask phase the card that says the answer was not
 * stored. Every view has its page title in the component's `titles`. */
type View = Phase | Exclude<Answer, 'pending' | 'saved'>

/** How long "Åbner App Store …" shows when the store opened without this tab losing focus, so the
 * label does not stick. */
const OPENING_LABEL_MS = 4000

// The cookie banner (components/CookieBanner.tsx) is fixed to the bottom of the screen and, on a
// phone, about as tall as half of it; most people who tap a number in the mail have never been on
// the site, so they see it. While it is in the DOM, its height is reserved below the page so Send
// and "Kopiér og bedøm" can be scrolled up above it. Same as components/DelShare.tsx.
const COOKIE_BANNER = '[aria-labelledby="cookie-banner-title"]'
function subscribeCookieBanner(onChange: () => void) {
  const mo = new MutationObserver(onChange)
  mo.observe(document.body, { childList: true, subtree: true })
  window.addEventListener('resize', onChange)
  return () => {
    mo.disconnect()
    window.removeEventListener('resize', onChange)
  }
}
function cookieBannerHeight(): number {
  const el = document.querySelector(COOKIE_BANNER)
  return el ? Math.ceil(el.getBoundingClientRect().height) : 0
}

function postJson(path: string, body: Record<string, unknown>, { keepalive = false, signal }: { keepalive?: boolean; signal?: AbortSignal } = {}): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
    keepalive,
    signal,
  })
}

/** The `error` code of a route's refusal, or undefined when it has no JSON body (403, 413, 415). */
async function errorCode(res: Response): Promise<unknown> {
  return res.headers.get('content-type')?.includes('application/json') ? jsonField(await res.json(), 'error') : undefined
}

/** Whether this browser keeps cookies at all: writes NPS_COOKIE_PROBE, reads it back and deletes
 * it. Asked only when NPS_COOKIE_MARK is missing, which on its own does not mean cookies are off
 * (lib/nps.ts NPS_COOKIE_MARK). */
function browserKeepsCookies(): boolean {
  document.cookie = `${NPS_COOKIE_PROBE}=1; max-age=${NPS_COOKIE_PROBE_MAX_AGE}; ${NPS_COOKIE_PROBE_ATTRIBUTES}`
  const kept = hasNpsCookieProbe(document.cookie)
  document.cookie = `${NPS_COOKIE_PROBE}=; max-age=0; ${NPS_COOKIE_PROBE_ATTRIBUTES}`
  return kept
}

/** Runs `send` with a signal that aborts once NPS_ANSWER_TIMEOUT_MS have passed, so a route that
 * never answers ends in an error the page shows instead of a page that waits for ever. The timer
 * runs until `send` is done, reading the reply's body included. A timer, not AbortSignal.timeout,
 * so the test clock can run it. */
async function withinTimeout<T>(route: string, send: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(new Error(`the ${route} route did not answer within ${NPS_ANSWER_TIMEOUT_MS} ms`)),
    NPS_ANSWER_TIMEOUT_MS,
  )
  try {
    return await send(controller.signal)
  } finally {
    clearTimeout(timer)
  }
}

/** sessionStorage's mark that this tab's link id has its answer stored. */
const answeredKey = (link: string) => `nps-answered:${link}`

/** Whether this tab already stored the answer for `link`. Storage that cannot be read is logged
 * and counts as no mark: the answer route still refuses a second answer by its answered cookie
 * (409 answered), so nothing is stored twice. */
function hasAnsweredMark(link: string): boolean {
  try {
    return window.sessionStorage.getItem(answeredKey(link)) !== null
  } catch (e) {
    console.error('nps answered mark could not be read', e)
    return false
  }
}

/** Marks `link` as answered in this tab. Storage that refuses is logged: the answer route's
 * answered cookie still keeps the answer from being sent twice. */
function markAnswered(link: string): void {
  try {
    window.sessionStorage.setItem(answeredKey(link), '1')
  } catch (e) {
    console.error('nps answered mark could not be stored', e)
  }
}

/** What the answer route said about one tap's answer: `stored` when the Hjem API has it (204), or
 * the answered cookie says it already had it (409 answered). */
type AnswerReply = { status: number; code: unknown; stored: boolean }

/** POST /api/nps/answer for one tap, within NPS_ANSWER_TIMEOUT_MS. Writes the sessionStorage mark
 * once the answer is stored, even when the page that sent it has gone (unmounted): a restored tab
 * must not send it again. keepalive: someone who taps the number and closes the tab at once still
 * answers. */
function postAnswer(score: number, link: string): Promise<AnswerReply> {
  return withinTimeout('answer', async (signal) => {
    const res = await postJson('/api/nps/answer', { score, link }, { keepalive: true, signal })
    if (res.ok) {
      markAnswered(link)
      return { status: res.status, code: undefined, stored: true }
    }
    const code = await errorCode(res)
    // The answered cookie says this tap's answer is already stored (an earlier load of this tab
    // whose own mark is gone): stored, and not sent again.
    const stored = res.status === 409 && code === NPS_ERROR.answered
    if (stored) markAnswered(link)
    return { status: res.status, code, stored }
  })
}

/** POST /api/nps/comment, within NPS_ANSWER_TIMEOUT_MS: its status and, for a refusal, its code. */
function postComment(score: number, link: string, comment: string): Promise<{ ok: boolean; status: number; code: unknown }> {
  return withinTimeout('comment', async (signal) => {
    const res = await postJson('/api/nps/comment', { score, link, comment }, { signal })
    return { ok: res.ok, status: res.status, code: res.ok ? undefined : await errorCode(res) }
  })
}

/** The answers this document has on their way, by link id. React runs the page's effect twice in
 * StrictMode, and a page that mounts again quickly runs it again: the second run waits for the
 * same reply instead of sending the tap's answer a second time. A link id leaves the map once its
 * reply is in: a stored answer has its sessionStorage mark and the answered cookie by then, and
 * one that was not stored may be sent again ("Prøv igen"). */
const answersOnTheirWay = new Map<string, Promise<AnswerReply>>()

/** Test only: forgets the answers on their way, so one test's unanswered call cannot hold back
 * the next test's (same pattern as lib/savingsTicker.ts). */
export function __resetForTests(): void {
  answersOnTheirWay.clear()
}

function sendAnswerOnce(score: number, link: string): Promise<AnswerReply> {
  const onItsWay = answersOnTheirWay.get(link)
  if (onItsWay) return onItsWay
  const sending = postAnswer(score, link).finally(() => answersOnTheirWay.delete(link))
  answersOnTheirWay.set(link, sending)
  return sending
}

/** False in the server render and the hydration, true once the page's script runs: the static
 * HTML (no JavaScript) gets the neutral title, never "Et øjeblik". */
const noSubscription = () => () => {}

/** The person's own words in a white box, as they will be sent: on every card that ends the form,
 * and on the rate cards. `children` goes above the words (a label, the stars). */
function Quote({ words, quoted = false, children }: { words: string; quoted?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-white p-4">
      {children}
      <p className={`${P} whitespace-pre-wrap [overflow-wrap:anywhere]`}>{quoted ? `“${words}”` : words}</p>
    </div>
  )
}

/** The broken-link state a refusal means, or null when it means something else. */
function brokenLink(status: number, code: unknown): 'relink' | 'dead' | 'changed' | null {
  if (status === 404 && code === NPS_ERROR.unknownToken) return 'dead'
  if (status === 409 && code === NPS_ERROR.scoreChanged) return 'changed'
  if ((status === 401 && code === NPS_ERROR.noToken) || (status === 409 && code === NPS_ERROR.otherNumber)) return 'relink'
  return null
}

/**
 * Runs `record` once the page is really shown: visible, and not a prerender (Chrome can prerender
 * a page from the address bar, running its effects before anyone opens it). Answers the clean-up.
 */
function whenShown(record: () => void): () => void {
  const doc = document as Document & { prerendering?: boolean }
  const shown = () => doc.visibilityState === 'visible' && !doc.prerendering
  if (shown()) {
    record()
    return () => {}
  }
  const stop = () => {
    doc.removeEventListener('visibilitychange', check)
    doc.removeEventListener('prerenderingchange', check)
  }
  function check() {
    if (!shown()) return
    stop()
    record()
  }
  doc.addEventListener('visibilitychange', check)
  doc.addEventListener('prerenderingchange', check)
  return stop
}

export default function NpsAnswer({ score }: { score: number }) {
  const copy = pageCopy(score)
  const [phase, setPhase] = useState<Phase>('ask')
  const [answer, setAnswer] = useState<Answer>('pending')
  const [attempt, setAttempt] = useState(0)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<SendError>(null)
  // Bumped on every refused Send, so the error line is announced again even when it reads the same.
  const [sendErrorAttempt, setSendErrorAttempt] = useState(0)
  /** The phone the rate card is for: iOS to the App Store, Android to Google Play, and a computer
   * to neither (no store tap counted, it is told to rate from the phone). Read on Send. */
  const [platform, setPlatform] = useState<Platform>('ios')
  const [opening, setOpening] = useState(false)
  const [toast, setToast] = useState<Toast>(null)
  /** The tap's link id from the URL fragment, sent with the answer, the comment and the store tap. */
  const [link, setLink] = useState('')
  const bannerHeight = useSyncExternalStore(subscribeCookieBanner, cookieBannerHeight, () => 0)
  const scripted = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
  const questionId = useId()
  const sendErrorId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  /** True from a tap on the store button until the person is back (or OPENING_LABEL_MS): a ref,
   * not only the `opening` state, so a second tap before the next render, or while the words are
   * being copied, is refused too. */
  const rateBusy = useRef(false)

  // Recorded from the browser, never on the GET: a mail scanner that only fetches the link does
  // not answer for anyone. 409 other-number: the cookie holds another number or another tap than
  // this page's (a page opened again without the mail's link, or a later tap on this device), so
  // this page cannot answer.
  useEffect(() => {
    let current = true
    const record = async () => {
      // An automated browser (navigator.webdriver, as a mail scanner's sandbox usually is) never
      // answers, and the page says so instead of waiting. Checked here, before any request: the
      // server render cannot know, so a page that hydrates must not send first and ask later.
      if (navigator.webdriver === true) return setAnswer('refused')
      // The tap's link id, which proxy.ts put in the fragment. Without it this page was not
      // opened from a tap in the mail (history, a typed address), so it cannot answer. #dead, or
      // a ?t= the proxy left (an empty token, which never reaches it): the mail's link is broken,
      // and tapping it again cannot help.
      const id = window.location.hash.slice(1)
      if (id === NPS_DEAD_LINK_FRAGMENT || new URLSearchParams(window.location.search).has('t')) return setPhase('dead')
      if (!isNpsLinkId(id)) return setPhase('relink')
      setLink(id)
      // A reload or a restored tab of a tap whose answer is stored: shown as stored, not sent again.
      if (hasAnsweredMark(id)) return setAnswer('saved')
      // Opened from a tap, yet proxy.ts's readable mark is not here. Blocked only when a probe
      // cookie does not stick either: the answer route would get no token, and a new tap would
      // meet the same browser. A probe that sticks is another browser than the tap's (Gmail's
      // in-app browser, then "Open in Safari"), or cookies cleared since: the answer goes, and its
      // 401 no-token asks for a new tap, which works in this browser.
      if (!hasNpsCookieMark(document.cookie) && !browserKeepsCookies()) return setPhase('blocked')
      const reply = await sendAnswerOnce(score, id)
      if (!current) return
      if (reply.stored) return setAnswer('saved')
      const broken = brokenLink(reply.status, reply.code)
      if (broken) setPhase(broken)
      else if (reply.status === 429) setAnswer('limited')
      else if (reply.status === 403) setAnswer('refused')
      // Anything else, a 409 busy (the Hjem API met another write for the token) included:
      // "Prøv igen" sends it again.
      else {
        console.error(`nps answer refused: ${reply.status}${reply.code === undefined ? '' : ` ${String(reply.code)}`}`)
        setAnswer('failed')
      }
    }
    const stop = whenShown(() => {
      record().catch((e: unknown) => {
        if (!current) return
        console.error('nps answer not sent', e)
        setAnswer('failed')
      })
    })
    return () => {
      current = false
      stop()
    }
  }, [score, attempt])

  // What the person sees; when it changes, focus goes to its heading (not on the first render).
  const view: View = phase !== 'ask' ? phase : answer === 'failed' || answer === 'limited' || answer === 'refused' ? answer : 'ask'
  const shownView = useRef(view)
  useEffect(() => {
    if (shownView.current === view) return
    shownView.current = view
    headingRef.current?.focus()
  }, [view])

  // Back from the store app, which opened over this tab: the button reads "Kopiér og bedøm"
  // again.
  useEffect(() => {
    if (!opening) return
    const done = () => {
      rateBusy.current = false
      setOpening(false)
    }
    const back = () => {
      if (document.visibilityState === 'visible') done()
    }
    const timer = setTimeout(done, OPENING_LABEL_MS)
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('focus', back)
    }
  }, [opening])

  function retryAnswer() {
    setAnswer('pending')
    setAttempt((n) => n + 1)
  }

  function next(words: string) {
    if (npsBand(score) === 'promoter') {
      setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0))
      setText(words)
      setPhase('rate')
    } else {
      setPhase('thanks')
    }
  }

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (answer !== 'saved' || sending) return
    // Cleaned and measured as the comment route does (cleanNpsComment): what it would refuse as
    // too long is never sent, and only NULs and spaces are no words at all.
    const words = cleanNpsComment(text)
    if (!words) return next('')
    if (words.length > COMMENT_MAX_LENGTH) {
      setSendErrorAttempt((n) => n + 1)
      return setSendError('too-long')
    }
    setSending(true)
    setSendError(null)
    try {
      const { ok, status, code } = await postComment(score, link, words)
      if (ok) return next(words)
      // other-number: a later tap in a mail on this device replaced this page's link.
      // score-changed: the person answered another number since, maybe on another device.
      const broken = brokenLink(status, code)
      if (broken) return setPhase(broken)
      if (status === 429) return setSendError('limited')
      if (status === 409 && code === NPS_ERROR.notAnswered) return setSendError('not-answered')
      // 400 invalid: the route (or the Hjem API behind it) refused the words as too long or
      // empty. The page checked both before Send, so the two counts have drifted apart: logged,
      // and the person is asked for shorter words, never "Prøv igen" with the same ones.
      if (status === 400 && code === NPS_ERROR.invalid) {
        console.error('nps comment refused: 400 invalid')
        return setSendError('too-long')
      }
      // Anything else, a 409 busy (the Hjem API met another write for the token) included: the
      // words stay, and Send tries again.
      console.error(`nps comment refused: ${status}${code === undefined ? '' : ` ${String(code)}`}`)
      setSendError('failed')
    } catch (err) {
      // Not sent, or no reply within NPS_ANSWER_TIMEOUT_MS: the words stay, and Send tries again.
      console.error('nps comment not sent', err)
      setSendError('failed')
    } finally {
      setSending(false)
    }
  }

  /** The store the rate card's button goes to. */
  const storeUrl = platform === 'android' ? PLAY_REVIEW_URL : APP_STORE_REVIEW_URL

  // The store opens in THIS tab, and only after the words are copied and the tap is sent: an
  // in-app browser that ignores target="_blank" would otherwise count a tap that opened nothing,
  // and the thank-you mail would then skip someone who never got to the store.
  async function rate(e: MouseEvent<HTMLAnchorElement>) {
    e.preventDefault()
    // One tap at a time: a double tap must not send a second store tap or a second navigation.
    if (opening || rateBusy.current) return
    rateBusy.current = true
    // The words first, while the tap still counts as the person's own (the clipboard needs it).
    // When they cannot be copied, the page stays: the words are on it to copy by hand, and the
    // button now only opens the store.
    if (cleanWords && toast !== 'manual') {
      // Cleared first, so a second tap is announced again.
      setToast(null)
      const copied = navigator.clipboard?.writeText
        ? await navigator.clipboard.writeText(cleanWords).then(
            () => true,
            () => false,
          )
        : false
      if (!copied) {
        // The page stays, so the next tap opens the store.
        rateBusy.current = false
        return setToast('manual')
      }
      setToast('copied')
    }
    setOpening(true)
    // keepalive: sent even as this tab leaves for the store. A lost count only means the
    // thank-you mail may still ask this person, so it is logged and the person is not held up. So
    // is any refusal, a 409 busy (the Hjem API met another write for the token) included.
    postJson('/api/nps/store-click', { score, link }, { keepalive: true })
      .then((res) => {
        if (!res.ok) console.error(`nps store click refused: ${res.status}`)
      })
      .catch((err: unknown) => console.error('nps store click not sent', err))
    navigateTo(storeUrl)
  }

  const store = platform === 'android' ? 'Google Play' : 'App Store'
  // One title per view, so a new view must name its own: a state that did not store the answer
  // can never fall through to a title that thanks. null: the ask view, whose title says whether
  // the answer is stored yet.
  const titles: Record<View, string | null> = {
    ask: null,
    thanks: copy.title,
    rate: copy.title,
    relink: RELINK_TITLE,
    dead: DEAD_TITLE,
    changed: CHANGED_TITLE,
    blocked: NOT_STORED_TITLE,
    failed: NOT_STORED_TITLE,
    limited: NOT_STORED_TITLE,
    refused: NOT_STORED_TITLE,
  }
  const title = titles[view] ?? (answer === 'saved' ? copy.title : scripted ? PENDING_TITLE : NEUTRAL_TITLE)
  const broken = phase === 'relink' || phase === 'dead' || phase === 'changed'
  const mailUs = (
    <a href="mailto:hej@altidhjem.dk" className={`font-medium text-[#163223] underline ${FOCUS}`}>
      hej@altidhjem.dk
    </a>
  )
  /** The words as the comment route would take them (cleanNpsComment), for every quote of them. */
  const cleanWords = cleanNpsComment(text)
  /** The words the person wrote, kept on every card that ends the form, so they can go in a mail
   * to hej@. */
  const typed = cleanWords && (
    <Quote words={cleanWords}>
      <p className={`${P} font-medium`}>Det du skrev:</p>
    </Quote>
  )

  return (
    <div
      className="min-h-dvh bg-[#fdfaf4] text-[#163223]"
      style={{
        fontFamily: 'var(--font-dm-sans), system-ui, -apple-system, "Segoe UI", sans-serif',
        ...(bannerHeight ? { paddingBottom: `calc(${bannerHeight + 12}px + env(safe-area-inset-bottom))` } : {}),
      }}
    >
      <div className="mx-auto flex min-h-dvh max-w-[430px] flex-col">
        <header className="flex flex-col items-center gap-[10px] rounded-b-[32px] bg-[#003c16] px-4 pt-5 pb-7">
          <Image src={ICON} alt="Altid Hjem" width={44} height={44} priority className="rounded-[11px]" />
          <h1
            ref={broken ? headingRef : undefined}
            tabIndex={-1}
            className="m-0 text-center text-[38px] leading-[1.05] font-bold tracking-[-0.02em] text-[#fdfaf4] [text-wrap:balance] focus:outline-none"
          >
            {title}
          </h1>
        </header>

        <main className="flex flex-1 flex-col gap-[18px] px-4 pt-6 pb-10" data-amp-mask="">
          {/* The answer is sent from the browser, so without JavaScript nothing is stored. The form
              below is hidden then (noscript:hidden), as it could never send. */}
          <noscript>
            <div className={`${CARD} ${NOTICE_BG}`}>
              <p className={P}>
                Dit svar kræver JavaScript. Tryk på tallet i mailen i en anden browser, eller skriv til os på {mailUs}.
              </p>
            </div>
          </noscript>

          {broken && (
            <div className={`${CARD} ${NOTICE_BG}`}>
              {phase === 'relink' && <p className={P}>Så gemmer vi dit svar. Virker det ikke, så skriv til os på {mailUs}.</p>}
              {phase === 'dead' && <p className={P}>Skriv til os på {mailUs}, hvis du vil give os dit svar.</p>}
              {phase === 'changed' && <p className={P}>Du har givet et andet tal siden. Tryk på tallet i mailen igen, hvis du vil skrive til det.</p>}
              {typed}
            </div>
          )}

          {/* No role="alert" on these cards: focus moves to their heading, which a screen reader
              reads out, and an alert on top would read the card twice. */}
          {phase === 'blocked' && (
            <div className={`${CARD} ${NOTICE_BG}`}>
              <h2 ref={headingRef} tabIndex={-1} className={H2}>
                Cookies er slået fra
              </h2>
              <p className={P}>Din browser gemmer ikke cookies, så vi kan ikke gemme dit svar her. Åbn mailen i en anden browser, eller skriv til os på {mailUs}.</p>
            </div>
          )}

          {phase === 'ask' && answer === 'failed' && (
            <div className={`${CARD} ${NOTICE_BG}`}>
              <h2 ref={headingRef} tabIndex={-1} className={H2}>
                Noget gik galt
              </h2>
              <p className={P}>Vi kunne ikke gemme dit svar. Prøv igen.</p>
              <button type="button" className={BUTTON} onClick={retryAnswer}>
                Prøv igen
              </button>
            </div>
          )}

          {/* No "Prøv igen": the limit counts an hour, so a tap now only meets it again. */}
          {phase === 'ask' && answer === 'limited' && (
            <div className={`${CARD} ${NOTICE_BG}`}>
              <h2 ref={headingRef} tabIndex={-1} className={H2}>
                For mange forsøg
              </h2>
              <p className={P}>{LIMITED}</p>
              {typed}
            </div>
          )}

          {phase === 'ask' && answer === 'refused' && (
            <div className={`${CARD} ${NOTICE_BG}`}>
              <h2 ref={headingRef} tabIndex={-1} className={H2}>
                Vi kunne ikke gemme dit svar
              </h2>
              <p className={P}>Tryk på tallet i mailen i en anden browser, eller skriv til os på {mailUs}.</p>
              {typed}
            </div>
          )}

          {phase === 'ask' && (answer === 'pending' || answer === 'saved') && (
            <>
              {/* Its space is kept while the answer is on its way, so the form does not jump down
                  when it appears. */}
              {npsBand(score) !== 'promoter' && (
                <span
                  className={`self-start rounded-full bg-[#90ff7c] px-[14px] py-[6px] text-[15px] font-medium ${answer === 'saved' ? '' : 'invisible'}`}
                  aria-hidden={answer === 'saved' ? undefined : true}
                >
                  {answer === 'saved' ? `Du svarede ${score}` : '\u00a0'}
                </span>
              )}
              <form className={`${CARD} ${TONE_BG[copy.tone]} noscript:hidden`} onSubmit={send}>
                <h2 ref={headingRef} tabIndex={-1} id={questionId} className={H2}>
                  {copy.question}
                </h2>
                <textarea
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value)
                    // Words short enough again: the line that says they are too long goes.
                    if (sendError === 'too-long' && cleanNpsComment(e.target.value).length <= COMMENT_MAX_LENGTH) setSendError(null)
                  }}
                  placeholder="Skriv gerne et par ord"
                  aria-labelledby={questionId}
                  aria-describedby={sendError ? sendErrorId : undefined}
                  aria-invalid={sendError === 'too-long' ? true : undefined}
                  className={`min-h-[120px] resize-y rounded-2xl border border-[#7d776c] bg-white px-4 py-[14px] text-[16px] text-[#163223] placeholder:text-[#6f6a61] ${FOCUS}`}
                />
                {/* aria-disabled, not disabled: the button stays in the tab order while the answer
                    is on its way, says so in its label, and send() does nothing until it is stored. */}
                <button type="submit" className={BUTTON} aria-disabled={answer !== 'saved' || sending}>
                  {answer === 'pending' ? 'Gemmer dit svar …' : sending ? 'Sender …' : 'Send'}
                </button>
                {sendError && (
                  <p key={sendErrorAttempt} id={sendErrorId} className={SEND_ERROR} role="alert">
                    {SEND_ERRORS[sendError]}
                  </p>
                )}
              </form>
              {/* Says it when the answer goes from on its way to stored: the title and Send change
                  without moving focus, so a screen reader would not hear it otherwise. In the page
                  while the answer is on its way, so the words are announced when they arrive. */}
              <p role="status" className="sr-only">
                {answer === 'saved' ? 'Dit svar er gemt.' : ''}
              </p>
            </>
          )}

          {phase === 'thanks' && (
            <div className={`${CARD} ${TONE_BG[copy.tone]}`}>
              <h2 ref={headingRef} tabIndex={-1} className={H2}>
                Tak, vi har fået dit svar.
              </h2>
              <p className={P}>Vi læser alle svar selv.</p>
            </div>
          )}

          {/* No button: there is nothing to do here, the rating happens on the phone. Someone who
              wrote words is thanked for them first, and sees them, as on the phone. */}
          {phase === 'rate' && platform === 'desktop' && (
            <div className={`${CARD} ${TONE_BG.green}`}>
              <h2 ref={headingRef} tabIndex={-1} className={H2}>
                {cleanWords ? 'Tak, vi har fået dit svar.' : 'Vil du bedømme Altid Hjem?'}
              </h2>
              {cleanWords && <Quote words={cleanWords} quoted />}
              <p className={P}>{cleanWords ? 'Vil du også bedømme Altid Hjem? Det hjælper andre med at finde os.' : 'Det hjælper andre med at finde Altid Hjem.'}</p>
              {/* The words stay on this computer: a new tap on the phone opens an empty page. */}
              {cleanWords && <p className={P}>Kopiér gerne dine ord, før du åbner mailen på telefonen.</p>}
              <p className={P}>Åbn mailen på din telefon, og tryk på dit tal igen. Så kan du bedømme appen dér.</p>
            </div>
          )}

          {phase === 'rate' && platform !== 'desktop' && (
            <>
              <div className={`${CARD} ${TONE_BG.green}`}>
                <h2 ref={headingRef} tabIndex={-1} className={H2}>
                  {cleanWords ? `Vil du skrive det samme i ${store}?` : `Vil du bedømme Altid Hjem i ${store}?`}
                </h2>
                <p className={P}>Det hjælper andre med at finde Altid Hjem.</p>
                {cleanWords && (
                  <Quote words={cleanWords} quoted>
                    <div className="text-[22px] leading-none tracking-[3px] text-[#ffb400]" aria-hidden="true">
                      ★★★★★
                    </div>
                  </Quote>
                )}
                <a className={BUTTON} href={storeUrl} onClick={rate} aria-disabled={opening}>
                  {opening ? `Åbner ${store} …` : toast === 'manual' ? `Åbn ${store}` : cleanWords ? 'Kopiér og bedøm' : 'Bedøm Altid Hjem'}
                </a>
                {/* A 9-10 who says no here still gets the thank-you mail n1t: no store tap is
                    recorded, and n1t is a thank-you that asks once more for a rating. Intended. */}
                <button type="button" className={LINK} onClick={() => setPhase('thanks')}>
                  Nej tak
                </button>
              </div>
              {/* In the page for the whole rate state, so the toast's text is announced when it
                  arrives (a live region added together with its text often is not). */}
              <div role="status">
                {toast && (
                  <div className="flex items-center gap-[10px] rounded-2xl bg-[#163223] px-[18px] py-[14px] text-[16px] font-medium text-[#fdfaf4] shadow-[0_6px_18px_rgba(0,0,0,.18)] motion-safe:animate-[nps-in_.25s_ease-out]">
                    <i className="h-5 w-5 flex-none rounded-full bg-[#90ff7c]" aria-hidden="true" />
                    {toast === 'copied'
                      ? `Teksten er kopieret. Sæt den ind i ${store}.`
                      : 'Kunne ikke kopiere automatisk. Markér teksten ovenfor, og kopiér den selv.'}
                  </div>
                )}
              </div>
            </>
          )}
        </main>

        <footer className="flex flex-col items-center gap-[10px] rounded-t-[32px] bg-[#003c16] px-4 py-7 text-[15px] text-[#fdfaf4]">
          <Image src={ICON} alt="" width={40} height={40} className="rounded-[10px]" />
          <span>Bedre råd til hjemmet. Altid.</span>
          <small className="text-[13px] text-[#90ff7c]">Altid Hjem ApS · Danmark · altidhjem.dk</small>
        </footer>
      </div>
    </div>
  )
}

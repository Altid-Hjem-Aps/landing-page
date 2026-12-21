import { createHmac } from 'node:crypto'
import { APP_STORE_PROVIDER_TOKEN, APP_STORE_REVIEW_APP_URL, APP_STORE_URL, PLAY_STORE_URL, appStoreReviewUrl } from '@/lib/store-links'

// Tracked links in the Altid Hjem launch mails (ALT-605).
//
// Every App Store and Google Play link in the launch mails points at
// https://www.altidhjem.dk/m/<mail>/<link>. The route answers 302 to the store
// with the store's own campaign data (App Store `ct`, Google Play `referrer`),
// and counts the tap in Amplitude. The scheme is ALT-894's (`ah_1_<site>`), with
// the site being `mail_<mail>`. A few links of one mail go somewhere else, or
// follow the phone under a name of their own: those are in MAIL_LINK_OVERRIDES.
//
// These URLs are permanent: they sit in inboxes for years. Never remove a code
// below, and never roll production back to a deployment without the route.
//
// Only the codes below ever leave the route. A code that is not on the list is
// reported as `unknown`, so nothing typed into a URL reaches analytics.

/** The Amplitude event (website project) the admin reads. */
export const MAIL_LINK_EVENT = 'Launch Mail Link Clicked'

// a1b and a1d (the short notices) are no longer sent since 31 Oct 2026: people
// without consent get a1a or a1c. They stay valid so any old link still
// counts. a1f is the Altid Forsikring waitlist's mail 1. invite is not a mail:
// it is the link people share from /del and the welcome mail's share row
// (www.altidhjem.dk/app redirects to /m/invite/header), so a friend lands in
// the store with campaign ah_1_mail_invite.
// m2f (4 Nov 2026) is mail 2 to the Altid Forsikring waitlist: A1f recipients who did not open it.
// li-werner is not a mail: it is Werner's public LinkedIn post for the hard
// launch of 16 Nov 2026 (www.altidhjem.dk/hent redirects to
// /m/li-werner/header), so its taps are counted apart from invitations and
// mails, with campaign ah_1_linkedin_werner.
// h1a and h1b are the hard launch mails of 16 Nov 2026 (ALT-1726): h1a to the
// waitlist without an account, h1b ("Nyt i version 1.1") to people with one.
// Each has one button per place that follows the phone (open, end) and a QR
// code on desktop (qr): see MAIL_LINK_OVERRIDES. Counted as hard-launch.
// af1 and af2 (30 Nov 2026, AF-142) mail the Altid Forsikring waitlist again:
// af1 "Nu virker dit forsikringstjek" (day 0), af2 the day 3 reminder "Dit
// forsikringstjek venter stadig". Each has one button (open), the hero image
// (header), a QR code on desktop (qr) and the pink Tryg card (tryg); af1 also
// has the three steps image (steps). All follow the phone: see
// MAIL_LINK_OVERRIDES. Counted as forsikringstjek-igen, not as a launch mail.
// n1 and n1t are the NPS mails of Dec 2026 (the answers are stored by the Hjem API): n1 is the news
// mail with the question (its numbers go to /anbefal/<n>, not through here). n1 is sliced into
// one picture per block, each with its own link to the store of the phone: header (the generic
// header code every mail has), open, budget, navigation, tryg, energi and end. It has no QR code.
// n1t is the thank-you mail to people who gave 9 or 10 and did not rate the app (bedom to the
// store of the phone, del to the share page). Counted as nps.
// vl1 is the mail of Dec 2026 to the people on the altidhjem.dk and altidmad.dk waitlists who have no
// account and said yes to news about Altid Hjem: one picture per block as in n1, and a share button
// (del) instead of the question. Counted as venteliste-dec.
// vm1 goes to those on the same waitlists who said yes to news about Altid Mad only, so it has
// food blocks and nothing else. Counted as venteliste-dec too.
// vl2 is the relaunch mail of 21 Dec 2026 to the people on the same waitlists who still have no
// account: the app is open, and Altid Energi's December offer. Its header and its eight blocks each
// have their own link. Counted as venteliste-genstart.
// ed1 and ed2 are the Altid Energi December campaign's mails to members (sent by the Hjem API from
// the templates in emails/energi/): ed1 "Vi har en tidlig julegave til jer", ed2 "Gaven udløber i
// morgen". Each has the header picture (header), the "Åbn gaven" button (open), the desktop QR
// code (qr), which Figma names /m/ed1/qr and /m/ed2/qr, and in the own-bill variant the "Se din
// personlige besparelse i appen" button (saving). All go to the store of the phone, where the
// member, who has the app, can open it. Counted as energi-december.
// ed3 is the in-app Altid Energi sign-up's mail (ALT-2502, sent by the Hjem API from the templates
// in emails/energi/): the receipt "Tak for din tilmelding" (all four variants). It has the header
// picture (header), its button (open: "Se din tilmelding") and the desktop QR code (qr), which Figma
// names /m/ed3/qr. All go to the store of the phone. Counted as energi-signup. The -nps variants'
// numbers go straight to /anbefal/<n>?t=<token> as n1's do, never through /m/.
// ed8 and ed9 are the Altid Energi December campaign's mails of the final design (15 Dec 2026): ed8
// "Ny version af Altid Hjem" (mail 8, on day 0 to a member whose app cannot open the gift) and ed9
// "Start 2027 med 3 gratis måneder" (mail 9, 29 December). ed2 is no longer sent. ed8 has its
// button (open), the three feature blocks (saving, switch, expenses), the end button (end) and two
// desktop QR codes (qr); ed9 has ed1's links and "Se tilbuddet i appen" by the own bill (offer). All
// go to the store of the phone, where the member can update or open the app. Counted as
// energi-december.
export const MAIL_CODES = ['a1a', 'a1c', 'a1b', 'a1d', 'a1f', 'm0', 'm2h', 'm2m', 'm3', 'invite', 'm2f', 'li-werner', 'h1a', 'h1b', 'af1', 'af2', 'n1', 'n1t', 'vl1', 'vm1', 'vl2', 'ed1', 'ed2', 'ed3', 'ed8', 'ed9'] as const
export type MailCode = (typeof MAIL_CODES)[number]

export type Store = 'appstore' | 'play'
/** Where a tap lands: a store, or `web` for a page on the site. */
export type Target = Store | 'web'

const STORES: readonly Store[] = ['appstore', 'play']
const BLOCKS = ['mad', 'indkob', 'energi', 'forsikring', 'drom'] as const

function allLinkCodes(): string[] {
  const codes = ['header', 'intro-play-link']
  for (const store of STORES) {
    for (const place of ['intro', 'breaker', 'end']) {
      codes.push(`${place}-${store}`)
    }
    codes.push(`intro-${store}-wide`, `end-${store}-wide`, `qr-${store}`, `text-${store}`)
    for (const block of BLOCKS) codes.push(`block-${block}-${store}`)
  }
  return codes
}

/** Every link position a launch mail may use. */
export const LINK_CODES: readonly string[] = allLinkCodes()

const MAIL_SET = new Set<string>(MAIL_CODES)
const LINK_SET = new Set<string>(LINK_CODES)

/** A link that only one mail has. `phone`: the store of the phone, with that
 * mail's campaign, like the header image; with `review`, the App Store opens
 * its write-a-review sheet (Play has no review deep link: its listing). `web`:
 * a fixed page on the site. */
export type LinkOverride = { kind: 'phone'; review?: true } | { kind: 'web'; url: string }

/**
 * Links that exist for one mail only, keyed by mail code, then link code.
 *
 * m0 (the welcome mail) opens the app and the share page from buttons that
 * used to link straight to the site, so their taps were never counted:
 * - m0/open: the "open the app" button, to the store of the phone (m0 campaign).
 * - m0/del: the share button, to /del with via=hjem-welcome (the /del page
 *   counts the share itself in "Share Page Shared").
 *
 * Destinations are fixed here, never read from the request: the route is not
 * an open redirect. A web destination is an absolute production URL, so a
 * preview deployment hands m0/del over to production /del. Same rule as the
 * codes above: never remove an entry.
 */
/** The hard launch mails' buttons (open, end) and desktop QR code (qr). One
 * object, so h1a and h1b never drift apart. */
const HARD_LAUNCH_LINKS: Readonly<Record<string, LinkOverride>> = {
  open: { kind: 'phone' },
  end: { kind: 'phone' },
  qr: { kind: 'phone' },
}

/** The Forsikring waitlist mails' button (open), desktop QR code (qr), the
 * three steps image (steps, af1 only) and the pink Tryg card (tryg), each its
 * own link so a tap on a picture is counted apart from the button (1 Dec 2026).
 * One object, so af1 and af2 never drift apart. They have no end button. */
const FORSIKRINGSTJEK_LINKS: Readonly<Record<string, LinkOverride>> = {
  open: { kind: 'phone' },
  qr: { kind: 'phone' },
  steps: { kind: 'phone' },
  tryg: { kind: 'phone' },
}

/** The Altid Energi December mails' buttons (open, saving), desktop QR code (qr), and, since every
 * picture in them is a link (15 Dec 2026), the bill (bill) and the deadline block (deadline). One
 * object, so ed1, ed2 and ed9 never drift apart. */
const ENERGI_DECEMBER_LINKS: Readonly<Record<string, LinkOverride>> = {
  open: { kind: 'phone' },
  saving: { kind: 'phone' },
  qr: { kind: 'phone' },
  bill: { kind: 'phone' },
  deadline: { kind: 'phone' },
}

/** The Altid Energi sign-up mail's button (open) and desktop QR code (qr). */
const ENERGI_SIGNUP_LINKS: Readonly<Record<string, LinkOverride>> = {
  open: { kind: 'phone' },
  qr: { kind: 'phone' },
}

export const MAIL_LINK_OVERRIDES: Readonly<Partial<Record<MailCode, Readonly<Record<string, LinkOverride>>>>> = {
  m0: {
    open: { kind: 'phone' },
    del: { kind: 'web', url: 'https://www.altidhjem.dk/del?via=hjem-welcome' },
  },
  // The hard launch mails: one button under the intro (open), one at the end
  // (end) and the desktop QR code (qr), all to the store of the phone.
  h1a: HARD_LAUNCH_LINKS,
  h1b: HARD_LAUNCH_LINKS,
  // The Forsikring waitlist mails of 30 Nov 2026 (AF-142): the button under
  // the intro (open), the desktop QR code (qr), the steps image (steps) and the
  // Tryg card (tryg), all to the store of the phone.
  af1: FORSIKRINGSTJEK_LINKS,
  af2: FORSIKRINGSTJEK_LINKS,
  // The NPS news mail, one picture per block, every one to the store of the phone: the button
  // under the intro (open), the Budget, Navigation, Altid Forsikring (Tryg) and Altid Energi
  // blocks (budget, navigation, tryg, energi: the app is where a member uses them) and the end
  // button (end). The header picture uses the generic `header` code, valid on every mail, so it
  // is not listed here. The desktop QR codes under the intro and the end button (qr), as in
  // Figma's desktop frame (1 Dec 2026), go to the store of the phone that scans them. In an object of its own, so a change to
  // one campaign's links never moves another's.
  n1: {
    open: { kind: 'phone' },
    qr: { kind: 'phone' },
    budget: { kind: 'phone' },
    navigation: { kind: 'phone' },
    tryg: { kind: 'phone' },
    energi: { kind: 'phone' },
    end: { kind: 'phone' },
  },
  // The NPS thank-you mail: "Bedøm Altid Hjem" to the store of the phone, on the App Store
  // straight to the write-a-review sheet like the /anbefal page, the QR code a computer shows
  // (qr) to the same place on the phone that scans it, and the share block to /del with via=nps
  // (the /del page counts the share itself).
  n1t: {
    bedom: { kind: 'phone', review: true },
    qr: { kind: 'phone', review: true },
    del: { kind: 'web', url: 'https://www.altidhjem.dk/del?via=nps' },
  },
  // The waitlist mail: every block and button to the store of the phone, with this mail's own
  // campaign in the store (ah_1_mail_vl1), and the share block to /del with via=venteliste-dec.
  vl1: {
    open: { kind: 'phone' },
    qr: { kind: 'phone' },
    budget: { kind: 'phone' },
    mad: { kind: 'phone' },
    navigation: { kind: 'phone' },
    tryg: { kind: 'phone' },
    energi: { kind: 'phone' },
    end: { kind: 'phone' },
    del: { kind: 'web', url: 'https://www.altidhjem.dk/del?via=venteliste-dec' },
  },
  // The food-only waitlist mail: the plan (madplan), the shopping list (indkob) and the dish picker
  // (mad), all to the store of the phone.
  vm1: {
    open: { kind: 'phone' },
    qr: { kind: 'phone' },
    madplan: { kind: 'phone' },
    indkob: { kind: 'phone' },
    mad: { kind: 'phone' },
    end: { kind: 'phone' },
  },
  // The waitlist relaunch mail: the button under the intro (open), the desktop QR code (qr), one link
  // per block and the end button (end), all to the store of the phone.
  vl2: {
    open: { kind: 'phone' },
    qr: { kind: 'phone' },
    saving: { kind: 'phone' },
    tryg: { kind: 'phone' },
    budget: { kind: 'phone' },
    expenses: { kind: 'phone' },
    mad: { kind: 'phone' },
    indkob: { kind: 'phone' },
    energi: { kind: 'phone' },
    goal: { kind: 'phone' },
    end: { kind: 'phone' },
  },
  // The Altid Energi December mails: "Åbn gaven" (open), "Se din personlige besparelse i appen"
  // (saving) and the desktop QR code (qr), to the store of the phone.
  ed1: ENERGI_DECEMBER_LINKS,
  ed2: ENERGI_DECEMBER_LINKS,
  // The Altid Energi sign-up mails: the button under the intro (open) and the desktop QR code (qr),
  // to the store of the phone.
  ed3: ENERGI_SIGNUP_LINKS,
  // Mail 8 "Opdater appen": every button, block and QR code to the store of the phone.
  ed8: {
    open: { kind: 'phone' },
    qr: { kind: 'phone' },
    saving: { kind: 'phone' },
    switch: { kind: 'phone' },
    expenses: { kind: 'phone' },
    end: { kind: 'phone' },
  },
  // Mail 9 "Lad op til nytår": mail 1's links and the own bill's "Se tilbuddet i appen" (offer).
  ed9: { ...ENERGI_DECEMBER_LINKS, offer: { kind: 'phone' } },
}

/**
 * The n1 answer codes, svar-0 to svar-10: one per number in the NPS question. They are not /m
 * links: the numbers link to /anbefal/<n> (proxy.ts), and the answer route (app/api/nps/answer)
 * counts the tap as n1/svar-<n> once the Hjem API has stored the answer. So they are in neither
 * LINK_CODES nor MAIL_LINK_OVERRIDES: /m/n1/svar-<n> stays an unknown link (to the store of the
 * phone, X-Altid-Mail-Link: invalid). Never remove a code: the admin's mail funnel reads them.
 */
export const NPS_ANSWER_LINK_CODES: readonly string[] = Array.from({ length: 11 }, (_, n) => `svar-${n}`)

/** The answer code of a score from 0 to 10. Throws for anything else: the answer route only
 * counts a score it has already checked. */
export function npsAnswerLinkCode(score: number): string {
  const code = Number.isInteger(score) ? NPS_ANSWER_LINK_CODES[score] : undefined
  if (code === undefined) throw new Error(`no NPS answer code for score ${score}`)
  return code
}

function overrideFor(mail: string, link: string): LinkOverride | undefined {
  const links = MAIL_LINK_OVERRIDES[mail as MailCode]
  return links && Object.hasOwn(links, link) ? links[link] : undefined
}

export const UNKNOWN = 'unknown'

// The store URLs live in lib/store-links.ts; the values in sent mails do not
// change (test/mail-link-route.test.ts pins them).
export { APP_STORE_PROVIDER_TOKEN }

export interface MailLink {
  /** A known mail code, or `unknown`. */
  mail: string
  /** A known link code, or `unknown`. */
  link: string
  valid: boolean
  /** The store the tap goes to, or `web` for a page on the site. */
  store: Target
  location: string
}

/** The store a link code names, or null for a link that names none (the
 * header image, an unknown code): those follow the phone. */
export function storeOfLink(link: string): Store | null {
  if (!LINK_SET.has(link)) return null
  if (link.includes('appstore')) return 'appstore'
  if (link.includes('play')) return 'play'
  return null
}

/** The write-a-review sheet for a mail's link. An iPhone or iPad gets the App Store app's own
 * scheme, since an https link from a mail app can land on the listing without the sheet. It
 * carries no campaign: the person already has the app, and the tap is counted here. Any other
 * device has no app for that scheme, so it gets the web listing (an iPad that reports a Mac user
 * agent too: only a script could tell it from a Mac). */
function reviewUrl(storeUrl: string, userAgent: string | null): string {
  return userAgent && /iphone|ipad|ipod/i.test(userAgent) ? APP_STORE_REVIEW_APP_URL : appStoreReviewUrl(storeUrl)
}

function storeForDevice(userAgent: string | null): Store {
  return userAgent && /android/i.test(userAgent) ? 'play' : 'appstore'
}

export function storeUrl(store: Store, mail: string, link: string): string {
  // Werner's LinkedIn post is a site of its own in the ah_1_<site> scheme.
  const campaign = mail === 'li-werner' ? 'ah_1_linkedin_werner' : `ah_1_mail_${mail}`
  if (store === 'appstore') {
    return `${APP_STORE_URL}?pt=${APP_STORE_PROVIDER_TOKEN}&ct=${campaign}&mt=8`
  }
  // A shared invite is not an email: Play reports it as its own share source.
  // Nor is the LinkedIn post: Play reports it as LinkedIn, a social source.
  const referrer =
    mail === 'invite'
      ? `utm_source=invite&utm_medium=share&utm_campaign=invite&utm_content=${link}`
      : mail === 'li-werner'
        ? `utm_source=linkedin&utm_medium=social&utm_campaign=${campaign}&utm_content=${link}`
        : `utm_source=mail_${mail}&utm_medium=email&utm_campaign=${campaign}&utm_content=${link}`
  return `${PLAY_STORE_URL}&referrer=${encodeURIComponent(referrer)}`
}

/** The Amplitude `campaign` of a tap. ALT-605's mails and the invite link
 * are `alt605`, and so is an unknown code (as before). A code of a later
 * campaign gets one line here: the hard launch, the Forsikring waitlist
 * mails of AF-142 (forsikringstjek-igen, the same name as their Resend tag),
 * the NPS mails (nps), the waitlist mails of Dec 2026 (venteliste-dec), the relaunch mail
 * (venteliste-genstart), the Altid Energi
 * December mails (energi-december, the same name as their Resend tag) and the Altid Energi sign-up
 * mails (energi-signup).
 */
const CAMPAIGN_OF_MAIL: Readonly<Partial<Record<MailCode, string>>> = {
  'li-werner': 'hard-launch',
  h1a: 'hard-launch',
  h1b: 'hard-launch',
  af1: 'forsikringstjek-igen',
  af2: 'forsikringstjek-igen',
  n1: 'nps',
  n1t: 'nps',
  vl1: 'venteliste-dec',
  vm1: 'venteliste-dec',
  vl2: 'venteliste-genstart',
  ed1: 'energi-december',
  ed2: 'energi-december',
  ed3: 'energi-signup',
  ed8: 'energi-december',
  ed9: 'energi-december',
}

function mailCampaign(mail: string): string {
  return Object.hasOwn(CAMPAIGN_OF_MAIL, mail) ? CAMPAIGN_OF_MAIL[mail as MailCode]! : 'alt605'
}

/** A code as typed. Mail programs that show plain text can capitalise a link
 * or glue a full stop or bracket onto it; both still count. */
function cleanCode(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9-]+$/, '')
}

/** Where a tap on /m/<mail>/<link> goes, and what it is counted as. A store,
 * unless the mail has its own destination for that link (MAIL_LINK_OVERRIDES):
 * a broken link in a sent mail must still get the person to the app. */
export function resolveMailLink(rawMail: string, rawLink: string, userAgent: string | null): MailLink {
  const cleanMail = cleanCode(rawMail)
  const cleanLink = cleanCode(rawLink)
  const mail = MAIL_SET.has(cleanMail) ? cleanMail : UNKNOWN
  const override = mail === UNKNOWN ? undefined : overrideFor(mail, cleanLink)
  const link = (override || LINK_SET.has(cleanLink)) ? cleanLink : UNKNOWN
  const valid = mail !== UNKNOWN && link !== UNKNOWN
  if (override?.kind === 'web') {
    return { mail, link, valid, store: 'web', location: override.url }
  }
  const store = storeOfLink(link) ?? storeForDevice(userAgent)
  const location = storeUrl(store, mail, link)
  const review = override?.kind === 'phone' && override.review === true && store === 'appstore'
  return { mail, link, valid, store, location: review ? reviewUrl(location, userAgent) : location }
}

/** The properties of a MAIL_LINK_EVENT, from what the tap resolved to. The one place they are
 * built, so a tap on /m/<mail>/<link> and an NPS answer (counted as the tap on its number) are
 * counted with the same properties. */
export function mailLinkEventProps(target: Pick<MailLink, 'mail' | 'link' | 'store' | 'valid'>): Record<string, string | boolean> {
  return {
    campaign: mailCampaign(target.mail),
    mail: target.mail,
    link: target.link,
    mail_link: `${target.mail}/${target.link}`,
    store: target.store,
    valid: target.valid,
    env: process.env.VERCEL_ENV ?? 'development',
  }
}

/**
 * The rate-limit key for one IP under a route's own prefix: an HMAC-SHA256
 * of the IP under a server-only secret (REFERRAL_IP_SALT, set on Preview and
 * Production), cut to 32 hex
 * characters. The raw IP is never stored, and without the secret the key
 * cannot be brute-forced back to an IPv4 address. Throws without a secret:
 * an unkeyed hash of an IP is no protection.
 */
export function ipRateKey(prefix: string, ip: string | null, secret: string | undefined): string {
  if (!secret) throw new Error('REFERRAL_IP_SALT is not set: will not rate-limit on an unkeyed IP')
  return `${prefix}:${createHmac('sha256', secret).update(ip ?? 'unknown').digest('hex').slice(0, 32)}`
}

/** A rate-limit key for an email address: keyed-hashed like an IP, so the rate-limit table
 * never holds an address in plain text (review 16/11). The key is the same for the same
 * address, so the per-address limits still hold. */
export function addressRateKey(prefix: string, email: string, secret: string | undefined): string {
  return ipRateKey(prefix, email.toLowerCase().trim(), secret)
}

/** The mail-link taps' key (app/m/[mail]/[link]/route.ts). */
export function mailLinkRateKey(ip: string | null, secret: string | undefined): string {
  return ipRateKey('mail-link', ip, secret)
}

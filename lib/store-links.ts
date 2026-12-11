// The Altid Hjem store listings and the tracked links to them. This file is
// the one home of the store URLs: lib/mail-links.ts (links in sent mails) and
// components/StoreButtons.tsx import them from here. Browser safe: no node
// imports, so client components can use it.
//
// The site's badges use the ALT-894 campaign scheme ah_1_<site>. Sent mails have
// their own campaign per mail (lib/mail-links.ts).

/** The app's App Store id: the listing URL, the rating lookup and Apple's app banner. */
export const APP_STORE_ID = '6794330094'
export const APP_STORE_URL = `https://apps.apple.com/dk/app/altid-hjem/id${APP_STORE_ID}`
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=dk.altidhjem.app'
/** Apple's provider token for the Altid Hjem developer account. */
export const APP_STORE_PROVIDER_TOKEN = '129212732'

/** The web listing with the write-a-review action, for a device without the App Store app's scheme
 * (the thank-you mail's n1t/bedom on a computer). Play has no review deep link, so a Play link
 * stays the listing. */
export function appStoreReviewUrl(appStoreUrl: string = APP_STORE_URL): string {
  return `${appStoreUrl}${appStoreUrl.includes('?') ? '&' : '?'}action=write-review`
}

/** The write-a-review sheet through the App Store's own scheme, for an iPhone or iPad (the
 * /anbefal page's "Kopiér og bedøm", the thank-you mail's n1t/bedom). An https link opened from a
 * mail app's in-app browser can land on the listing without the sheet (Thor's test from Gmail on
 * iPhone, 1 Dec 2026); itms-apps hands the link straight to the App Store app, action included. */
export const APP_STORE_REVIEW_APP_URL = `itms-apps://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`

const SITE = 'altidhjem_dk'
const CAMPAIGN = `ah_1_${SITE}`

/** The Meta ads' page for Altid Energi's December offer (/december): its own campaign, so App
 * Store Connect and Play Console show the downloads from the ads apart from the front page's. */
export const DECEMBER_PAGE_PATH = '/december'
/** Whether a path is the December page, with or without a trailing slash. Every place that acts
 * differently there asks here: its store links, its QR codes, the shorter cookie banner and the
 * counts' page name. */
export function isDecemberPage(path: string | null | undefined): boolean {
  return path === DECEMBER_PAGE_PATH || path === `${DECEMBER_PAGE_PATH}/`
}
export const DECEMBER_CAMPAIGN = 'ah_1_meta_dec'

/** The Meta ad a visitor came from (Thor 6 Dec 2026: follow each ad to the download): the ads
 * open the page with utm_content={{ad.name}}, e.g. "s1_f20_alt-for-mange-regninger", and the short
 * code at its start ("s1_f20": the ad set and the creative) goes on to the stores. Anything else is
 * not an ad name of ours and is dropped. */
const AD_CODE_SHAPE = 's\\d{1,2}_[a-z]{1,3}\\d{1,3}'
const AD_CODE = new RegExp(`^${AD_CODE_SHAPE}$`)
// The code ends where the next character is not a letter or digit: "s1_f20_...", "s1_f20 | ..." and
// "s1_f20.alt" all read s1_f20, while "s1_f20x" is no code.
const AD_CODE_AT_START = new RegExp(`^${AD_CODE_SHAPE}(?![a-z0-9])`)
export function decemberAdCode(utmContent: string | null | undefined): string | null {
  return utmContent?.trim().toLowerCase().match(AD_CODE_AT_START)?.[0] ?? null
}
/** The ads that show the electricity price (Thor 10 Dec 2026): the film Sådan lyder elprisen (f2) and
 * its two new cuts (f22, f23), and the clay figure with the bulb (b3, b5). They bring about 9 of 10
 * of the page's visits and promise when power costs the most, so their visitors land on that
 * promise first and the offer under it (DecemberHeroCopy). Matched on the creative, in any ad set. */
const ELPRIS_CREATIVES = new Set(['f2', 'f22', 'f23', 'b3', 'b5'])
export function isElprisAd(ad: string | null): boolean {
  return ad !== null && ELPRIS_CREATIVES.has(ad.split('_')[1] ?? '')
}
/** The live ads whose own creative the December page's big phone shows (Thor 10 Dec 2026: the ad
 * a visitor clicked plays again on the page, with its sound a tap away): the films, and the
 * pictures. Matched on the creative, in any ad set; any other ad gets the page's own phones. */
export const AD_FILMS = ['f1', 'f2', 'f5', 'f6', 'f7', 'f9', 'f10', 'f11', 'f20', 'f22', 'f23', 'j12', 'j13', 'j14'] as const
export const AD_PICTURES = ['b1', 'b2', 'b3', 'b4', 'b5'] as const
export type AdFilm = (typeof AD_FILMS)[number]
/** The films with sound (all but f11, a silent swipe): theirs gets the sound button (FilmPhone). */
export const AD_SOUND_FILMS = ['f1', 'f2', 'f5', 'f6', 'f7', 'f9', 'f10', 'f20', 'f22', 'f23', 'j12', 'j13', 'j14'] as const satisfies readonly AdFilm[]
export type AdSoundFilm = (typeof AD_SOUND_FILMS)[number]
export function adSoundFilm(creative: AdCreative | null): AdSoundFilm | undefined {
  return (AD_SOUND_FILMS as readonly string[]).includes(creative ?? '') ? (creative as AdSoundFilm) : undefined
}
export type AdCreative = AdFilm | (typeof AD_PICTURES)[number]
export function adCreative(ad: string | null): AdCreative | null {
  const creative = ad?.split('_')[1] ?? ''
  return (AD_FILMS as readonly string[]).includes(creative) || (AD_PICTURES as readonly string[]).includes(creative) ? (creative as AdCreative) : null
}
/** Whether a value is an ad code as decemberAdCode makes it (the store-click route's check). */
export function isDecemberAdCode(value: unknown): value is string {
  return typeof value === 'string' && AD_CODE.test(value)
}

/** The December page's store link. On Google Play the ad the visitor came from goes in the install
 * referrer as utm_content beside the page's campaign: the app sends the referrer with the new
 * account, and the API's AdReferrer counts the account under Meta with one campaign per ad
 * (ah_1_meta_dec_s1_f20), the rows admin's Annoncer page shows. The App Store
 * keeps the one campaign: Apple's reports leave out a campaign's rows from fewer than 5 devices
 * (altid-admin lib/app-store-campaigns/report.ts), so a campaign per ad would lose most of the
 * ads' iPhone downloads; per ad on iPhone is the store-tap count. */
export function decemberStoreLink(store: Store, ad: string | null): string {
  if (store === 'play' && ad) return campaignStoreLink(store, DECEMBER_CAMPAIGN, ad)
  return campaignStoreLink(store, DECEMBER_CAMPAIGN)
}
/** The page's store pills' QR codes on a computer, with the page's campaign: made by
 * scripts/site-assets.py december-qr. */
export function decemberQrImage(store: Store): string {
  return `/site/qr/december-${store}.svg`
}
/** The footer's code on the December page: through /qr with ?p=december (app/qr/route.ts), so a
 * scan reaches the store with the page's campaign. */
export const DECEMBER_FOOTER_QR = '/site/qr/december-footer.svg'

/** A guide's own campaign (ALT-1713), so App Store Connect and Play Console show each guide's
 * downloads apart from the front page: ah_1_guide_<slug> with underscores. Apple allows 40
 * characters in `ct`; the longest guide gives 39 (test/store-links.test.ts checks every guide).
 * On Google Play the source stays altidhjem_dk, so the app server still files it as the site. */
export function guideCampaign(slug: string): string {
  return `ah_1_guide_${slug.replace(/-/g, '_')}`
}

export const STORES = ['appstore', 'play'] as const
export type Store = (typeof STORES)[number]
/** Where a store button sits. `help` is a guide's "Hvordan kan Altid Hjem hjælpe?" section (GuideStores),
 * `calculator` the December page's bill check and calculator (BillCheck). */
export const STORE_POSITIONS = ['hero', 'founder', 'how-it-works', 'bottom', 'nav', 'footer', 'side', 'popup', 'energi', 'help', 'calculator'] as const
export type StorePosition = (typeof STORE_POSITIONS)[number]

/** The element every "Hent appen" control scrolls to: the final CTA's text and pills on
 * the front page, BottomCta on the SEO pages. */
export const STORE_ANCHOR = 'hent-appen'

/** The one QR code's link (public/site/qr/app.svg, app/qr/route.ts): each phone to its own
 * store. */
export const QR_LINK = 'https://www.altidhjem.dk/qr'

/** Where a copy of the one QR code sits on the site. Each place has its own image whose link
 * carries ?src=<place> (qrLink), so app/qr/route.ts counts the scans per place: the corner card
 * (GetAppSticky), the Altid Energi card at the side (EnergiSticky), the leave pop-up, the Altid
 * Energi offer pop-up, the offer on the Energi block (EnergiOffer), the footer's "Hent appen"
 * (SiteFooter). Ten characters at most: the link then still fits the same small code
 * (version 3, 37 modules with its quiet zone) as the plain QR_LINK. */
export const QR_SOURCES = ['sticky', 'side-offer', 'leave', 'offer', 'energi', 'footer'] as const
export type QrSource = (typeof QR_SOURCES)[number]

export function qrLink(source: QrSource): string {
  return `${QR_LINK}?src=${source}`
}

/** The QR image for a place: public/site/qr/app-<place>.svg, made from qrLink() with
 * scripts/site-assets.py qr. */
export function qrImage(source: QrSource): string {
  return `/site/qr/app-${source}.svg`
}

/** The places that have a code of their own on every guide (ALT-1713): the footer and the offer
 * pop-up. Their code goes to /qr?src=<place>&g=<guide>, so the scan reaches the store with the
 * guide's campaign. */
export const GUIDE_QR_SOURCES = ['footer', 'offer'] as const satisfies readonly QrSource[]
export type GuideQrSource = (typeof GUIDE_QR_SOURCES)[number]

/** A guide's own code: a store pill's (straight to that store, storeLink(store, guide)) or a
 * place's (through /qr). public/site/qr/guide/<guide>-<name>.svg, made by scripts/site-assets.py
 * guide-qr; test/guide-qr.test.ts checks that every guide has all four. */
export function guideQrImage(guide: string, name: Store | GuideQrSource): string {
  return `/site/qr/guide/${guide}-${name}.svg`
}

/** The store link with the site's campaign, or the guide's own when `guide` is given. */
export function storeLink(store: Store, guide?: string | null): string {
  return campaignStoreLink(store, guide ? guideCampaign(guide) : CAMPAIGN)
}

/** The store link with a given campaign (the guides', the December page's). `content`: the Google
 * Play install referrer's utm_content (the December page's Meta ad); the App Store has no such
 * field and leaves it out. */
export function campaignStoreLink(store: Store, campaign: string, content?: string): string {
  if (store === 'appstore') {
    return `${APP_STORE_URL}?pt=${APP_STORE_PROVIDER_TOKEN}&ct=${campaign}&mt=8`
  }
  const referrer = `utm_source=${SITE}&utm_campaign=${campaign}${content ? `&utm_content=${encodeURIComponent(content)}` : ''}`
  return `${PLAY_STORE_URL}&referrer=${encodeURIComponent(referrer)}`
}

/** The Play listing carrying a partner invite in the install referrer (`invite_token=<token>`),
 * which the app reads on its first launch and opens the invite with. No campaign: the referrer
 * holds only the invite. The token comes from lib/invite-token.ts, which keeps only a link
 * token's shape; without one, the plain listing. */
export function invitePlayLink(inviteToken: string | null): string {
  if (inviteToken === null) return PLAY_STORE_URL
  return `${PLAY_STORE_URL}&referrer=${encodeURIComponent(`invite_token=${inviteToken}`)}`
}

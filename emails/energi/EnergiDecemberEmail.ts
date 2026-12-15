import { escapeHtml, h1bPage } from '../h1b'
import assets from './december-assets.json'
import gifs from './december-gifs.json'
import { FONT, GAP, P, SITE, deskMob, img, link, linked, v, type Picture } from './parts'

// The Altid Energi December campaign's mails to members (Figma file cY3J3j3vgOdvNXOGZRWy6G, page
// 13081:2, section G "Mails og notifikationer"). The Hjem API picks the mail and its variant and
// sends them through Resend with the variables in ./templates.ts; nothing here sends anything.
//
// - Mail 1 "Julegaven" (ed1), on the day the new app is in the App Store, to a member whose app
//   opens the gift. The own bill (desktop 13097:2, phone 13097:219) goes to a member whose own
//   saving is at least 100 kr. a year, worked out from their payments; the typical receipt of five
//   companies (14401:797, 14401:925) to everyone else; the ad's comparison to a member the API has
//   no typical receipt for.
// - Mail 8 "Opdater appen" (ed8, 14418:2 and 14418:498), the same day, instead of mail 1 to a member
//   whose app is older than the one that opens the gift.
// - Mail 9 "Lad op til nytår" (ed9), 29 December, in mail 1's three variants (14386:1231 and
//   14386:1401, 14401:1070 and 14401:1225).
//
// Built as Notion's "Sådan designer vi mails (Figma til indbakke)" says: on the h1b template, and
// every block a picture from Figma at 2x with transparent corners
// (scripts/build-energi-signup-assets.py, public/email/energi/december/v3), since Gmail's dark mode
// recolours HTML but never a picture. Only the greeting, the intro, the small print and the
// sign-off are HTML. The receipt holds each member's own numbers, so it is one picture per mail,
// drawn by altidhjem.dk from what the Hjem API keeps under the mail's token, the receipt variable
// (app/m/receipt). In Figma, braces and "Eksempel" mark merge fields and example numbers; the mail
// shows the member's own values and no such marks.

const IMG = `${SITE}/email/energi/december/v3`

/** Which bill a mail shows: the member's own, the typical receipt of five companies, or the ad's
 * comparison. */
export type Bill = 'ad' | 'own' | 'typical'
/** The mails with a bill: mail 1 and mail 9. */
type GiftMail = 'ed1' | 'ed9'
type Mail = GiftMail | 'ed8'

type Pair = { desk: Picture; mob: Picture }

const GIFT_MAILS: Record<GiftMail, { subject: string; preheader: string; header: string; intro: string[]; open: string; deadline: string }> = {
  ed1: {
    subject: 'Vi har en tidlig julegave til dig',
    preheader: '3 måneders gratis elabonnement. Tilmeld dig senest 31. december.',
    header: 'Vi har en tidlig julegave til dig',
    intro: [
      'Du får 3 måneders gratis elabonnement hos Altid Energi, når du tilmelder dig i Altid Hjem senest 31. december.',
      'Du får strøm til indkøbspris uden tillæg og gebyrer.',
    ],
    open: 'Åbn gaven',
    deadline: 'Tilbuddet udløber 31. december',
  },
  ed9: {
    subject: 'Start 2027 med 3 gratis måneder',
    preheader: 'Om 2 dage slutter tilbuddet. Tilmeld dig senest 31. december kl. 23.59.',
    header: 'Lad op til nytår',
    intro: [
      'Nytåret er lige om hjørnet, og om 2 dage slutter tilbuddet: 3 måneders gratis elabonnement hos Altid Energi, når du tilmelder dig i Altid Hjem senest 31. december kl. 23.59.',
      'Så starter du 2027 med strøm til indkøbspris uden tillæg og gebyrer.',
    ],
    open: 'Se tilbuddet i appen',
    deadline: '2 dage tilbage. 31. december kl. 23.59. Så slutter tilbuddet.',
  },
}

const HEADER: Record<Mail, Pair> = {
  ed1: { desk: assets.header_ed1_desk, mob: assets.header_ed1_mob },
  ed8: { desk: assets.header_ed8_desk, mob: assets.header_ed8_mob },
  ed9: { desk: assets.header_ed9_desk, mob: assets.header_ed9_mob },
}
/** Mail 1's gift tips in a loop and mail 9's phones slide up once (scripts/build-energi-header-gifs.py).
 * Outlook on a computer shows only a GIF's first frame, so it gets the still header above. */
const ANIMATED: Partial<Record<Mail, Pair>> = {
  ed1: { desk: gifs.header_ed1_desk, mob: gifs.header_ed1_mob },
  ed9: { desk: gifs.header_ed9_desk, mob: gifs.header_ed9_mob },
}
const OPEN: Record<Mail, Pair> = {
  ed1: { desk: assets.open_ed1_desk, mob: assets.open_ed1_mob },
  ed8: { desk: assets.open_ed8_desk, mob: assets.open_ed8_mob },
  ed9: { desk: assets.open_ed9_desk, mob: assets.open_ed9_mob },
}
const QR: Record<Mail, Picture> = { ed1: assets.qr_ed1_desk, ed8: assets.qr_ed8_desk, ed9: assets.qr_ed9_desk }
const DEADLINE: Record<GiftMail, Pair> = {
  ed1: { desk: assets.deadline_ed1_desk, mob: assets.deadline_ed1_mob },
  ed9: { desk: assets.deadline_ed9_desk, mob: assets.deadline_ed9_mob },
}
const SAVING: Record<'own' | 'typical', Pair> = {
  own: { desk: assets.saving_own_desk, mob: assets.saving_own_mob },
  typical: { desk: assets.saving_typical_desk, mob: assets.saving_typical_mob },
}

/** Figma's terms, word for word, the same in every mail with a bill. */
const TERMS =
  'Tilbuddet gælder nye kunder hos Altid Energi, der tilmelder sig via Altid Hjem senest 31. december 2026 kl. 23.59. ' +
  'Elabonnementet koster 0 kr. de første 3 måneder og derefter fra 18 kr. om måneden. Du betaler selv for strøm, afgifter og transport.'

/** The ad's claim (m1_h) and its source, as the comparison block has them. */
const COMPARE_ALT =
  'Hvert andet elselskab tager over 450 kr. mere om året end Altid Energi i tillæg, gebyrer og abonnement. ' +
  'Gælder 28 af 55 elselskaber hos Strømligning 3. december 2026. ' +
  'Beregnet på tillæg, gebyrer og abonnement ved 4.000 kWh om året på selskabets billigste variable elaftale. ' +
  'Altid Energi: fra 18 kr. om måneden. Selve elprisen er ikke med.'

const QR_ALT: Record<Mail, string> = {
  ed1: 'QR-kode, der åbner gaven i Altid Hjem. Læser du mailen på computeren? Scan koden med din telefon, så åbner gaven i appen.',
  ed9: 'QR-kode, der åbner tilbuddet i Altid Hjem. Læser du mailen på computeren? Scan koden med din telefon, så åbner tilbuddet i appen.',
  ed8: 'QR-kode: scan og opdater appen. Læser du mailen på computeren? Scan koden med din telefon, så kan du opdatere appen.',
}

const RECEIPT_ALT: Record<'own' | 'typical', string> = {
  own: `Samme strøm, lavere pris. Sådan ser din egen regning ud hos ${v('company')}. Se hele regningen i appen.`,
  typical: 'Samme strøm, lavere pris. Slå spareforslag til i appen, og se, om du betaler for meget for den samme strøm.',
}

const SAVING_ALT: Record<'own' | 'typical', string> = {
  own: 'Se din personlige besparelse i appen',
  typical: 'Se din besparelse i appen',
}

/** Mail 8's pictures show the app's average bill with fixed example numbers: the small print says
 * so, and what the average is in the app. */
const UPDATE_EXAMPLE =
  ' Billederne af appen er eksempler. Appens "5 elselskaber i snit" er et gennemsnit af Modstrøm, EWII, Norlys, Andel Energi og Vindstød ' +
  'for et hus med ca. 5.000 kWh om året, med priser fra Strømligning i dit prisområde.'

/** Under the terms: where the bill's numbers come from. */
const SOURCE: Record<Bill, string> = {
  own: ` Regningen er regnet ud fra dine betalinger til ${v('company')} og priser fra Strømligning.`,
  typical: ` *Gennemsnit af ${v('companies')} for et hus, ca. ${v('kwh')} kWh om året, med priser fra Strømligning i dit prisområde.`,
  ad: '',
}

/** The receipt picture's file per mail and screen (app/m/receipt/[token]/[file]). */
const RECEIPT_FILE: Record<GiftMail, Record<'desk' | 'mob', string>> = {
  ed1: { desk: 'desk.png', mob: 'mob.png' },
  ed9: { desk: 'ny-desk.png', mob: 'ny-mob.png' },
}

/** The member's receipt, drawn per mail by altidhjem.dk at Figma's width (536, phone 358). */
function receipt(mail: GiftMail, bill: 'own' | 'typical', screen: 'desk' | 'mob') {
  const width = screen === 'desk' ? 536 : 358
  const maxW = screen === 'desk' ? `max-width:${width}px;` : ''
  return `<img src="${SITE}/m/receipt/${v('receipt')}/${RECEIPT_FILE[mail][screen]}" alt="${escapeHtml(RECEIPT_ALT[bill])}" width="${width}" style="display:block;width:100%;${maxW}height:auto;border:0;" />`
}

/** A block's desktop and phone pictures. */
const pair = ({ desk, mob }: Pair, alt: string) => deskMob(img(IMG, desk, alt), img(IMG, mob, alt, false))

/** The bill's blocks, every picture a link to the store of the phone. Mail 9's own bill draws "Se
 * tilbuddet i appen" inside the desktop receipt, so that picture is the button, and the phone gets
 * it as a button under the receipt; every other bill has the button to the saving in the app under
 * it. The ad's comparison has no button. */
function bill(mail: GiftMail, which: Bill) {
  const billLink = link(mail, 'bill')
  if (which === 'ad') return linked(pair({ desk: assets.compare_desk, mob: assets.compare_mob }, COMPARE_ALT), billLink)
  if (mail === 'ed9' && which === 'own') {
    const offer = link(mail, 'offer')
    return deskMob(
      linked(receipt(mail, which, 'desk'), offer),
      linked(receipt(mail, which, 'mob'), billLink) + GAP + linked(img(IMG, assets.offer_ed9_mob, GIFT_MAILS.ed9.open, false), offer),
    )
  }
  return (
    linked(deskMob(receipt(mail, which, 'desk'), receipt(mail, which, 'mob')), billLink) +
    GAP +
    linked(pair(SAVING[which], SAVING_ALT[which]), link(mail, 'saving'))
  )
}

const SMALL = `<p style="${FONT}font-size:13px;font-weight:400;line-height:1.5;color:#6F6A61;margin:0;text-align:center;">`

/** A GIF has no soft edges, so its rounded bottom corners are jagged. A CSS rounding a little larger
 * than the GIF's own corner (45 px on the computer, 28.5 px at 390 px wide, 31.4 px at 430) cuts
 * them smooth (Notion, "Sådan designer vi mails"). */
/** The GIFs' own folder: a test mail showed the first ones, and Gmail keeps a picture by its address. */
const GIF_IMG = `${SITE}/email/energi/december/v4`
const GIF_CORNER = { desk: 'border-radius:0 0 46px 46px;', mob: 'border-radius:0 0 32px 32px;' }

function gif(p: Picture, alt: string, screen: 'desk' | 'mob') {
  const maxW = screen === 'desk' ? `max-width:${p.w / 2}px;` : ''
  return `<img src="${GIF_IMG}/${p.file}" alt="${escapeHtml(alt)}" width="${p.w / 2}" style="display:block;width:100%;${maxW}height:auto;border:0;${GIF_CORNER[screen]}" />`
}

function headerRow(mail: Mail, alt: string) {
  const still = HEADER[mail]
  const moving = ANIMATED[mail]
  const desk = moving
    ? `<!--[if mso]>${img(IMG, still.desk, alt)}<![endif]--><!--[if !mso]><!-->${gif(moving.desk, alt, 'desk')}<!--<![endif]-->`
    : img(IMG, still.desk, alt)
  const mob = moving ? gif(moving.mob, alt, 'mob') : img(IMG, still.mob, alt, false)
  return `<tr><td style="padding:0;font-size:0;line-height:0;">${linked(deskMob(desk, mob), link(mail, 'header'))}</td></tr>`
}

/** The desktop QR code, which a phone's media query hides. */
const qr = (mail: Mail, picture: Picture, space: string) =>
  `<div class="qr" align="center">${space}${linked(img(IMG, picture, QR_ALT[mail]), link(mail, 'qr'))}</div>`

const greeting = `${P}${escapeHtml(`Hej ${v('first_name')},`)}</p>${GAP}`
const PARAGRAPH_GAP = '<div style="height:26px;line-height:26px;font-size:26px;">&nbsp;</div>'
/** Figma's end title: DM Sans Bold 26, line height 115%, centred. */
const TITLE = "font-family:'DM Sans','Helvetica Neue',Arial,sans-serif;font-size:26px;font-weight:700;line-height:1.15;color:#163223;margin:0;text-align:center;"
const SPACE_24 = '<div style="height:24px;line-height:24px;font-size:24px;">&nbsp;</div>'

/** The sign-off. Every mail here markets Altid Energi, so it goes only with a yes to news and says
 * so, with the member's own Afmeld link. */
const signOff =
  `<tr><td class="pad" style="padding:40px 32px 32px 32px;"><p style="${FONT}font-size:16px;font-weight:400;line-height:1.6;color:#6F6A61;margin:0;text-align:center;">Mange hilsner</p>` +
  `<p style="${FONT}font-size:16px;font-weight:500;line-height:1.6;color:#163223;margin:0;text-align:center;">Altid Hjem</p>${GAP}` +
  `${SMALL}Du får denne mail, fordi du har en konto i Altid Hjem og har sagt ja til nyheder. ` +
  `<a href="${v('unsubscribe_url')}" target="_blank" style="color:#6F6A61;text-decoration:underline;">Afmeld</a></p></td></tr>`

/** Mail 1 "Julegaven" (ed1) or mail 9 "Lad op til nytår" (ed9), as the HTML Resend stores. */
export function energiGiftHtml(mail: GiftMail, which: Bill) {
  const m = GIFT_MAILS[mail]
  const rows = [
    headerRow(mail, m.header),
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">${greeting}` +
      m.intro.map((line) => `${P}${escapeHtml(line)}</p>`).join(PARAGRAPH_GAP) +
      GAP +
      linked(pair(OPEN[mail], m.open), link(mail, 'open')) +
      qr(mail, QR[mail], GAP) +
      '</td></tr>',
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">` +
      bill(mail, which) +
      GAP +
      linked(pair(DEADLINE[mail], m.deadline), link(mail, 'deadline')) +
      GAP +
      `${SMALL}${escapeHtml(TERMS + SOURCE[which])}</p></td></tr>`,
    signOff,
  ]
  return h1bPage({ title: m.subject, preheader: m.preheader, rows })
}

export const UPDATE_SUBJECT = 'Ny version af Altid Hjem'
const UPDATE_PREHEADER = 'Se, hvad du kan spare på strøm, og skift elselskab direkte i appen.'

/** Mail 8's three blocks, each a picture linked to the store of the phone. */
const FEATURES: { code: string; pair: Pair; alt: string }[] = [
  {
    code: 'saving',
    pair: { desk: assets.savings_ed8_desk, mob: assets.savings_ed8_mob },
    alt: 'Se din personlige besparelse i appen. Slå spareforslag til i appen, så regner Altid Hjem ud, hvad du kan spare på strøm, ud fra dine egne betalinger.',
  },
  {
    code: 'switch',
    pair: { desk: assets.switch_ed8_desk, mob: assets.switch_ed8_mob },
    alt: 'Skift elselskab med et swipe. Nu kan du tilmelde dig Altid Energi direkte i appen.',
  },
  {
    code: 'expenses',
    pair: { desk: assets.expenses_ed8_desk, mob: assets.expenses_ed8_mob },
    alt: 'Har du lagt ud for vennerne? Appen samler nu dine udlæg og viser, hvem der mangler at betale dig tilbage.',
  },
]

/** Mail 8 "Opdater appen" (ed8), as the HTML Resend stores. Its intro is a sentence shorter on a
 * phone, as in Figma. */
export function energiUpdateHtml() {
  const intro = {
    desk: 'Der er kommet en ny version af Altid Hjem. Opdater appen, og se, hvad du kan spare på strøm og få adgang til de nye funktioner.',
    mob: 'Der er kommet en ny version af Altid Hjem. Opdater appen, og se, hvad du kan spare på strøm.',
  }
  const update = 'Opdater Altid Hjem'
  const rows = [
    headerRow('ed8', 'Nyt i appen'),
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">${greeting}` +
      deskMob(`${P}${escapeHtml(intro.desk)}</p>`, `${P}${escapeHtml(intro.mob)}</p>`) +
      GAP +
      linked(pair(OPEN.ed8, update), link('ed8', 'open')) +
      qr('ed8', QR.ed8, GAP) +
      '</td></tr>',
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">` +
      FEATURES.map((f) => linked(pair(f.pair, f.alt), link('ed8', f.code))).join(GAP) +
      '</td></tr>',
    // The title is text, not a picture: it stands on the page, not in a block, and a picture of
    // dark letters on a transparent ground disappears in a mail app's dark mode, which recolours text.
    `<tr><td class="pad" style="padding:48px 32px 0 32px;">` +
      linked(`<p style="${TITLE}">Klar til at prøve det nye?</p>`, link('ed8', 'end')) +
      SPACE_24 +
      linked(pair({ desk: assets.end_ed8_desk, mob: assets.end_ed8_mob }, update), link('ed8', 'end')) +
      qr('ed8', assets.qr_ed8_end_desk, SPACE_24) +
      GAP +
      `${SMALL}${escapeHtml(TERMS + UPDATE_EXAMPLE)}</p></td></tr>`,
    signOff,
  ]
  return h1bPage({ title: UPDATE_SUBJECT, preheader: UPDATE_PREHEADER, rows })
}

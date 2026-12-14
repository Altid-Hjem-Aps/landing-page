import { escapeHtml, h1bPage } from '../h1b'
import assets from './december-assets.json'
import { FONT, GAP, P, SITE, deskMob, img, link, linked, v, type Picture } from './parts'

// The Altid Energi December campaign's mails to members (Figma file cY3J3j3vgOdvNXOGZRWy6G, page
// 13081:2, section G "Mails og notifikationer"): mail 1 "Julegaven" and mail 2 "Gaven udløber",
// each in three variants. The own bill (mail 1 13442:453, mail 2 13443:683) goes to a member whose
// own saving is at least 100 kr. a year, worked out from their payments; the typical receipt of five
// companies Bliv kunde shows ("5 elselskaber i snit", a house's use in the member's price area) to
// everyone else; the ad's comparison (mail 1 13442:457, mail 2 13443:687) to a member the API has
// no typical receipt for. The Hjem API picks the variant and sends them through Resend with the
// variables in ./templates.ts; nothing here sends anything.
//
// Built as Notion's "Sådan designer vi mails (Figma til indbakke)" says: on the h1b template, and
// every block a picture from Figma at 2x with transparent corners
// (scripts/build-energi-signup-assets.py, public/email/energi/december/v2), since Gmail's dark mode
// recolours HTML but never a picture. Only the greeting, the intro, the small print and the
// sign-off are HTML. The receipt holds each member's own numbers, so it is one picture per mail,
// drawn by altidhjem.dk from what the Hjem API keeps under the mail's token, the receipt variable
// (app/m/receipt). The typical receipt's button reads "Se jeres egen besparelse i appen", a copy of
// Figma's button with that text: Figma draws only the own bill's.

const IMG = `${SITE}/email/energi/december/v2`
const HEADERS = `${SITE}/email/energi`

/** Which bill a mail shows: the member's own, the typical receipt of five companies, or the ad's
 * comparison. */
export type Bill = 'ad' | 'own' | 'typical'
type Mail = 'ed1' | 'ed2'

const MAILS: Record<Mail, { title: string; preheader: string; header: string; intro: string[]; deadline: string }> = {
  ed1: {
    title: 'Vi har en tidlig julegave til jer',
    preheader: '3 måneders gratis elabonnement. Tilmeld jer senest 31. december.',
    header: 'gift-header',
    intro: [
      'I får 3 måneders gratis elabonnement hos Altid Energi, når I tilmelder jer i Altid Hjem senest 31. december.',
      'I får strøm til indkøbspris uden tillæg og gebyrer.',
    ],
    deadline: 'Tilmeld jer senest 31. december. Derefter er det 1 gratis måned igen.',
  },
  ed2: {
    title: 'Gaven udløber i morgen',
    preheader: 'Tilmeld jer senest 31. december kl. 23.59.',
    header: 'gift-ends-header',
    intro: ['Tilmeld jer Altid Energi i Altid Hjem senest i morgen, så får I 3 måneders gratis elabonnement.'],
    deadline: '31. december kl. 23.59. Så slutter tilbuddet. Derefter er det 1 gratis måned igen.',
  },
}

/** The headers, as the mails had them before (600 and 390 wide, at 2x). */
const header = (name: string, screen: 'desk' | 'mob'): Picture =>
  screen === 'desk' ? { file: `${name}-desk.png`, w: 1200, h: 1034 } : { file: `${name}-mob.png`, w: 780, h: 680 }

/** Figma's terms, word for word, the same in both mails. */
const TERMS =
  'Tilbuddet gælder nye kunder hos Altid Energi, der tilmelder sig via Altid Hjem senest 31. december 2026 kl. 23.59. ' +
  'Elabonnementet koster 0 kr. de første 3 måneder og derefter fra 18 kr. om måneden. I betaler selv for strøm, afgifter og transport.'

/** The ad's claim (m1_h) and its source, as Figma's comparison block has them. */
const COMPARE_ALT =
  'Hvert andet elselskab tager over 450 kr. mere om året end Altid Energi i tillæg, gebyrer og abonnement. ' +
  'Gælder 28 af 55 elselskaber hos Strømligning 3. december 2026. ' +
  'Beregnet på tillæg, gebyrer og abonnement ved 4.000 kWh om året på selskabets billigste variable elaftale. ' +
  'Altid Energi: fra 18 kr. om måneden. Selve elprisen er ikke med.'

const QR_ALT = 'QR-kode, der åbner gaven i Altid Hjem. Læser du mailen på computeren? Scan koden med din telefon, så åbner gaven i appen.'

const RECEIPT_ALT: Record<'own' | 'typical', string> = {
  own: `Samme strøm, lavere pris. Sådan ser jeres egen regning ud hos ${v('company')}. Se hele regningen i appen.`,
  typical: 'Samme strøm, lavere pris. Sådan ser regningen typisk ud for et hus.',
}

const SAVING_ALT: Record<'own' | 'typical', string> = {
  own: 'Se din personlige besparelse i appen',
  typical: 'Se jeres egen besparelse i appen',
}

/** Under the terms: where the bill's numbers come from. */
const SOURCE: Record<Bill, string> = {
  own: ` Regningen er regnet ud fra jeres betalinger til ${v('company')} og priser fra Strømligning.`,
  typical: ` Gennemsnit af ${v('companies')} for et hus, ca. ${v('kwh')} kWh om året, med priser fra Strømligning i jeres prisområde.`,
  ad: '',
}

/** The member's receipt, drawn per mail by altidhjem.dk at Figma's width (536, phone 358). */
function receipt(bill: 'own' | 'typical', screen: 'desk' | 'mob') {
  const width = screen === 'desk' ? 536 : 358
  const maxW = screen === 'desk' ? `max-width:${width}px;` : ''
  return `<img src="${SITE}/m/receipt/${v('receipt')}/${screen}.png" alt="${escapeHtml(RECEIPT_ALT[bill])}" width="${width}" style="display:block;width:100%;${maxW}height:auto;border:0;" />`
}

/** A block's desktop and phone pictures. */
const pair = ({ desk, mob }: { desk: Picture; mob: Picture }, alt: string) => deskMob(img(IMG, desk, alt), img(IMG, mob, alt, false))

const SAVING = {
  own: { desk: assets.saving_own_desk, mob: assets.saving_own_mob },
  typical: { desk: assets.saving_typical_desk, mob: assets.saving_typical_mob },
}
const DEADLINE = {
  ed1: { desk: assets.deadline_ed1_desk, mob: assets.deadline_ed1_mob },
  ed2: { desk: assets.deadline_ed2_desk, mob: assets.deadline_ed2_mob },
}
const QR = { ed1: assets.qr_ed1_desk, ed2: assets.qr_ed2_desk }

/** The bill's blocks: the receipt and its button to the saving in the app, or the ad's comparison. */
function bill(mail: Mail, which: Bill) {
  if (which === 'ad') return pair({ desk: assets.compare_desk, mob: assets.compare_mob }, COMPARE_ALT)
  return deskMob(receipt(which, 'desk'), receipt(which, 'mob')) + GAP + linked(pair(SAVING[which], SAVING_ALT[which]), link(mail, 'saving'))
}

const SMALL = `<p style="${FONT}font-size:13px;font-weight:400;line-height:1.5;color:#6F6A61;margin:0;text-align:center;">`

/** Mail 1 "Julegaven" (ed1) or mail 2 "Gaven udløber" (ed2, on 30 December to a member who gets no
 * push), as the HTML Resend stores. */
export function energiGiftHtml(mail: Mail, which: Bill) {
  const m = MAILS[mail]
  const rows = [
    `<tr><td style="padding:0;font-size:0;line-height:0;">${linked(
      deskMob(img(HEADERS, header(m.header, 'desk'), m.title), img(HEADERS, header(m.header, 'mob'), m.title, false)),
      link(mail, 'header'),
    )}</td></tr>`,
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">${P}${escapeHtml(`Hej ${v('first_name')},`)}</p>${GAP}` +
      m.intro.map((line) => `${P}${escapeHtml(line)}</p>`).join('<div style="height:26px;line-height:26px;font-size:26px;">&nbsp;</div>') +
      GAP +
      linked(pair({ desk: assets.open_desk, mob: assets.open_mob }, 'Åbn gaven'), link(mail, 'open')) +
      `<div class="qr" align="center">${GAP}${linked(img(IMG, QR[mail], QR_ALT), link(mail, 'qr'))}</div></td></tr>`,
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">` +
      bill(mail, which) +
      GAP +
      pair(DEADLINE[mail], m.deadline) +
      GAP +
      `${SMALL}${escapeHtml(TERMS + SOURCE[which])}</p></td></tr>`,
    `<tr><td class="pad" style="padding:40px 32px 32px 32px;"><p style="${FONT}font-size:16px;font-weight:400;line-height:1.6;color:#6F6A61;margin:0;text-align:center;">Mange hilsner</p>` +
      `<p style="${FONT}font-size:16px;font-weight:500;line-height:1.6;color:#163223;margin:0;text-align:center;">Altid Hjem</p>${GAP}` +
      `${SMALL}Du får denne mail, fordi du har en konto i Altid Hjem og har sagt ja til nyheder om Altid Energi. ` +
      `<a href="${v('unsubscribe_url')}" target="_blank" style="color:#6F6A61;text-decoration:underline;">Afmeld</a></p></td></tr>`,
  ]
  return h1bPage({ title: m.title, preheader: m.preheader, rows })
}

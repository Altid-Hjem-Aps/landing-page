import { escapeHtml, h1bPage } from '../h1b'
import breakerManifest from './n1-breaker.json'
import assets from './signup-assets.json'
import { link, v } from './parts'

// The mails of the in-app Altid Energi sign-up (Figma file cY3J3j3vgOdvNXOGZRWy6G, page 13081:2,
// section G "Mails og notifikationer"): mail 3, the receipt right after the swipe (desktop
// 13097:691, phone 13097:880). Our sign-up reaches Altid Energi without MitID, so the member still
// has to approve the agreement in a mail from Altid Energi (elleveringsbekendtgørelsen § 3: MitID or
// a signature). The receipt says "godkend" without naming MitID or a day, since we see neither how
// nor when Altid Energi asks. Mail 4, the MitID reminder, is left out. The receipt has a second
// variant for a member who moves: the same receipt with B7b's reminder to cancel the old company
// (Figma 13563:613), which section G does not draw as a mail. Each has a variant that ends with the
// NPS question of news mail n1, for a member the Hjem API may ask it. The Hjem API picks the
// variant by the sign-up's situation and the member's consent, and sends them through Resend with
// the variables in ./templates.ts; nothing here sends anything.
//
// Built as Notion's "Sådan designer vi mails (Figma til indbakke)" says: on the h1b template, and
// every block a picture from Figma at 2x with transparent corners
// (scripts/build-energi-signup-assets.py, public/email/energi/signup/v2), since Gmail's dark mode
// recolours HTML but never a picture. Only the greeting, the intro and the sign-off are HTML.
// "Det har du sagt ja til" has a picture for 1 and for 3 free months, picked by the member's
// free_months in the pictures' names. The moving reminder names no company or date, so it is one
// picture for everyone (Figma 14333:544, phone 14333:547).

const SITE = 'https://www.altidhjem.dk'
const IMG = `${SITE}/email/energi/signup/v2`
const NPS_IMG = `${SITE}/email/nps/v2`
const ALTID_ENERGI_TERMS = 'https://altidenergi.dk/el/forretningsbetingelser/'

const F = "font-family:'Onest','Helvetica Neue',Arial,sans-serif;"
const GAP = '<div style="height:16px;line-height:16px;font-size:16px;">&nbsp;</div>'
const P = `<p style="${F}font-size:16px;font-weight:400;line-height:1.6;color:#163223;margin:0;text-align:left;">`

type Picture = { file: string; w: number; h: number }
type Cell = Picture & { link: number | null }

/** cap: never wider than the picture's own width. Phone pictures go without it, so they fill any
 * phone (402 and 430 pt phones are wider than Figma's 390). */
function img(base: string, p: Picture, alt: string, cap = true) {
  const maxW = cap ? `max-width:${p.w / 2}px;` : ''
  return `<img src="${base}/${p.file}" alt="${escapeHtml(alt)}" width="${p.w / 2}" style="display:block;width:100%;${maxW}height:auto;border:0;" />`
}

const linked = (inner: string, href: string) => `<a href="${href}" target="_blank" style="display:block;text-decoration:none;">${inner}</a>`

/** h1b's pair: the desktop version, and the phone one the media query swaps in. */
const deskMob = (desk: string, mob: string) =>
  `<div class="desk">${desk}</div><!--[if !mso]><!--><div class="mob" style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${mob}</div><!--<![endif]-->`

const rowTable = (cells: string[]) =>
  `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr>${cells.join('')}</tr></table>`

/** One slice of a row. Widths are percentages, so the row scales with the pictures above and
 * below it. bg: the row's colour as a tiled picture behind the slices, so a slice a fraction of a
 * pixel short leaves no hairline (a picture, as Gmail's dark mode recolours a bgcolor). */
function cell(base: string, p: Picture, total: number, alt: string, href: string | null, bg: string) {
  const pct = `${((p.w * 100) / total).toFixed(4)}%`
  let tag = `<img src="${base}/${p.file}" alt="${escapeHtml(alt)}" width="${p.w / 2}" style="display:block;width:100%;height:auto;border:0;" />`
  if (href) tag = linked(tag, href)
  return `<td width="${pct}" style="width:${pct};padding:0;font-size:0;line-height:0;${bg}">${tag}</td>`
}

const bgOf = (base: string, file: string) => `background-image:url(${base}/${file});background-repeat:repeat;`

const HEADER_ALT = 'Altid Hjem. Tak for din tilmelding'
const STEPS_ALT =
  'Det sker der nu. Godkend aftalen: Find mailen fra Altid Energi og godkend. Så er du kunde. ' +
  'Strømmen skifter: Altid Energi klarer skiftet. Vi skriver til dig, når det sker.'
const QUESTIONS_ALT =
  'Spørgsmål til elregning, forbrug eller opladning. Vores venner hos Altid Energi hjælper dig bedst med spørgsmål om din elregning, ' +
  'dit forbrug eller opladning. Du kan skrive til hej@altidenergi.dk eller ringe på 44 440 440. ' +
  'De sidder klar ved telefonen mandag til fredag fra kl. 9.00 til 15.30.'
const QUESTION_LINKS = [
  { href: 'mailto:hej@altidenergi.dk', alt: 'hej@altidenergi.dk' },
  { href: 'tel:+4544440440', alt: '44 440 440' },
]
const AGREED_ALT =
  `Det har du sagt ja til. Elabonnement ${v('free_period')}: 0 kr. Elabonnement derefter: fra 18 kr. om måneden. ` +
  'Strøm: Indkøbspris. Betales med: Betalingsservice. Gebyr: 0 kr.'
const MOVING_ALT = 'Husk at opsige dit gamle elselskab. Det gør Altid Energi ikke, når du flytter. Vi minder dig om det 7 dage før, du flytter.'
const BREAKER_ALT = 'Vil du anbefale os? Hvor sandsynligt er det, at du vil anbefale Altid Hjem til en ven? Tryk på et tal.'

type Sliced = { top: Picture; rows: Cell[][]; bottom: Picture; px: Picture; width: number }
type Link = { href: string; alt: string }

/** A block cut so each of its links is a picture of its own: the top, the rows of slices on the
 * block's colour, the bottom. name: the pictures' own name, or a template for them (the free
 * months). */
function sliced(a: Sliced, alt: string, links: Link[], cap: boolean, name = (file: string) => file) {
  const named = (p: Picture) => ({ ...p, file: name(p.file) })
  const bg = bgOf(IMG, a.px.file)
  const rows = a.rows.map((row) =>
    rowTable(
      row.map((c) => {
        const target = c.link === null ? null : links[c.link]
        return cell(IMG, named(c), a.width, target?.alt ?? '', target?.href ?? null, bg)
      }),
    ),
  )
  return img(IMG, named(a.top), alt, cap) + rows.join('') + img(IMG, named(a.bottom), '', cap)
}

/** "Spørgsmål til elregning, forbrug eller opladning" (Figma 13097:877, phone 13445:481): Altid
 * Energi's own support, its mail address and phone number each a linked slice. */
const questions = (key: 'ask_desk' | 'ask_mob') => sliced(assets[key], QUESTIONS_ALT, QUESTION_LINKS, key === 'ask_desk')

/** "Det har du sagt ja til" (Figma 13097:836 and 14333:506, phone 13097:997 and 14333:525): the
 * offer as the swipe showed it, "Læs vilkårene" a linked slice. The 3 months' cut stands for both:
 * the build script checks that 1 and 3 months are cut at the same columns. Figma's "Betales fra
 * Lønkonto" row is left out: the mail never shows anything about the member's accounts. */
const agreed = (screen: 'desk' | 'mob') =>
  sliced(assets[`agreed_${screen}_3`], AGREED_ALT, [{ href: ALTID_ENERGI_TERMS, alt: 'Læs vilkårene' }], screen === 'desk', (file) =>
    file.replace(`agreed_${screen}_3`, `agreed_${screen}_${v('free_months')}`),
  )

/** Where a number of the question goes: the thank-you page with the member's invite token, the
 * link n1 uses (lib/nps.ts, proxy.ts). */
const npsLink = (score: string) => `${SITE}/anbefal/${score}?t=${v('nps_token')}`

/** n1's question ("Vil du anbefale os?", the breaker of Figma's Mail N frames), with n1's own
 * pictures: the top, one linked slice per number, the legend. */
function breaker(key: 'desk' | 'mob') {
  const b = breakerManifest.breaker[key]
  const cap = key === 'desk'
  const bg = bgOf(NPS_IMG, breakerManifest.px)
  const top = b.top.map((p, i) => img(NPS_IMG, p, i === b.top.length - 1 ? BREAKER_ALT : '', cap)).join('')
  const rows = b.rows.map((row) =>
    rowTable(row.map((seg) => cell(NPS_IMG, seg, b.width, seg.score ?? '', seg.score === null ? null : npsLink(seg.score), bg))),
  )
  const bottom = b.bottom.map((p, i) => img(NPS_IMG, p, i === 0 ? '0 = slet ikke, 10 = helt sikkert' : '', cap)).join('')
  return top + rows.join('') + bottom
}

/** Which sign-up the receipt is for: a member who stays and switches company, or one who moves in
 * at a new address. */
export type Situation = 'switching' | 'movingIn'

export const RECEIPT_TITLE = 'Tak for din tilmelding til Altid Energi'
export const RECEIPT_PREHEADER = 'Husk at godkende aftalen i mailen fra Altid Energi.'

/** Mail 3 "Tak for din tilmelding", right after the swipe, as the HTML Resend stores. A member who
 * moves also gets B7b's reminder that Altid Energi does not cancel the old company, first among
 * the blocks. With `nps`, the receipt ends with n1's question. */
export function energiSignupReceiptHtml({ situation, nps }: { situation: Situation; nps: boolean }) {
  const qrAlt = 'QR-kode, der åbner Altid Hjem. Læser du mailen på computeren? Scan koden med din telefon, så kan du se din tilmelding i appen.'
  const rows = [
    // The header: full width, as in Figma.
    `<tr><td style="padding:0;font-size:0;line-height:0;">${linked(
      deskMob(img(IMG, assets.header_desk, HEADER_ALT), img(IMG, assets.header_mob, HEADER_ALT, false)),
      link('ed3', 'header'),
    )}</td></tr>`,
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">${P}${escapeHtml(`Hej ${v('first_name')},`)}</p>${GAP}` +
      `${P}Vi sender din tilmelding til Altid Energi. Altid Energi sender dig en mail, hvor du godkender aftalen.</p>${GAP}` +
      linked(deskMob(img(IMG, assets.button_desk, 'Se din tilmelding'), img(IMG, assets.button_mob, 'Se din tilmelding', false)), link('ed3', 'open')) +
      `<div class="qr" align="center">${GAP}${linked(img(IMG, assets.qr_desk, qrAlt), link('ed3', 'qr'))}</div></td></tr>`,
    `<tr><td class="pad" style="padding:32px 32px 0 32px;">` +
      (situation === 'movingIn' ? deskMob(img(IMG, assets.moving_desk, MOVING_ALT), img(IMG, assets.moving_mob, MOVING_ALT, false)) + GAP : '') +
      deskMob(agreed('desk'), agreed('mob')) +
      GAP +
      deskMob(img(IMG, assets.steps_desk, STEPS_ALT), img(IMG, assets.steps_mob, STEPS_ALT, false)) +
      GAP +
      deskMob(questions('ask_desk'), questions('ask_mob')) +
      `</td></tr>`,
    ...(nps ? [`<tr><td style="padding:16px 0 0 0;font-size:0;line-height:0;">${deskMob(breaker('desk'), breaker('mob'))}</td></tr>`] : []),
    `<tr><td class="pad" style="padding:40px 32px 32px 32px;"><p style="${F}font-size:16px;font-weight:400;line-height:1.6;color:#6F6A61;margin:0;text-align:center;">Mange hilsner</p>` +
      `<p style="${F}font-size:16px;font-weight:500;line-height:1.6;color:#163223;margin:0;text-align:center;">Altid Hjem</p>${GAP}` +
      `<p style="${F}font-size:13px;font-weight:400;line-height:1.5;color:#6F6A61;margin:0;text-align:center;">Du får denne mail, fordi du har tilmeldt dig Altid Energi i Altid Hjem.</p></td></tr>`,
  ]
  return h1bPage({ title: RECEIPT_TITLE, preheader: RECEIPT_PREHEADER, rows })
}

import { escapeHtml } from '../h1b'

// What the Altid Energi mails the Hjem API sends share, built on the h1b template (Notion, "Sådan
// designer vi mails (Figma til indbakke)"): the Resend variables, the counted links, and the
// pictures every designed block is, since Gmail's dark mode recolours HTML but never a picture.

/** A Resend variable as it stands in the template: Resend fills it in at send time. */
export const v = (key: string) => `{{{${key}}}}`

export const SITE = 'https://www.altidhjem.dk'

/** The mail's code in its counted links, /m/<mail>/<link> (lib/mail-links.ts). */
export type MailCode = 'ed1' | 'ed2' | 'ed3' | 'ed8' | 'ed9'

export const link = (mail: MailCode, code: string) => `${SITE}/m/${mail}/${code}`

/** A picture at 2x: w and h in image pixels. */
export type Picture = { file: string; w: number; h: number }

/** cap: never wider than the picture's own width. Phone pictures go without it, so they fill any
 * phone (402 and 430 pt phones are wider than Figma's 390). */
export function img(base: string, p: Picture, alt: string, cap = true) {
  const maxW = cap ? `max-width:${p.w / 2}px;` : ''
  return `<img src="${base}/${p.file}" alt="${escapeHtml(alt)}" width="${p.w / 2}" style="display:block;width:100%;${maxW}height:auto;border:0;" />`
}

export const linked = (inner: string, href: string) => `<a href="${href}" target="_blank" style="display:block;text-decoration:none;">${inner}</a>`

/** h1b's pair: the desktop version, and the phone one the media query swaps in. */
export const deskMob = (desk: string, mob: string) =>
  `<div class="desk">${desk}</div><!--[if !mso]><!--><div class="mob" style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${mob}</div><!--<![endif]-->`

/** h1b's text: Onest, at 16 px for the body, 13 px for the small print. */
export const FONT = "font-family:'Onest','Helvetica Neue',Arial,sans-serif;"
export const GAP = '<div style="height:16px;line-height:16px;font-size:16px;">&nbsp;</div>'
export const P = `<p style="${FONT}font-size:16px;font-weight:400;line-height:1.6;color:#163223;margin:0;text-align:left;">`

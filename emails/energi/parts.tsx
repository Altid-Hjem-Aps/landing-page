import { Head, Html, Img } from '@react-email/components'
import React from 'react'

// The parts every Altid Energi mail the Hjem API sends shares (Figma file cY3J3j3vgOdvNXOGZRWy6G,
// page 13081:2, section G "Mails og notifikationer"): the shell, the header picture, the green
// button, the desktop QR card, the coloured block and the dark footer.
//
// Table layout with inline styles, as in our other mails: Outlook ignores most CSS and some Gmail
// apps strip <style>. The <style> block only swaps the desktop and phone versions (.desk/.mob at
// 480px), the way the launch mails do.

/** A Resend variable as it stands in the template: Resend fills it in at send time. */
export const v = (key: string) => `{{{${key}}}}`

const BASE = 'https://www.altidhjem.dk'
export const IMG = `${BASE}/email/energi`

export const INK = '#163223'
export const MUTED = '#6F6A61'
export const CREAM = '#FDFAF4'
const GREEN_BUTTON = '#90FF7C'
export const BLUE = '#A3D5FF'
// #163223 at 80 % over the blue blocks' fill.
export const ON_BLUE = '#32534F'
export const YELLOW = '#FFD27A'
// #163223 at 80 % over the yellow blocks' fill.
export const ON_YELLOW = '#455234'
export const HEAD = "'DM Sans','Helvetica Neue',Arial,sans-serif"
export const BODY = "'Onest','Helvetica Neue',Arial,sans-serif"

const MEDIA = `
body { margin:0; padding:0; -webkit-text-size-adjust:100%; }
@media only screen and (max-width:480px) {
  .pad { padding-left:16px !important; padding-right:16px !important; }
  .desk { display:none !important; }
  .mob { display:block !important; max-height:none !important; overflow:visible !important; }
  .btn { width:100% !important; }
  .stack { display:block !important; width:auto !important; }
  .stack-pad { padding:24px 26px 0 26px !important; }
  .cmp { padding:28px !important; }
  .cmp-claim { font-size:24px !important; text-align:center !important; }
  .cmp-source { text-align:center !important; }
  .mob-center { text-align:center !important; }
  .mob-sand { background-color:#F3EEE4 !important; }
  .desk-br { display:none !important; }
}
`

/** Hidden on desktop, shown on the phone (the .mob rule above). */
export const mobOnly: React.CSSProperties = { display: 'none', maxHeight: 0, overflow: 'hidden', msoHide: 'all' } as React.CSSProperties

/** The mail's code in its counted links, /m/<mail>/<link> (lib/mail-links.ts). */
export type MailCode = 'ed1' | 'ed2' | 'ed3' | 'ed4'

export const link = (mail: MailCode, code: string) => `${BASE}/m/${mail}/${code}`

export function Shell({ title, preheader, children }: { title: string; preheader: string; children: React.ReactNode }) {
  return (
    <Html lang="da" dir="ltr">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
        <title>{title}</title>
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&family=Onest:wght@400;500&display=swap" rel="stylesheet" />
        <style dangerouslySetInnerHTML={{ __html: MEDIA }} />
      </Head>
      <body style={{ backgroundColor: CREAM, margin: 0, padding: 0 }}>
        <div style={{ display: 'none', maxHeight: 0, overflow: 'hidden' }}>{preheader}</div>
        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ backgroundColor: CREAM }}>
          <tbody>
            <tr>
              <td align="center">
                <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ maxWidth: 600, width: '100%', margin: '0 auto' }}>
                  <tbody>{children}</tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </Html>
  )
}

/** The dark header with the logo and the title, drawn in Figma and exported. */
export function Header({ mail, desk, mob, alt }: { mail: MailCode; desk: string; mob: string; alt: string }) {
  return (
    <tr>
      <td style={{ padding: 0, fontSize: 0, lineHeight: 0 }}>
        <a href={link(mail, 'header')} target="_blank">
          <Img className="desk" src={`${IMG}/${desk}`} alt={alt} width={600} style={{ display: 'block', width: '100%', maxWidth: 600, height: 'auto', border: 0 }} />
          <div className="mob" style={mobOnly}>
            <Img src={`${IMG}/${mob}`} alt={alt} width={390} style={{ display: 'block', width: '100%', height: 'auto', border: 0 }} />
          </div>
        </a>
      </td>
    </tr>
  )
}

export const paragraph: React.CSSProperties = { fontFamily: BODY, fontSize: 16, lineHeight: 1.6, color: INK, margin: 0 }

export function Gap({ px }: { px: number }) {
  return <div style={{ height: px, lineHeight: `${px}px`, fontSize: px }}>&nbsp;</div>
}

/** The green button, full width on a phone (.btn). The buttons go to the store of the phone, where
 * the member, who has the app, opens it (lib/mail-links.ts). */
export function AppButton({ href, width, children }: { href: string; width: number; children: React.ReactNode }) {
  return (
    <table role="presentation" className="btn" align="center" cellPadding={0} cellSpacing={0} width={width} style={{ margin: '0 auto', width }}>
      <tbody>
        <tr>
          <td align="center" height={52} style={{ backgroundColor: GREEN_BUTTON, borderRadius: 20, height: 52, textAlign: 'center' }}>
            <a href={href} target="_blank" style={{ display: 'block', fontFamily: BODY, fontSize: 16, fontWeight: 500, lineHeight: '52px', color: INK, textDecoration: 'none' }}>
              {children}
            </a>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Desktop only: a phone reads the mail on the phone, where the button opens the app. The card
 * with the logo and the code is exported from Figma as <mail>-qr.png. */
export function QrCard({ mail, alt, caption }: { mail: MailCode; alt: string; caption: [string, string] }) {
  return (
    <div className="desk" style={{ textAlign: 'center' }}>
      <Gap px={24} />
      <a href={link(mail, 'qr')} target="_blank" style={{ display: 'inline-block', textDecoration: 'none' }}>
        <Img src={`${IMG}/${mail}-qr.png`} alt={alt} width={240} style={{ display: 'block', width: 240, height: 'auto', border: 0, margin: '0 auto' }} />
      </a>
      <Gap px={14} />
      <p style={{ fontFamily: HEAD, fontWeight: 400, fontSize: 13, lineHeight: 'normal', color: MUTED, margin: 0, textAlign: 'center' }}>
        {caption[0]}
        <br />
        {caption[1]}
      </p>
    </div>
  )
}

export const blockTitle: React.CSSProperties = { fontFamily: HEAD, fontWeight: 700, fontSize: 22, lineHeight: 1.2, letterSpacing: '-0.77px', color: INK, margin: 0 }

/** A coloured block: a bold title and a line under it, Onest at 80 % ink, mixed into the fill. */
export function Block({ fill, softInk, title, line }: { fill: string; softInk: string; title: string; line: string }) {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ borderCollapse: 'separate' }}>
      <tbody>
        <tr>
          <td className="mob-center" style={{ backgroundColor: fill, borderRadius: 24, padding: '26px 28px 28px 28px' }}>
            <p style={blockTitle}>{title}</p>
            <Gap px={8} />
            <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, color: softInk, margin: 0 }}>{line}</p>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

export function Footer() {
  const line: React.CSSProperties = { fontFamily: BODY, fontSize: 13, lineHeight: 1.6, margin: 0, textAlign: 'center' }
  return (
    <tr>
      <td align="center" style={{ backgroundColor: INK, borderRadius: '50px 50px 0 0', padding: 32, textAlign: 'center' }}>
        <Img src={`${IMG}/app-icon.png`} alt="Altid Hjem" width={48} height={48} style={{ display: 'block', width: 48, height: 48, border: 0, margin: '0 auto' }} />
        <Gap px={16} />
        <p style={{ ...paragraph, color: CREAM, textAlign: 'center' }}>Bedre råd til hjemmet. Altid.</p>
        <Gap px={16} />
        <p style={{ ...line, color: CREAM }}>
          {'Altid Hjem ApS · Danmark · '}
          <a href="https://altidhjem.dk" target="_blank" style={{ color: GREEN_BUTTON, textDecoration: 'none' }}>
            altidhjem.dk
          </a>
        </p>
        <p style={line}>
          <a href="https://www.linkedin.com/company/altid-hjem/" target="_blank" style={{ color: GREEN_BUTTON, textDecoration: 'none' }}>
            Følg os på LinkedIn
          </a>
        </p>
      </td>
    </tr>
  )
}

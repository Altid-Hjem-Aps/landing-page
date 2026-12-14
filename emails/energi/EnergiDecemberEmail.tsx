import { Img } from '@react-email/components'
import React from 'react'
import {
  AppButton,
  BLUE,
  BODY,
  Block,
  CREAM,
  Footer,
  Gap,
  HEAD,
  Header,
  IMG,
  INK,
  MUTED,
  ON_BLUE,
  ON_YELLOW,
  QrCard,
  Shell,
  YELLOW,
  blockTitle,
  link,
  paragraph,
  v,
  type MailCode,
} from './parts'

// The Altid Energi December campaign's mails to members (Figma file cY3J3j3vgOdvNXOGZRWy6G, page
// 13081:2, section G "Mails og notifikationer"): mail 1 "Julegaven" and mail 2 "Gaven udløber",
// each in three variants. Variant A (mail 1 13442:453, mail 2 13443:683) shows the member's own
// bill with a button to the saving in the app, and goes to a member whose own saving is at least
// 100 kr. a year, worked out from their payments. Variant B shows the same receipt with the typical
// receipt of five companies Bliv kunde shows ("5 elselskaber i snit", a house's use in the member's
// price area) and goes to everyone else. A member the API has no typical receipt for gets the ad's
// comparison as a block of its own (mail 1 13442:457, mail 2 13443:687). The Hjem API picks the
// variant and sends them through Resend with the variables in ./templates.ts; nothing here sends
// anything. The parts every Altid Energi mail shares are in ./parts.

function Intro({ mail, children }: { mail: MailCode; children: React.ReactNode }) {
  return (
    <tr>
      <td className="pad" style={{ padding: '32px 32px 0 32px' }}>
        <p style={paragraph}>{`Hej ${v('first_name')},`}</p>
        <Gap px={16} />
        {children}
        <Gap px={32} />
        <AppButton href={link(mail, 'open')} width={260}>
          Åbn gaven
        </AppButton>
        <QrCard
          mail={mail}
          alt="QR-kode, der åbner gaven i Altid Hjem"
          caption={['Læser du mailen på computeren?', 'Scan koden med din telefon, så åbner gaven i appen.']}
        />
      </td>
    </tr>
  )
}

const smallPrint: React.CSSProperties = { fontFamily: BODY, fontSize: 13, lineHeight: 1.5, color: MUTED, margin: 0, textAlign: 'center' }

/** Figma's terms, word for word, the same in both mails. */
const TERMS =
  'Tilbuddet gælder nye kunder hos Altid Energi, der tilmelder sig via Altid Hjem senest 31. december 2026 kl. 23.59. ' +
  'Elabonnementet koster 0 kr. de første 3 måneder og derefter fra 18 kr. om måneden. I betaler selv for strøm, afgifter og transport.'

function SignOff() {
  return (
    <tr>
      <td className="pad" align="center" style={{ padding: '40px 32px 32px 32px' }}>
        <p style={{ ...paragraph, color: MUTED, textAlign: 'center' }}>Mange hilsner</p>
        <p style={{ ...paragraph, fontWeight: 500, textAlign: 'center' }}>Altid Hjem</p>
        <Gap px={16} />
        <p style={smallPrint}>
          {'Du får denne mail, fordi du har en konto i Altid Hjem og har sagt ja til nyheder om Altid Energi. '}
          <a href={v('unsubscribe_url')} target="_blank" style={{ color: MUTED, textDecoration: 'underline' }}>
            Afmeld
          </a>
        </p>
      </td>
    </tr>
  )
}

// The receipt, as Bliv kunde prints it at Figma's two-thirds scale (13097:176): the member's own
// numbers, filled in by the Hjem API, and the gift's free months as its last row. Figma's
// "Eksempel" under "I sparer ca." marks its example numbers, so it is left out here, where the
// numbers are the member's own.
const RED = '#CF3A3C'
const RECEIPT_GREY = '#6B6861'
const SAVING_GREEN = '#2D914B'
const r: React.CSSProperties = { fontFamily: HEAD, fontSize: '10.67px', lineHeight: '14px', color: INK, padding: '4px 0', whiteSpace: 'nowrap' }
const rCompany: React.CSSProperties = { ...r, color: RECEIPT_GREY, textAlign: 'right', paddingRight: 10 }

/** The company's amount, struck out in red when `decoration` is line-through. The colour comes after
 * the shorthand, which would reset it. */
const companyAmount = (decoration: string): React.CSSProperties => ({ ...rCompany, textDecoration: decoration, textDecorationColor: RED })
const rAltid: React.CSSProperties = { ...r, fontWeight: 700, textAlign: 'right' }
const head: React.CSSProperties = { fontFamily: HEAD, fontWeight: 700, fontSize: '7.33px', lineHeight: '10px', color: INK, verticalAlign: 'bottom', paddingBottom: 6 }

/** One of the company's rows: its amount struck out in red where it costs more ({key}_strike). */
function ReceiptRow({ label, keyName, altid }: { label: string; keyName: string; altid: string }) {
  return (
    <tr>
      <td style={r}>{label}</td>
      <td style={companyAmount(v(`${keyName}_strike`))}>{`${v(`${keyName}_company`)} kr.`}</td>
      <td style={rAltid}>{altid}</td>
    </tr>
  )
}

/**
 * A row only some companies charge: hidden ({key}_display) and empty when the company does not.
 * Outlook on Windows does not hide a table row by its display, so it never shows these rows
 * (mso-hide), rather than an empty one to every member there.
 */
function OptionalRow({ label, keyName }: { label: string; keyName: string }) {
  return (
    <tr style={{ display: v(`${keyName}_display`), msoHide: 'all' } as React.CSSProperties}>
      <td style={r}>{label}</td>
      <td style={companyAmount('line-through')}>{`${v(`${keyName}_company`)} kr.`}</td>
      <td style={rAltid}>0 kr.</td>
    </tr>
  )
}

/** The gift's free months, the receipt's last row (Figma 13592:607): the same for every member, no
 * amount filled in. The gift icon is exported from Figma 13592:609. */
function FreeMonths() {
  return (
    <table role="presentation" cellPadding={0} cellSpacing={0}>
      <tbody>
        <tr>
          <td width={28} style={{ width: 28, verticalAlign: 'top', fontSize: 0, lineHeight: 0 }}>
            <Img src={`${IMG}/receipt-gift.png`} alt="" width={20} height={22} style={{ display: 'block', width: 20, height: 22, border: 0 }} />
          </td>
          <td style={{ verticalAlign: 'top' }}>
            <p style={{ fontFamily: HEAD, fontWeight: 700, fontSize: '9.86px', lineHeight: '13px', color: INK, margin: 0 }}>+ 3 måneders gratis elabonnement</p>
            <p style={{ fontFamily: HEAD, fontWeight: 400, fontSize: '8.67px', lineHeight: '12px', color: RECEIPT_GREY, margin: 0 }}>
              Derefter fra 18 kr./md. efter forbrug
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** The receipt: the member's own bill, or the typical receipt of five companies, whose saving the
 * app labels "Typisk sparer I ca.". */
function Receipt({ bill }: { bill: 'own' | 'typical' }) {
  return (
    <table role="presentation" width={228} cellPadding={0} cellSpacing={0} style={{ width: 228, margin: '0 auto' }}>
      <tbody>
        <tr>
          <td style={{ backgroundColor: CREAM, padding: '16px 15px 10px 15px', boxShadow: '0 2px 6px rgba(22,50,35,0.18)' }}>
            <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
              <tbody>
                <tr>
                  <td style={{ ...head, color: RECEIPT_GREY, letterSpacing: '0.59px' }}>PR. ÅR</td>
                  <td style={{ ...head, textAlign: 'right', paddingRight: 10 }}>{v('company')}</td>
                  <td style={{ ...head, textAlign: 'right' }}>
                    <Img src={`${IMG}/altid-energi-emblem.png`} alt="" width={17} height={17} style={{ display: 'inline-block', width: 17, height: 17, border: 0 }} />
                    <br />
                    Altid Energi
                  </td>
                </tr>
                <ReceiptRow label="Tillæg til spotpris" keyName="markup" altid="0 kr." />
                <ReceiptRow label="Handelsgebyr" keyName="trading_fee" altid="0 kr." />
                <OptionalRow label="Grøn strøm" keyName="green" />
                <ReceiptRow label="Betalingsgebyr" keyName="payment_fee" altid="0 kr." />
                <ReceiptRow label="Abonnement" keyName="subscription" altid={`${v('subscription_altid')} kr.`} />
                <OptionalRow label="Administration" keyName="administration" />
                <tr>
                  <td style={r}>Strømmen</td>
                  <td colSpan={2} style={{ ...r, color: RECEIPT_GREY, textAlign: 'right' }}>samme pris</td>
                </tr>
                <tr>
                  <td colSpan={3} style={{ padding: '6px 0', fontSize: 0, lineHeight: 0 }}>
                    <div style={{ borderTop: '1px solid #D5D3CB', fontSize: 0, lineHeight: 0 }}>&nbsp;</div>
                  </td>
                </tr>
                <tr>
                  <td style={{ ...r, fontWeight: 700 }}>
                    {'I alt '}
                    <span style={{ backgroundColor: '#FFCE56', borderRadius: 5, padding: '2px 5px', fontSize: 8, fontWeight: 700, lineHeight: '11px' }}>{`${v('times_dearer')}x dyrere`}</span>
                  </td>
                  <td style={companyAmount('line-through')}>{`${v('total_company')} kr.`}</td>
                  <td style={rAltid}>{`${v('total_altid')} kr.`}</td>
                </tr>
                <tr>
                  <td colSpan={3} style={{ padding: '10px 0 0 0', fontSize: 0, lineHeight: 0 }}>
                    <div style={{ borderTop: '1px dashed #C9C5BB', fontSize: 0, lineHeight: 0 }}>&nbsp;</div>
                  </td>
                </tr>
                <tr>
                  <td style={{ ...r, fontWeight: 700, verticalAlign: 'middle' }}>{bill === 'typical' ? 'Typisk sparer I ca.' : 'I sparer ca.'}</td>
                  <td colSpan={2} style={{ textAlign: 'right', whiteSpace: 'nowrap', padding: '4px 0 8px 0' }}>
                    <span style={{ fontFamily: HEAD, fontWeight: 700, fontSize: 42, lineHeight: '46px', letterSpacing: '-1.26px', color: SAVING_GREEN }}>{v('yearly')}</span>
                    <span style={{ fontFamily: HEAD, fontWeight: 700, fontSize: '16.67px', color: SAVING_GREEN }}>&nbsp;kr.</span>
                    <br />
                    <span style={{ fontFamily: HEAD, fontWeight: 700, fontSize: '10.67px', lineHeight: '14px', color: SAVING_GREEN }}>om året</span>
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} style={{ padding: 0, fontSize: 0, lineHeight: 0 }}>
                    <div style={{ borderTop: '1px dashed #C9C5BB', fontSize: 0, lineHeight: 0 }}>&nbsp;</div>
                  </td>
                </tr>
                <tr>
                  <td colSpan={3} style={{ padding: '8px 0 6px 0' }}>
                    <FreeMonths />
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
        <tr>
          <td style={{ padding: 0, fontSize: 0, lineHeight: 0 }}>
            <Img src={`${IMG}/receipt-edge.png`} alt="" width={228} height={7} style={{ display: 'block', width: 228, height: 7, border: 0 }} />
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/**
 * "Samme strøm, lavere pris" with the member's receipt: receipt left and text right on a computer,
 * text above the receipt on a phone (Figma 13097:344). The row is right-to-left so that the text,
 * first in the source, stacks on top on a phone.
 */
function SavingBlock({ bill }: { bill: 'own' | 'typical' }) {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ borderCollapse: 'separate' }}>
      <tbody>
        <tr>
          <td style={{ backgroundColor: BLUE, borderRadius: 24, padding: 0 }}>
            <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} dir="rtl">
              <tbody>
                <tr>
                  <td className="stack stack-pad mob-center" dir="ltr" width="50%" style={{ width: '50%', verticalAlign: 'middle', padding: '24px 16px 24px 28px' }}>
                    <p style={blockTitle}>
                      {'Samme strøm, '}
                      <br className="desk-br" />
                      lavere pris
                    </p>
                    <Gap px={16} />
                    <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, color: ON_BLUE, margin: 0 }}>
                      {bill === 'typical'
                        ? 'Sådan ser regningen typisk ud for et hus.'
                        : `Sådan ser jeres egen regning ud hos ${v('company')}. Se hele regningen i appen.`}
                    </p>
                  </td>
                  <td className="stack" dir="ltr" width="50%" align="center" style={{ width: '50%', verticalAlign: 'top', padding: '28px 0 12px 0' }}>
                    <Receipt bill={bill} />
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/** Which bill a mail shows: the member's own (variant A), the typical receipt of five companies at a
 * house's use in the member's price area (variant B, to everyone else), or the comparison from the ad
 * (to a member the API has no typical receipt for). */
export type Bill = 'ad' | 'own' | 'typical'

/** The ad's claim (m1_h) and its source, word for word as Figma has them. A no-break space keeps
 * "450 kr." on one line. */
const AD_CLAIM = 'Hvert andet elselskab tager over 450\u00a0kr. mere om året end Altid Energi i tillæg, gebyrer og abonnement.'
const AD_SOURCE =
  'Gælder 28 af 55 elselskaber hos Strømligning 3. december 2026. ' +
  'Beregnet på tillæg, gebyrer og abonnement ved 4.000 kWh om året på selskabets billigste variable elaftale. ' +
  'Altid Energi: fra 18 kr. om måneden. Selve elprisen er ikke med.'

/** Variant B's comparison from the ad, in the mails' own blue block (Figma 13473:109184, phone
 * 13473:109187): the claim large, the source as small print under it. Left-aligned on a computer,
 * centred on a phone. */
function ComparisonBlock() {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ borderCollapse: 'separate' }}>
      <tbody>
        <tr>
          <td className="cmp" style={{ backgroundColor: BLUE, borderRadius: 24, padding: '32px 28px' }}>
            <p className="cmp-claim" style={{ ...blockTitle, fontSize: 28, letterSpacing: '-0.98px' }}>
              {AD_CLAIM}
            </p>
            <Gap px={16} />
            <p className="cmp-source" style={{ fontFamily: BODY, fontSize: 13, lineHeight: 1.5, color: INK, margin: 0 }}>
              {AD_SOURCE}
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  )
}

/**
 * The blocks under the intro, the same in both mails but for the yellow block: the bill (a receipt
 * with its button to the saving in the app, or the ad's comparison), the deadline and the small print. Figma's own-bill small print ends "Tallene her er et eksempel.",
 * which is left out, since the numbers are the member's own.
 */
function Blocks({ mail, bill, deadline }: { mail: MailCode; bill: Bill; deadline: { title: string; line: string } }) {
  return (
    <tr>
      <td className="pad" style={{ padding: '32px 32px 0 32px' }}>
        {bill === 'ad' ? (
          <ComparisonBlock />
        ) : (
          <>
            <SavingBlock bill={bill} />
            <Gap px={16} />
            <AppButton href={link(mail, 'saving')} width={332}>
              {bill === 'own' ? 'Se din personlige besparelse i appen' : 'Se jeres egen besparelse i appen'}
            </AppButton>
          </>
        )}
        <Gap px={16} />
        <Block fill={YELLOW} softInk={ON_YELLOW} title={deadline.title} line={deadline.line} />
        <Gap px={16} />
        {bill === 'own' ? (
          <p style={smallPrint}>{`${TERMS} Regningen er regnet ud fra jeres betalinger til ${v('company')} og priser fra Strømligning.`}</p>
        ) : bill === 'typical' ? (
          <p style={smallPrint}>
            {`${TERMS} Gennemsnit af ${v('companies')} for et hus, ca. ${v('kwh')} kWh om året, med priser fra Strømligning i jeres prisområde.`}
          </p>
        ) : (
          <p style={smallPrint}>{TERMS}</p>
        )}
      </td>
    </tr>
  )
}

/** Mail 1 "Julegaven". */
export function EnergiGiftEmail({ bill }: { bill: Bill }) {
  return (
    <Shell title="Vi har en tidlig julegave til jer" preheader="3 måneders gratis elabonnement. Tilmeld jer senest 31. december.">
      <Header mail="ed1" desk="gift-header-desk.png" mob="gift-header-mob.png" alt="Vi har en tidlig julegave til jer" />
      <Intro mail="ed1">
        <p style={paragraph}>
          I får 3 måneders gratis elabonnement hos Altid Energi, når I tilmelder jer i Altid Hjem senest 31. december.
        </p>
        <Gap px={26} />
        <p style={paragraph}>I får strøm til indkøbspris uden tillæg og gebyrer.</p>
      </Intro>
      <Blocks mail="ed1" bill={bill} deadline={{ title: 'Tilmeld jer senest 31.\u00a0december', line: 'Derefter er det 1 gratis måned igen.' }} />
      <SignOff />
      <Footer />
    </Shell>
  )
}

/** Mail 2 "Gaven udløber", on 30 December to a member who gets no push. */
export function EnergiGiftEndsEmail({ bill }: { bill: Bill }) {
  return (
    <Shell title="Gaven udløber i morgen" preheader="Tilmeld jer senest 31. december kl. 23.59.">
      <Header mail="ed2" desk="gift-ends-header-desk.png" mob="gift-ends-header-mob.png" alt="Gaven udløber i morgen" />
      <Intro mail="ed2">
        <p style={paragraph}>Tilmeld jer Altid Energi i Altid Hjem senest i morgen, så får I 3 måneders gratis elabonnement.</p>
      </Intro>
      <Blocks mail="ed2" bill={bill} deadline={{ title: '31.\u00a0december kl. 23.59', line: 'Så slutter tilbuddet. Derefter er det 1 gratis måned igen.' }} />
      <SignOff />
      <Footer />
    </Shell>
  )
}

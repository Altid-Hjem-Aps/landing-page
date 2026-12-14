import { Img } from '@react-email/components'
import React from 'react'
import {
  AppButton,
  BLUE,
  BODY,
  CREAM,
  Footer,
  Gap,
  Header,
  IMG,
  INK,
  MUTED,
  ON_BLUE,
  HEAD,
  ON_YELLOW,
  QrCard,
  Shell,
  YELLOW,
  blockTitle,
  link,
  mobOnly,
  paragraph,
  v,
  type MailCode,
} from './parts'

// The mails of the in-app Altid Energi sign-up (Figma file cY3J3j3vgOdvNXOGZRWy6G, page 13081:2,
// section G "Mails og notifikationer"): mail 3, the receipt right after the swipe (desktop
// 13097:691, phone 13097:880). Our sign-up reaches Altid Energi without MitID, so the member still
// has to approve the agreement in a mail from Altid Energi (elleveringsbekendtgørelsen § 3: MitID or
// a signature). The receipt says "godkend" without naming MitID or a day, since we see neither how
// nor when Altid Energi asks. Mail 4, the MitID reminder, is left out. The receipt has a second
// variant for a member
// who moves: the same receipt with B7b's reminder to cancel the old company (Figma 13563:613),
// which section G does not draw as a mail. Each has a variant that ends with the NPS question of
// news mail n1, for a member the Hjem API may ask it. The Hjem API picks the variant by the
// sign-up's situation and the member's consent, and sends them through Resend with the variables
// in ./templates.ts; nothing here sends anything.

const WHITE = '#FFFFFF'
// #163223 at 80 % over the block's fill.
const ON_WHITE = '#455B4F'
// n1's question block: its forest green, and cream at 80 % over it.
const FOREST = '#003C16'
const ON_FOREST = '#CCD8D0'
// #163223 at 16 % over the blue block: the lines between the receipt's rows.
const LINE_ON_BLUE = '#8CBBDC'

const ALTID_ENERGI_TERMS = 'https://altidenergi.dk/el/forretningsbetingelser/'

function Intro({ mail, text, button, qrCaption }: { mail: MailCode; text: string; button: string; qrCaption: string }) {
  return (
    <tr>
      <td className="pad" style={{ padding: '32px 32px 0 32px' }}>
        <p style={paragraph}>{`Hej ${v('first_name')},`}</p>
        <Gap px={16} />
        <p style={paragraph}>{text}</p>
        <Gap px={32} />
        <AppButton href={link(mail, 'open')} width={260}>
          {button}
        </AppButton>
        {/* Figma's 16 px gap between the button and the QR card, on a computer only: the phone has no card. */}
        <div className="desk">
          <Gap px={16} />
        </div>
        <QrCard mail={mail} alt="QR-kode, der åbner Altid Hjem" caption={['Læser du mailen på computeren?', qrCaption]} />
      </td>
    </tr>
  )
}

function Blocks({ children }: { children: React.ReactNode }) {
  return (
    <tr>
      <td className="pad" style={{ padding: '32px 32px 0 32px' }}>
        {children}
      </td>
    </tr>
  )
}

function Panel({ fill, className, padding, children }: { fill: string; className?: string; padding: string; children: React.ReactNode }) {
  return (
    <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ borderCollapse: 'separate' }}>
      <tbody>
        <tr>
          <td className={className} style={{ backgroundColor: fill, borderRadius: 24, padding }}>
            {children}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

const rowText: React.CSSProperties = { fontFamily: BODY, fontSize: 16, lineHeight: 1.4, padding: '11px 0', borderTop: `1px solid ${LINE_ON_BLUE}`, verticalAlign: 'top' }

/** "Det har du sagt ja til" (Figma 13097:836): the offer as the swipe showed it. Figma's "Betales
 * fra Lønkonto" row is left out: the API keeps no account name to send, and the mail never shows
 * anything about the member's accounts. */
function Agreed() {
  const rows: [string, string][] = [
    [`Elabonnement ${v('free_period')}`, '0 kr.'],
    ['Elabonnement derefter', 'fra 18 kr. om måneden'],
    ['Strøm', 'Indkøbspris'],
    ['Betales med', 'Betalingsservice'],
    ['Gebyr', '0 kr.'],
  ]
  return (
    <Panel fill={BLUE} padding="26px 28px 18px 28px">
      <p style={blockTitle}>Det har du sagt ja til</p>
      <Gap px={16} />
      {/* A table per row, so each row's label gets the width its own amount leaves, as in Figma. */}
      {rows.map(([label, value]) => (
        <table key={label} role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
          <tbody>
            <tr>
              <td style={{ ...rowText, color: ON_BLUE, paddingRight: 16 }}>{label}</td>
              <td align="right" style={{ ...rowText, color: INK, fontWeight: 500, textAlign: 'right', whiteSpace: 'nowrap' }}>
                {value}
              </td>
            </tr>
          </tbody>
        </table>
      ))}
      <Gap px={16} />
      <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, margin: 0 }}>
        <a href={ALTID_ENERGI_TERMS} target="_blank" style={{ color: INK, textDecoration: 'underline' }}>
          Læs vilkårene
        </a>
      </p>
    </Panel>
  )
}

type Step = { title: string; line: string; image: string }

/**
 * Numbered steps, each with its illustration exported from Figma with the number on it. The phone
 * draws the block on sand rather than white, so each illustration has a phone version whose number
 * is ringed in sand.
 */
function Steps({ title, steps, fill, softInk }: { title: string; steps: Step[]; fill: string; softInk: string }) {
  return (
    <Panel fill={fill} className="mob-sand" padding="26px 28px 28px 28px">
      <p style={blockTitle}>{title}</p>
      {steps.map((step) => (
        <React.Fragment key={step.title}>
          <Gap px={18} />
          <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
            <tbody>
              <tr>
                <td width={53} style={{ width: 53, verticalAlign: 'middle', fontSize: 0, lineHeight: 0 }}>
                  <Img className="desk" src={`${IMG}/${step.image}-desk.png`} alt="" width={53} height={51} style={{ display: 'block', width: 53, height: 51, border: 0 }} />
                  <div className="mob" style={mobOnly}>
                    <Img src={`${IMG}/${step.image}-mob.png`} alt="" width={53} height={51} style={{ display: 'block', width: 53, height: 51, border: 0 }} />
                  </div>
                </td>
                <td style={{ verticalAlign: 'middle', paddingLeft: 9 }}>
                  <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, fontWeight: 500, color: INK, margin: 0 }}>{step.title}</p>
                  <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, color: softInk, margin: '2px 0 0 0' }}>{step.line}</p>
                </td>
              </tr>
            </tbody>
          </table>
        </React.Fragment>
      ))}
    </Panel>
  )
}

/** "Spørgsmål til elregning, forbrug eller opladning" (Figma 13097:877): Altid Energi's own
 * support. The line breaks after "bedst med" on a computer only, as Figma draws it. */
function Questions() {
  const linkStyle: React.CSSProperties = { color: ON_BLUE, textDecoration: 'underline' }
  return (
    <Panel fill={BLUE} padding="26px 28px 28px 28px">
      <p style={blockTitle}>Spørgsmål til elregning, forbrug eller opladning</p>
      <Gap px={8} />
      <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, color: ON_BLUE, margin: 0 }}>
        {'Vores venner hos Altid Energi hjælper dig bedst med '}
        <br className="desk-br" />
        {'spørgsmål om din elregning, dit forbrug eller opladning.'}
        <br />
        {'Du kan skrive til '}
        <a href="mailto:hej@altidenergi.dk" target="_blank" style={linkStyle}>
          hej@altidenergi.dk
        </a>
        {' eller ringe på '}
        <a href="tel:+4544440440" target="_blank" style={linkStyle}>
          44 440 440
        </a>
        {'.'}
        <br />
        {'De sidder klar ved telefonen mandag til fredag fra kl. 9.00 til 15.30.'}
      </p>
    </Panel>
  )
}

function SignOff() {
  return (
    <tr>
      <td className="pad" align="center" style={{ padding: '40px 32px 32px 32px' }}>
        <p style={{ ...paragraph, color: MUTED, textAlign: 'center' }}>Mange hilsner</p>
        <p style={{ ...paragraph, fontWeight: 500, textAlign: 'center' }}>Altid Hjem</p>
        <Gap px={16} />
        <p style={{ fontFamily: BODY, fontSize: 13, lineHeight: 1.5, color: MUTED, margin: 0, textAlign: 'center' }}>
          Du får denne mail, fordi du har tilmeldt dig Altid Energi i Altid Hjem.
        </p>
      </td>
    </tr>
  )
}

/** B7b's reminder (Figma 13563:613) as a block of the mail: Altid Energi does not cancel the old
 * company when the member moves. The date stays on one line ("1. februar"). */
function CancelOldCompany() {
  return (
    <Panel fill={YELLOW} className="mob-center" padding="26px 28px 28px 28px">
      <p style={blockTitle}>{`Husk at opsige ${v('old_company')}`}</p>
      <Gap px={8} />
      <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, color: ON_YELLOW, margin: 0 }}>
        {'Det gør Altid Energi ikke, når du flytter. Vi minder dig om det 7 dage før '}
        <span style={{ whiteSpace: 'nowrap' }}>{v('move_in_date')}</span>.
      </p>
    </Panel>
  )
}

/** Where a number of the question goes: the thank-you page with the member's invite token, the
 * link n1 uses (lib/nps.ts, proxy.ts). */
const npsLink = (score: number) => `https://www.altidhjem.dk/anbefal/${score}?t=${v('nps_token')}`

function NpsRow({ scores }: { scores: number[] }) {
  return (
    <table role="presentation" align="center" cellPadding={0} cellSpacing={0} style={{ margin: '0 auto' }}>
      <tbody>
        <tr>
          {scores.map((score) => (
            <td key={score} style={{ padding: '0 3px' }}>
              <a
                href={npsLink(score)}
                target="_blank"
                style={{
                  display: 'block',
                  width: 38,
                  height: 40,
                  lineHeight: '40px',
                  backgroundColor: CREAM,
                  borderRadius: 10,
                  fontFamily: HEAD,
                  fontSize: 17,
                  fontWeight: 700,
                  color: FOREST,
                  textAlign: 'center',
                  textDecoration: 'none',
                }}
              >
                {score}
              </a>
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}

const ALL_SCORES = Array.from({ length: 11 }, (_, n) => n)

/** n1's question ("Vil du anbefale os?", the breaker of Figma's Mail N frames) as a block of the
 * receipt: one link per number from 0 to 10, in one row on a computer and in two on a phone (0 to
 * 5, 6 to 10), as n1 lays them out. */
function NpsQuestion() {
  const legend: React.CSSProperties = { fontFamily: BODY, fontSize: 13, lineHeight: 1.4, color: ON_FOREST, padding: 0 }
  return (
    <Panel fill={FOREST} className="mob-center" padding="26px 22px 24px 22px">
      <p style={{ ...blockTitle, color: CREAM, textAlign: 'center' }}>Vil du anbefale os?</p>
      <Gap px={8} />
      <p style={{ fontFamily: BODY, fontSize: 16, lineHeight: 1.4, color: ON_FOREST, margin: 0, textAlign: 'center' }}>
        Hvor sandsynligt er det, at du vil anbefale Altid Hjem til en ven? Tryk på et tal.
      </p>
      <Gap px={20} />
      <div className="desk">
        <NpsRow scores={ALL_SCORES} />
      </div>
      <div className="mob" style={mobOnly}>
        <NpsRow scores={ALL_SCORES.slice(0, 6)} />
        <Gap px={8} />
        <NpsRow scores={ALL_SCORES.slice(6)} />
      </div>
      <Gap px={12} />
      <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
        <tbody>
          <tr>
            <td style={legend}>0 = slet ikke</td>
            <td align="right" style={{ ...legend, textAlign: 'right' }}>
              10 = helt sikkert
            </td>
          </tr>
        </tbody>
      </table>
    </Panel>
  )
}

const RECEIPT_STEPS: Step[] = [
  { title: 'Godkend aftalen', line: 'Find mailen fra Altid Energi og godkend. Så er du kunde.', image: 'signup-step-1' },
  { title: 'Strømmen skifter', line: 'Altid Energi klarer skiftet. Vi skriver til dig, når det sker.', image: 'signup-step-2' },
]

/** Which sign-up the receipt is for: a member who stays and switches company, or one who moves in
 * at a new address. */
export type Situation = 'switching' | 'movingIn'

/** Mail 3 "Tak for din tilmelding", right after the swipe. A member who moves also gets B7b's
 * reminder that Altid Energi does not cancel the old company, first among the blocks. With `nps`,
 * the receipt ends with n1's question. */
export function EnergiSignupReceiptEmail({ situation, nps }: { situation: Situation; nps: boolean }) {
  return (
    <Shell title="Tak for din tilmelding til Altid Energi" preheader="Husk at godkende aftalen i mailen fra Altid Energi.">
      <Header mail="ed3" desk="signup-receipt-header-desk.png" mob="signup-receipt-header-mob.png" alt="Tak for din tilmelding" />
      <Intro
        mail="ed3"
        text="Vi sender din tilmelding til Altid Energi. Altid Energi sender dig en mail, hvor du godkender aftalen."
        button="Se din tilmelding"
        qrCaption="Scan koden med din telefon, så kan du se din tilmelding i appen."
      />
      <Blocks>
        {situation === 'movingIn' && (
          <>
            <CancelOldCompany />
            <Gap px={16} />
          </>
        )}
        <Agreed />
        <Gap px={16} />
        <Steps title="Det sker der nu" steps={RECEIPT_STEPS} fill={WHITE} softInk={ON_WHITE} />
        <Gap px={16} />
        <Questions />
        {nps && (
          <>
            <Gap px={16} />
            <NpsQuestion />
          </>
        )}
      </Blocks>
      <SignOff />
      <Footer />
    </Shell>
  )
}

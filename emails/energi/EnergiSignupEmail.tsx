import { Img } from '@react-email/components'
import React from 'react'
import {
  AppButton,
  BLUE,
  BODY,
  Block,
  Footer,
  Gap,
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
  mobOnly,
  paragraph,
  v,
  type MailCode,
} from './parts'

// The mails of the in-app Altid Energi sign-up (Figma file cY3J3j3vgOdvNXOGZRWy6G, page 13081:2,
// section G "Mails og notifikationer"): mail 3, the receipt right after the swipe (desktop
// 13097:691, phone 13097:880), and mail 4, the reminder to find Altid Energi's mail and approve
// with MitID (desktop 13097:1041, phone 13097:1209). The receipt has a second variant for a member
// who moves: the same receipt with B7b's reminder to cancel the old company (Figma 13563:613),
// which section G does not draw as a mail. The Hjem API picks the variant by the sign-up's
// situation and sends them through Resend with the variables in ./templates.ts; nothing here sends
// anything.

const WHITE = '#FFFFFF'
const PURPLE = '#BDB0F9'
// #163223 at 80 % over the block's fill.
const ON_WHITE = '#455B4F'
const ON_PURPLE = '#374B4E'
const ON_SAND = '#42584A'
const SAND = '#F3EEE4'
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
 * Three numbered steps, each with its illustration exported from Figma with the number on it.
 * `phoneImages`: the phone draws the block on sand rather than white, so each illustration has a
 * phone version whose number is ringed in sand.
 */
function Steps({ title, steps, fill, softInk, phoneImages }: { title: string; steps: Step[]; fill: string; softInk: string; phoneImages: boolean }) {
  return (
    <Panel fill={fill} className={phoneImages ? 'mob-sand' : undefined} padding="26px 28px 28px 28px">
      <p style={blockTitle}>{title}</p>
      {steps.map((step) => (
        <React.Fragment key={step.title}>
          <Gap px={18} />
          <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}>
            <tbody>
              <tr>
                <td width={53} style={{ width: 53, verticalAlign: 'middle', fontSize: 0, lineHeight: 0 }}>
                  {phoneImages ? (
                    <>
                      <Img className="desk" src={`${IMG}/${step.image}-desk.png`} alt="" width={53} height={51} style={{ display: 'block', width: 53, height: 51, border: 0 }} />
                      <div className="mob" style={mobOnly}>
                        <Img src={`${IMG}/${step.image}-mob.png`} alt="" width={53} height={51} style={{ display: 'block', width: 53, height: 51, border: 0 }} />
                      </div>
                    </>
                  ) : (
                    <Img src={`${IMG}/${step.image}.png`} alt="" width={53} height={51} style={{ display: 'block', width: 53, height: 51, border: 0 }} />
                  )}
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
function Questions({ centerOnPhone }: { centerOnPhone: boolean }) {
  const linkStyle: React.CSSProperties = { color: ON_BLUE, textDecoration: 'underline' }
  return (
    <Panel fill={BLUE} className={centerOnPhone ? 'mob-center' : undefined} padding="26px 28px 28px 28px">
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

const RECEIPT_STEPS: Step[] = [
  { title: 'Altid Energi skriver til dig', line: 'Du får en mail inden for 1-2 hverdage.', image: 'signup-step-1' },
  { title: 'Du godkender med MitID', line: 'Brug linket i mailen fra Altid Energi.', image: 'signup-step-2' },
  { title: 'Strømmen skifter', line: 'Altid Energi klarer skiftet. Vi skriver til dig, når det sker.', image: 'signup-step-3' },
]

/** Which sign-up the receipt is for: a member who stays and switches company, or one who moves in
 * at a new address. */
export type Situation = 'switching' | 'movingIn'

/** Mail 3 "Tak for din tilmelding", right after the swipe. A member who moves also gets B7b's
 * reminder that Altid Energi does not cancel the old company, first among the blocks. */
export function EnergiSignupReceiptEmail({ situation }: { situation: Situation }) {
  return (
    <Shell title="Tak for din tilmelding til Altid Energi" preheader="Hold øje med en mail fra Altid Energi, og godkend med MitID.">
      <Header mail="ed3" desk="signup-receipt-header-desk.png" mob="signup-receipt-header-mob.png" alt="Tak for din tilmelding" />
      <Intro
        mail="ed3"
        text="Vi sender din tilmelding til Altid Energi. Hold øje med en mail fra dem inden for 1-2 hverdage, og godkend med MitID."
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
        <Steps title="Det sker der nu" steps={RECEIPT_STEPS} fill={WHITE} softInk={ON_WHITE} phoneImages />
        <Gap px={16} />
        <Questions centerOnPhone={false} />
        <Gap px={16} />
        <Block fill={PURPLE} softInk={ON_PURPLE} title="Fortryder du?" line="Du har 14 dages fortrydelsesret." />
      </Blocks>
      <SignOff />
      <Footer />
    </Shell>
  )
}

const REMINDER_STEPS: Step[] = [
  { title: 'Find mailen fra Altid Energi', line: 'Kig også i uønsket post.', image: 'mitid-step-1' },
  { title: 'Tryk på linket i mailen', line: 'Det åbner Altid Energis egen side.', image: 'mitid-step-2' },
  { title: 'Godkend med MitID', line: 'Så klarer Altid Energi resten.', image: 'mitid-step-3' },
]

/** Mail 4 "Husk at godkende med MitID", to a member who has not connected Altid Energi yet. */
export function EnergiMitidReminderEmail() {
  return (
    <Shell title="Husk at godkende med MitID" preheader="Find mailen fra Altid Energi. Det er det sidste, du skal gøre.">
      <Header mail="ed4" desk="mitid-reminder-header-desk.png" mob="mitid-reminder-header-mob.png" alt="Husk at godkende med MitID" />
      <Intro
        mail="ed4"
        text="Din tilmelding til Altid Energi mangler én ting: at du godkender med MitID, så de kan skifte din strøm."
        button="Åbn appen"
        qrCaption="Scan koden med din telefon, så åbner appen."
      />
      <Blocks>
        <Steps title="Sådan gør du" steps={REMINDER_STEPS} fill={BLUE} softInk={ON_BLUE} phoneImages={false} />
        <Gap px={16} />
        <Block fill={SAND} softInk={ON_SAND} title="Kan du ikke finde mailen?" line="Skriv til hej@altidenergi.dk, eller ring på 44 440 440." />
        <Gap px={16} />
        <Questions centerOnPhone />
      </Blocks>
      <SignOff />
      <Footer />
    </Shell>
  )
}

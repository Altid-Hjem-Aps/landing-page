import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { ONEST, ONEST_MEDIUM, dmSans, type Weight } from './fonts'

// The blue block "Samme strøm, lavere pris" of the December mails with the member's receipt, as a
// picture (Figma file cY3J3j3vgOdvNXOGZRWy6G). Mail 1 "Julegaven": own bill desktop 13097:159,
// phone 13097:344; typical receipt desktop 14401:826, phone 14401:946. Mail 9 "Lad op til nytår":
// own bill desktop 14386:1260, phone 14386:1422; typical receipt desktop 14401:1104, phone
// 14401:1251. Gmail's dark mode recolours a mail's HTML but never a picture, so the block that shows
// each member's own numbers is drawn here, per mail, at 2x. Every position, size, angle and colour
// is Figma's; the receipt is drawn in its own Figma pixels, tilted and placed as each block tilts
// it, and the phone's is Figma's 240/228 scale of the desktop's. Amounts are right-aligned on
// Figma's columns, since their widths change per member. A row the company does not charge (Grøn
// strøm, Administration) is left out, the rows under it move up and the block shrinks by the row.
// Figma's braces mark merge fields and its numbers are examples: the member's values go there. The
// grey circle Figma marks "Logo · jeres elselskab (flettes ind)" is left out, since the API has no
// logo for the company, and so is "Eksempel" under the saving, since the numbers are the member's
// own or their area's, never an example.

/** Which receipt: the member's own bill (A) or the typical receipt of five companies (B). */
export type Bill = 'own' | 'typical'
export type Screen = 'desk' | 'mob'
/** Which mail the block sits in: mail 1 "Julegaven" or mail 9 "Lad op til nytår". */
export type Mail = 'gift' | 'newYear'

/** The receipt's values from the Hjem API (POST /api/EnergiCampaign/receipt), formatted as the
 * mail prints them: "1.234", "3,8", "line-through" or "none", "table-row" or "none". */
export type Values = Readonly<Record<string, string>>

const INK = '#163223'
const GREY = '#6B6861'
const RED = '#CF3A3C'
const GREEN = '#2D914B'
const BLUE = '#A3D5FF'
/** Figma's body text on the blue block: INK at 80 %. */
const ON_BLUE = '#32534F'
const PAPER = '#FDFAF4'
const RULE = '#D5D3CB'
/** The app's switch, off: its card, track and the line round a company logo. */
const SWITCH_CARD = '#F3EFE6'
const SWITCH_TRACK = '#D6D0C4'
const LOGO_RING = '#E0E0DB'
/** Mail 9's "Se tilbuddet i appen". */
const BUTTON = '#90FF7C'

/** The picture is drawn at twice the CSS pixels the mail shows it at. */
const RETINA = 2
/** The phone draws the receipt at 240 Figma pixels wide, the desktop at 228. */
const PHONE_SCALE = 240 / 228

/** One row of the receipt, in Figma's row pitch. */
const ROW = 23.333
/** The receipt's paper with the own bill's four rows, and the height of its torn edge. */
const PAPER_HEIGHT = 325.39
const TOOTH = 6.393
/** The receipt rows Figma draws: the own bill's four, the typical receipt's five (Grøn strøm). */
const FIGMA_ROWS: Record<Bill, number> = { own: 4, typical: 5 }

/** Where each Figma block puts its receipt. Desktop: the receipt's top-left corner in the block and
 * its tilt (Figma's rotation, counter-clockwise). Phone: the same for the 268 wide frame that holds
 * the scaled receipt at (14, `top`), and that frame's height for Figma's rows. */
type Placement = {
  desk: { x: number; y: number; rot: number }
  mob: { x: number; rot: number; frame: number; top: number }
}

const PLACEMENT: Record<Mail, Record<Bill, Placement>> = {
  gift: {
    own: { desk: { x: 24.637, y: 43.48, rot: 1.388 }, mob: { x: 50.77, rot: -1.253, frame: 342, top: 0.387 } },
    typical: { desk: { x: 15.855, y: 32.514, rot: 1.995 }, mob: { x: 53.55, rot: -2.024, frame: 366, top: 0 } },
  },
  newYear: {
    own: { desk: { x: 27.217, y: 49.107, rot: 2.167 }, mob: { x: 51.46, rot: -1.449, frame: 349, top: 0 } },
    typical: { desk: { x: 23.28, y: 32.01, rot: 1.866 }, mob: { x: 49.31, rot: -0.718, frame: 367, top: 0 } },
  },
}

const asset = (file: string) =>
  `data:image/png;base64,${readFileSync(path.join(process.cwd(), 'public/email/energi', file)).toString('base64')}`

let assets: { gift: string; emblem: string } | undefined
/** Figma's gift (13592:609) and Altid Energi's emblem, as the HTML mail used them. */
const pictures = () => (assets ??= { gift: asset('receipt-gift.png'), emblem: asset('altid-energi-emblem.png') })

/** Figma's logos of the companies the typical receipt averages (14455:11441), exported at 4x
 * (79 by 24: at 2x, 40 by 12, the small letters blur together), by the name
 * the Hjem API gives the company. Figma has none for Modstrøm and Vindstød: theirs are Strømligning's
 * (stromligning.dk/logo), fitted to the same 79 by 24. */
const LOGO_FILES: Readonly<Record<string, string>> = {
  'andel energi': 'receipt-logos/andel-energi.png',
  norlys: 'receipt-logos/norlys.png',
  ewii: 'receipt-logos/ewii.png',
  modstrøm: 'receipt-logos/modstrom.png',
  vindstød: 'receipt-logos/vindstod.png',
}
const logos = new Map<string, string>()
function logoOf(file: string): string {
  let data = logos.get(file)
  if (data === undefined) {
    data = asset(file)
    logos.set(file, data)
  }
  return data
}

function need(values: Values, key: string): string {
  const v = values[key]
  if (v === undefined || v === '') throw new Error(`receipt: the Hjem API sent no ${key}`)
  return v
}

function flag(values: Values, key: string, on: string, off: string): boolean {
  const v = need(values, key)
  if (v !== on && v !== off) throw new Error(`receipt: ${key} is "${v}", not ${on} or ${off}`)
  return v === on
}

/** The companies of "A, B, C, D og E" (or one name alone), as the API writes them. */
const companiesOf = (list: string) => list.split(/, | og /)

/** The logo files of the companies the API names ("Modstrøm, EWII, ... og Vindstød"), in its order;
 * a company with no logo here gets no circle. */
export const logoFilesOf = (companies: string) => companiesOf(companies).flatMap((name) => LOGO_FILES[name.toLowerCase()] ?? [])

type Row = { label: string; company: string; struck: boolean; altid: string }

/** The company's rows as the app prints them, the optional ones only when charged. */
function rowsOf(values: Values): Row[] {
  const fee = (label: string, key: string, altid = '0'): Row => ({
    label,
    company: need(values, `${key}_company`),
    struck: flag(values, `${key}_strike`, 'line-through', 'none'),
    altid,
  })
  const optional = (label: string, key: string): Row[] =>
    flag(values, `${key}_display`, 'table-row', 'none')
      ? [{ label, company: need(values, `${key}_company`), struck: true, altid: '0' }]
      : []
  return [
    fee('Tillæg til spotpris', 'markup'),
    fee('Handelsgebyr', 'trading_fee'),
    ...optional('Grøn strøm', 'green'),
    fee('Betalingsgebyr', 'payment_fee'),
    fee('Abonnement', 'subscription', need(values, 'subscription_altid')),
    ...optional('Administration', 'administration'),
  ]
}

/** The receipt as drawn, read from the API's values before anything is drawn: Satori draws
 * while the picture streams, so a value missing there would fail after the answer's headers. */
type Parsed = {
  mail: Mail
  bill: Bill
  company: string
  /** The logo files of the typical receipt's companies; none on the own bill. */
  logos: string[]
  rows: Row[]
  totalCompany: string
  /** A named area ("Østdanmark") for a fixed bill drawn for people whose area we don't know, such as the waiting list; members' bills are their own area's. */
  area?: string
  totalAltid: string
  timesDearer: string
  yearly: string
}

function parse(mail: Mail, bill: Bill, values: Values): Parsed {
  return {
    mail,
    bill,
    company: need(values, 'company'),
    logos:
      bill === 'typical'
        ? logoFilesOf(need(values, 'companies'))
        : [],
    rows: rowsOf(values),
    totalCompany: need(values, 'total_company'),
    totalAltid: need(values, 'total_altid'),
    timesDearer: need(values, 'times_dearer'),
    yearly: need(values, 'yearly'),
    area: values.area,
  }
}

/** The receipt's rows beyond the own bill's four, which its paper grows by. */
const extraRows = (r: Parsed) => r.rows.length - 4
/** The receipt's rows beyond the ones Figma draws for the bill, which the block grows by. */
const rowsBeyondFigma = (r: Parsed) => r.rows.length - FIGMA_ROWS[r.bill]

type Unit = (v: number) => number

/** Text in DM Sans at Figma's `size`, placed in the receipt's Figma pixels: from `left`, up to
 * `right` (right-aligned) or around `center`, with Figma's line box `lh`. */
function Text(props: {
  u: Unit
  k: number
  top: number
  left?: number
  right?: number
  center?: number
  size: number
  lh: number
  weight: Weight
  color: string
  tracking?: number
  children: ReactNode
}) {
  const { u, k, top, size, lh, weight, color } = props
  const style: CSSProperties = {
    position: 'absolute',
    top: u(top),
    display: 'flex',
    fontFamily: dmSans(weight, size * k),
    fontWeight: weight,
    fontSize: u(size),
    lineHeight: `${u(lh)}px`,
    letterSpacing: props.tracking ? u(size * props.tracking) : 0,
    color,
    whiteSpace: 'nowrap',
  }
  if (props.right !== undefined) return <div style={{ ...style, right: u(228 - props.right) }}>{props.children}</div>
  if (props.center !== undefined)
    return (
      <div style={{ ...style, left: u(props.center - 60), width: u(120), justifyContent: 'center' }}>{props.children}</div>
    )
  return <div style={{ ...style, left: u(props.left ?? 0) }}>{props.children}</div>
}

/** The company's amount, struck out in red as Figma draws it: 1 px from 1 px left of the text to
 * 1 px short of its end, 7 px down. */
function Struck({ u, struck, children }: { u: Unit; struck: boolean; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', position: 'relative' }}>
      {children}
      {struck ? (
        <div style={{ position: 'absolute', left: u(-1), right: u(1), top: u(7), height: u(1), backgroundColor: RED }} />
      ) : null}
    </div>
  )
}

/** The paper with its torn bottom edge and Figma's shadow (0 3.33 9.33, 28 % black), as SVG. */
function paper(height: number): string {
  const m = 16
  const teeth = 62
  const points = Array.from({ length: teeth }, (_, i) => {
    const x = 228 - ((i + 1) * 228) / teeth
    return `L ${x.toFixed(3)} ${(i % 2 === 0 ? height : height - TOOTH).toFixed(3)}`
  }).join(' ')
  const d = `M 0 0 L 228 0 L 228 ${(height - TOOTH).toFixed(3)} ${points} Z`
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${228 + 2 * m}" height="${height + 2 * m}" viewBox="${-m} ${-m} ${228 + 2 * m} ${height + 2 * m}">` +
    `<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3.333" stdDeviation="4.667" flood-color="#000" flood-opacity="0.28"/></filter></defs>` +
    `<path d="${d}" fill="${PAPER}" filter="url(#s)"/></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

/** The typical receipt's company logos over its column (14455:11441): white circles 24.27 wide,
 * each 17.47 right of the last and over it, centred on the column's 117.67. */
function Logos({ u, files }: { u: Unit; files: string[] }) {
  const size = 24.267
  const step = 17.472
  const left = 117.67 - (size + step * (files.length - 1)) / 2
  return (
    <>
      {files.map((file, i) => (
        <div
          key={file}
          style={{
            position: 'absolute',
            left: u(left + step * i),
            top: u(8.733),
            width: u(size),
            height: u(size),
            display: 'flex',
            borderRadius: u(size / 2),
            backgroundColor: '#FFFFFF',
            border: `${u(0.867)}px solid ${LOGO_RING}`,
            boxShadow: `0 ${u(1.011)}px ${u(2.022)}px rgba(0, 0, 0, 0.1)`,
          }}
        >
          <img alt="" src={logoOf(file)} width={u(19.75)} height={u(6)} style={{ position: 'absolute', left: u(2.427 - 0.867), top: u(9.591 - 0.867) }} />
        </div>
      ))}
    </>
  )
}

/** The receipt, Figma 13097:176 (own bill) and 14401:828 (typical), in its own Figma pixels times
 * `k` (1 on a computer), in a frame Satori tilts by `tilt` degrees (counter-clockwise). */
function Receipt({ r, k, tilt }: { r: Parsed; k: number; tilt: number }) {
  const u: Unit = (v) => v * k * RETINA
  const t = { u, k }
  const shift = ROW * extraRows(r)
  const height = PAPER_HEIGHT + shift
  const { gift, emblem } = pictures()
  return (
    <div style={{ display: 'flex', position: 'relative', width: u(228), height: u(height) }}>
      <img alt="" src={paper(height)} width={u(228 + 32)} height={u(height + 32)} style={{ position: 'absolute', left: u(-16), top: u(-16) }} />
      {r.bill === 'typical' ? <Logos u={u} files={r.logos} /> : null}
      <Text {...t} left={15} top={36.5} size={7.33} lh={10} weight={700} color={GREY} tracking={0.08}>
        PR. ÅR
      </Text>
      <Text {...t} center={r.bill === 'typical' ? 117.67 : 117.17} top={36.5} size={7.33} lh={10} weight={700} color={INK}>
        {r.bill === 'typical' ? `${r.company}*` : r.company}
      </Text>
      <img alt="" src={emblem} width={u(17.3)} height={u(17.3)} style={{ position: 'absolute', left: u(189), top: u(15.6) }} />
      <Text {...t} right={207} top={36.5} size={7.33} lh={10} weight={700} color={INK}>
        Altid Energi
      </Text>
      {r.rows.map((row, i) => {
        const top = 59 + ROW * i
        return [
          <Text key={`l${i}`} {...t} left={15} top={top} size={10.67} lh={14} weight={400} color={INK}>
            {row.label}
          </Text>,
          <Text key={`c${i}`} {...t} right={153.3} top={top} size={10.67} lh={14} weight={400} color={GREY}>
            <Struck u={u} struck={row.struck}>{`${row.company} kr.`}</Struck>
          </Text>,
          <Text key={`a${i}`} {...t} right={208.67} top={top} size={10.67} lh={14} weight={700} color={INK}>
            {`${row.altid} kr.`}
          </Text>,
        ]
      })}
      <Text {...t} left={15} top={151.67 + shift} size={10.67} lh={14} weight={400} color={INK}>
        Strømmen
      </Text>
      <Text {...t} right={208.67} top={151.67 + shift} size={10.67} lh={14} weight={400} color={GREY}>
        samme pris
      </Text>
      <div style={{ position: 'absolute', left: u(15), top: u(174.33 + shift), width: u(198.7), height: u(0.667), backgroundColor: RULE }} />
      <Text {...t} left={15} top={182.67 + shift} size={10.67} lh={14} weight={700} color={INK}>
        I alt
      </Text>
      <div
        style={{
          position: 'absolute',
          left: u(42),
          top: u(183.74 + shift),
          display: 'flex',
          padding: `${u(2.333)}px ${u(5)}px`,
          backgroundColor: '#FFCE56',
          borderRadius: u(4.667),
          // Figma's 2.5 degrees on top of the receipt's own tilt, as a total tilt Satori draws.
          transform: `rotate(${-(drawable(tilt + 2.5) - tilt)}deg)`,
          transformOrigin: 'top left',
          fontFamily: dmSans(700, 8 * k),
          fontWeight: 700,
          fontSize: u(8),
          lineHeight: `${u(10)}px`,
          color: INK,
          whiteSpace: 'nowrap',
        }}
      >
        {`${r.timesDearer}x dyrere`}
      </div>
      <Text {...t} right={153.3} top={182.67 + shift} size={10.67} lh={14} weight={400} color={GREY}>
        <Struck u={u} struck>{`${r.totalCompany} kr.`}</Struck>
      </Text>
      <Text {...t} right={208.67} top={182.67 + shift} size={10.67} lh={14} weight={700} color={INK}>
        {`${r.totalAltid} kr.`}
      </Text>
      <Dashes u={u} top={209.67 + shift} />
      <Saving u={u} k={k} top={209.33 + shift} label={r.bill === 'typical' ? 'Typisk sparer du ca.' : 'Du sparer ca.'} yearly={r.yearly} />
      <Dashes u={u} top={277 + shift} />
      <img alt="" src={gift} width={u(19.8)} height={u(22)} style={{ position: 'absolute', left: u(15), top: u(285 + shift) }} />
      <Text {...t} left={43} top={284 + shift} size={9.86} lh={13} weight={700} color={INK}>
        + 3 måneders gratis elabonnement
      </Text>
      <Text {...t} left={43} top={299 + shift} size={8.67} lh={11} weight={400} color={GREY}>
        Derefter fra 18 kr./md. efter forbrug
      </Text>
    </div>
  )
}

/** Figma's dashed rule: 0.67 px, 2.67 on and 2 off. */
function Dashes({ u, top }: { u: Unit; top: number }) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="198.7" height="0.667" viewBox="0 0 198.7 0.667">` +
    `<line x1="0" y1="0.333" x2="198.7" y2="0.333" stroke="${RULE}" stroke-width="0.667" stroke-dasharray="2.667 2"/></svg>`
  return (
    <img
      alt=""
      src={`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`}
      width={u(198.7)}
      height={u(0.667)}
      style={{ position: 'absolute', left: u(15), top: u(top - 0.333) }}
    />
  )
}

/** "Du sparer ca." and the saving: Figma's 42 px number with "kr." on its baseline and "om året"
 * under, right-aligned at 215. The label is Figma's 84.67 wide box, so "Typisk sparer du ca." takes
 * two lines; its last line ends 46 px down, on the number's last line, and it wraps upwards, and
 * narrower still when a wide number reaches it. */
function Saving({ u, k, top, label, yearly }: { u: Unit; k: number; top: number; label: string; yearly: string }) {
  const green = (size: number, lh: number, tracking = 0): CSSProperties => ({
    fontFamily: dmSans(700, size * k),
    fontWeight: 700,
    fontSize: u(size),
    lineHeight: `${u(lh)}px`,
    letterSpacing: u(size * tracking),
    color: GREEN,
    whiteSpace: 'nowrap',
  })
  return (
    <div style={{ position: 'absolute', left: u(15), top: u(top), width: u(200), height: u(59.65), display: 'flex', alignItems: 'flex-start' }}>
      <div style={{ display: 'flex', flexShrink: 1, height: u(46), alignItems: 'flex-end', paddingRight: u(8) }}>
        <div
          style={{
            display: 'flex',
            maxWidth: u(84.67),
            fontFamily: dmSans(700, 10.67 * k),
            fontWeight: 700,
            fontSize: u(10.67),
            lineHeight: `${u(14)}px`,
            color: INK,
          }}
        >
          {label}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', marginLeft: 'auto', flexShrink: 0 }}>
        <div style={{ display: 'flex' }}>
          <div style={green(42, 55, -0.03)}>{yearly}</div>
          <div style={{ ...green(16.67, 22), marginTop: u(24.5), marginLeft: u(2.33) }}>kr.</div>
        </div>
        <div style={{ ...green(10.67, 14), marginTop: u(-9.35) }}>om året</div>
      </div>
    </div>
  )
}

/** The tilt Satori can draw nearest to `deg`. Satori writes a transform's matrix to two decimals
 * but places the box by the exact angle, so a tilt whose sine has more decimals is drawn up to 2 px
 * off; one whose sine has two is drawn where it should be. The steps are about 0.57 degrees. */
const drawable = (deg: number) => (Math.asin(Math.round(Math.sin((deg * Math.PI) / 180) * 100) / 100) * 180) / Math.PI

/** The receipt in a block: its frame's top-left corner at (`x`, `y`) in the block's CSS pixels and
 * Figma's tilt `rot` (counter-clockwise) round it, as Figma's transform places it. It is drawn
 * tilted by `drawable(rot)` round its centre, which lands where Figma's does, so the step to a
 * drawable tilt moves its top and bottom by half as much each. */
function Tilted({ x, y, rot, width, height, children }: { x: number; y: number; rot: number; width: number; height: number; children: ReactNode }) {
  const a = (rot * Math.PI) / 180
  const cx = x + (Math.cos(a) * width) / 2 + (Math.sin(a) * height) / 2
  const cy = y - (Math.sin(a) * width) / 2 + (Math.cos(a) * height) / 2
  return (
    <div
      style={{
        display: 'flex',
        position: 'absolute',
        left: (cx - width / 2) * RETINA,
        top: (cy - height / 2) * RETINA,
        width: width * RETINA,
        height: height * RETINA,
        transform: `rotate(${-drawable(rot)}deg)`,
        transformOrigin: 'center',
      }}
    >
      {children}
    </div>
  )
}

const TITLE: CSSProperties = { fontWeight: 700, color: INK, letterSpacing: -0.77 * RETINA }
const BODY: CSSProperties = { fontFamily: ONEST, fontWeight: 400, color: ON_BLUE }

/** The text beside or over the receipt, as Figma words it for the bill. */
const bodyOf = (r: Parsed) =>
  r.bill === 'typical'
    ? `Her ses et gennemsnit af 5 elselskaber i ${r.area ?? 'dit område'}. Slå spareforslag til i appen, og se din egen besparelse i appen.`
    : `Sådan ser din egen regning ud hos ${r.company}. Se hele regningen i appen.`

/** The app's "Spareforslag" switch, off, at Figma's `scale` of the desktop's (14455:11447, 224 by
 * 40.59; the phone's 14455:11458 is 306 by 54). */
function Switch({ width, height, scale }: { width: number; height: number; scale: number }) {
  const u: Unit = (v) => v * RETINA
  const s = (v: number) => u(v * scale)
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: u(width),
        height: u(height),
        flexShrink: 0,
        paddingLeft: s(13.53),
        paddingRight: s(7.517),
        backgroundColor: SWITCH_CARD,
        borderRadius: s(13.53),
      }}
    >
      <div style={{ display: 'flex', fontFamily: dmSans(700, 12.7785 * scale), fontWeight: 700, fontSize: s(12.7785), color: INK }}>
        Spareforslag
      </div>
      <div style={{ display: 'flex', alignItems: 'center', width: s(42.094), height: s(25.557), paddingLeft: s(3.01), borderRadius: s(12.78), backgroundColor: SWITCH_TRACK }}>
        <div style={{ display: 'flex', width: s(19.537), height: s(19.537), borderRadius: s(9.77), backgroundColor: '#FFFFFF' }} />
      </div>
    </div>
  )
}

/** Mail 9's green "Se tilbuddet i appen" (14386:1342), part of the picture as Figma draws it. */
function Button() {
  const u: Unit = (v) => v * RETINA
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: u(224),
        height: u(52),
        flexShrink: 0,
        backgroundColor: BUTTON,
        borderRadius: u(20),
        fontFamily: ONEST_MEDIUM,
        fontWeight: 500,
        fontSize: u(16),
        lineHeight: `${u(20)}px`,
        color: INK,
      }}
    >
      Se tilbuddet i appen
    </div>
  )
}

/** Figma's 404.05, a row taller or shorter for each row more or fewer than Figma draws. */
const deskHeight = (r: Parsed) => 404.05 + ROW * rowsBeyondFigma(r)

/** A computer's block, 536 wide: the tilted receipt left, the text column right and centred, with
 * the switch under the typical receipt's text and mail 9's button under the own bill's. */
function Desk({ r }: { r: Parsed }) {
  const u: Unit = (v) => v * RETINA
  const height = deskHeight(r)
  const place = PLACEMENT[r.mail][r.bill].desk
  return (
    <div style={{ display: 'flex', position: 'relative', width: u(536), height: u(height), backgroundColor: BLUE, borderRadius: u(24) }}>
      <Tilted x={place.x} y={place.y} rot={place.rot} width={228} height={PAPER_HEIGHT + ROW * extraRows(r)}>
        <Receipt r={r} k={1} tilt={drawable(place.rot)} />
      </Tilted>
      <div
        style={{
          position: 'absolute',
          left: u(296),
          top: 0,
          width: u(224),
          height: u(height),
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <div style={{ ...TITLE, display: 'flex', flexDirection: 'column', fontFamily: dmSans(700, 22), fontSize: u(22), lineHeight: `${u(26)}px` }}>
          <div>Samme strøm,</div>
          <div>lavere pris</div>
        </div>
        <div style={{ ...BODY, display: 'flex', marginTop: u(16), fontSize: u(16), lineHeight: `${u(22)}px` }}>{bodyOf(r)}</div>
        {r.bill === 'typical' ? (
          <div style={{ display: 'flex', marginTop: u(16) }}>
            <Switch width={224} height={40.591} scale={1} />
          </div>
        ) : r.mail === 'newYear' ? (
          <div style={{ display: 'flex', marginTop: u(16) }}>
            <Button />
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** The phone's title as Figma sets it: one line over the own bill, two over the typical receipt. */
const phoneTitle = (bill: Bill) => (bill === 'typical' ? ['Samme strøm,', 'lavere pris'] : ['Samme strøm, lavere pris'])

/** A phone's block, 358 wide, laid out as Figma's auto layout (24 in, 28 on the left, 20 between):
 * the title and the text, which wraps to the lines it needs, centred over the tilted receipt, and
 * the switch under the typical receipt. Its height follows from the text, so it is not set here. */
function Mob({ r }: { r: Parsed }) {
  const u: Unit = (v) => v * RETINA
  const place = PLACEMENT[r.mail][r.bill].mob
  const frame = place.frame + ROW * PHONE_SCALE * rowsBeyondFigma(r)
  const a = (Math.abs(place.rot) * Math.PI) / 180
  const frameBox = frame * Math.cos(a) + 268 * Math.sin(a)
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: u(358),
        padding: `${u(24)}px ${u(24)}px ${u(24)}px ${u(28)}px`,
        backgroundColor: BLUE,
        borderRadius: u(24),
      }}
    >
      <div
        style={{
          ...TITLE,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          fontFamily: dmSans(700, 22),
          fontSize: u(22),
          lineHeight: `${u(26)}px`,
        }}
      >
        {phoneTitle(r.bill).map((line) => (
          <div key={line}>{line}</div>
        ))}
      </div>
      <div style={{ ...BODY, display: 'flex', justifyContent: 'center', textAlign: 'center', marginTop: u(16), fontSize: u(16), lineHeight: `${u(22)}px` }}>
        {bodyOf(r)}
      </div>
      <div style={{ display: 'flex', position: 'relative', marginTop: u(20), height: u(frameBox), flexShrink: 0 }}>
        <Tilted x={place.x - 28} y={0} rot={place.rot} width={268} height={frame}>
          <div style={{ display: 'flex', position: 'absolute', left: u(14), top: u(place.top) }}>
            <Receipt r={r} k={PHONE_SCALE} tilt={drawable(place.rot)} />
          </div>
        </Tilted>
      </div>
      {r.bill === 'typical' ? (
        <div style={{ display: 'flex', marginTop: u(20) }}>
          <Switch width={306} height={54} scale={54 / 40.591} />
        </div>
      ) : null}
    </div>
  )
}

/** The block of `mail` for `screen` and its size in image pixels (2x). The phone's height is left
 * out: Satori sizes the picture to the block, whose text wraps per member. Throws on values the
 * API did not send, before anything is drawn, so a broken contract is a failed picture, never a
 * wrong one. */
export function receiptPicture(
  mail: Mail,
  screen: Screen,
  bill: Bill,
  values: Values,
): { element: ReactElement; width: number; height: number | undefined } {
  const r = parse(mail, bill, values)
  if (screen === 'desk') return { element: <Desk r={r} />, width: 536 * RETINA, height: Math.round(deskHeight(r) * RETINA) }
  return { element: <Mob r={r} />, width: 358 * RETINA, height: undefined }
}

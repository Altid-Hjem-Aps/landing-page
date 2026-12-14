import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { ONEST, dmSans, type Weight } from './fonts'

// The blue block "Samme strøm, lavere pris" of the December gift mails (ed1, ed2) with the member's
// receipt, as a picture (Figma file cY3J3j3vgOdvNXOGZRWy6G: desktop 13097:159, phone 13097:344).
// Gmail's dark mode recolours a mail's HTML but never a picture, so the block that shows each
// member's own numbers is drawn here, per mail, at 2x. Every position, size and colour is Figma's;
// the receipt is placed in its own Figma pixels and the phone's is Figma's 240/228 scale of the
// desktop's. Amounts are right-aligned on Figma's columns, since their widths change per member. A
// row the company does not charge (Grøn strøm, Administration) is left out, and the rows under it
// move up. The grey circle Figma marks "Logo · jeres elselskab (flettes ind)" is left out: the API
// has no logo for the company. "Eksempel" under the saving is left out too, since the numbers are
// the member's own or the typical receipt, never an example.

/** Which receipt: the member's own bill (A) or the typical receipt of five companies (B). */
export type Bill = 'own' | 'typical'
export type Screen = 'desk' | 'mob'

/** The receipt's values from the Hjem API (POST /api/EnergiCampaign/receipt), formatted as the
 * mail prints them: "1.234", "3,8", "line-through" or "none", "table-row" or "none". */
export type Values = Readonly<Record<string, string>>

const INK = '#163223'
const GREY = '#6B6861'
const RED = '#CF3A3C'
const GREEN = '#2D914B'
const BLUE = '#A3D5FF'
/** Figma's body text on the blue block. */
const ON_BLUE = '#32534F'
const PAPER = '#FDFAF4'
const RULE = '#D5D3CB'

/** The picture is drawn at twice the CSS pixels the mail shows it at. */
const RETINA = 2
/** The phone draws the receipt at 240 Figma pixels wide, the desktop at 228. */
const PHONE_SCALE = 240 / 228

/** One row of the receipt, in Figma's row pitch. */
const ROW = 23.333
/** The receipt's paper without extra rows, and the height of its torn edge. */
const PAPER_HEIGHT = 325.39
const TOOTH = 6.393

const asset = (file: string) =>
  `data:image/png;base64,${readFileSync(path.join(process.cwd(), 'public/email/energi', file)).toString('base64')}`

let assets: { gift: string; emblem: string } | undefined
/** Figma's gift (13592:609) and Altid Energi's emblem, as the HTML mail used them. */
const pictures = () => (assets ??= { gift: asset('receipt-gift.png'), emblem: asset('altid-energi-emblem.png') })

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
  bill: Bill
  company: string
  rows: Row[]
  totalCompany: string
  totalAltid: string
  timesDearer: string
  yearly: string
}

function parse(bill: Bill, values: Values): Parsed {
  return {
    bill,
    company: need(values, 'company'),
    rows: rowsOf(values),
    totalCompany: need(values, 'total_company'),
    totalAltid: need(values, 'total_altid'),
    timesDearer: need(values, 'times_dearer'),
    yearly: need(values, 'yearly'),
  }
}

/** The Figma rows a receipt has beyond Figma's own five. */
const extraRows = (r: Parsed) => r.rows.length - 4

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

/** The receipt, Figma 13097:176, in its own Figma pixels times `k` (1 on a computer). */
function Receipt({ r, k }: { r: Parsed; k: number }) {
  const u: Unit = (v) => v * k * RETINA
  const t = { u, k }
  const shift = ROW * extraRows(r)
  const height = PAPER_HEIGHT + shift
  const { gift, emblem } = pictures()
  return (
    <div style={{ display: 'flex', position: 'relative', width: u(228), height: u(height) }}>
      <img alt="" src={paper(height)} width={u(228 + 32)} height={u(height + 32)} style={{ position: 'absolute', left: u(-16), top: u(-16) }} />
      <Text {...t} left={15} top={36.5} size={7.33} lh={10} weight={700} color={GREY} tracking={0.08}>
        PR. ÅR
      </Text>
      <Text {...t} center={121.17} top={36.5} size={7.33} lh={10} weight={700} color={INK}>
        {r.company}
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
          transform: 'rotate(-2.5deg)',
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
      <Saving u={u} k={k} top={209.33 + shift} label={r.bill === 'typical' ? 'Typisk sparer I ca.' : 'I sparer ca.'} yearly={r.yearly} />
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

/** "I sparer ca." and the saving: Figma's 42 px number with "kr." on its baseline and "om året"
 * under, right-aligned at 215. The label keeps its Figma place on the number's last line and
 * wraps when a wide number reaches it. */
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
      <div
        style={{
          display: 'flex',
          flexShrink: 1,
          marginTop: u(32),
          paddingRight: u(8),
          fontFamily: dmSans(700, 10.67 * k),
          fontWeight: 700,
          fontSize: u(10.67),
          lineHeight: `${u(14)}px`,
          color: INK,
        }}
      >
        {label}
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

const TITLE: CSSProperties = { fontWeight: 700, color: INK, letterSpacing: -0.77 * RETINA }
const BODY: CSSProperties = { fontFamily: ONEST, fontWeight: 400, color: ON_BLUE }

/** The text beside the receipt, as Figma words it for the bill. */
const bodyOf = (r: Parsed) =>
  r.bill === 'typical'
    ? 'Sådan ser regningen typisk ud for et hus.'
    : `Sådan ser jeres egen regning ud hos ${r.company}. Se hele regningen i appen.`

/** Figma's 404.1, one row taller for each optional row. */
const deskHeight = (r: Parsed) => 404.1 + ROW * extraRows(r)

/** A computer's block: receipt left, text right and centred, 536 wide (13097:159). */
function Desk({ r }: { r: Parsed }) {
  const u: Unit = (v) => v * RETINA
  const height = deskHeight(r)
  return (
    <div style={{ display: 'flex', position: 'relative', width: u(536), height: u(height), backgroundColor: BLUE, borderRadius: u(24) }}>
      <div style={{ display: 'flex', position: 'absolute', left: u(22), top: u(28.7) }}>
        <Receipt r={r} k={1} />
      </div>
      <div style={{ position: 'absolute', left: u(296), top: 0, width: u(224), height: u(height), display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ ...TITLE, display: 'flex', flexDirection: 'column', fontFamily: dmSans(700, 22), fontSize: u(22), lineHeight: `${u(26.4)}px` }}>
          <div>Samme strøm,</div>
          <div>lavere pris</div>
        </div>
        <div style={{ ...BODY, display: 'flex', marginTop: u(13.5), fontSize: u(16), lineHeight: `${u(22.4)}px` }}>{bodyOf(r)}</div>
      </div>
    </div>
  )
}

/** Lines the phone keeps for the text, so the picture's height is known before it is drawn: the
 * own bill's three, as Figma, which hold the longest company the API names ("Energi Danmark"), and
 * the typical receipt's two. A fourth line would still fit in the gaps above and below. */
const phoneLines = (bill: Bill) => (bill === 'typical' ? 2 : 3)

/** The phone's block from the top: title, the text's lines, the receipt and Figma's 64 under it. */
function mobLayout(r: Parsed) {
  const bodyHeight = 22.4 * phoneLines(r.bill)
  const receiptTop = 65 + bodyHeight + 20
  return { bodyHeight, receiptTop, height: receiptTop + (PAPER_HEIGHT + ROW * extraRows(r)) * PHONE_SCALE + 64 }
}

/** A phone's block: the text centred over the receipt, 358 wide (13097:344). */
function Mob({ r }: { r: Parsed }) {
  const u: Unit = (v) => v * RETINA
  const { bodyHeight, receiptTop, height } = mobLayout(r)
  return (
    <div style={{ display: 'flex', position: 'relative', width: u(358), height: u(height), backgroundColor: BLUE, borderRadius: u(24) }}>
      <div style={{ ...TITLE, position: 'absolute', left: u(28), top: u(24), width: u(306), display: 'flex', justifyContent: 'center', fontFamily: dmSans(700, 22), fontSize: u(22), lineHeight: `${u(26.4)}px` }}>
        Samme strøm, lavere pris
      </div>
      <div style={{ position: 'absolute', left: u(28), top: u(65), width: u(306), height: u(bodyHeight), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ ...BODY, display: 'flex', textAlign: 'center', fontSize: u(16), lineHeight: `${u(22.4)}px` }}>{bodyOf(r)}</div>
      </div>
      <div style={{ display: 'flex', position: 'absolute', left: u(61), top: u(receiptTop) }}>
        <Receipt r={r} k={PHONE_SCALE} />
      </div>
    </div>
  )
}

/** The block for `screen` and its size in image pixels (2x). Throws on values the API did not
 * send, before anything is drawn, so a broken contract is a failed picture, never a wrong one. */
export function receiptPicture(screen: Screen, bill: Bill, values: Values): { element: ReactElement; width: number; height: number } {
  const r = parse(bill, values)
  if (screen === 'desk') return { element: <Desk r={r} />, width: 536 * RETINA, height: Math.round(deskHeight(r) * RETINA) }
  return { element: <Mob r={r} />, width: 358 * RETINA, height: Math.round(mobLayout(r).height * RETINA) }
}

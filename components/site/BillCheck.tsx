'use client'

import { useEffect, useId, useRef, useState, type DragEvent } from 'react'
import StoreBadges from '@/components/StoreBadges'
import { readBill } from '@/lib/bill-reader'
import { countEvent } from '@/lib/count'
import PRISER from '@/lib/regningstjek-priser.json'
import { beregn, tal, tjek, type Priser, type Tjek } from '@/lib/regningstjek'
import { BILL_CHECK, DECEMBER_PAGE } from './copy'
import GetAppButton from './GetAppButton'
import { StepPhoto } from './Steps'
import { useDecemberOn } from './useDecemberOffer'

// The bill check on the December page (Thor 5 Dec 2026): Altid Energi's own bill check and
// calculator, as simple as theirs, rebuilt so the bill is read on the visitor's own device and
// never uploaded or kept, in Altid Hjem's look. The calculator: the consumption slider, the
// company and the product. A bill read (lib/bill-reader.ts, lib/regningstjek.ts, the
// tested prototype's) fills the calculator in and opens it on the result: a year with the company
// against a year with Altid Energi. Where Altid Energi does not come out cheaper, it says so.
// Thor 6 Dec 2026: beside the upload the step guide's table photo with the app's saving in the
// phone; a bill read, or "Beregn manuelt" under the upload, puts the calculator in its place.
// Under the result the store buttons and, until 31 December, Altid Energi's own sign-up form.
// There is no route to a person: everything happens on the page.

const priser = PRISER as Priser
const firms = priser.selskaber.filter((c) => c.name !== 'Altid Energi').sort((a, b) => a.name.localeCompare(b.name, 'da'))
const KR = new Intl.NumberFormat('da-DK')
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key])
/** "2026-12-05" as "5.12.2026". */
const danishDate = (iso: string) => iso.split('-').reverse().map(Number).join('.')
const SLIDER_MAX = 20000
/** Altid Energi's subscription steps in the price file stop at 50.000 kWh a year. */
const KWH_MAX = 50000
const TICKS = [0, 5000, 10000, 15000, 20000]

type Status = { kind: 'idle' } | { kind: 'reading' } | { kind: 'failed' } | { kind: 'customer' }
type Note = { text: string; guess?: boolean } | null

/** One note under a field: Signal green for what was read, Honey for what was guessed. */
function NoteLine({ note }: { note: Note }) {
  return note ? <p className={note.guess ? 'bc-note bc-guess' : 'bc-note'}>{note.text}</p> : null
}

/** Less than a small flat uses in a year: a monthly or period figure read as a year. */
const KWH_MIN = 500
/** A yearly consumption from the bill or the period answer outside what a home uses (above the
 * price file's last step, or below a small flat's year) is taken as misread, not shown as a saving. */
const plausibleYear = (kwh: number | null) => (kwh !== null && kwh >= KWH_MIN && kwh <= KWH_MAX ? kwh : null)

/** What the visitor can set by hand: the consumption, and the company with its product. */
type Field = 'kwh' | 'firm'

export default function BillCheck({ serverSeconds }: { serverSeconds: number }) {
  const december = useDecemberOn(serverSeconds)
  const file = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [over, setOver] = useState(false)
  // The yearly consumption: null until it is known (a bill read without its period, or with none).
  const [kwh, setKwh] = useState<number | null>(5000)
  // What the visitor is typing in the consumption field, formatted again when they leave it.
  const [kwhDraft, setKwhDraft] = useState<string | null>(null)
  const [company, setCompany] = useState('')
  const [product, setProduct] = useState('')
  const [notes, setNotes] = useState<{
    company: Note
    product: Note
    kwh: Note
  }>({ company: null, product: null, kwh: null })
  // A consumption read off the bill without its period: the visitor says how long it covers.
  const [askPeriod, setAskPeriod] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const calc = useRef<HTMLDivElement>(null)
  const calcId = useId()
  // Bumped when the calculator opens (a bill read, or by hand): it then comes into view.
  const [shown, setShown] = useState(0)
  // What the visitor sets by hand while a bill is being read: the reading, which can take
  // seconds, then fills in only the rest and leaves what they chose.
  const edited = useRef(new Set<Field>())
  // The app's saving screen: with its 3-month sticker until 31 December, the first month free after.
  const phone = december ? DECEMBER_PAGE.secondScreens[0] : DECEMBER_PAGE.standingSaving

  const firm = firms.find((c) => c.name === company)
  const chosen = firm?.products.find((p) => p.name === product)
  const result = chosen && kwh !== null && kwh >= 100 ? beregn(chosen, kwh, priser) : null
  const preset = BILL_CHECK.presets.find((p) => p.kwh === kwh)
  const reading = status.kind === 'reading'

  // After React has shown the calculator, not before. On a computer it is beside the upload and
  // usually in view already; on a phone it is under the upload.
  useEffect(() => {
    const el = calc.current
    if (!shown || !el) return
    const top = el.getBoundingClientRect().top
    if (top >= 0 && top < window.innerHeight * 0.5) return
    el.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [shown])

  function openCalculator() {
    setOpen(true)
    setShown((n) => n + 1)
  }

  /** A consumption chosen by hand: the slider, a home or the field. */
  function setUsage(value: number) {
    edited.current.add('kwh')
    setKwh(Math.max(0, Math.min(KWH_MAX, Math.round(value))))
    setAskPeriod(null)
    setNotes((n) => ({ ...n, kwh: null }))
  }

  /** Nothing from an earlier bill may stay beside a new reading. */
  function clearBill() {
    setCompany('')
    setProduct('')
    setKwh(null)
    setKwhDraft(null)
    setAskPeriod(null)
    setNotes({ company: null, product: null, kwh: null })
  }

  /** The bill's company, product and consumption, except what the visitor set by hand meanwhile. */
  function applyBill(t: Tjek, keep: Set<Field>) {
    if (!keep.has('firm')) {
      setCompany(t.selskab ?? '')
      // No product read (or one we cannot price): the visitor picks it, nothing is guessed silently.
      setProduct(t.produkt ?? '')
      setNotes((n) => ({
        ...n,
        company: t.selskab ? null : { text: BILL_CHECK.companyMissing, guess: true },
        product: !t.selskab ? null : !t.produkt ? { text: BILL_CHECK.productMissing, guess: true } : t.produktGaet ? { text: BILL_CHECK.productGuess, guess: true } : null,
      }))
    }
    if (keep.has('kwh')) return
    setAskPeriod(null)
    const year = plausibleYear(t.aarsKwh)
    setNotes((n) => ({
      ...n,
      kwh: year
        ? t.aarUsikker
          ? // The bill's yearly figure did not fit its own period: the year is the period's, said as a guess.
            { text: fill(BILL_CHECK.yearUnsure, { kwh: KR.format(t.periodeKwh as number), days: String(t.periode?.dage) }), guess: true }
          : {
              text:
                t.kilde === 'regning'
                  ? BILL_CHECK.yearOnBill
                  : fill(BILL_CHECK.yearFromPeriod, {
                      kwh: KR.format(t.periodeKwh as number),
                      days: String(t.periode?.dage),
                    }),
            }
        : t.aarsKwh
          ? { text: BILL_CHECK.kwhOff, guess: true }
          : t.periodeKwh
            ? null
            : { text: BILL_CHECK.kwhMissing, guess: true },
    }))
    // No year on the bill: no result until the visitor answers the period question or sets it.
    setKwh(year)
    if (!t.aarsKwh && t.periodeKwh) setAskPeriod(t.periodeKwh)
  }

  async function read(picked: File) {
    if (reading) return
    clearBill()
    edited.current = new Set()
    setStatus({ kind: 'reading' })
    try {
      const t = tjek(await readBill(picked, priser), priser)
      if (t.alleredeKunde) {
        countEvent('Bill Check Used', { result: 'customer' })
        setStatus({ kind: 'customer' })
        return
      }
      countEvent('Bill Check Used', { result: 'read' })
      setStatus({ kind: 'idle' })
      applyBill(t, edited.current)
      openCalculator()
    } catch (e) {
      // Not read: say so, and open the calculator to set it by hand.
      console.error('The bill could not be read', e)
      countEvent('Bill Check Used', { result: 'failed' })
      setStatus({ kind: 'failed' })
      openCalculator()
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    const dropped = e.dataTransfer.files[0]
    if (dropped) void read(dropped)
  }

  return (
    <section id="regningstjek" data-b="billcheck" className="sec bc" aria-labelledby="bc-title">
      <div className="bc-top" data-open={open ? 'true' : undefined}>
        <div className="bc-upload">
          <h2 id="bc-title" className="t-h2 bc-title">
            {BILL_CHECK.title}
          </h2>
          <p className="t-body bc-body">{BILL_CHECK.body}</p>
          <div
            className="bc-drop"
            data-over={over ? 'true' : undefined}
            data-reading={reading ? 'true' : undefined}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
          >
            <div className="bc-drop-zone">
              <span className="bc-drop-icon" aria-hidden="true">
                <svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 4H9a3 3 0 0 0-3 3v18a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3V11z" />
                  <path d="M19 4v7h7" />
                  <path d="M11 17h10M11 21.5h6" />
                </svg>
                <span className="bc-drop-badge">
                  <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 12.5V3.5M4.5 7L8 3.5 11.5 7" />
                  </svg>
                </span>
              </span>
              <button type="button" className="bc-pick" aria-disabled={reading} onClick={() => !reading && file.current?.click()}>
                {reading ? <span className="bc-spin" aria-hidden="true" /> : null}
                {BILL_CHECK.pick}
              </button>
              <p className="bc-drop-hint">
                <span className="bc-drop-drag">{BILL_CHECK.drop} </span>
                {BILL_CHECK.formats}
              </p>
            </div>
            <input
              ref={file}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
              className="sr-only"
              tabIndex={-1}
              aria-label={BILL_CHECK.pick}
              onChange={(e) => {
                const picked = e.target.files?.[0]
                e.target.value = ''
                if (picked) void read(picked)
              }}
            />
            <ul className="bc-trust">
              {BILL_CHECK.trust.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <div className="bc-status" aria-live="polite" data-amp-mask>
            {status.kind === 'reading' ? (
              <p>{BILL_CHECK.reading}</p>
            ) : status.kind === 'failed' ? (
              <p className="bc-error">{BILL_CHECK.failed}</p>
            ) : status.kind === 'customer' ? (
              <p>{BILL_CHECK.altidCustomer}</p>
            ) : null}
          </div>
          <p className="bc-manual">
            <span>{BILL_CHECK.noBill}</span>{' '}
            <button
              type="button"
              className="bc-open"
              aria-expanded={open}
              aria-controls={calcId}
              onClick={() => {
                if (!open) countEvent('Bill Check Used', { result: 'manual' })
                openCalculator()
              }}
            >
              {BILL_CHECK.open}
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </p>
          <p className="bc-privacy">{BILL_CHECK.privacy}</p>
        </div>
        <div className="bc-figure">
          <div className="bc-photo" hidden={open}>
            <StepPhoto step={{ ...BILL_CHECK.photo, screens: [phone.src] }} slot="bill" alt={`${BILL_CHECK.photoAlt} ${phone.alt}`} sizes="(max-width: 899px) 140vw, 820px" quality={75} />
          </div>
          {/* data-amp-mask: what the calculator shows comes from the visitor's bill, so analytics never
              read its text (Amplitude's click capture masks everything inside it). */}
          <div ref={calc} id={calcId} className="bc-calc" hidden={!open} data-amp-mask>
            <div className="bc-usage">
              <label className="bc-preset">
                <span className="sr-only">{BILL_CHECK.usage}</span>
                <select value={preset ? String(preset.kwh) : ''} onChange={(e) => setUsage(Number(e.target.value))}>
                  <option value="" disabled>
                    {BILL_CHECK.usage}
                  </option>
                  {BILL_CHECK.presets.map((p) => (
                    <option key={p.kwh} value={p.kwh}>
                      {p.label} · {KR.format(p.kwh)} kWh
                    </option>
                  ))}
                </select>
              </label>
              <label className="bc-yearly">
                <span>{BILL_CHECK.yearly}:</span>
                {/* Text, not a number field, so it shows 5.000 the Danish way. While typing it keeps what
                is typed, read as a Danish number; leaving it formats it again. */}
                <input
                  type="text"
                  inputMode="numeric"
                  value={kwhDraft ?? (kwh === null ? '' : KR.format(kwh))}
                  onChange={(e) => {
                    const typed = tal(e.target.value)
                    // Above the last step the field says the 50.000 it prices, at once.
                    setKwhDraft(typed > KWH_MAX ? KR.format(KWH_MAX) : e.target.value)
                    if (Number.isFinite(typed)) setUsage(typed)
                  }}
                  onBlur={() => setKwhDraft(null)}
                />
                <span>kWh</span>
              </label>
            </div>
            <input
              type="range"
              className="bc-slider"
              min={0}
              max={SLIDER_MAX}
              step={100}
              value={Math.min(kwh ?? 0, SLIDER_MAX)}
              aria-label={`${BILL_CHECK.yearly} (kWh)`}
              aria-valuetext={kwh === null ? BILL_CHECK.usage : `${KR.format(kwh)} kWh`}
              style={
                {
                  '--fill': `${(Math.min(kwh ?? 0, SLIDER_MAX) / SLIDER_MAX) * 100}%`,
                } as React.CSSProperties
              }
              onChange={(e) => {
                setKwhDraft(null)
                setUsage(Number(e.target.value))
              }}
            />
            <p className="bc-ticks" aria-hidden="true">
              {TICKS.map((t) => (
                <span key={t}>{KR.format(t)} kWh</span>
              ))}
            </p>
            {askPeriod !== null ? (
              <p className="bc-note bc-guess">
                {fill(BILL_CHECK.periodQuestion, { kwh: KR.format(askPeriod) })}{' '}
                <span className="bc-chips">
                  {BILL_CHECK.periods.map((p) => (
                    <button
                      key={p.months}
                      type="button"
                      onClick={() => {
                        const year = plausibleYear(Math.round((askPeriod * 12) / p.months))
                        edited.current.add('kwh')
                        setKwh(year)
                        setNotes((n) => ({
                          ...n,
                          kwh: year
                            ? {
                                text: fill(BILL_CHECK.yearFromAnswer, {
                                  kwh: KR.format(askPeriod),
                                  period: p.label,
                                }),
                              }
                            : { text: BILL_CHECK.kwhOff, guess: true },
                        }))
                        setAskPeriod(null)
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </span>
              </p>
            ) : (
              <NoteLine note={notes.kwh} />
            )}

            <div className="bc-selects">
              <label className="bc-select">
                <span className="sr-only">{BILL_CHECK.company}</span>
                <select
                  value={company}
                  onChange={(e) => {
                    edited.current.add('firm')
                    setCompany(e.target.value)
                    setProduct(firms.find((c) => c.name === e.target.value)?.products[0]?.name ?? '')
                    setNotes((n) => ({ ...n, company: null, product: null }))
                  }}
                >
                  <option value="">{BILL_CHECK.company}</option>
                  {firms.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bc-select">
                <span className="sr-only">{BILL_CHECK.product}</span>
                <select
                  value={product}
                  disabled={!firm}
                  onChange={(e) => {
                    edited.current.add('firm')
                    setProduct(e.target.value)
                    setNotes((n) => ({ ...n, product: null }))
                  }}
                >
                  {firm && product ? null : (
                    <option value="" disabled={!!firm}>
                      {BILL_CHECK.product}
                    </option>
                  )}
                  {firm?.products.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <NoteLine note={notes.company} />
            <NoteLine note={notes.product} />

            {/* Only the bottom line is announced, not the whole table on every step of the slider. */}
            <div className="bc-result">
              {result && firm ? (
                <table className="bc-table">
                  <thead>
                    <tr>
                      <th scope="col">{BILL_CHECK.table.perYear}</th>
                      <th scope="col">{firm.name}</th>
                      <th scope="col">Altid Energi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        [BILL_CHECK.table.surcharge, result.dem.tillaeg, result.altid.tillaeg],
                        [BILL_CHECK.table.trading, result.dem.handel, result.altid.handel],
                        [BILL_CHECK.table.payment, result.dem.betaling, result.altid.betaling],
                        [BILL_CHECK.table.subscription, result.dem.abonnement, result.altid.abonnement],
                      ] as const
                    ).map(([label, theirs, ours]) => (
                      <tr key={label}>
                        <th scope="row">{label}</th>
                        <td>{theirs > ours ? <s>{KR.format(theirs)} kr.</s> : `${KR.format(theirs)} kr.`}</td>
                        <td>{KR.format(ours)} kr.</td>
                      </tr>
                    ))}
                    <tr>
                      <th scope="row">{BILL_CHECK.table.power}</th>
                      <td colSpan={2} className="bc-same">
                        {BILL_CHECK.table.same}
                      </td>
                    </tr>
                    <tr className="bc-total">
                      <th scope="row">{BILL_CHECK.table.total}</th>
                      <td>{KR.format(result.dem.iAlt)} kr.</td>
                      <td>{KR.format(result.altid.iAlt)} kr.</td>
                    </tr>
                  </tbody>
                </table>
              ) : null}
              <div aria-live="polite">
                {result && firm ? (
                  result.besparelse > 0 ? (
                    <p className="bc-save">
                      <span>{BILL_CHECK.saving}</span>
                      <b>
                        {KR.format(result.besparelse)}
                        <small>
                          {' '}
                          {BILL_CHECK.perYearUnit}
                        </small>
                      </b>
                    </p>
                  ) : (
                    <p className="bc-honest">{fill(BILL_CHECK.notCheaper, { company: firm.name })}</p>
                  )
                ) : (
                  <p className="bc-prompt">{firm ? BILL_CHECK.usagePrompt : BILL_CHECK.prompt}</p>
                )}
              </div>
            </div>

            <p className="bc-get">{december ? BILL_CHECK.getApp : BILL_CHECK.getAppStanding}</p>
            <div className="bc-stores">
              <StoreBadges position="calculator" variant="cream" size="lg" className="store-row" motion qr />
              <GetAppButton position="calculator" />
            </div>
            {december ? (
              <p className="bc-direct">
                {DECEMBER_PAGE.direct.question}{' '}
                <a href={DECEMBER_PAGE.direct.href} onClick={() => countEvent('Direct Signup Clicked', { position: 'calculator' })}>
                  {DECEMBER_PAGE.direct.link}
                </a>
              </p>
            ) : null}

            <p className="bc-credit">
              {BILL_CHECK.thirdParty}{' '}
              <a href={BILL_CHECK.stromligning.href} target="_blank" rel="noopener noreferrer">
                {BILL_CHECK.stromligning.label}
              </a>
            </p>
            <p className="bc-source">{fill(BILL_CHECK.source, { date: danishDate(priser.dato) })}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

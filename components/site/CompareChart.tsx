'use client'

import { useState } from 'react'
import { type Prices, consumption, EV_KWH, HEAT_PUMP_KWH, HOMES, type HomeKwh } from '@/lib/elselskaber'
import { DECEMBER_PAGE } from './copy'

const copy = DECEMBER_PAGE.compare
const kwhText = (kwh: number) => kwh.toLocaleString('da-DK')
const kr = (n: number) => `${Math.round(n).toLocaleString('da-DK')} kr.`
// The tallest bar, in px, as on altidenergi.dk.
const BAR_MAX = 300

/** How much dearer a price is than the lowest, as the chart's tag says it ("1,7x dyrere"), or
 *  nothing when it is the lowest or within a tenth of it. */
export function dearerTag(price: number, lowest: number): string | null {
  const times = price / lowest
  if (times > 1.1) return `${times.toFixed(1).replace('.', ',')}x ${copy.dearer}`
  if (times > 1) return copy.slightly
  return null
}

// The comparison's choices and chart (DecemberCompare): the home, an electric car and a heat
// pump; the six companies by price, upright bars on a computer and lying bars on a phone, where
// the homes are a menu (all as on altidenergi.dk).
export default function CompareChart({ prices }: { prices: Prices }) {
  const [home, setHome] = useState<HomeKwh>(HOMES[0].kwh)
  const [ev, setEv] = useState(false)
  const [heatPump, setHeatPump] = useState(false)
  const kwh = consumption(home, ev, heatPump)
  const rows = [...prices[kwh]].sort((a, b) => a.price - b.price)
  const lowest = rows[0].price
  const highest = rows[rows.length - 1].price

  return (
    <div className="cmp-chart">
      <div className="cmp-homes" role="radiogroup" aria-label={copy.homeChoice}>
        {HOMES.map((h) => (
          <label key={h.kwh} className="cmp-home" data-on={home === h.kwh}>
            <input type="radio" name="cmp-home" value={h.kwh} checked={home === h.kwh} onChange={() => setHome(h.kwh)} />
            <b>{h.name}</b>
            <i>{kwhText(h.kwh)} kWh/år</i>
          </label>
        ))}
      </div>
      <div className="cmp-menu">
        <select aria-label={copy.homeChoice} value={home} onChange={(e) => setHome(Number(e.target.value) as HomeKwh)}>
          {HOMES.map((h) => (
            <option key={h.kwh} value={h.kwh}>
              {h.name} ({kwhText(h.kwh)} kWh)
            </option>
          ))}
        </select>
      </div>
      <div className="cmp-adds">
        <label className="cmp-add">
          <input type="checkbox" checked={ev} onChange={(e) => setEv(e.target.checked)} />
          <span className="cmp-switch" aria-hidden="true" />
          <span className="cmp-add-name">{copy.ev}</span>
          <span className="cmp-add-kwh">(+{kwhText(EV_KWH)} kWh/år)</span>
        </label>
        <label className="cmp-add">
          <input type="checkbox" checked={heatPump} onChange={(e) => setHeatPump(e.target.checked)} />
          <span className="cmp-switch" aria-hidden="true" />
          <span className="cmp-add-name">{copy.heatPump}</span>
          <span className="cmp-add-kwh">(+{kwhText(HEAT_PUMP_KWH[home])} kWh/år)</span>
        </label>
      </div>
      <p className="cmp-total" aria-live="polite">
        {copy.total} {kwhText(kwh)} kWh/år
      </p>

      <div className="cmp-graph">
        <div className="cmp-unit">{copy.perYear}</div>
        <ol className="cmp-bars">
          {rows.map((row) => {
            const tag = dearerTag(row.price, lowest)
            return (
              <li key={row.slug} className="cmp-bar" data-ours={row.ours}>
                {tag ? <span className="cmp-tag">{tag}</span> : null}
                <span className="cmp-price">{kr(row.price)}</span>
                <span className="cmp-col" style={{ height: `${Math.max(8, (row.price / highest) * BAR_MAX)}px` }} />
                <span className="cmp-name">{row.name}</span>
                <span className="cmp-product">{row.product}</span>
              </li>
            )
          })}
        </ol>
        <ol className="cmp-rows">
          {rows.map((row) => {
            const tag = dearerTag(row.price, lowest)
            return (
              <li key={row.slug} className="cmp-row" data-ours={row.ours}>
                <div className="cmp-row-top">
                  <div className="cmp-row-who">
                    <span className="cmp-name">{row.name}</span>
                    <span className="cmp-product">{row.product}</span>
                  </div>
                  <div className="cmp-row-what">
                    {tag ? <span className="cmp-tag">{tag}</span> : null}
                    <span className="cmp-price">{kr(row.price)}</span>
                  </div>
                </div>
                <div className="cmp-track">
                  <span className="cmp-fill" style={{ width: `${Math.max(3, (row.price / highest) * 100)}%` }} />
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

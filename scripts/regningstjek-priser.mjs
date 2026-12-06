// Builds lib/regningstjek-priser.json, the price snapshot behind the December page's bill check
// (lib/regningstjek.ts, components/site/BillCheck.tsx), from Altid Energi's public price file,
// which comes from Strømligning: https://altidenergi.dk/wp-content/companies_data.json
//
//   curl -o /tmp/companies_data.json https://altidenergi.dk/wp-content/companies_data.json
//   node scripts/regningstjek-priser.mjs /tmp/companies_data.json 2026-12-06T12:00:00+01:00
//
// One row per variable product: the company's surcharge and trading cost per kWh, subscription
// and Betalingsservice fee, as they stand on the given date for a customer who already has the
// product. Amounts in the file are without VAT; we keep them so and add 25 % when we show them.
//
// A surcharge that changes at one yearly consumption (OK El Højt Forbrug and Energi Fyn FleksibEl
// højt forbrug: nothing up to 15.000 kWh a year, a surcharge on the part above) is kept as
// tillaeg for the part up to that consumption and tillaegOver for the part above it.
//
// What we leave out, because our numbers cannot price it right. Each company lists the names of
// its left-out products in "udeladt", so the bill check asks for the product instead of guessing
// another one when a bill names one of them:
// - Time-limited offers (intro, kampagne, Black Week(s), tilbud) and products with a negative
//   subscription: a discount would make the company look cheaper than it is after the offer.
// - Products whose other prices or fees depend on how much is used, such as ENLY's Lejlighed and
//   Hus: flat-rate bundles where the monthly fee of 311.20 or 631.20 kr. also pays for the power,
//   tax and grid up to a yearly amount, so they cannot be compared on surcharge and subscription.
// - Products sold by a band of monthly consumption that stands only in their name (Osmund Energi
//   "Rolig 210 – 500 kWh/md."): their fee depends on the use, which the file does not say. They
//   are listed in "udeladt" by the name without the band ("Rolig").
// - A product whose surcharge and trading cost come to more than 1 kr. per kWh, as implausible.
import fs from 'node:fs'

const [file, when] = process.argv.slice(2)
if (!file || !when) throw new Error('usage: node scripts/regningstjek-priser.mjs <companies_data.json> <ISO date and time>')
const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
const day = Date.parse(when)
if (Number.isNaN(day)) throw new Error(`not a date: ${when}`)

const CAMPAIGN = /intro|kampagne|black\s*weeks?|tilbud/i
const BAND = /\s*\d[\d.]*\s*[–-]\s*\d[\d.]*\s*kWh.*$/i
const MAX_PER_KWH = 1

// A row applies on the day when its dates include the day. Rows with toPeriodMonths are the first
// months of a new agreement (an intro price), so we take the price that follows them. Rows with
// agreementFrom are terms for agreements signed after a date (Energi Fyn SpotEL from 14 Oct 2026);
// someone with a bill most likely signed before, so we keep the rows with agreementTo instead.
const live = (x) => (!x.fromDate || Date.parse(x.fromDate) <= day) && (!x.toDate || day < Date.parse(x.toDate))
const current = (x) => live(x) && x.enabled !== false && !('toPeriodMonths' in x) && !('agreementFrom' in x)
const byConsumption = (x) => 'fromConsumption' in x || 'toConsumption' in x

// A price row that holds for some hours of the day only (Modstrøm SpotEl and Premium: 17 to 20 is
// dearer) counts by its share of the day's 24 hours, as for a flat use over the day.
const hourShare = (x) => {
  if (x.fromHour === undefined && x.toHour === undefined) return 1
  if (!(Number.isInteger(x.fromHour) && Number.isInteger(x.toHour) && x.fromHour <= x.toHour)) throw new Error(`unknown hours on ${x.name}: ${x.fromHour}-${x.toHour}`)
  return (x.toHour - x.fromHour + 1) / 24
}
// Each price row counts once: trading cost if its name says so ("Handelstillæg" and
// "Omkostningstillæg" are trading costs, not surcharges), else surcharge if its name says
// "tillæg". Other rows (the spot price, which has no amount, green certificates, the regulator's
// fee) are not counted. HomeCharge marks its surcharge "variable" too, so that flag does not tell.
const kind = (x) => (x.amount == null || /^spotpris$/i.test(x.name) ? null : /handel|omkostning/i.test(x.name) ? 'handel' : /tillæg/i.test(x.name) ? 'tillaeg' : null)
const perKwh = (prices, k) => prices.filter((x) => kind(x) === k).reduce((s, x) => s + (x.amount || 0) * hourShare(x), 0)

const PER_YEAR = { daily: 365, monthly: 12, quarterly: 4, yearly: 1 }
// A fee's amount a year, by how often it is paid. A fee of 0 is 0 however often it is paid.
const perYear = (f) => {
  if (!f || !f.amount) return 0
  const n = f.paymentsPerYear || PER_YEAR[f.frequency]
  if (!n) throw new Error(`unknown frequency on ${f.name}: ${f.frequency}`)
  return f.amount * n
}
const perMonth = (f) => perYear(f) / 12

// One yearly consumption where only the surcharge changes, or null when nothing depends on the
// use. Anything else that depends on the use (the spot price, a fee, two thresholds) cannot be
// priced, and the product is left out.
const threshold = (prices, fees) => {
  const rows = [...prices, ...fees].filter(byConsumption)
  if (!rows.length) return null
  const t = new Set(rows.map((x) => x.fromConsumption ?? x.toConsumption))
  const ok = t.size === 1 && rows.every((x) => prices.includes(x) && kind(x) === 'tillaeg' && !('fromConsumption' in x && 'toConsumption' in x))
  return ok ? [...t][0] : undefined
}

const out = []
const dropped = []
for (const c of raw) {
  const products = []
  const udeladt = new Set()
  const leaveOut = (p, why, look = p.name) => {
    dropped.push(`${c.name} | ${p.name}: ${why}`)
    udeladt.add(look)
  }
  for (const p of c.products || []) {
    if (p.productType !== 'variable') continue
    const prices = (p.prices || []).filter(current)
    const fees = (p.fees || []).filter((f) => live(f) && !('agreementFrom' in f))
    const subsAll = fees.filter((f) => f.feeType === 'subscription')
    if (CAMPAIGN.test(p.name)) {
      leaveOut(p, 'time-limited offer')
      continue
    }
    if (subsAll.some((f) => f.amount < 0 && !f.optional)) {
      leaveOut(p, 'negative subscription')
      continue
    }
    if (BAND.test(p.name)) {
      leaveOut(p, 'sold by a band of consumption', p.name.replace(BAND, ''))
      continue
    }
    const fra = threshold(prices, fees)
    if (fra === undefined) {
      leaveOut(p, 'prices by consumption')
      continue
    }
    const subs = subsAll.filter((f) => !('toPeriodMonths' in f))
    // Altid Energi's subscription goes up in steps by yearly consumption; every other subscription
    // fee is summed (Abonnement, Netadministration, Månedsafregning), except optional ones and the
    // fee per extra address.
    const trin = subs.filter((f) => 'fromYearlyConsumption' in f || 'toYearlyConsumption' in f).sort((a, b) => (a.fromYearlyConsumption || 0) - (b.fromYearlyConsumption || 0))
    const faste = subs.filter((f) => !trin.includes(f) && !f.optional && !/valgfri/i.test(f.name) && !('fromMeteringPoints' in f))
    const bs = fees.find((f) => f.feeType === 'payment' && /betalingsservice/i.test(f.name))
    // Below the threshold: the rows without one and those up to it; above: those without and those from it.
    const under = prices.filter((x) => !('fromConsumption' in x))
    const over = prices.filter((x) => !('toConsumption' in x))
    const tillaeg = +perKwh(under, 'tillaeg').toFixed(6)
    const tillaegOver = fra === null ? null : { fra, tillaeg: +perKwh(over, 'tillaeg').toFixed(6) }
    const handel = +perKwh(prices, 'handel').toFixed(6)
    if (Math.max(tillaeg, tillaegOver?.tillaeg ?? 0) + handel > MAX_PER_KWH) {
      leaveOut(p, `${tillaeg + handel} kr. per kWh is implausible`)
      continue
    }
    products.push({
      id: p.id,
      name: p.name,
      tillaeg, // kr. per kWh, no VAT (up to tillaegOver.fra kWh a year when there is one)
      tillaegOver, // { fra: kWh a year, tillaeg: kr. per kWh above it, no VAT } or null
      handel, // kr. per kWh, no VAT
      abonnement: +(trin.length ? perMonth(trin[0]) : faste.reduce((s, f) => s + perMonth(f), 0)).toFixed(2), // kr. a month, no VAT
      abonnementTrin: trin.length ? trin.map((f) => +perMonth(f).toFixed(2)) : null, // kr. a month per step, no VAT
      betalingsservice: +perYear(bs).toFixed(2), // kr. a year, no VAT
    })
  }
  if (products.length) out.push({ name: c.name, products, udeladt: [...udeladt] })
}
fs.writeFileSync(
  new URL('../lib/regningstjek-priser.json', import.meta.url),
  JSON.stringify({ kilde: 'altidenergi.dk/wp-content/companies_data.json (Strømligning)', dato: new Date(day).toISOString().slice(0, 10), selskaber: out }),
)
console.log(
  out.length,
  'companies,',
  out.reduce((s, c) => s + c.products.length, 0),
  'variable products',
)
console.log(dropped.length, 'left out:\n  ' + dropped.join('\n  '))

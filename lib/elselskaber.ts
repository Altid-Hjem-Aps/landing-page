import { unstable_cache } from 'next/cache'
import { MOMS } from './elpriser'

/**
 * What a year with each of six electricity companies costs, from Strømligning (stromligning.dk),
 * for the December page's comparison (DecemberCompare). The same source, region and choice of
 * product as altidenergi.dk's own "Sammenlign med andre elselskaber", so the figures match it
 * 1:1 (Thor 11 Dec 2026): Strømligning's yearly cost of the company's part (subscription,
 * spot surcharge and fees, not the power itself, which costs the same everywhere), with VAT.
 */

const API = 'https://stromligning.dk/api'
// altidenergi.dk compares in Vestdanmark (DK1).
const REGION = 'dk1'
// Upstream must never be able to hang a render: only a page with no comparison cached yet waits.
const FETCH_TIMEOUT_MS = 4000
// Prices move with the spot price, so an hour old is fresh enough for a comparison. A failed
// refresh keeps the last comparison, with the day its prices were read.
const REVALIDATE_S = 3600

/** The three homes to choose from, with their yearly consumption. */
export const HOMES = [
  { kwh: 2500, name: 'Lejlighed' },
  { kwh: 5000, name: 'Hus' },
  { kwh: 8000, name: 'Stort hus' },
] as const
export type HomeKwh = (typeof HOMES)[number]['kwh']

/** An electric car adds the same to every home. */
export const EV_KWH = 3000
/** A heat pump adds more the larger the home, as on altidenergi.dk. */
export const HEAT_PUMP_KWH: Record<HomeKwh, number> = { 2500: 2000, 5000: 4000, 8000: 5500 }

/** The companies compared, each with the word that names the product compared (in order of
 *  altidenergi.dk's list; the chart sorts them by price). */
export const COMPANIES = [
  { slug: 'altid-energi', name: 'Altid Energi', product: 'indkøbspris', ours: true },
  { slug: 'ewii', name: 'EWII', product: 'basis', ours: false },
  { slug: 'modstroem', name: 'Modstrøm', product: 'enkel', ours: false },
  { slug: 'norlys', name: 'Norlys', product: 'flexel', ours: false },
  { slug: 'andel-energi', name: 'Andel Energi', product: 'timeenergi', ours: false },
  { slug: 'vindstoed', name: 'Vindstød', product: 'timeel', ours: false },
] as const

export type CompanyPrice = { slug: string; name: string; product: string; price: number; ours: boolean }
export type Prices = Record<number, CompanyPrice[]>
/** Every consumption's prices, and when they were read (ms since 1970), for the date the page shows. */
export type Comparison = { prices: Prices; readAt: number }

/** A year's consumption for a home with or without a car and a heat pump. */
export function consumption(home: HomeKwh, ev: boolean, heatPump: boolean): number {
  return home + (ev ? EV_KWH : 0) + (heatPump ? HEAT_PUMP_KWH[home] : 0)
}

/** Every consumption the chart can show, each once. */
export function allConsumptions(): number[] {
  const all = HOMES.flatMap(({ kwh }) => [false, true].flatMap((ev) => [false, true].map((heatPump) => consumption(kwh, ev, heatPump))))
  return [...new Set(all)]
}

type Product = { name: string; productType?: string; totalCost?: number | null; excludeInComparison?: boolean | null; introductoryOffer?: boolean | null }
type Company = { slug: string; products?: Product[] }

/** The product altidenergi.dk compares: the one whose name holds the word, else the company's
 *  lowest variable product, else its lowest at all. Never one Strømligning leaves out of its own
 *  comparisons, an introductory offer, or one without a yearly cost. */
export function pickProduct(products: readonly Product[], word: string): Product | null {
  // A year that costs nothing or less is a promotion, never a product to compare; anything but a
  // real number is not a price.
  const usable = products.filter((p) => !p.excludeInComparison && !p.introductoryOffer && typeof p.totalCost === 'number' && Number.isFinite(p.totalCost) && p.totalCost > 0)
  if (!usable.length) return null
  const named = usable.find((p) => p.name.toLowerCase().includes(word.toLowerCase()))
  if (named) return named
  const variable = usable.filter((p) => p.productType === 'variable')
  const pool = variable.length ? variable : usable
  return pool.reduce((a, b) => ((a.totalCost as number) < (b.totalCost as number) ? a : b))
}

/** The six companies' yearly prices for one consumption, as the chart shows them: with VAT, in
 *  whole kroner, the product's name without its monthly price ("- 18 kr/md"). */
export function pricesFrom(companies: readonly Company[]): CompanyPrice[] {
  return COMPANIES.flatMap((c) => {
    const company = companies.find((x) => x.slug === c.slug)
    const product = company?.products ? pickProduct(company.products, c.product) : null
    if (!product) return []
    return [
      {
        slug: c.slug,
        name: c.name,
        product: product.name.replace(/\s*-\s*\d+\s*kr\/md\s*/i, '').trim(),
        price: Math.round((product.totalCost as number) * MOMS),
        ours: c.ours,
      },
    ]
  })
}

// Each answer is large (all companies and products), so only the finished comparison is kept.
async function readCompanies(kwh: number): Promise<Company[]> {
  const res = await fetch(`${API}/companies?yearlyConsumption=${kwh}&region=${REGION}&periodMonths=12`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Strømligning svarede ${res.status} for ${kwh} kWh`)
  return res.json()
}

/** Reads every consumption's prices from Strømligning now; throws when any read fails or lacks a company. */
export async function readComparison(): Promise<Comparison> {
  const kwhs = allConsumptions()
  const all = await Promise.all(kwhs.map(readCompanies))
  const prices: Prices = {}
  kwhs.forEach((kwh, i) => {
    const row = pricesFrom(all[i])
    if (row.length !== COMPANIES.length) throw new Error(`Strømligning manglede selskaber for ${kwh} kWh`)
    if (row.some((c) => c.price < 1)) throw new Error(`Strømligning gav en pris under 1 kr. for ${kwh} kWh`)
    prices[kwh] = row
  })
  return { prices, readAt: Date.now() }
}

// The finished comparison, kept for an hour across requests; a failure is not kept, so the next
// request tries again.
const cachedComparison = unstable_cache(readComparison, ['elselskaber-comparison'], { revalidate: REVALIDATE_S })

// With none kept and Strømligning failing, every visit would ask it eleven times again and keep it
// refusing: after a failure this server waits five minutes before it asks again, and visits that
// come while a read is under way share it.
const RETRY_AFTER_MS = 5 * 60_000
let failedAt = -Infinity
let reading: Promise<Comparison> | null = null

/** The comparison, or null when Strømligning cannot be read and none is kept: then the page leaves
 *  it out rather than show a part of it (the reason goes to the server log). */
export async function getComparison(): Promise<Comparison | null> {
  if (Date.now() - failedAt < RETRY_AFTER_MS) return null
  reading ??= cachedComparison().finally(() => {
    reading = null
  })
  try {
    return await reading
  } catch (err) {
    failedAt = Date.now()
    console.error('Prissammenligningen kunne ikke hentes', err)
    return null
  }
}

// The bill check on the December page (components/site/BillCheck.tsx), ported from the tested
// prototype in drafts/energi-december/regningstjek (laes.mjs, 5 Dec 2026, tested on 10 real bills:
// the company 10 of 10, the consumption 10 of 10). On 6 Dec 2026 a review made it stricter: meter
// readings and numbers on the next line no longer count as consumption, company names that are
// ordinary words need a company form, and intro offers are never picked.
//
// It finds the electricity company, the product and the consumption in the text of a bill, and
// prices a year with that company against Altid Energi. Nothing here sends anything anywhere: the
// text comes from pdf.js (a PDF) or tesseract.js (a photo) on the visitor's own device, and the
// prices are a snapshot (lib/regningstjek-priser.json, built by scripts/regningstjek-priser.mjs).

const MOMS = 1.25

/**
 * A product's prices without VAT. tillaeg is per kWh; when tillaegOver is set, tillaeg holds for a
 * year's consumption up to tillaegOver.fra kWh and tillaegOver.tillaeg for the part above it.
 */
export type Product = {
  id: string
  name: string
  tillaeg: number
  tillaegOver: { fra: number; tillaeg: number } | null
  handel: number
  abonnement: number
  abonnementTrin: number[] | null
  betalingsservice: number
}
/** udeladt: the names of the company's products the snapshot leaves out, to look for on a bill. */
export type Company = { name: string; products: Product[]; udeladt: string[] }
export type Priser = { kilde: string; dato: string; selskaber: Company[] }

/**
 * A Danish number: "4.000,50" -> 4000.5, "2 500" -> 2500, "2500" -> 2500. Only digits, with '.' or
 * a space between thousands and ',' before decimals. Anything else is NaN, the empty text too
 * ("", "5000 kWh", "1e9", "0x10"), so the consumption field can ignore what is not a number yet.
 */
export function tal(s: string | number): number {
  if (typeof s === 'number') return s
  const t = s.replace(/[ \u00a0]/g, '')
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(t)) return NaN
  return Number(t.replace(/\./g, '').replace(',', '.'))
}

const norm = (t: string) =>
  t
    .normalize('NFKC')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Names on a bill that are not the name in the price file, and short names that need more around them.
// OK and Nef are matched with their case and a company form, so the word "ok" is not the company OK.
const ALIAS: [RegExp, string][] = [
  [/\bseas-?nve\b/i, 'Andel Energi'],
  [/\bandel energi\b/i, 'Andel Energi'],
  [/\bandelenergi\.dk\b/i, 'Andel Energi'],
  [/\bOK\s*(A\.?M\.?B\.?A|a\.?m\.?b\.?a|El\b|Strøm|Energi)|\b(ok|OK)\.dk\b/, 'OK'],
  [/\bnorlys\b/i, 'Norlys'],
  [/\bewii\b/i, 'EWII'],
  [/\bgo'?\s?energi\b/i, "go'energi"],
  [/\bø\s?\/\s?strøm\b/i, 'Ø/strøm'],
  [/\bnrgi\b/i, 'NRGi'],
  [/\b(Nef|NEF)\s*(A\/S|ApS|Energi|El\b)|\b(nef|NEF)\.dk\b/, 'Nef'],
]
// Company names that are also ordinary words or phrases ("Velkommen som kunde", "Forskel",
// "vedvarende energi", "strømlinet"). They count only in a company form: with their own case and
// followed directly (only a space or a comma between) by a legal form (A/S, ApS, I/S, P/S, K/S,
// a.m.b.a.) or by "CVR", or as their web address. "Velkommen til Norlys Energi A/S" is Norlys.
const ORDINARY = new Set([
  'Velkommen',
  'Forskel',
  'Vedvarende',
  'Forsyningen',
  'float',
  'Clever',
  'Fairpris',
  'Fair Strøm',
  'Strømlinet',
  'Verdo',
  'Vindstød',
  'AURA',
  'Dansk Strøm',
  'Lokal Energi',
  'Enkel Energi',
])
const COMPANY_FORM = '\\s*,?\\s*(?:A\\/S|ApS|I\\/S|P\\/S|K\\/S|a\\.?m\\.?b\\.?a\\b|(?:CVR|Cvr|cvr)\\b)'
// Grid companies and other names that are on every bill but never the electricity company.
const NOT_SUPPLIER = /\b(radius|cerius|n1|konstant|trefor el-?net|dinel|elnet midt|nke-?elnet|vores elnet|flow elnet|netselskab|energinet)\b/gi

// Altid Energi as a company on the bill, not just named in an ad on a competitor's bill.
const ALTID_FORM = /altid\s*energi\s*[,·|\-\u2013]?\s*(?:a\/s|aps|cvr\b)/i
// A previous supplier named on the bill ("Tidligere elleverandør: Andel Energi", "Du er flyttet fra
// Norlys", "Vi har overtaget din el fra Norlys") is not the bill's company: those words are left out.
const TIDLIGERE = /(tidligere\s+(?:el)?(?:leverandør|selskab)\s*:?|tidligere\s+fra|(?:skiftet|flyttet)\s+(?:\S+\s+){0,2}fra|overtaget\s+(?:\S+\s+){0,3}fra)\s+[^\n.,;]{1,40}/gi
// "Din aftale hos Andel Energi er opsagt".
const OPSAGT = /aftale\s+hos\s+[^\n.,;]{1,40}?\s+(?:er\s+)?opsagt/gi
// The next supplier ("Din el leveres fremover af Andel Energi", "Norlys Energi A/S overtager din el",
// "Ny leverandør: Andel Energi") and the old one's final statement ("Norlys sender en slutopgørelse",
// "andelenergi.dk har sendt din slutopgørelse", "Slutopgørelse fra Norlys Energi A/S er sendt"): only
// those names are left out, never the line, so a company's own final statement keeps its sender.
const NAESTE = /(leveres\s+fremover\s+af|fremover\s+leveret\s+af|ny\s+(?:el)?leverandør\s*:?|slut(?:opgørelse|afregning)\w*\s+(?:\S+\s+){0,3}?(?:fra|via))\s+[^\n.,;]{1,40}/gi
const NAESTE_FOER = /[^\n.,;]{1,40}?(?=\s+(?:overtager\b|(?:har\s+)?sendt?\s+(?:en\s+|din\s+)?slut(?:opgørelse|afregning)|sender\s+(?:en\s+|din\s+)?slut(?:opgørelse|afregning)))/gi
// Altid Energi as the bill's sender: its legal form or CVR, not followed by a verb in running text
// ("Altid Energi ApS samarbejder med Norlys"), or its name alone as the bill's first line.
const VERBUM = /^[ \t]+(?:samarbejder|er|har|tilbyder|sælger|leverer|kan|vil|giver|sender|overtager|hjælper|står|ejes|ejer|tager|bliver|var)\b/i
const altidSomAfsender = (t: string) =>
  /^\s*altid\s*energi\b/i.test(t) || [...t.matchAll(new RegExp(ALTID_FORM.source, 'gi'))].some((m) => !VERBUM.test(t.slice((m.index as number) + m[0].length, (m.index as number) + m[0].length + 30)))
// The words that follow a company's name in its legal name ("Norlys Energi A/S", "NRGi Elsalg A/S").
const NAVN_EFTER = '(?:energi|elsalg|elhandel|handel|el|strøm|salg)?'

export type SelskabFund = { selskab: string | null; alleredeKunde: boolean }

/**
 * The electricity company named in the text, by how often its name stands there. alleredeKunde when
 * the bill is Altid Energi's: no other company is named, Altid Energi is named more often than any
 * other, or it stands with its legal form or CVR ("Altid Energi ApS", "Altid Energi · CVR"); selskab
 * is then null. A competitor's bill that names Altid Energi once, in an ad, is not.
 */
export function findSelskab(text: string, priser: Priser): SelskabFund {
  // OCR reads 0 for o inside a name now and then ("N0rlys")
  const t = norm(text)
    .replace(/(?<=\p{L})0(?=\p{L})/gu, 'o')
    .replace(NOT_SUPPLIER, ' ')
    .replace(TIDLIGERE, '$1')
    .replace(OPSAGT, 'aftale opsagt')
    .replace(NAESTE, '$1')
    .replace(NAESTE_FOER, ' ')
  const hits = new Map<string, { n: number; first: number }>()
  const add = (name: string, n: number, first: number) => {
    if (!n) return
    const h = hits.get(name) || { n: 0, first: Infinity }
    h.n += n
    h.first = Math.min(h.first, first)
    hits.set(name, h)
  }
  // Where each company was found, so a glued name below does not count the same place twice.
  const steder = new Map<string, number[]>()
  const fundet = (name: string, all: RegExpMatchArray[]) => {
    steder.set(name, [...(steder.get(name) ?? []), ...all.map((m) => m.index as number)])
    if (all.length) add(name, all.length, all[0].index as number)
  }
  for (const [re, name] of ALIAS) fundet(name, [...t.matchAll(new RegExp(re.source, re.flags + 'g'))])
  for (const c of priser.selskaber) {
    if (c.name.length < 4 || ALIAS.some(([, n]) => n === c.name)) continue
    const re = ORDINARY.has(c.name) ? new RegExp('(^|[^\\p{L}])' + esc(c.name) + COMPANY_FORM, 'gu') : new RegExp('(^|[^\\p{L}])' + esc(c.name) + '(?![\\p{L}])', 'giu')
    fundet(c.name, [...t.matchAll(re)])
  }
  // OCR loses the spaces in a legal name now and then ("NorlysEnergiA/S", "NRGiA/S"). A name that is
  // not an ordinary word counts glued to its legal form, where the plain search above missed it.
  for (const c of priser.selskaber) {
    if (c.name.length < 3 || ORDINARY.has(c.name)) continue
    const navn = c.name.split(/\s+/).map(esc).join('\\s*')
    const re = new RegExp(`(?<![\\p{L}])${navn}${NAVN_EFTER}\\s*(?:a\\/s|aps|a\\.?m\\.?b\\.?a)`, 'giu')
    const set = steder.get(c.name) ?? []
    const nye = [...t.matchAll(re)].filter((m) => !set.some((i) => i >= (m.index as number) - 1 && i <= (m.index as number) + m[0].length))
    if (nye.length) add(c.name, nye.length, nye[0].index as number)
  }
  for (const c of priser.selskaber) {
    // the company's web address, when the logo is a picture
    const dom = c.name
      .toLowerCase()
      .replace(/[^a-zæøå0-9]/g, '')
      .replace(/æ/g, 'ae')
      .replace(/ø/g, 'oe')
      .replace(/å/g, 'aa')
    if (dom.length < 4) continue
    // not again where an alias already found it ("andelenergi.dk")
    const set = steder.get(c.name) ?? []
    const all = [...t.toLowerCase().matchAll(new RegExp('(?<![a-z0-9æøå-])' + esc(dom) + '\\.dk\\b', 'g'))].filter((m) => !set.includes(m.index as number))
    if (all.length) add(c.name, all.length, all[0].index as number)
  }
  const ranked = [...hits.entries()].filter(([n]) => n !== 'Altid Energi').sort((a, b) => b[1].n - a[1].n || a[1].first - b[1].first)
  const altidN = hits.get('Altid Energi')?.n ?? 0
  const altid = altidN > 0 && (!ranked.length || altidN > ranked[0][1].n || altidSomAfsender(t))
  // On Altid Energi's own bill another company's name is an earlier supplier or an ad, not the bill's company.
  return { selskab: altid ? null : ranked[0]?.[0] || null, alleredeKunde: altid }
}

// Each company's everyday product: the one altidenergi.dk/priser compares it with, and for Energi
// Fyn SpotEL, whose surcharge (0,07 kr.) and subscription (12 kr.) its own sample bill shows.
const HVERDAG: Record<string, string> = { 'Andel Energi': 'FlexEnergi', Norlys: 'FlexEl', EWII: 'Basis El', Modstrøm: 'EnkEL', Vindstød: 'TimeEl', 'Energi Fyn': 'SpotEL' }

/**
 * The company's everyday product, the guess when the bill names none: the one altidenergi.dk
 * compares with, else the product named like the company (Nordisk Energi's "Nordisk Energi" has the
 * surcharge its bill shows), else the first with Flex, then Variabel, then Spot in its name (not a
 * green, business, high-use, low-use or quarterly variant), else the first.
 */
function hverdagsprodukt(selskab: string, products: Product[], firma: string): Product {
  const ord = (p: Product) => !/grøn|erhverv|højt|lavt|kvartal/i.test(p.name)
  return (
    products.find((p) => p.name === HVERDAG[selskab]) ||
    products.find((p) => ORD_I(p.name).join(' ') === firma) ||
    products.find((p) => /flex/i.test(p.name) && ord(p)) ||
    products.find((p) => /variab/i.test(p.name) && ord(p)) ||
    products.find((p) => /spot/i.test(p.name) && ord(p)) ||
    products[0]
  )
}

// Time-limited offers. The price script leaves them out; this guards a snapshot built another way.
const CAMPAIGN = /intro|kampagne|black\s*weeks?|tilbud/i

// OCR reads I for l, 1 or | for l and 0 for O inside or at the start of a word ("FIexEl", "N0rlys", "0K El Flex"), and drops the
// marks on ø and å ("GronEl"): compare without them. Digits next to a digit stay digits ("FlexEl211").
const foldOrd = (x: string) =>
  x
    .toLowerCase()
    .replace(/i/g, 'l')
    .replace(/(?<=[a-zæøå])[1|!](?=[a-zæøå])/g, 'l')
    .replace(/(?<=[a-zæøå])0(?=[a-zæøå])|(?<![0-9a-zæøå.,])0(?=[a-zæøå])/g, 'o')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .replace(/æ/g, 'ae')
// Product names made only of these ordinary words ("Variabel pris", "VariabEL", "EnkEL", "Flex",
// "Timepris") stand in plain sentences on any bill ("Din elpris er en variabel pris", "Det er enkelt
// at skifte"), so they count only after a product label or at the start of a priced row.
const ALMINDELIGE_ORD = new Set(
  'variabel variabelt pris elpris el strøm enkel enkelt fast fastpris spot spotpris flex fleks grøn grønt time timepris basis dansk vind sol natur klima fri lokal standard privat plus energi og med uden kvartal måned forbrug lavt højt'
    .split(' ')
    .map(foldOrd),
)
const ORD_I = (x: string) =>
  foldOrd(x)
    .split(/[^a-z0-9æøå]+/)
    .filter(Boolean)
// Offers, on folded text (where "intro" reads "lntro" and "tilbud" "tllbud").
const CAMPAIGN_FOLD = /lntro|kampagne|black\s*weeks?|tllbud/
// A product label right before the name ("Produkt:", "Dit produkt:", "Elaftale:"), or as a column header on the line above.
const ETIKET = /(?:produkt\S*|aftale)\s*:?\s*$/
const ETIKET_LINJE = /^\s*(?:\S+\s+)?(?:produkt\S*|elaftale|aftale)\b/
const PRISRAEKKE = /^[\s,]*[\d.,]+\s*(?:kwh|kr|ore)/

/**
 * A pattern for a product name on folded text. Between the parts of a name: spaces, dashes or
 * nothing ("FlexEl - Intro", "FlexEl Intro"); punctuation in the name with spaces or not around it
 * ("go'måned vind", "TimeEl +Vind", "b.energy"). A brand name may have a space inside where OCR put
 * one ("Flex El", "Fl exEl"); a name of ordinary words may not. A digit may follow ("FlexEl211 kWh").
 */
function navnMoenster(navn: string, generic: boolean): RegExp {
  const f = foldOrd(navn).trim()
  let src = ''
  for (let k = 0; k < f.length; k++) {
    const ch = f[k]
    if (/[\s\-\u2013]/.test(ch)) {
      if (!src.endsWith('[\\s\\-\\u2013]*')) src += '[\\s\\-\\u2013]*'
    } else if (/[a-zæøå0-9]/.test(ch)) {
      if (!generic && k > 0 && /[a-zæøå]/.test(f[k - 1]) && /[a-zæøå]/.test(ch)) src += ' ?'
      src += ch
    } else {
      src += `\\s*${ch === "'" ? "['’`]" : esc(ch)}\\s*`
    }
  }
  const foer = /\d/.test(f[0]) ? '(?<![a-zæøå0-9])' : /[a-zæøå]/.test(f[0]) ? '(?<![a-zæøå])' : ''
  const last = f[f.length - 1]
  const efter = /\d/.test(last) ? '(?!\\d)' : /[a-zæøå]/.test(last) ? '(?![a-zæøå])' : ''
  return new RegExp(foer + src + efter, 'g')
}

/**
 * The product, if its name stands on the bill; otherwise the company's ordinary product, marked as
 * a guess. Never an intro offer. null when the bill names a product the snapshot leaves out (an
 * offer, a bundle, a consumption band) or an offer of a product it has ("FlexEl Intro"): then the
 * visitor picks, as a guess would price the wrong one.
 *
 * A name counts as whole words: "DanskVind" is not in "dansk vindmøllestrøm". A name after a
 * product label wins, then one on its own line or starting a priced row, then one elsewhere, then
 * a name of ordinary words starting a priced row; then the longer name.
 */
export function findProdukt(text: string, selskab: string, priser: Priser): { produkt: Product; gaet: boolean } | null {
  const c = priser.selskaber.find((c) => c.name === selskab)
  const products = c?.products.filter((p) => !CAMPAIGN.test(p.name)) ?? []
  if (!products.length) return null
  const t = foldOrd(norm(text))
  const firma = ORD_I(selskab).join(' ')
  const all = [...products.map((p) => ({ name: p.name, p })), ...(c?.udeladt ?? []).map((name) => ({ name, p: null }))]
  const named: { p: Product | null; score: number; len: number; efter: string }[] = []
  for (const x of all) {
    const ord = ORD_I(x.name)
    // A product named like its company ("Velkommen", "Energiselskabet Elg") stands on every bill from it, so it tells nothing.
    if (x.name.length < 3 || !ord.length || ord.join(' ') === firma) continue
    const generic = ord.every((w) => ALMINDELIGE_ORD.has(w))
    for (const m of t.matchAll(navnMoenster(x.name, generic))) {
      const i = m.index as number
      const linjeStart = t.lastIndexOf('\n', i - 1) + 1
      // Only the end of the line before the name is read, so a long line costs no more than a short one.
      const linjeFoer = t.slice(Math.max(linjeStart, i - 30), i)
      const slut = t.indexOf('\n', i + m[0].length)
      const efter = t.slice(i + m[0].length, slut < 0 ? Math.min(t.length, i + m[0].length + 200) : Math.min(slut, i + m[0].length + 200))
      const linjeTom = i === linjeStart || !t.slice(linjeStart, i).trim()
      const forrige = linjeTom && linjeStart > 0 ? t.slice(Math.max(t.lastIndexOf('\n', linjeStart - 2) + 1, linjeStart - 200), linjeStart - 1) : ''
      const etiket = ETIKET.test(linjeFoer) || (linjeTom && ETIKET_LINJE.test(forrige))
      const prisraekke = linjeTom && PRISRAEKKE.test(efter)
      const egenLinje = linjeTom && !efter.trim()
      // A name of two or more ordinary words alone on its line ("Grøn Basis El") is the product too; one word alone ("Flex") is not.
      const score = etiket ? 3 : generic ? (prisraekke || (egenLinje && ord.length > 1) ? 0.5 : -1) : egenLinje || prisraekke ? 2 : 1
      if (score < 0) continue
      named.push({ p: x.p, score, len: ord.join('').length, efter })
    }
  }
  named.sort((a, b) => b.score - a.score || b.len - a.len)
  const best = named[0]
  // An offer word between the name and the row's figures ("FlexEl Intro 211 kWh", "FlexEl (introtilbud)"): the visitor picks.
  if (best) return best.p && !CAMPAIGN_FOLD.test(best.efter.split(/\d/)[0].slice(0, 40)) ? { produkt: best.p, gaet: false } : null
  return { produkt: hverdagsprodukt(selskab, products, firma), gaet: true }
}

const MDR: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dec: 12 }
type Dato = { d: Date; i: number; len: number }
/** Every date in the text, with where it stands. */
function datoer(t: string): Dato[] {
  const out: Dato[] = []
  // Not \b: OCR glues a date to the word before it ("Periode01.10.2026")
  for (const m of t.matchAll(/(?<![\d.])(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4}|\d{2})(?!\d)/g)) {
    let y = +m[3]
    if (y < 100) y += 2000
    const d = new Date(Date.UTC(y, +m[2] - 1, +m[1]))
    if (d.getUTCMonth() === +m[2] - 1 && y >= 2015 && y <= 2035) out.push({ d, i: m.index as number, len: m[0].length })
  }
  for (const m of t.matchAll(/\b(\d{1,2})\.?\s*(jan|feb|mar|apr|maj|jun|jul|aug|sep|okt|nov|dec)[a-zæøå]*\.?\s*(\d{4})\b/gi)) {
    out.push({ d: new Date(Date.UTC(+m[3], MDR[m[2].toLowerCase()] - 1, +m[1])), i: m.index as number, len: m[0].length })
  }
  return out.sort((a, b) => a.i - b.i)
}

export type Periode = { fra: Date; til: Date; dage: number; score: number }

/** The billing period: the first two dates close together that span 20 to 400 days. */
export function findPeriode(text: string): Periode | null {
  const t = norm(text)
  const ds = datoer(t)
  let best: Periode | null = null
  for (let a = 0; a < ds.length; a++)
    for (let b = a + 1; b < ds.length && ds[b].i - ds[a].i < 60; b++) {
      const days = Math.round((ds[b].d.getTime() - ds[a].d.getTime()) / 864e5) + 1
      if (days < 20 || days > 400) continue
      const before = t.slice(Math.max(0, ds[a].i - 40), ds[a].i)
      const between = t.slice(ds[a].i + ds[a].len, ds[b].i)
      const score =
        (/^\s*(-|\u2013|til)\s*$/i.test(between) ? 3 : 0) + // "01.08.2023 - 31.08.2023"
        (/periode/i.test(before) ? 2 : /afregn|forbrug|måler/i.test(before) ? 1 : 0) -
        (/dato|forfald/i.test(before) ? 3 : 0) -
        a * 0.01
      if (!best || score > best.score) best = { fra: ds[a].d, til: ds[b].d, dage: days, score }
    }
  return best
}

export type KwhFund = { aarsKwh: number | null; periodeKwh: number | null }

// What a kWh figure is, by the last of these words before it (after the figure before it). The
// first that fits at a place wins, so "forventet årligt forbrug" is one yearly word, not a
// "forbrug" after it. OCR reads f as t now and then.
// - aar: a yearly figure ("årsforbrug", "årligt elforbrug", "sidste 12 mdr."); OCR loses the å
//   ("arligt", "Grligt"). forventet: "forventet forbrug", yearly unless its line names another span.
//   OCR misreads the å in "årsforbrug" ("Grsforbrug", "arsforbrug"), so one letter or none before
//   "rsforbrug" counts, and so does "forventet" with any one word ending in "forbrug".
// - sidste: last year's figure ("sidste års forbrug", "samme periode sidste år"): dropped.
// - maaned: a month's, a day's or another span's figure ("pr. måned", "om måneden", "dagsforbrug",
//   "gennemsnit", "forventet kvartalsforbrug"): neither the year nor this period, dropped.
// - forbrug: this period's consumption ("forbrug", "for perioden").
// - maaler: a meter reading: dropped.
const ORD: [string, RegExp][] = [
  ['aar12', /(?:seneste|sidste)\s+12\s+(?:måneder|mdr)|12\s+(?:måneder|mdr)/],
  ['sidste', /samme\s+periode\s+sidste\s+år|sidste\s+år\S{0,3}\s*(?:el)?[ft]orbrug|[ft]orbrug\s+sidste\s+år|sidste\s+års?\b/],
  ['maaned', /forvent\S*\s+måned\S*|måned\S{0,3}[ft]orbrug/],
  [
    'aar',
    /(?:år\S{0,3}|årlig\S*\s+(?:\S+\s+)?(?:el)?|(?<![a-zæøåäöü])[a-zæøåäöü]?rlig\S*\s+(?:\S+\s+)?(?:el)?)[ft]orbrug|(?<![a-zæøåäöü])[a-zæøåäöü]?rs[ft]orbrug|forvent\S*\s+[a-zæøåäöü]?rs[ft]orbrug|om året|pr\.?\s*år\b|årlig\S*|(?<![a-zæøåäöü])[a-zæøåäöü]?rlig\S*/,
  ],
  ['forventet', /forvent\S*\s+(?:el)?[ft]orbrug/],
  ['maaned', /forvent\S*\s+\S*[ft]orbrug|(?:dags|døgn|uge)[ft]orbrug|gennemsnit\S*|pr\.?\s*(?:dag|døgn|uge)\b/],
  ['maaned', /pr\.?\s*(?:måned|md|mdr)\b|om måneden|månedlig\S*/],
  ['forbrug', /(?:el)?[ft]orbrug\s+(?:i|for)\s+perioden|for\s+perioden|i\s+perioden|(?:el)?[ft]orbrug/],
  ['maaler', /måler\s*stand|aflæsning(?!sdato)|aflæst|\bstart\b|\bslut\b/],
]
// A span other than the year, named before a forecast's figure on its line. A period heading with
// its dates ("Afregningsperiode 01.10.2026 - 31.10.2026 Forventet forbrug 3.800 kWh") is not.
const SPAN = /kvartal|period|måned|\bmdr?\b|\buge|\bdag(?:e|en|s)?\b|døgn/
const PERIODE_HOVED = /(\S+\s+)?\S*period\S*\s*:?\s*(\d{1,2}[.\-/]\d{1,2}(?:[.\-/]\d{2,4})?)\s*(?:-|\u2013|til)\s*(\d{1,2}[.\-/]\d{1,2}(?:[.\-/]\d{2,4})?)/g
const MAANED_FOER = /^\s*(?:jan|feb|mar|apr|maj|jun|jul|aug|sep|okt|nov|dec)[a-zæøå]*\.?\s*(?:\d{2,4})?\s*$/i
const MAANED_EFTER = /^\s*(?:jan|feb|mar|apr|maj|jun|jul|aug|sep|okt|nov|dec)[a-zæøå]*\b/i
const ORD_RE = new RegExp(ORD.map(([, re]) => `(${re.source})`).join('|'), 'g')
// The same words right after the figure, on its line: "4.000 kWh om året", "300 kWh pr. måned".
const EFTER: [string, RegExp][] = [
  ['maaned', /^ *\(?(?:pr\.? *(?:måned|md|mdr|dag|døgn|uge)\b|om måneden|månedlig|\/ *(?:md|mdr|måned|dag|døgn)\b)/],
  ['sidste', /^ *\(?(?:samme periode )?sidste års?\b/],
  ['aar', /^ *\(?(?:om året|pr\.? *år\b|årligt|\/ *år\b|(?:seneste|sidste) 12|12 måneder|12 mdr)/],
]

/**
 * The kind of the last word in a text that tells what a figure is, or null. "Seneste 12 måneder"
 * is a yearly figure only on the figure's own line or the line right above it, and not over a chart
 * of months, where it marks the first month's figure, dropped like other monthly figures.
 */
function sidsteOrd(s: string): string | null {
  let kind: string | null = null
  let end = 0
  for (const m of s.matchAll(ORD_RE)) {
    kind = ORD[m.slice(1).findIndex((g) => g !== undefined)][0]
    end = (m.index as number) + m[0].length
  }
  // On the figure's line ('aar12') or on the line right before a line that starts with the figure
  // ('aar12over', "Dit årsforbrug (sidste 12 mdr.)\n3.350 kWh"): the caller checks for a chart of months.
  if (kind === 'aar12') return /^[^\n]*$/.test(s.slice(end)) ? 'aar12' : /^[^\n]*\n\s*$/.test(s.slice(end)) ? 'aar12over' : 'maaned'
  return kind
}

/**
 * Consumption: a yearly figure if the bill gives one, else the kWh that recurs most on the bill
 * (each line repeats it), the one after "forbrug" first. Meter readings, last year's figures and
 * monthly figures never count.
 */
export function findKwh(text: string): KwhFund {
  const per = findPeriode(text)
  // OCR breaks a line after a thousands point now and then: "3.\n800 kWh" is 3.800 kWh. Not after
  // a word that takes an ordinal or a date ("Note 2.", "pr. 31.", "Side 1."): that point ends the line.
  const t = norm(text).replace(/(?<![\d.,])(\d{1,3})\.[ \t]*\n[ \t]*(\d{3})(?![\d])/g, (m, a: string, b: string, i: number, all: string) =>
    /(?:^|[^a-zæøå])(?:note|pr|den|side|nr|nummer|punkt|kl|uge|dag|d)\.?\s*$/i.test(all.slice(Math.max(0, i - 12), i)) ? m : `${a}.${b}`,
  )
  // Thousands are split by '.' or a space, never a line break: "30\n350 kWh" is 350. A figure on
  // the line after a number that ends in ',' is that number's decimals ("312,\n45"), not a figure of
  // its own. OCR reads kWh as kwn now and then.
  const ms = [...t.matchAll(/(?<![\d.,])(?<!\d,[ \t]*\n\s*)(\d{1,3}(?:[. ]\d{3})+|\d+)(?:,(\d+))?\s*(?:k\s?w\s?h|kwn)\b/gi)]
  const all: { v: number; aar: boolean; forbrug: boolean; aconto: boolean }[] = []
  const linje = ms.map((m) => t.lastIndexOf('\n', (m.index as number) - 1) + 1)
  ms.forEach((m, n) => {
    const index = m.index as number
    const before = t.slice(Math.max(0, index - 3), index)
    if (/\/\s*$/.test(before)) return
    const v = tal(m[1] + (m[2] ? ',' + m[2] : ''))
    if (!(v >= 5 && v <= 200000)) return
    // The words that belong to this figure: from the figure before it (or 70 characters back) to it, and a few after it.
    const prev = n > 0 ? (ms[n - 1].index as number) + ms[n - 1][0].length : 0
    const ord = t.slice(Math.max(prev, index - 70), index).toLowerCase()
    const efter = t.slice(index + m[0].length, index + m[0].length + 25).toLowerCase()
    const efterLinje = t
      .slice(index + m[0].length, index + m[0].length + 80)
      .split('\n')[0]
      .toLowerCase()
    let kind = EFTER.find(([, re]) => re.test(efter))?.[0] ?? sidsteOrd(ord)
    // The words before the figure on its own line, lower case and as written.
    const foer = ord.slice(ord.lastIndexOf('\n') + 1)
    const foerSkrevet = t.slice(Math.max(prev, linje[n], index - 70), index)
    // A forecast whose line names a span other than the year, before the figure or right after it
    // ("aconto for næste kvartal ... forventet forbrug på 1.100 kWh", "Forventet forbrug for
    // kvartalet", "Forventet forbrug 1.100 kWh i næste kvartal", "de næste 90 dage") is neither the
    // year nor this period. A forecast for a stated year ("for perioden 01.01.2027 - 31.12.2027") is
    // yearly. The bill's own period heading ("Afregningsperiode 01.10.2026 - 31.10.2026 Forventet
    // forbrug 3.800 kWh") names no other span; a next period's heading does. After the figure, only
    // the words up to the next figure or an aconto amount count ("4.000 kWh (ca. 11 kWh pr. dag)",
    // "4.000 kWh Aconto pr. måned 450 kr.").
    if (kind !== 'aar' && /forvent/.test(foer)) {
      const efterOrd = efterLinje.split(/\d|aconto/)[0]
      const d = datoer(foer + ' ' + efterLinje)
      const aarsSpand = d.some((a, i) => d.slice(i + 1).some((b) => Math.abs(b.d.getTime() - a.d.getTime()) / 864e5 >= 360 && Math.abs(b.d.getTime() - a.d.getTime()) / 864e5 <= 370))
      const egenHoved = (_: string, foran: string | undefined, fra: string, til: string) => {
        if (foran && /næste|kommende|ny/.test(foran)) return _
        const a = datoer(fra + ' ' + til)
        const dage = a.length === 2 ? Math.round((a[1].d.getTime() - a[0].d.getTime()) / 864e5) + 1 : 0
        return per && dage === per.dage ? ' ' : _
      }
      if (aarsSpand) kind = 'aar'
      else if (SPAN.test(foer.replace(PERIODE_HOVED, egenHoved)) || SPAN.test(efterOrd)) return
    }
    // An aconto estimate named as the figure's own label ("Aconto forbrug 700 kWh", "Elforbrug
    // (aconto)", "Betalt aconto for 4.200 kWh") is the supplier's estimate, not the measured
    // consumption: it ranks below every other figure and is used only when the bill has no other
    // ("Faktisk forbrug 612 kWh" wins over "Aconto forbrug 700 kWh"), and never as the year. Aconto
    // in a heading ("Acontoopgørelse", "Afregning af aconto: faktisk forbrug", "aconto Forbrug") or
    // in a product name ("Variabel pris (aconto)") leaves the figure as it is.
    let aconto = false
    if (kind !== 'aar') {
      const linjeFoer = t.slice(Math.max(linje[n], index - 120), index)
      aconto =
        /^\s*(?:(?:heraf\s+)?(?:betalt|opkrævet)\s+)?aconto[\s-]*(?:el)?(?:forbrug|elafgift)?(?:\s+(?:for\s+perioden|i\s+alt|for))?\s*:?\s*$/i.test(linjeFoer) ||
        /forbrug\s*\(\s*aconto\s*\)[\s\d.\-/]*$/i.test(foerSkrevet) ||
        /(?:betalt|opkrævet)\s+aconto(?:forbrug)?(?:\s+for)?\s*:?\s*$/i.test(foerSkrevet)
    }
    if (kind === 'forventet') kind = 'aar'
    // "Seneste 12 måneder" on the figure's line or the line above is the year, unless the figure is
    // the first of a chart of months: it has a month of its own ("Dec 2025 455 kWh", "455 kWh Dec"),
    // the next figure stands on the same line, or the next line holds a bare figure. A figure with no
    // month followed by months ("4.380 kWh\nJan 520 kWh") is the year's total.
    if (kind === 'aar12' || kind === 'aar12over') {
      const naeste = ms[n + 1]
      const mellem = naeste ? t.slice(index + m[0].length, naeste.index as number) : ''
      const skift = (mellem.match(/\n/g) ?? []).length
      const egenMaaned = (kind === 'aar12over' && MAANED_FOER.test(t.slice(linje[n], index)) && /\S/.test(t.slice(linje[n], index))) || MAANED_EFTER.test(efterLinje)
      const diagram = egenMaaned || (naeste && (skift === 0 || (skift === 1 && !t.slice(linje[n + 1], naeste.index as number).trim())))
      kind = diagram ? 'maaned' : 'aar'
    }
    // Several figures on a line under a header of columns ("Forbrug i perioden Forventet årsforbrug"):
    // each figure is its column's, in order. With fewer figures than columns they fill the first
    // columns ("Forbrug Forventet årsforbrug Sidste år" over two figures); with more, the extra ones
    // on the left are outside the table and dropped ("Forbrug Årsforbrug" over a meter reading and
    // two figures). tjek's check of the year against the period catches a column read wrong.
    const paaLinjen = ms.filter((_, k) => linje[k] === linje[n])
    if (paaLinjen.length > 1 && linje[n] > 0) {
      const over = t.slice(Math.max(t.lastIndexOf('\n', linje[n] - 2) + 1, linje[n] - 200), linje[n] - 1).toLowerCase()
      const kolonner = [...over.matchAll(ORD_RE)].map((k) => ORD[k.slice(1).findIndex((g) => g !== undefined)][0])
      const aarlig = (k: string | null) => k === 'aar' || k === 'aar12' || k === 'forventet'
      // A heading of only yearly words or over a 12-month chart ("Forbrug seneste 12 måneder") is not a row of columns.
      if (kolonner.length > 1 && !kolonner.every(aarlig) && !kolonner.includes('aar12') && !/\d\s*k\s?w\s?h/i.test(over)) {
        const plads = paaLinjen.indexOf(m)
        const ekstra = Math.max(0, paaLinjen.length - kolonner.length)
        if (plads < ekstra) return
        const kolonne = kolonner[plads - ekstra]
        kind = aarlig(kolonne) ? 'aar' : kolonne
      }
    }
    if (kind === 'maaler' || kind === 'sidste' || kind === 'maaned') return
    all.push({ v, aar: kind === 'aar' && !aconto, forbrug: kind === 'forbrug', aconto })
  })
  const aar = all.find((x) => x.aar)?.v ?? null
  const count = new Map<number, { n: number; forbrug: number }>()
  const perioden = all.filter((x) => !x.aar)
  const maalt = perioden.filter((x) => !x.aconto)
  for (const x of maalt.length ? maalt : perioden) {
    const c = count.get(x.v) || { n: 0, forbrug: 0 }
    c.n++
    if (x.forbrug) c.forbrug++
    count.set(x.v, c)
  }
  const ranked = [...count.entries()].sort((a, b) => b[1].n - a[1].n || b[1].forbrug - a[1].forbrug || b[0] - a[0])
  return { aarsKwh: aar, periodeKwh: ranked[0]?.[0] ?? null }
}

/** Altid Energi's subscription for a yearly consumption, kr. a month without VAT, from its own price steps. */
export function altidAbonnement(aarsKwh: number, priser: Priser): number {
  const altid = priser.selskaber.find((c) => c.name === 'Altid Energi')
  const trin = altid?.products.find((p) => p.abonnementTrin)?.abonnementTrin
  if (!trin) throw new Error('The price snapshot has no Altid Energi subscription steps')
  // 0-5.000, 5-8.000, 8-12.000, 12-20.000, then one more step per 5.000
  const graenser = [5000, 8000, 12000, 20000]
  let i = graenser.findIndex((g) => aarsKwh <= g)
  if (i < 0) i = 4 + Math.floor((aarsKwh - 20000 - 1) / 5000)
  return trin[Math.min(i, trin.length - 1)]
}

export type Rows = { tillaeg: number; handel: number; betaling: number; abonnement: number; iAlt: number }
export type Beregning = { dem: Rows; altid: Rows; besparelse: number }

/** A year with the company against a year with Altid Energi, kr. with VAT, rounded per row like the app's receipt. */
export function beregn(produkt: Product, aarsKwh: number, priser: Priser): Beregning {
  const r = (x: number) => Math.round(x * MOMS)
  const over = produkt.tillaegOver
  const tillaeg = r(over ? produkt.tillaeg * Math.min(aarsKwh, over.fra) + over.tillaeg * Math.max(0, aarsKwh - over.fra) : produkt.tillaeg * aarsKwh)
  const handel = r(produkt.handel * aarsKwh)
  const betaling = r(produkt.betalingsservice)
  const abonnement = r(produkt.abonnement * 12)
  const dem = { tillaeg, handel, betaling, abonnement, iAlt: tillaeg + handel + betaling + abonnement }
  const altidAbo = r(altidAbonnement(aarsKwh, priser) * 12)
  const altid = { tillaeg: 0, handel: 0, betaling: 0, abonnement: altidAbo, iAlt: altidAbo }
  return { dem, altid, besparelse: dem.iAlt - altid.iAlt }
}

export type Tjek = {
  selskab: string | null
  alleredeKunde: boolean
  produkt: string | null
  produktGaet: boolean | null
  periode: { fra: string; til: string; dage: number } | null
  periodeKwh: number | null
  aarsKwh: number | null
  /** Where the year comes from: 'regning' = the yearly figure printed on the bill, 'periode' = the period's kWh made a year. */
  kilde: 'regning' | 'periode' | null
  /** The bill's yearly figure did not fit its period (under half or over twice the period made a year), so the year is made from the period and is less sure. */
  aarUsikker: boolean
  resultat: Beregning | null
}

/** Everything at once: what was read, what was guessed, and the result. */
export function tjek(text: string, priser: Priser): Tjek {
  const s = findSelskab(text, priser)
  const pr = s.selskab ? findProdukt(text, s.selskab, priser) : null
  const k = findKwh(text)
  const per = findPeriode(text)
  let aarsKwh = k.aarsKwh
  let kilde: Tjek['kilde'] = aarsKwh ? 'regning' : null
  const fraPerioden = k.periodeKwh && per ? Math.round((k.periodeKwh * 365) / per.dage) : null
  // A yearly figure that is under half or over twice the period made a year is likely another
  // figure read as the year (a quarter's forecast, a month): the period's year is used instead. Not
  // when the period makes a year under 500 kWh, which no home uses: then the period figure is the
  // misread one (OCR's "Elforbrug3\n12 kWh").
  const aarUsikker = Boolean(aarsKwh && fraPerioden && fraPerioden >= 500 && (aarsKwh / fraPerioden < 0.5 || aarsKwh / fraPerioden > 2))
  if ((!aarsKwh || aarUsikker) && fraPerioden) {
    aarsKwh = fraPerioden
    kilde = 'periode'
  }
  const resultat = pr && aarsKwh ? beregn(pr.produkt, aarsKwh, priser) : null
  return {
    selskab: s.selskab,
    alleredeKunde: s.alleredeKunde,
    produkt: pr?.produkt.name || null,
    produktGaet: pr?.gaet ?? null,
    periode: per && { fra: per.fra.toISOString().slice(0, 10), til: per.til.toISOString().slice(0, 10), dage: per.dage },
    periodeKwh: k.periodeKwh,
    aarsKwh,
    kilde,
    aarUsikker,
    resultat,
  }
}

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { ENERGI_DECEMBER_TEMPLATES } from '@/emails/energi/templates'
import { resolveMailLink } from '@/lib/mail-links'

// The Altid Energi December mails as the sync script uploads them to Resend. The Hjem API fills
// them in (services/EnergiCampaignMail.cs in altid-hjem-api); these are the names it sends. The
// receipt is a picture altidhjem.dk draws per mail (app/m/receipt), so the bills carry its token
// and only the names their small print gives.
const COMMON = ['first_name', 'unsubscribe_url']
const OWN_BILL = [...COMMON, 'receipt', 'company']
const TYPICAL = [...COMMON, 'receipt', 'companies', 'kwh']
const API_SENDS = {
  'energi-december-gift': COMMON,
  'energi-december-gift-own-bill': OWN_BILL,
  'energi-december-gift-typical': TYPICAL,
  'energi-december-gift-ends': COMMON,
  'energi-december-gift-ends-own-bill': OWN_BILL,
  'energi-december-gift-ends-typical': TYPICAL,
} as const
type Alias = keyof typeof API_SENDS
const ALIASES = Object.keys(API_SENDS) as Alias[]
const AD: Alias[] = ['energi-december-gift', 'energi-december-gift-ends']
const OWN: Alias[] = ['energi-december-gift-own-bill', 'energi-december-gift-ends-own-bill']
const TYPICAL_RECEIPT: Alias[] = ['energi-december-gift-typical', 'energi-december-gift-ends-typical']
const MAIL_OF: Record<Alias, 'ed1' | 'ed2'> = {
  'energi-december-gift': 'ed1',
  'energi-december-gift-own-bill': 'ed1',
  'energi-december-gift-typical': 'ed1',
  'energi-december-gift-ends': 'ed2',
  'energi-december-gift-ends-own-bill': 'ed2',
  'energi-december-gift-ends-typical': 'ed2',
}

function html(alias: Alias) {
  const template = ENERGI_DECEMBER_TEMPLATES.find((t) => t.alias === alias)!
  return { template, html: template.html }
}

const placeholders = (page: string) => new Set([...page.matchAll(/\{\{\{(\w+)\}\}\}/g)].map((m) => m[1]))
/** What a reader sees: the body's text, a picture read as its alt text, a line break or the end of
 * a block or cell read as a space. */
const text = (page: string) =>
  page
    .slice(page.indexOf('<body'))
    .replace(/<img [^>]*alt="([^"]*)"[^>]*>/g, ' $1 ')
    .replace(/<br[^>]*>|<\/(p|td|div)>/g, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ')
/** Where the mail's links go, each once: h1b's footer links from its desktop and its phone version. */
const hrefs = (page: string) => [...new Set([...page.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]))]
/** The site's pictures the mail shows, the per-mail receipt apart. */
const images = (page: string) =>
  [...page.matchAll(/(?:src="|url\()https:\/\/www\.altidhjem\.dk\/([^")]+)/g)].map((m) => m[1]).filter((path) => !path.startsWith('m/receipt/'))
const receipts = (page: string) => [...page.matchAll(/src="(https:\/\/www\.altidhjem\.dk\/m\/receipt\/[^"]+)"/g)].map((m) => m[1])

const TERMS =
  'Tilbuddet gælder nye kunder hos Altid Energi, der tilmelder sig via Altid Hjem senest 31. december 2026 kl. 23.59. ' +
  'Elabonnementet koster 0 kr. de første 3 måneder og derefter fra 18 kr. om måneden. I betaler selv for strøm, afgifter og transport.'
const AD_CLAIM = 'Hvert andet elselskab tager over 450 kr. mere om året end Altid Energi i tillæg, gebyrer og abonnement.'
const AD_SOURCE =
  'Gælder 28 af 55 elselskaber hos Strømligning 3. december 2026. ' +
  'Beregnet på tillæg, gebyrer og abonnement ved 4.000 kWh om året på selskabets billigste variable elaftale. ' +
  'Altid Energi: fra 18 kr. om måneden. Selve elprisen er ikke med.'
const SAVING_BUTTON = 'Se din personlige besparelse i appen'
const DEADLINE = {
  ed1: 'Tilmeld jer senest 31. december.',
  ed2: '31. december kl. 23.59. Så slutter tilbuddet.',
}
/** Figma's old example household and its "Eksempel" marks, a subscription price but "fra 18 kr.", and
 * the 1 free month after the deadline, which the deadline block no longer promises. */
const STALE = /Norlys|FlexEl|Sofie|Eksempel|et eksempel|(?<!fra )18 kr\.|gratis måned igen/

describe('the Altid Energi December mails', () => {
  // Risk: Resend refuses to create a template whose name is longer than 50 characters, and the
  // sync stops before the mail exists.
  it.each(ALIASES)('%s has a name Resend accepts', (alias) => {
    const template = ENERGI_DECEMBER_TEMPLATES.find((t) => t.alias === alias)!
    expect(template.name.length).toBeLessThanOrEqual(50)
  })

  // Risk: a name used in the template that the API does not send (Resend refuses the mail, or it
  // shows a raw placeholder), or one the API sends that the template does not declare.
  it.each(ALIASES)('%s uses and declares exactly what the API sends', (alias) => {
    const { template, html: page } = html(alias)

    expect([...placeholders(page)].sort()).toEqual([...API_SENDS[alias]].sort())
    expect(template.variables.map((v) => v.key).sort()).toEqual([...API_SENDS[alias]].sort())
  })

  // Figma section G, word for word, and the subject and preheader from its notes: what differs
  // between the two mails. Risk: copy that drifts from what Werner signed off on.
  it.each(AD)('%s says what Figma says for its mail', (alias) => {
    const { template, html: page } = html(alias)
    const ed1 = MAIL_OF[alias] === 'ed1'

    expect(template.subject).toBe(ed1 ? 'Vi har en tidlig julegave til jer' : 'Gaven udløber i morgen')
    for (const line of ed1
      ? [
          '3 måneders gratis elabonnement. Tilmeld jer senest 31. december.',
          'I får 3 måneders gratis elabonnement hos Altid Energi, når I tilmelder jer i Altid Hjem senest 31. december.',
          'I får strøm til indkøbspris uden tillæg og gebyrer.',
          DEADLINE.ed1,
        ]
      : [
          'Tilmeld jer senest 31. december kl. 23.59.',
          'Tilmeld jer Altid Energi i Altid Hjem senest i morgen, så får I 3 måneders gratis elabonnement.',
          DEADLINE.ed2,
        ]) expect(text(page), line).toContain(line)
  })

  // The lines every mail shares, checked once; the link test below shows every mail has them.
  it('says what Figma says in the lines every mail shares', () => {
    const seen = text(html('energi-december-gift').html)

    for (const line of [
      'Hej {{{first_name}}},',
      'Åbn gaven',
      'Læser du mailen på computeren? Scan koden med din telefon, så åbner gaven i appen.',
      TERMS,
      'Mange hilsner',
      'Du får denne mail, fordi du har en konto i Altid Hjem og har sagt ja til nyheder om Altid Energi. Afmeld',
      'Bedre råd til hjemmet. Altid.',
      'Altid Hjem ApS · Danmark · altidhjem.dk',
      'Følg os på LinkedIn',
    ]) expect(seen, line).toContain(line)
  })

  // The ad's comparison, sent to a member the API has no typical receipt for: the claim with its
  // source right under it, and no bill of anyone's. Risks: a receipt with empty numbers, the ad's
  // claim without its source, or the ad (and its AI line) back in the mail.
  it.each(AD)('%s shows the ad\'s comparison with the source, and no bill', (alias) => {
    const page = html(alias).html
    const seen = text(page)

    expect(seen).toContain(`${AD_CLAIM} ${AD_SOURCE} ${DEADLINE[MAIL_OF[alias]]}`)
    // The small print is the terms alone: the ad's claim and source are in the block.
    expect(seen.split(TERMS)[1].trimStart()).toMatch(/^Mange hilsner/)
    expect(receipts(page)).toEqual([])
    for (const line of ['Samme strøm', 'I sparer', 'Regningen', 'regning', SAVING_BUTTON, 'AI']) expect(seen, line).not.toContain(line)
    expect(seen).not.toMatch(STALE)
  })

  // The member's own bill: the receipt drawn from this mail's token, desktop and phone, the button
  // to the saving in the app under it, and the small print naming where the numbers come from.
  // Risks: a receipt picture of someone else's token or none, the ad's claim on a member's own
  // numbers, or the button missing or moved off the bill.
  it.each(OWN)('%s shows the member\'s own bill, and not the ad', (alias) => {
    const page = html(alias).html
    const seen = text(page)

    expect(receipts(page)).toEqual([
      'https://www.altidhjem.dk/m/receipt/{{{receipt}}}/desk.png',
      'https://www.altidhjem.dk/m/receipt/{{{receipt}}}/mob.png',
    ])
    const bill = 'Samme strøm, lavere pris. Sådan ser jeres egen regning ud hos {{{company}}}. Se hele regningen i appen.'
    expect(seen).toContain(`${bill} ${bill} ${SAVING_BUTTON} ${SAVING_BUTTON} ${DEADLINE[MAIL_OF[alias]]}`)
    expect(images(page).filter((path) => path.includes('saving_'))).toEqual(['email/energi/december/v2/saving_own_desk.png', 'email/energi/december/v2/saving_own_mob.png'])
    expect(seen).toContain(`${TERMS} Regningen er regnet ud fra jeres betalinger til {{{company}}} og priser fra Strømligning.`)
    for (const line of ['Hvert andet elselskab', 'Billedet er lavet med AI', '450']) expect(seen, line).not.toContain(line)
    expect(seen).not.toMatch(STALE)
    expect(page, 'the word bonus, seen or as a variable').not.toMatch(/bonus/i)
  })

  // The typical receipt of five companies, as Bliv kunde shows it without a yes, the companies and
  // the use named in the small print, and a button to the member's own saving in the app. Risks:
  // the typical numbers sold as "jeres egen regning", the small print without what the average is
  // of, or the button missing.
  it.each(TYPICAL_RECEIPT)('%s shows the typical receipt, never as the member\'s own bill', (alias) => {
    const page = html(alias).html
    const seen = text(page)

    expect(receipts(page)).toHaveLength(2)
    const bill = 'Samme strøm, lavere pris. Sådan ser regningen typisk ud for et hus.'
    const button = 'Se jeres egen besparelse i appen'
    expect(seen).toContain(`${bill} ${bill} ${button} ${button} ${DEADLINE[MAIL_OF[alias]]}`)
    // Figma draws only the own bill's button: the typical one is its copy with its own words.
    expect(images(page).filter((path) => path.includes('saving_'))).toEqual(['email/energi/december/v2/saving_typical_desk.png', 'email/energi/december/v2/saving_typical_mob.png'])
    expect(seen).toContain(`${TERMS} Gennemsnit af {{{companies}}} for et hus, ca. {{{kwh}}} kWh om året, med priser fra Strømligning i jeres prisområde.`)
    for (const line of ['jeres egen regning', 'jeres betalinger', SAVING_BUTTON, 'Hvert andet elselskab', '450']) expect(seen, line).not.toContain(line)
    expect(seen).not.toMatch(STALE)
  })

  // Every mail's Afmeld is the member's own link from the API, and every other link is a counted
  // /m link of that mail or one of our fixed pages; the own bill's saving button is its own link.
  // Risk: an Afmeld to nowhere, or a QR or button counted as an unknown link.
  it('links Afmeld to the member\'s own unsubscribe link, and the rest to counted links of the mail', () => {
    for (const alias of ALIASES) {
      const mail = MAIL_OF[alias]
      const links = hrefs(html(alias).html)

      expect(links.filter((h) => h === '{{{unsubscribe_url}}}')).toHaveLength(1)
      const counted = links.filter((h) => h.startsWith('https://www.altidhjem.dk/m/'))
      const codes = AD.includes(alias) ? ['header', 'open', 'qr'] : ['header', 'open', 'qr', 'saving']
      expect(counted.sort()).toEqual(codes.map((code) => `https://www.altidhjem.dk/m/${mail}/${code}`).sort())
      for (const href of counted) {
        const [, , , , m, l] = href.split('/')
        expect(resolveMailLink(m, l, null).valid, href).toBe(true)
      }
      expect(links.filter((h) => !counted.includes(h) && h !== '{{{unsubscribe_url}}}').sort()).toEqual([
        'https://altidhjem.dk',
        'https://www.linkedin.com/company/altid-hjem/',
      ])
    }
  })

  // Gmail's dark mode recolours HTML but never a picture (Notion, "Sådan designer vi mails"). Risk: a
  // designed block coded in HTML with a colour of its own, which turns dark in Gmail (the blue and
  // yellow blocks did, 14 Dec 2026). Only h1b's own page and footer may carry a colour.
  it.each(ALIASES)('%s draws every block as a picture', (alias) => {
    const page = html(alias).html
    const body = page.slice(page.indexOf('<body'))

    expect([...body.matchAll(/background-color:[^;"]+|bgcolor="[^"]+"|border-radius:[^;"]+/g)].map((m) => m[0])).toEqual([
      'bgcolor="#FDFAF4"',
      'background-color:#FDFAF4',
      'bgcolor="#FDFAF4"',
      'background-color:#FDFAF4',
      'border-radius:32px 32px 0 0',
      'bgcolor="#163223"',
    ])
  })

  // Risk: an image the mail points at that was never put on the site.
  it('only shows images that are on the site', () => {
    for (const alias of ALIASES) {
      const shown = images(html(alias).html)

      expect(shown.length).toBeGreaterThan(0)
      for (const image of shown) expect(existsSync(join(process.cwd(), 'public', image)), image).toBe(true)
    }
  })
})

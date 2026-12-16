import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { ENERGI_SIGNUP_TEMPLATES } from '@/emails/energi/templates'
import { resolveMailLink } from '@/lib/mail-links'

// The in-app Altid Energi sign-up's mails as the sync script uploads them to Resend (ALT-2502). The
// Hjem API fills them in; these are the names it sends.
const API_SENDS = {
  'energi-signup-receipt': ['first_name', 'free_period', 'free_months'],
  'energi-signup-receipt-moving': ['first_name', 'free_period', 'free_months'],
  'energi-signup-receipt-nps': ['first_name', 'free_period', 'free_months', 'nps_token'],
  'energi-signup-receipt-moving-nps': ['first_name', 'free_period', 'free_months', 'nps_token'],
} as const
type Alias = keyof typeof API_SENDS
const ALIASES = Object.keys(API_SENDS) as Alias[]
const RECEIPTS = ALIASES
const WITH_NPS: Alias[] = ['energi-signup-receipt-nps', 'energi-signup-receipt-moving-nps']
const NPS_QUESTION = 'Vil du anbefale os? Hvor sandsynligt er det, at du vil anbefale Altid Hjem til en ven? Tryk på et tal.'
/** n1's links: one per number, to the thank-you page with the member's token (lib/nps.ts). */
const NPS_LINKS = Array.from({ length: 11 }, (_, n) => `https://www.altidhjem.dk/anbefal/${n}?t={{{nps_token}}}`)

async function html(alias: Alias) {
  const template = ENERGI_SIGNUP_TEMPLATES.find((t) => t.alias === alias)!
  return { template, html: template.html }
}

const placeholders = (page: string) => new Set([...page.matchAll(/\{\{\{(\w+)\}\}\}/g)].map((m) => m[1]))
/** What a reader sees: the body's text, a picture read as its alt text, a line break or the end of
 * a block or cell read as a space. */
const text = (page: string) =>
  page
    .slice(page.indexOf('<body'))
    .replace(/<img [^>]*alt="([^"]*)"[^>]*>/g, ' $1 ')
    .replace(/<br[^>]*>|<\/(p|td|div)>/g, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ')
const hrefs = (page: string) => [...new Set([...page.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]))]
/** Every picture: shown, and tiled behind a row of slices. A picture named by the free months is
 * one picture for each number the API sends. */
const images = (page: string) =>
  [...page.matchAll(/(?:src="|url\()https:\/\/www\.altidhjem\.dk\/([^")]+)/g)]
    .map((m) => m[1])
    .flatMap((path) => (path.includes('{{{free_months}}}') ? ['1', '3'].map((n) => path.replace('{{{free_months}}}', n)) : [path]))

const QUESTIONS =
  'Spørgsmål til elregning, forbrug eller opladning. Vores venner hos Altid Energi hjælper dig bedst med spørgsmål om din elregning, dit forbrug eller opladning. ' +
  'Du kan skrive til hej@altidenergi.dk eller ringe på 44 440 440. De sidder klar ved telefonen mandag til fredag fra kl. 9.00 til 15.30.'
const SHARED = [
  'Hej {{{first_name}}},',
  QUESTIONS,
  'Mange hilsner Altid Hjem Du får denne mail, fordi du har tilmeldt dig Altid Energi i Altid Hjem.',
  'Bedre råd til hjemmet. Altid.',
]

describe('the Altid Energi sign-up mails', () => {
  // Risk: Resend refuses to create a template whose name is longer than 50 characters, and the
  // sync stops before the mail exists.
  it.each(ALIASES)('%s has a name Resend accepts', (alias) => {
    expect(ENERGI_SIGNUP_TEMPLATES.find((t) => t.alias === alias)!.name.length).toBeLessThanOrEqual(50)
  })

  // Risk: a name used in the template that the API does not send (Resend refuses the mail, or it
  // shows a raw placeholder), or one the API sends that the template does not declare.
  it.each(ALIASES)('%s uses and declares exactly what the API sends', async (alias) => {
    const { template, html: page } = await html(alias)

    expect([...placeholders(page)].sort()).toEqual([...API_SENDS[alias]].sort())
    expect(template.variables.map((v) => v.key).sort()).toEqual([...API_SENDS[alias]].sort())
  })

  // Risk: "Hej ," to a member without a first name: the API leaves it out and the template's own
  // words fill in.
  it('fills in a missing first name with words of its own', () => {
    for (const template of ENERGI_SIGNUP_TEMPLATES) expect(template.variables.find((v) => v.key === 'first_name')?.fallbackValue).toBe('med dig')
  })

  // Figma 13097:691 and its notes. Our sign-up skips MitID, so the member must approve the agreement
  // in Altid Energi's mail, which may ask for MitID or a signature and takes at least 2 working days.
  // Risks: copy that drifts, a receipt that only promises an order confirmation so the member never
  // approves, one that sends the member looking for a mail Altid Energi has not sent yet, and the
  // receipt telling anything about the member's accounts (Figma's "Betales fra Lønkonto" row: the API
  // has no account name, and the mail never names an account).
  it.each(RECEIPTS)('%s says what Figma says for the receipt', async (alias) => {
    const { template, html: page } = await html(alias)
    const seen = text(page)

    expect(template.subject).toBe('Tak for din tilmelding til Altid Energi')
    for (const line of [
      ...SHARED,
      'Mailen, hvor du godkender aftalen, kommer om mindst 2 hverdage.',
      'Vi sender din tilmelding til Altid Energi. Altid Energi sender dig en mail, hvor du godkender aftalen. ' +
        'Der går mindst 2 hverdage.',
      'Se din tilmelding',
      'Læser du mailen på computeren? Scan koden med din telefon, så kan du se din tilmelding i appen.',
      'Det har du sagt ja til. Elabonnement {{{free_period}}}: 0 kr. Elabonnement derefter: fra 18 kr. om måneden. ' +
        'Strøm: Indkøbspris. Betales med: Betalingsservice. Gebyr: 0 kr. Læs vilkårene',
      'Det sker der nu. Godkend aftalen: Mailen fra Altid Energi kommer om mindst 2 hverdage. ' +
        'Strømmen skifter: Altid Energi klarer skiftet. Vi skriver til dig, når det sker.',
    ]) expect(seen, line).toContain(line)
    expect(seen).not.toMatch(/Betales fra|konto|Sofie|Norlys|MitID|Fortryder du|ordrebekræftelse|Find mailen/i)
  })

  // The receipt's last block is n1's question in the -nps variants, and nothing in the others.
  // Risks: the question to a member the API may not ask it (the plain variant carries it), a
  // number that leads nowhere or to another number's page, or links in another form than n1's,
  // which the thank-you page does not read.
  it.each(RECEIPTS)('%s asks the NPS question only in its -nps variant, a link per number', async (alias) => {
    const page = (await html(alias)).html
    const seen = text(page)
    const nps = hrefs(page).filter((h) => h.includes('/anbefal/'))

    if (WITH_NPS.includes(alias)) {
      // The question comes last, after Altid Energi's support.
      expect(seen.indexOf(NPS_QUESTION)).toBeGreaterThan(seen.lastIndexOf('fra kl. 9.00 til 15.30.'))
      expect(seen).toContain('0 = slet ikke, 10 = helt sikkert')
      expect(nps.sort()).toEqual([...NPS_LINKS].sort())
      // Each number's picture links to that number's page, on a computer and on a phone.
      for (let n = 0; n <= 10; n++) {
        const linkedPicture = new RegExp(`href="${NPS_LINKS[n].replace(/[?{}.]/g, '\\$&')}"[^>]*><img [^>]*alt="${n}"`, 'g')
        expect(page.match(linkedPicture), String(n)).toHaveLength(2)
      }
    } else {
      expect(seen).not.toMatch(/anbefale/)
      expect(nps).toEqual([])
    }
  })

  // The moving receipt's reminder (Figma 14333:544): Altid Energi does not cancel the old company
  // when the member moves. Risks: a mover never told to cancel (two bills), or a member who stays
  // told to cancel what Altid Energi cancels for them.
  it('tells only the member who moves to cancel the old company', async () => {
    const moving = text((await html('energi-signup-receipt-moving')).html)
    const staying = text((await html('energi-signup-receipt')).html)
    const reminder = 'Husk at opsige dit gamle elselskab. Det gør Altid Energi ikke, når du flytter. Vi minder dig om det 7 dage før, du flytter.'

    expect(moving).toContain(`${reminder} Det har du sagt ja til`)
    expect(staying).not.toMatch(/opsige|flytter/)
  })

  // Every button, picture and QR is a counted /m link of its own mail; the rest are Altid Energi's
  // terms and contact, and our fixed pages. A service mail has no unsubscribe link. Risks: a link
  // counted as unknown.
  it('links its buttons, header and QR to counted links of its own mail', async () => {
    for (const alias of ALIASES) {
      const mail = 'ed3'
      const links = hrefs((await html(alias)).html)
      const counted = links.filter((h) => h.startsWith('https://www.altidhjem.dk/m/'))

      expect(counted.sort(), alias).toEqual(['header', 'open', 'qr'].map((code) => `https://www.altidhjem.dk/m/${mail}/${code}`).sort())
      for (const href of counted) {
        const [, , , , m, l] = href.split('/')
        expect(resolveMailLink(m, l, null).valid, href).toBe(true)
      }
      expect(links.filter((h) => !counted.includes(h) && !h.includes('/anbefal/')).sort(), alias).toEqual(
        [
          'https://altidenergi.dk/el/forretningsbetingelser/',
          'https://altidhjem.dk',
          'https://www.linkedin.com/company/altid-hjem/',
          'mailto:hej@altidenergi.dk',
          'tel:+4544440440',
        ].sort(),
      )
    }
  })

  // Gmail's dark mode recolours HTML but never a picture (Notion, "Sådan designer vi mails"). Risk: a
  // designed block coded in HTML with a colour of its own, which turns dark in Gmail (the blue and
  // yellow blocks did, 14 Dec 2026). Only h1b's own page and footer may carry a colour.
  it.each(RECEIPTS)('%s draws every block as a picture', async (alias) => {
    const page = (await html(alias)).html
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
  it('only shows images that are on the site', async () => {
    for (const alias of ALIASES) {
      const shown = images((await html(alias)).html)

      expect(shown.length).toBeGreaterThan(0)
      for (const image of shown) expect(existsSync(join(process.cwd(), 'public', image)), image).toBe(true)
    }
  })
})

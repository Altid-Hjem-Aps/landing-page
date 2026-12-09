import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { render } from '@react-email/render'
import { ENERGI_SIGNUP_TEMPLATES } from '@/emails/energi/templates'
import { resolveMailLink } from '@/lib/mail-links'

// The in-app Altid Energi sign-up's mails as the sync script uploads them to Resend (ALT-2502). The
// Hjem API fills them in; these are the names it sends.
const API_SENDS = {
  'energi-signup-receipt': ['first_name', 'free_period'],
  'energi-signup-receipt-moving': ['first_name', 'free_period', 'move_in_date', 'old_company'],
  'energi-signup-mitid-reminder': ['first_name'],
} as const
type Alias = keyof typeof API_SENDS
const ALIASES = Object.keys(API_SENDS) as Alias[]
const RECEIPTS: Alias[] = ['energi-signup-receipt', 'energi-signup-receipt-moving']
const MAIL_OF: Record<Alias, 'ed3' | 'ed4'> = {
  'energi-signup-receipt': 'ed3',
  'energi-signup-receipt-moving': 'ed3',
  'energi-signup-mitid-reminder': 'ed4',
}

async function html(alias: Alias) {
  const template = ENERGI_SIGNUP_TEMPLATES.find((t) => t.alias === alias)!
  return { template, html: await render(template.react) }
}

const placeholders = (page: string) => new Set([...page.matchAll(/\{\{\{(\w+)\}\}\}/g)].map((m) => m[1]))
/** What a reader sees: the body's text, a line break or the end of a block or cell read as a space. */
const text = (page: string) =>
  page.slice(page.indexOf('<body')).replace(/<br[^>]*>|<\/(p|td|div)>/g, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;| /g, ' ').replace(/\s+/g, ' ')
const hrefs = (page: string) => [...page.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])
const images = (page: string) => [...page.matchAll(/src="https:\/\/www\.altidhjem\.dk\/([^"]+)"/g)].map((m) => m[1])

const QUESTIONS =
  'Spørgsmål til elregning, forbrug eller opladning Vores venner hos Altid Energi hjælper dig bedst med spørgsmål om din elregning, dit forbrug eller opladning. ' +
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

  // Risk: "Hej ," to a member without a first name, or "Husk at opsige ." when the API knows no
  // old company: both are left out by the API and the template's own words fill in.
  it('fills in a missing first name and old company with words of its own', () => {
    const moving = ENERGI_SIGNUP_TEMPLATES.find((t) => t.alias === 'energi-signup-receipt-moving')!
    const fallback = (key: string) => moving.variables.find((v) => v.key === key)?.fallbackValue

    expect(fallback('first_name')).toBe('med dig')
    expect(fallback('old_company')).toBe('dit gamle elselskab')
    for (const template of ENERGI_SIGNUP_TEMPLATES) expect(template.variables.find((v) => v.key === 'first_name')?.fallbackValue).toBe('med dig')
  })

  // Figma 13097:691 word for word, and the subject and preheader from its notes. Risks: copy that
  // drifts from Figma, and the receipt telling anything about the member's accounts (Figma's
  // "Betales fra Lønkonto" row: the API has no account name, and the mail never names an account).
  it.each(RECEIPTS)('%s says what Figma says for the receipt', async (alias) => {
    const { template, html: page } = await html(alias)
    const seen = text(page)

    expect(template.subject).toBe('Tak for din tilmelding til Altid Energi')
    for (const line of [
      ...SHARED,
      'Hold øje med en mail fra Altid Energi, og godkend med MitID.',
      'Vi sender din tilmelding til Altid Energi. Hold øje med en mail fra dem inden for 1-2 hverdage, og godkend med MitID.',
      'Se din tilmelding',
      'Læser du mailen på computeren? Scan koden med din telefon, så kan du se din tilmelding i appen.',
      'Det har du sagt ja til Elabonnement {{{free_period}}} 0 kr. Elabonnement derefter fra 18 kr. om måneden Strøm Indkøbspris Betales med Betalingsservice Gebyr 0 kr. Læs vilkårene',
      'Det sker der nu Altid Energi skriver til dig Du får en mail inden for 1-2 hverdage. ' +
        'Du godkender med MitID Brug linket i mailen fra Altid Energi. ' +
        'Strømmen skifter Altid Energi klarer skiftet. Vi skriver til dig, når det sker.',
      'Fortryder du? Du har 14 dages fortrydelsesret.',
    ]) expect(seen, line).toContain(line)
    expect(seen).not.toMatch(/Betales fra|konto|Sofie|Norlys/i)
  })

  // B7b's reminder (Figma 13563:613) is the moving receipt's own: Altid Energi does not cancel the
  // old company when the member moves. Risks: a mover never told to cancel (two bills), or a member
  // who stays told to cancel what Altid Energi cancels for them.
  it('tells only the member who moves to cancel the old company, before the move-in date', async () => {
    const moving = text((await html('energi-signup-receipt-moving')).html)
    const staying = text((await html('energi-signup-receipt')).html)
    const reminder = 'Husk at opsige {{{old_company}}} Det gør Altid Energi ikke, når du flytter. Vi minder dig om det 7 dage før {{{move_in_date}}}.'

    expect(moving).toContain(`${reminder} Det har du sagt ja til`)
    expect(staying).not.toMatch(/opsige|flytter/)
  })

  // Figma 13097:1041 word for word. Risk: copy that drifts from Figma.
  it('says what Figma says in the MitID reminder', async () => {
    const { template, html: page } = await html('energi-signup-mitid-reminder')
    const seen = text(page)

    expect(template.subject).toBe('Husk at godkende med MitID')
    for (const line of [
      ...SHARED,
      'Find mailen fra Altid Energi. Det er det sidste, du skal gøre.',
      'Din tilmelding til Altid Energi mangler én ting: at du godkender med MitID, så de kan skifte din strøm.',
      'Åbn appen',
      'Læser du mailen på computeren? Scan koden med din telefon, så åbner appen.',
      'Sådan gør du Find mailen fra Altid Energi Kig også i uønsket post. ' +
        'Tryk på linket i mailen Det åbner Altid Energis egen side. ' +
        'Godkend med MitID Så klarer Altid Energi resten.',
      'Kan du ikke finde mailen? Skriv til hej@altidenergi.dk, eller ring på 44 440 440.',
    ]) expect(seen, line).toContain(line)
  })

  // Every button, picture and QR is a counted /m link of its own mail; the rest are Altid Energi's
  // terms and contact, and our fixed pages. A service mail has no unsubscribe link. Risks: a link
  // counted as unknown, or a receipt's tap counted as the reminder's.
  it('links its buttons, header and QR to counted links of its own mail', async () => {
    for (const alias of ALIASES) {
      const mail = MAIL_OF[alias]
      const links = hrefs((await html(alias)).html)
      const counted = links.filter((h) => h.startsWith('https://www.altidhjem.dk/m/'))

      expect(counted.sort(), alias).toEqual(['header', 'open', 'qr'].map((code) => `https://www.altidhjem.dk/m/${mail}/${code}`).sort())
      for (const href of counted) {
        const [, , , , m, l] = href.split('/')
        expect(resolveMailLink(m, l, null).valid, href).toBe(true)
      }
      expect(links.filter((h) => !counted.includes(h)).sort(), alias).toEqual(
        [
          ...(MAIL_OF[alias] === 'ed3' ? ['https://altidenergi.dk/el/forretningsbetingelser/'] : []),
          'https://altidhjem.dk',
          'https://www.linkedin.com/company/altid-hjem/',
          'mailto:hej@altidenergi.dk',
          'tel:+4544440440',
        ].sort(),
      )
    }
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

import { existsSync, readFileSync } from 'node:fs'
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
  'energi-december-update-app': COMMON,
  'energi-december-new-year': COMMON,
  'energi-december-new-year-own-bill': OWN_BILL,
  'energi-december-new-year-typical': TYPICAL,
} as const
type Alias = keyof typeof API_SENDS
const ALIASES = Object.keys(API_SENDS) as Alias[]
const AD: Alias[] = ['energi-december-gift', 'energi-december-new-year']
const OWN: Alias[] = ['energi-december-gift-own-bill', 'energi-december-new-year-own-bill']
const TYPICAL_RECEIPT: Alias[] = ['energi-december-gift-typical', 'energi-december-new-year-typical']
const MAIL_OF: Record<Alias, 'ed1' | 'ed8' | 'ed9'> = {
  'energi-december-gift': 'ed1',
  'energi-december-gift-own-bill': 'ed1',
  'energi-december-gift-typical': 'ed1',
  'energi-december-update-app': 'ed8',
  'energi-december-new-year': 'ed9',
  'energi-december-new-year-own-bill': 'ed9',
  'energi-december-new-year-typical': 'ed9',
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
  'Elabonnementet koster 0 kr. de første 3 måneder og derefter fra 18 kr. om måneden. Du betaler selv for strøm, afgifter og transport.'
const AD_CLAIM = 'Hvert andet elselskab tager over 450 kr. mere om året end Altid Energi i tillæg, gebyrer og abonnement.'
const AD_SOURCE =
  'Gælder 28 af 55 elselskaber hos Strømligning 3. december 2026. ' +
  'Beregnet på tillæg, gebyrer og abonnement ved 4.000 kWh om året på selskabets billigste variable elaftale. ' +
  'Altid Energi: fra 18 kr. om måneden. Selve elprisen er ikke med.'
const DEADLINE = {
  ed1: 'Tilbuddet udløber 31. december',
  ed9: '2 dage tilbage. 31. december kl. 23.59. Så slutter tilbuddet.',
}
/** Figma's markers of merge fields and example numbers, and the bonus band of an older design. */
const STALE = /Sofie|Eksempel|et eksempel|[Bb]onus|\{dit elselskab\}|\{elselskaber\}|\{kWh\}/
/** The jer-form the copy left on 15 Dec 2026: every mail speaks to "du". */
const JER = /\b(jer|jeres|I)\b/

describe('the Altid Energi December mails', () => {
  // Risk: Resend refuses to create a template whose name is longer than 50 characters, and the
  // sync stops before the mail exists.
  it.each(ALIASES)('%s has a name Resend accepts', (alias) => {
    expect(html(alias).template.name.length).toBeLessThanOrEqual(50)
  })

  // Risk: a name used in the template that the API does not send (Resend refuses the mail, or it
  // shows a raw placeholder), or one the API sends that the template does not declare.
  it.each(ALIASES)('%s uses and declares exactly what the API sends', (alias) => {
    const { template, html: page } = html(alias)

    expect([...placeholders(page)].sort()).toEqual([...API_SENDS[alias]].sort())
    expect(template.variables.map((v) => v.key).sort()).toEqual([...API_SENDS[alias]].sort())
  })

  // Figma section G, word for word, and the subject and preheader from its notes. Risk: copy that
  // drifts from the design, or the jer-form back.
  it.each(['energi-december-gift', 'energi-december-update-app', 'energi-december-new-year'] as Alias[])(
    '%s says what Figma says for its mail, to "du"',
    (alias) => {
      const { template, html: page } = html(alias)
      const lines = {
        ed1: [
          'Vi har en tidlig julegave til dig',
          '3 måneders gratis elabonnement. Tilmeld dig senest 31. december.',
          'Du får 3 måneders gratis elabonnement hos Altid Energi, når du tilmelder dig i Altid Hjem senest 31. december.',
          'Du får strøm til indkøbspris uden tillæg og gebyrer.',
          'Åbn gaven',
          DEADLINE.ed1,
        ],
        ed8: [
          'Ny version af Altid Hjem',
          'Se, hvad du kan spare på strøm, og skift elselskab direkte i appen.',
          'Der er kommet en ny version af Altid Hjem. Opdater appen, og se, hvad du kan spare på strøm og få adgang til de nye funktioner.',
          'Der er kommet en ny version af Altid Hjem. Opdater appen, og se, hvad du kan spare på strøm.',
          'Opdater Altid Hjem',
          'Se din personlige besparelse i appen.',
          'Skift elselskab med et swipe.',
          'Har du lagt ud for vennerne? Appen samler nu dine udlæg og viser, hvem der mangler at betale dig tilbage.',
          'Klar til at prøve det nye?',
        ],
        ed9: [
          'Start 2027 med 3 gratis måneder',
          'Om 2 dage slutter tilbuddet. Tilmeld dig senest 31. december kl. 23.59.',
          'Nytåret er lige om hjørnet, og om 2 dage slutter tilbuddet: 3 måneders gratis elabonnement hos Altid Energi, når du tilmelder dig i Altid Hjem senest 31. december kl. 23.59.',
          'Så starter du 2027 med strøm til indkøbspris uden tillæg og gebyrer.',
          'Se tilbuddet i appen',
          DEADLINE.ed9,
        ],
      }[MAIL_OF[alias]]
      expect(template.subject).toBe(lines[0])
      for (const line of lines.slice(1)) expect(text(page), line).toContain(line)
    },
  )

  // Risk: a variant that still speaks to "jer", or shows Figma's example marks as if they were copy.
  it.each(ALIASES)('%s speaks to "du" and shows no example marks', (alias) => {
    const seen = text(html(alias).html)

    expect(seen).not.toMatch(JER)
    expect(seen).not.toMatch(STALE)
  })

  // The lines every mail shares, checked once; the link test below shows every mail has them.
  // Mail 8 promotes Altid Energi too, so it carries the same consent line and Afmeld.
  it('says what Figma says in the lines every mail shares', () => {
    for (const alias of ['energi-december-gift', 'energi-december-update-app'] as Alias[]) {
      const seen = text(html(alias).html)
      for (const line of [
        'Hej {{{first_name}}},',
        'Mange hilsner',
        'Du får denne mail, fordi du har en konto i Altid Hjem og har sagt ja til nyheder. Afmeld',
        'Bedre råd til hjemmet. Altid.',
        'Altid Hjem ApS · Danmark · altidhjem.dk',
        'Følg os på LinkedIn',
      ]) expect(seen, `${alias}: ${line}`).toContain(line)
    }
  })

  // The ad's comparison, sent to a member the API has no typical receipt for: the claim with its
  // source right under it, and no bill of anyone's. Risks: a receipt with empty numbers, or the
  // ad's claim without its source.
  it.each(AD)('%s shows the ad\'s comparison with the source, and no bill', (alias) => {
    const page = html(alias).html
    const seen = text(page)
    const mail = MAIL_OF[alias] as 'ed1' | 'ed9'

    expect(seen).toContain(`${AD_CLAIM} ${AD_SOURCE} ${DEADLINE[mail]}`)
    expect(seen).toContain(`${TERMS} Mange hilsner`)
    expect(receipts(page)).toEqual([])
    for (const line of ['Samme strøm', 'sparer', 'Regningen', 'regning']) expect(seen, line).not.toContain(line)
  })

  // The member's own bill: the receipt drawn from this mail's token, desktop and phone, in the
  // picture of its own mail, the button under it, and the small print naming where the numbers come
  // from. Mail 9 draws its button inside the desktop receipt, so that picture is the link. Risks: a
  // receipt of the other mail's layout, or the button missing or pointing elsewhere.
  it.each(OWN)('%s shows the member\'s own bill in its mail\'s picture, with its button', (alias) => {
    const page = html(alias).html
    const seen = text(page)
    const ed9 = MAIL_OF[alias] === 'ed9'
    const files = ed9 ? ['ny-desk.png', 'ny-mob.png'] : ['desk.png', 'mob.png']

    expect(receipts(page)).toEqual(files.map((f) => `https://www.altidhjem.dk/m/receipt/{{{receipt}}}/${f}`))
    const bill = 'Samme strøm, lavere pris. Sådan ser din egen regning ud hos {{{company}}}. Se hele regningen i appen.'
    const button = ed9 ? 'Se tilbuddet i appen' : 'Se din personlige besparelse i appen'
    expect(seen).toContain(ed9 ? `${bill} ${bill} ${button} ${DEADLINE.ed9}` : `${bill} ${bill} ${button} ${button} ${DEADLINE.ed1}`)
    if (ed9) expect(page).toMatch(/<a href="https:\/\/www\.altidhjem\.dk\/m\/ed9\/offer"[^>]*><img src="https:\/\/www\.altidhjem\.dk\/m\/receipt\/\{\{\{receipt\}\}\}\/ny-desk\.png"/)
    expect(seen).toContain(`${TERMS} Regningen er regnet ud fra dine betalinger til {{{company}}} og priser fra Strømligning.`)
    expect(seen).not.toContain(AD_CLAIM)
  })

  // The typical receipt of five companies, never sold as the member's own bill, the companies and
  // the use named in the small print, and a button to the member's own saving in the app.
  it.each(TYPICAL_RECEIPT)('%s shows the typical receipt, never as the member\'s own bill', (alias) => {
    const page = html(alias).html
    const seen = text(page)
    const mail = MAIL_OF[alias] as 'ed1' | 'ed9'

    expect(receipts(page)).toHaveLength(2)
    const bill = 'Samme strøm, lavere pris. Slå spareforslag til i appen, og se, om du betaler for meget for den samme strøm.'
    const button = 'Se din besparelse i appen'
    expect(seen).toContain(`${bill} ${bill} ${button} ${button} ${DEADLINE[mail]}`)
    expect(seen).toContain(`${TERMS} *Gennemsnit af {{{companies}}} for et hus, ca. {{{kwh}}} kWh om året, med priser fra Strømligning i dit prisområde.`)
    for (const line of ['din egen regning', 'dine betalinger', AD_CLAIM]) expect(seen, line).not.toContain(line)
  })

  // Every mail's Afmeld is the member's own link from the API, and every other link is a counted
  // /m link of that mail or one of our fixed pages. Risk: an Afmeld to nowhere, or a QR or button
  // counted as an unknown link.
  it.each(ALIASES)('%s links Afmeld to the member\'s own link, and the rest to counted links of its mail', (alias) => {
    const mail = MAIL_OF[alias]
    const links = hrefs(html(alias).html)

    expect(links.filter((h) => h === '{{{unsubscribe_url}}}')).toHaveLength(1)
    const counted = links.filter((h) => h.startsWith('https://www.altidhjem.dk/m/'))
    const codes =
      mail === 'ed8'
        ? ['header', 'open', 'qr', 'saving', 'switch', 'expenses', 'end']
        : AD.includes(alias)
          ? ['header', 'open', 'qr', 'bill', 'deadline']
          : mail === 'ed9' && OWN.includes(alias)
            ? ['header', 'open', 'qr', 'offer', 'bill', 'deadline']
            : ['header', 'open', 'qr', 'saving', 'bill', 'deadline']
    expect(counted.sort()).toEqual(codes.map((code) => `https://www.altidhjem.dk/m/${mail}/${code}`).sort())
    for (const href of counted) {
      const [, , , , m, l] = href.split('/')
      expect(resolveMailLink(m, l, null).valid, href).toBe(true)
    }
    expect(links.filter((h) => !counted.includes(h) && h !== '{{{unsubscribe_url}}}').sort()).toEqual([
      'https://altidhjem.dk',
      'https://www.linkedin.com/company/altid-hjem/',
    ])
  })

  // Gmail's dark mode recolours HTML but never a picture (Notion, "Sådan designer vi mails"). Risk: a
  // designed block coded in HTML with a colour of its own, which turns dark in Gmail (the blue and
  // yellow blocks did, 14 Dec 2026). Only h1b's own page and footer may carry a colour.
  it.each(ALIASES)('%s draws every block as a picture', (alias) => {
    const page = html(alias).html
    const body = page.slice(page.indexOf('<body'))

    // The animated headers' CSS rounding is not a colour (see below).
    const gifCorners = MAIL_OF[alias] === 'ed8' ? [] : ['border-radius:0 0 46px 46px', 'border-radius:0 0 32px 32px']
    expect([...body.matchAll(/background-color:[^;"]+|bgcolor="[^"]+"|border-radius:[^;"]+/g)].map((m) => m[0])).toEqual([
      'bgcolor="#FDFAF4"',
      'background-color:#FDFAF4',
      'bgcolor="#FDFAF4"',
      'background-color:#FDFAF4',
      ...gifCorners,
      'border-radius:32px 32px 0 0',
      'bgcolor="#163223"',
    ])
  })

  // A GIF has no soft edges: its corners are jagged unless CSS rounds them (Notion, "Sådan designer
  // vi mails"), and Outlook on a computer shows only frame 1, which in mail 9 has no phones. Risks:
  // jagged corners, Outlook showing an empty header, the phones looping, the gift standing still.
  it.each(['energi-december-gift', 'energi-december-new-year'] as Alias[])('%s rounds its GIF header and gives Outlook the still one', (alias) => {
    const page = html(alias).html
    const mail = MAIL_OF[alias]
    expect(page).toContain(`<!--[if mso]><img src="https://www.altidhjem.dk/email/energi/december/v3/header_${mail}_desk.png"`)
    expect(page).toMatch(new RegExp(`header_${mail}_desk\\.gif"[^>]*border-radius:0 0 46px 46px`))
    expect(page).toMatch(new RegExp(`header_${mail}_mob\\.gif"[^>]*border-radius:0 0 32px 32px`))
  })

  it('loops the gift and plays the phones once', () => {
    // A GIF repeats only with a NETSCAPE2.0 loop block; without one it stops on its last frame.
    const loops = (file: string) => readFileSync(join(process.cwd(), 'public/email/energi/december/v4', file)).includes('NETSCAPE2.0')
    expect(['header_ed1_desk.gif', 'header_ed1_mob.gif'].map(loops)).toEqual([true, true])
    expect(['header_ed9_desk.gif', 'header_ed9_mob.gif'].map(loops)).toEqual([false, false])
  })

  // Every picture is a link to the store of the phone (Notion, "Sådan designer vi mails"). Risk: a
  // block a member taps that does nothing, as the bill and the deadline did (15 Dec 2026).
  it.each(ALIASES)('%s links every picture', (alias) => {
    const page = html(alias).html
    const unlinked = page.replace(/<a [^>]*>[\s\S]*?<\/a>/g, '')
    // h1b's shared footer is cut in slices round its own two links; the slices are no content.
    const pictures = [...unlinked.matchAll(/<img [^>]*src="([^"]+)"/g)].map((m) => m[1])
    expect(pictures.filter((src) => !src.includes('/email/launch/footer/'))).toEqual([])
  })

  // Risk: a title drawn as dark letters on a transparent picture, which a mail app's dark mode
  // cannot recolour, so it disappears on its dark page (mail 8's end title, 15 Dec 2026).
  it('writes mail 8\'s end title as text, which dark mode recolours', () => {
    expect(html('energi-december-update-app').html).toContain('>Klar til at prøve det nye?</p>')
    // Its pictures show Østdanmark's average bill and the free months: the terms and the average's source stand under them.
    expect(html('energi-december-update-app').html).toContain('*Gennemsnit af Modstrøm, EWII, Norlys, Andel Energi og Vindstød for et hus, ca. 5.000 kWh om året, med priser fra Strømligning i Østdanmark.')
    expect(html('energi-december-update-app').html).toContain('Elabonnementet koster 0 kr. de første 3 måneder')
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

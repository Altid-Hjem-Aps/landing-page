/**
 * Syncs email templates to Resend dashboard.
 * Run after editing any file in emails/ :
 *   npm run sync-templates                         (every template below)
 *   npm run sync-templates -- energi-december-gift (only the aliases named)
 *
 * Requires RESEND_API_KEY in .env.local (loaded automatically via dotenv).
 * A template is created or updated, then published, so the next send uses it.
 */
import 'dotenv/config'
import React from 'react'
import { render } from '@react-email/render'
import { Resend } from 'resend'
import WaitlistConfirmation from '../emails/WaitlistConfirmation'
import ReleaseEmail from '../emails/ReleaseEmail'
import BatchRolloutEmail from '../emails/BatchRolloutEmail'
import { ENERGI_DECEMBER_TEMPLATES, ENERGI_SIGNUP_TEMPLATES } from '../emails/energi/templates'

const resend = new Resend(process.env.RESEND_API_KEY ?? process.env.resend_api_key)

const PLACEHOLDER = '{{{first_name}}}'

const VARIABLES = [{ key: 'first_name', type: 'string' as const, fallbackValue: '' }]

const FROM = 'Altid Hjem <hej@altidhjem.dk>'

/** A mail as React, or as HTML built on the h1b template. */
type MailBody = { react: React.ReactElement } | { html: string }

/** The HTML Resend stores. */
const templateHtml = (body: MailBody) => ('html' in body ? Promise.resolve(body.html) : render(body.react))

type Template = {
  alias: string
  name: string
  subject: string
  from: string
  variables: { key: string; type: 'string'; fallbackValue?: string }[]
} & MailBody

const WAITLIST_TEMPLATES: Template[] = [
  {
    alias: 'waitlist-confirmation',
    name: 'Waitlist Confirmation',
    subject: 'Du er på Altid Hjem-ventelisten',
    from: FROM,
    react: React.createElement(WaitlistConfirmation, { firstName: PLACEHOLDER }),
    variables: VARIABLES,
  },
  {
    alias: 'waitlist-release',
    name: 'Release — Den er her',
    subject: 'Den er her.',
    from: FROM,
    react: React.createElement(ReleaseEmail, { firstName: PLACEHOLDER }),
    variables: VARIABLES,
  },
  {
    alias: 'waitlist-batch-rollout',
    name: 'Batch rollout — Større interesse',
    subject: 'En lille opdatering om Altid Hjem',
    from: FROM,
    react: React.createElement(BatchRolloutEmail, { firstName: PLACEHOLDER }),
    variables: VARIABLES,
  },
]

// The Altid Energi mails the Hjem API sends (emails/energi/templates.ts).
const TEMPLATES: Template[] = [...WAITLIST_TEMPLATES, ...[...ENERGI_DECEMBER_TEMPLATES, ...ENERGI_SIGNUP_TEMPLATES].map((t) => ({ ...t, from: FROM }))]

/** The aliases named on the command line, or every template. An unknown alias stops the run. */
function chosen(args: string[]): Template[] {
  if (args.length === 0) return TEMPLATES
  const unknown = args.filter((a) => !TEMPLATES.some((t) => t.alias === a))
  if (unknown.length > 0) throw new Error(`No template with alias ${unknown.join(', ')}`)
  return TEMPLATES.filter((t) => args.includes(t.alias))
}

// Every page: the account has more templates than one page holds, and an alias not found here
// would be created again and refused as taken.
async function getExistingTemplates(): Promise<Record<string, string>> {
  const map: Record<string, string> = {}
  let after: string | undefined
  for (;;) {
    const result = await resend.templates.list(after ? { limit: 100, after } : { limit: 100 })
    if (result.error) throw new Error(`Failed to list templates: ${result.error.message}`)
    const page = result.data!.data
    for (const t of page) {
      if (t.alias) map[t.alias] = t.id
    }
    if (!result.data!.has_more || page.length === 0) return map
    after = page[page.length - 1].id
  }
}

// A template the API sends from is used only once published, so a refused publish stops the run.
async function publish(alias: string, id: string) {
  const res = await resend.templates.publish(id)
  if (res.error) throw new Error(`Failed to publish "${alias}": ${res.error.message}`)
}

async function sync() {
  console.log('Fetching existing Resend templates...')
  const existing = await getExistingTemplates()

  for (const tpl of chosen(process.argv.slice(2))) {
    const existingId = existing[tpl.alias]

    if (existingId) {
      console.log(`Updating "${tpl.alias}" (${existingId})...`)
      const html = await templateHtml(tpl)
      const res = await resend.templates.update(existingId, {
        name: tpl.name,
        subject: tpl.subject,
        from: tpl.from,
        html,
        variables: tpl.variables,
      })
      if (res.error) throw new Error(`Failed to update "${tpl.alias}": ${res.error.message}`)
      await publish(tpl.alias, existingId)
      console.log(`  Published.`)
    } else {
      console.log(`Creating "${tpl.alias}"...`)
      const html = await templateHtml(tpl)
      const res = await resend.templates.create({
        name: tpl.name,
        alias: tpl.alias,
        subject: tpl.subject,
        from: tpl.from,
        html,
        variables: tpl.variables,
      })
      if (res.error) throw new Error(`Failed to create "${tpl.alias}": ${res.error.message}`)
      await publish(tpl.alias, res.data!.id)
      console.log(`  Created & published (id: ${res.data!.id}).`)
    }
  }

  console.log('\nDone.')
}

sync().catch((err) => {
  console.error(err)
  process.exit(1)
})

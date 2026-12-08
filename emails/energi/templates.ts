import React from 'react'
import { EnergiGiftEmail, EnergiGiftEndsEmail } from './EnergiDecemberEmail'

// The Altid Energi December mails as Resend templates, each mail in two variants: the ad's
// comparison (to everyone else) and the member's own bill (to a member whose own saving is at
// least 100 kr. a year, worked out from their payments). The Hjem API names each alias in its config (EnergiCampaign:GiftMailTemplate,
// GiftMailOwnBillTemplate, ReminderTemplate, ReminderOwnBillTemplate) and sends the variables below
// (services/EnergiCampaignMail.cs in altid-hjem-api): the two lists are one contract, and a name
// changed on one side only makes Resend refuse the mail.

type Variable = { key: string; type: 'string'; fallbackValue?: string }

const required = (...keys: string[]): Variable[] => keys.map((key) => ({ key, type: 'string' }))

/** Every mail greets by name; a member without one gets "Hej med dig,". */
const COMMON: Variable[] = [{ key: 'first_name', type: 'string', fallbackValue: 'med dig' }, ...required('unsubscribe_url')]

/** The member's own bill. Grøn strøm and Administration are left out by the API when the company
 * does not charge them, and their rows are hidden then. */
const RECEIPT: Variable[] = [
  ...required(
    'company',
    'markup_company', 'markup_strike',
    'trading_fee_company', 'trading_fee_strike',
    'payment_fee_company', 'payment_fee_strike',
    'subscription_company', 'subscription_strike', 'subscription_altid',
    'green_display', 'administration_display',
    'total_company', 'total_altid', 'times_dearer',
    'yearly',
  ),
  { key: 'green_company', type: 'string', fallbackValue: '' },
  { key: 'administration_company', type: 'string', fallbackValue: '' },
]

export type EnergiTemplate = {
  alias: string
  name: string
  subject: string
  variables: Variable[]
  react: React.ReactElement
}

export const ENERGI_DECEMBER_TEMPLATES: EnergiTemplate[] = [
  {
    alias: 'energi-december-gift',
    name: 'Altid Energi december · Mail 1 Julegaven (annoncen)',
    subject: 'Vi har en tidlig julegave til jer',
    variables: COMMON,
    react: React.createElement(EnergiGiftEmail, { bill: 'ad' }),
  },
  {
    alias: 'energi-december-gift-own-bill',
    name: 'Altid Energi december · Mail 1 Julegaven (egen regning)',
    subject: 'Vi har en tidlig julegave til jer',
    variables: [...COMMON, ...RECEIPT],
    react: React.createElement(EnergiGiftEmail, { bill: 'own' }),
  },
  {
    alias: 'energi-december-gift-ends',
    name: 'Altid Energi december · Mail 2 Gaven udløber (annoncen)',
    subject: 'Gaven udløber i morgen',
    variables: COMMON,
    react: React.createElement(EnergiGiftEndsEmail, { bill: 'ad' }),
  },
  {
    alias: 'energi-december-gift-ends-own-bill',
    name: 'Altid Energi december · Mail 2 Gaven udløber (egen regning)',
    subject: 'Gaven udløber i morgen',
    variables: [...COMMON, ...RECEIPT],
    react: React.createElement(EnergiGiftEndsEmail, { bill: 'own' }),
  },
]

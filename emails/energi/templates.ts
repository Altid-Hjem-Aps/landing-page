import React from 'react'
import { render } from '@react-email/render'
import { EnergiGiftEmail, EnergiGiftEndsEmail } from './EnergiDecemberEmail'
import { energiSignupReceiptHtml } from './EnergiSignupEmail'

// The Altid Energi December mails as Resend templates, each mail in three variants: the member's
// own bill (to a member whose own saving is at least 100 kr. a year, worked out from their
// payments), the typical receipt of five companies (to everyone else) and the ad's comparison (to a
// member the API has no typical receipt for). The Hjem API names each alias in its config
// (EnergiCampaign:GiftMailTemplate, GiftMailOwnBillTemplate, GiftMailTypicalTemplate,
// ReminderTemplate, ReminderOwnBillTemplate, ReminderTypicalTemplate) and sends the variables below
// (services/EnergiCampaignMail.cs in altid-hjem-api): the two lists are one contract, and a name
// changed on one side only makes Resend refuse the mail.

type Variable = { key: string; type: 'string'; fallbackValue?: string }

const required = (...keys: string[]): Variable[] => keys.map((key) => ({ key, type: 'string' }))

/** Every mail greets by name; a member without one gets "Hej med dig,". */
// Left out when blank, and the mail greets "Hej med dig,".
const FIRST_NAME: Variable = { key: 'first_name', type: 'string', fallbackValue: 'med dig' }
const COMMON: Variable[] = [FIRST_NAME, ...required('unsubscribe_url')]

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

/** The typical receipt: the same rows, with "5 elselskaber i snit" as its company, the companies by
 * name and the use it is priced at. */
const TYPICAL: Variable[] = [...RECEIPT, ...required('companies', 'kwh')]

export type EnergiTemplate = {
  alias: string
  name: string
  subject: string
  variables: Variable[]
} & MailBody

/** A mail as React, or as HTML built on the h1b template. */
export type MailBody = { react: React.ReactElement } | { html: string }

/** The HTML Resend stores. */
export const templateHtml = (body: MailBody) => ('html' in body ? Promise.resolve(body.html) : render(body.react))

export const ENERGI_DECEMBER_TEMPLATES: EnergiTemplate[] = [
  {
    alias: 'energi-december-gift',
    name: 'Energi december · Mail 1 Julegaven (annoncen)',
    subject: 'Vi har en tidlig julegave til jer',
    variables: COMMON,
    react: React.createElement(EnergiGiftEmail, { bill: 'ad' }),
  },
  {
    alias: 'energi-december-gift-own-bill',
    name: 'Energi december · Mail 1 Julegaven (egen regning)',
    subject: 'Vi har en tidlig julegave til jer',
    variables: [...COMMON, ...RECEIPT],
    react: React.createElement(EnergiGiftEmail, { bill: 'own' }),
  },
  {
    alias: 'energi-december-gift-typical',
    name: 'Energi december · Mail 1 Julegaven (5 selskaber)',
    subject: 'Vi har en tidlig julegave til jer',
    variables: [...COMMON, ...TYPICAL],
    react: React.createElement(EnergiGiftEmail, { bill: 'typical' }),
  },
  {
    alias: 'energi-december-gift-ends',
    name: 'Energi december · Mail 2 Udløber (annoncen)',
    subject: 'Gaven udløber i morgen',
    variables: COMMON,
    react: React.createElement(EnergiGiftEndsEmail, { bill: 'ad' }),
  },
  {
    alias: 'energi-december-gift-ends-own-bill',
    name: 'Energi december · Mail 2 Udløber (egen regning)',
    subject: 'Gaven udløber i morgen',
    variables: [...COMMON, ...RECEIPT],
    react: React.createElement(EnergiGiftEndsEmail, { bill: 'own' }),
  },
  {
    alias: 'energi-december-gift-ends-typical',
    name: 'Energi december · Mail 2 Udløber (5 selskaber)',
    subject: 'Gaven udløber i morgen',
    variables: [...COMMON, ...TYPICAL],
    react: React.createElement(EnergiGiftEndsEmail, { bill: 'typical' }),
  },
]

// The in-app Altid Energi sign-up's mails as Resend templates (ALT-2502): mail 3, the receipt right
// after the swipe. They are service mails, sent to
// the member who signed up, so they have no unsubscribe link. Resend templates fill in variables
// and cannot branch, so the API picks the receipt's alias by the sign-up's situation: switching
// gets energi-signup-receipt, movingIn gets energi-signup-receipt-moving. Each has a -nps variant
// that ends with n1's NPS question (EnergiSignup:NpsReceiptTemplate and NpsMovingReceiptTemplate
// in the API), sent only to a member whose address is proven and who said yes to Altid Hjem's
// mail marketing; everyone else gets the plain one.
//
// What the API sends (names as Resend takes them):
// - first_name: the member's first name. Left out when blank, and the mail greets "Hej med dig,".
// - free_period: the free months as the receipt's row reads them, "de første 3 måneder", or "den
//   første måned" when the offer had ended at the swipe (offerFreeMonths 1).
// - move_in_date (moving only): the move-in date as Danish text, as B7b writes it: "1. februar".
// - old_company (moving only): the company the member leaves, as the app names it ("Norlys"). Left
//   out when unknown, and the mail says "dit gamle elselskab".
// - nps_token (-nps only): the member's NPS invite token for campaign energi-signup, which each
//   number's link carries to the thank-you page, /anbefal/<n>?t=<token>, as in n1.


const SWITCHING_RECEIPT: Variable[] = [FIRST_NAME, ...required('free_period')]
const MOVING_RECEIPT: Variable[] = [
  FIRST_NAME,
  ...required('free_period', 'move_in_date'),
  { key: 'old_company', type: 'string', fallbackValue: 'dit gamle elselskab' },
]
const NPS_TOKEN = required('nps_token')

export const ENERGI_SIGNUP_TEMPLATES: EnergiTemplate[] = [
  {
    alias: 'energi-signup-receipt',
    name: 'Energi tilmelding · Mail 3 Kvittering (skifter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: SWITCHING_RECEIPT,
    html: energiSignupReceiptHtml({ situation: 'switching', nps: false }),
  },
  {
    alias: 'energi-signup-receipt-moving',
    name: 'Energi tilmelding · Mail 3 Kvittering (flytter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: MOVING_RECEIPT,
    html: energiSignupReceiptHtml({ situation: 'movingIn', nps: false }),
  },
  {
    alias: 'energi-signup-receipt-nps',
    name: 'Energi tilmelding · Mail 3 med NPS (skifter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: [...SWITCHING_RECEIPT, ...NPS_TOKEN],
    html: energiSignupReceiptHtml({ situation: 'switching', nps: true }),
  },
  {
    alias: 'energi-signup-receipt-moving-nps',
    name: 'Energi tilmelding · Mail 3 med NPS (flytter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: [...MOVING_RECEIPT, ...NPS_TOKEN],
    html: energiSignupReceiptHtml({ situation: 'movingIn', nps: true }),
  },
]

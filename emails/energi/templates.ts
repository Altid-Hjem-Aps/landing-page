import { UPDATE_SUBJECT, energiGiftHtml, energiUpdateHtml } from './EnergiDecemberEmail'
import { energiSignupReceiptHtml } from './EnergiSignupEmail'

// The Altid Energi December mails as Resend templates. Mail 1 (day 0) and mail 9 (29 December) each
// in three variants: the member's own bill (to a member whose own saving is at least 100 kr. a year,
// worked out from their payments), the typical receipt of five companies (to everyone else) and the
// ad's comparison (to a member the API has no typical receipt for). Mail 8 goes on day 0 instead of
// mail 1 to a member whose app cannot open the gift. The Hjem API names each alias in its config
// (EnergiCampaign:GiftMailTemplate, GiftMailOwnBillTemplate, GiftMailTypicalTemplate,
// GiftMailUpdateTemplate, NewYearMailTemplate, NewYearMailOwnBillTemplate,
// NewYearMailTypicalTemplate) and sends the variables below (services/EnergiCampaignMail.cs in
// altid-hjem-api): the two lists are one contract, and a name changed on one side only makes Resend
// refuse the mail.

type Variable = { key: string; type: 'string'; fallbackValue?: string }

const required = (...keys: string[]): Variable[] => keys.map((key) => ({ key, type: 'string' }))

/** Every mail greets by name; a member without one gets "Hej med dig,". */
// Left out when blank, and the mail greets "Hej med dig,".
const FIRST_NAME: Variable = { key: 'first_name', type: 'string', fallbackValue: 'med dig' }
const COMMON: Variable[] = [FIRST_NAME, ...required('unsubscribe_url')]

/** The bills' receipt is a picture drawn per mail (app/m/receipt): the mail carries only its
 * token, receipt, and the names its small print gives. The own bill names the member's company;
 * the typical receipt the companies it is an average of and the use it is priced at. */
const OWN_BILL: Variable[] = [...COMMON, ...required('receipt', 'company')]
const TYPICAL: Variable[] = [...COMMON, ...required('receipt', 'companies', 'kwh')]

export type EnergiTemplate = {
  alias: string
  name: string
  subject: string
  variables: Variable[]
  /** The HTML Resend stores, built on the h1b template. */
  html: string
}

const GIFT_SUBJECT = 'Vi har en tidlig julegave til dig'
const NEW_YEAR_SUBJECT = 'Start 2027 med 3 gratis måneder'

export const ENERGI_DECEMBER_TEMPLATES: EnergiTemplate[] = [
  { alias: 'energi-december-gift', name: 'Energi december · Mail 1 Julegaven (annoncen)', subject: GIFT_SUBJECT, variables: COMMON, html: energiGiftHtml('ed1', 'ad') },
  { alias: 'energi-december-gift-own-bill', name: 'Energi december · Mail 1 Julegaven (egen regning)', subject: GIFT_SUBJECT, variables: OWN_BILL, html: energiGiftHtml('ed1', 'own') },
  { alias: 'energi-december-gift-typical', name: 'Energi december · Mail 1 Julegaven (5 selskaber)', subject: GIFT_SUBJECT, variables: TYPICAL, html: energiGiftHtml('ed1', 'typical') },
  { alias: 'energi-december-update-app', name: 'Energi december · Mail 8 Opdater appen', subject: UPDATE_SUBJECT, variables: COMMON, html: energiUpdateHtml() },
  { alias: 'energi-december-new-year', name: 'Energi december · Mail 9 Nytår (annoncen)', subject: NEW_YEAR_SUBJECT, variables: COMMON, html: energiGiftHtml('ed9', 'ad') },
  { alias: 'energi-december-new-year-own-bill', name: 'Energi december · Mail 9 Nytår (egen regning)', subject: NEW_YEAR_SUBJECT, variables: OWN_BILL, html: energiGiftHtml('ed9', 'own') },
  { alias: 'energi-december-new-year-typical', name: 'Energi december · Mail 9 Nytår (5 selskaber)', subject: NEW_YEAR_SUBJECT, variables: TYPICAL, html: energiGiftHtml('ed9', 'typical') },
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
//   første måned" when the offer had ended at the swipe (offerFreeMonths 1). Only in the alt text:
//   the block is a picture.
// - free_months: the same as a number, "3" or "1", which picks the picture of "Det har du sagt ja
//   til". Only those two exist.
// - nps_token (-nps only): the member's NPS invite token for campaign energi-signup, which each
//   number's link carries to the thank-you page, /anbefal/<n>?t=<token>, as in n1.


// The moving receipt's reminder is one picture for everyone, so both take the same variables.
const RECEIPT_VARIABLES: Variable[] = [FIRST_NAME, ...required('free_period', 'free_months')]
const NPS_TOKEN = required('nps_token')

export const ENERGI_SIGNUP_TEMPLATES: EnergiTemplate[] = [
  {
    alias: 'energi-signup-receipt',
    name: 'Energi tilmelding · Mail 3 Kvittering (skifter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: RECEIPT_VARIABLES,
    html: energiSignupReceiptHtml({ situation: 'switching', nps: false }),
  },
  {
    alias: 'energi-signup-receipt-moving',
    name: 'Energi tilmelding · Mail 3 Kvittering (flytter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: RECEIPT_VARIABLES,
    html: energiSignupReceiptHtml({ situation: 'movingIn', nps: false }),
  },
  {
    alias: 'energi-signup-receipt-nps',
    name: 'Energi tilmelding · Mail 3 med NPS (skifter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: [...RECEIPT_VARIABLES, ...NPS_TOKEN],
    html: energiSignupReceiptHtml({ situation: 'switching', nps: true }),
  },
  {
    alias: 'energi-signup-receipt-moving-nps',
    name: 'Energi tilmelding · Mail 3 med NPS (flytter)',
    subject: 'Tak for din tilmelding til Altid Energi',
    variables: [...RECEIPT_VARIABLES, ...NPS_TOKEN],
    html: energiSignupReceiptHtml({ situation: 'movingIn', nps: true }),
  },
]

import type { Bill, Values } from '@/app/m/receipt/picture'

// The Hjem API's read of a December campaign mail's receipt (POST /api/EnergiCampaign/receipt,
// docs/services/energi-campaign.md in altid-hjem-api), for its picture (app/m/receipt).

/** How long the Hjem API may take to answer, body included. */
export const RECEIPT_UPSTREAM_TIMEOUT_MS = 5000

export type Receipt = { bill: Bill; values: Values }

/** The Hjem API, from NEXT_PUBLIC_API_URL, as lib/nps.server.ts reads it. Throws when it is not
 * set: never a silent default to production. */
function hjemApiUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL
  if (!url) throw new Error('NEXT_PUBLIC_API_URL is not set')
  return url
}

function isValues(v: unknown): v is Values {
  return typeof v === 'object' && v !== null && Object.values(v).every((x) => typeof x === 'string')
}

/** The receipt the token names, or null when the Hjem API knows no such token (its 404). Throws
 * when the API cannot be reached, answers anything else, or breaks the contract. The token goes in
 * the body, so no log stores it (redirect: 'error' keeps it from following a Location). */
export async function readReceipt(token: string): Promise<Receipt | null> {
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(new Error(`the Hjem API did not answer within ${RECEIPT_UPSTREAM_TIMEOUT_MS} ms`)),
    RECEIPT_UPSTREAM_TIMEOUT_MS,
  )
  try {
    const res = await fetch(`${hjemApiUrl()}/api/EnergiCampaign/receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`the Hjem API answered ${res.status} for a receipt`)
    const body: unknown = await res.json()
    if (typeof body !== 'object' || body === null || !('bill' in body) || !('values' in body))
      throw new Error('the Hjem API sent a receipt without bill and values')
    const { bill, values } = body
    if ((bill !== 'own' && bill !== 'typical') || !isValues(values)) throw new Error(`the Hjem API sent a receipt with bill ${String(bill)}`)
    return { bill, values }
  } finally {
    clearTimeout(timer)
  }
}

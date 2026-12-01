import { NextRequest } from 'next/server'
import { callHjemNps, npsAnswer, readNpsRequest } from '@/lib/nps.server'

// A tap on "Kopiér og bedøm" (or "Bedøm Altid Hjem") on /anbefal/<n>: POST {score, link}, sent by
// components/NpsAnswer.tsx as the store opens, with the link id from the page's URL fragment.
// The Hjem API keeps the first tap, so the thank-you mail n1t is not sent to someone who already
// went to rate the app.

export const dynamic = 'force-dynamic'

const ROUTE = 'nps-store-click'

/** The body is {"score":10,"link":"<32 hex>"}. */
const MAX_BODY_BYTES = 256

export async function POST(req: NextRequest) {
  // readNpsRequest refuses a tab of another number or another tap (409 other-number).
  const read = await readNpsRequest(req, ROUTE, MAX_BODY_BYTES)
  if (!('token' in read)) return read

  // The number tapped in the mail goes along: the Hjem API records the tap with that number, also
  // when it now holds another one (it never answers score_changed here). 409 busy: it met another
  // write for the token on each try and recorded nothing; the page only logs it, the store opens.
  const call = await callHjemNps(ROUTE, 'store-click', { token: read.token, score: read.score })
  if ('refusal' in call) return call.refusal
  return npsAnswer(204)
}

export function GET() {
  return npsAnswer(405)
}

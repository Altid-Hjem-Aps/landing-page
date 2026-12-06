import { after, NextRequest } from 'next/server'
import { trackAnonymousServer } from '@/lib/amplitude.server'
import { MAIL_LINK_EVENT, mailLinkEventProps, npsAnswerLinkCode } from '@/lib/mail-links'
import { answeredLinksCookie, jsonField, npsBand, NPS_ANSWERED_COOKIE, NPS_ANSWERED_EVENT, NPS_COOKIE_MAX_AGE, NPS_COOKIE_OPTIONS, NPS_ERROR } from '@/lib/nps'
import { callHjemNps, npsAnswer, readNpsRequest } from '@/lib/nps.server'
import { looksLikeCrawler } from '@/lib/referral'

// The answer to the NPS question in news mail n1: POST {score, link}, sent by the /anbefal/<n>
// page when it opens (components/NpsAnswer.tsx). The token, the number tapped and the tap's link
// id come from the cookie proxy.ts set. The score must be that number and the link the id
// proxy.ts put in the page's URL fragment (409 other-number otherwise): a tab still waiting to be
// shown never answers with the token of a later tap on this device, not even the same number in
// another person's mail. The Hjem API logs the score and works out the answer that stands (the
// latest that does not look like a mail scanner's, or one a comment or store tap confirmed), and
// answers 404 for a token it does not know.
//
// Each tap stores its answer once. Once the Hjem API has it, the route adds the tap's link id to
// the answered cookie (lib/nps.ts, NPS_ANSWERED_COOKIE), and a second answer for the same link id
// is refused with 409 answered without calling the Hjem API: a reloaded or restored tab must not
// send its number again, which would overwrite a newer answer from another device and move its
// time. The page shows a 409 answered as stored. A new tap in the mail is a new link id, and is
// stored. The route never writes the mail link's cookie (NPS_COOKIE): its request may carry an
// older tap than the browser holds by the time the reply lands.
//
// The Hjem API answers {score, band, firstName, firstAnswer}. Only the call that stored the
// person's first answer (firstAnswer: true) is counted in Amplitude, anonymously like a mail-link
// tap (app/m/[mail]/[link]/route.ts): 'Launch Mail Link Clicked' with the same properties, so the
// admin's mail funnel sees the number tapped, and 'NPS Answered' {score, band}. A second number or
// a second device is stored but not counted again. Never the token, the name or the comment.
//
// So Amplitude holds the FIRST answer per person, and the Hjem API's database the LATEST: the
// NPS figure is read from the database, never from Amplitude (lib/nps.ts, NPS_ANSWERED_EVENT,
// which also says why an answer whose reply was lost to a timeout is never counted). The page
// only reads whether it got through, so a stored answer is a 204.

export const dynamic = 'force-dynamic'

const ROUTE = 'nps-answer'

/** {"score":10,"link":"<32 hex>"} is 54 bytes. */
const MAX_BODY_BYTES = 256

export async function POST(req: NextRequest) {
  // A scanner that runs the page's script is not a person answering.
  if (looksLikeCrawler(req.headers.get('user-agent'))) return npsAnswer(403)

  const read = await readNpsRequest(req, ROUTE, MAX_BODY_BYTES)
  if (!('token' in read)) return read
  const { token, score, linkId, answeredLinks } = read
  if (read.answered) return npsAnswer(409, { error: NPS_ERROR.answered })

  // Stored by the Hjem API even when its reply is lost to the timeout: the page is told it
  // failed, and the retry is not counted in Amplitude (firstAnswer: false). See NPS_ANSWERED_EVENT.
  // Two taps in flight at once: the one whose call reaches the Hjem API last wins, even when it is
  // the older tap (decided: the Hjem API keeps the latest call, not the latest tap).
  const call = await callHjemNps(ROUTE, 'answer', { token, score })
  if ('refusal' in call) return call.refusal

  // The count depends on firstAnswer, so an answer without it is a broken contract, not a
  // reason to guess: the score is stored, but the page is told it failed and the log says why.
  const firstAnswer = jsonField(call.upstream.body, 'firstAnswer')
  if (typeof firstAnswer !== 'boolean') {
    console.error(`${ROUTE}: the Hjem API answered ${call.upstream.status} without firstAnswer`)
    return npsAnswer(502, { error: NPS_ERROR.upstream })
  }

  if (firstAnswer) {
    const link = npsAnswerLinkCode(score)
    const events: Array<[string, Record<string, unknown>]> = [
      [MAIL_LINK_EVENT, mailLinkEventProps({ mail: 'n1', link, store: 'web', valid: true })],
      [NPS_ANSWERED_EVENT, { score, band: npsBand(score) }],
    ]
    after(async () => {
      // Each event on its own: one that fails must not lose the other. The answer is stored in
      // the Hjem API either way; only that count is missing.
      const results = await Promise.allSettled(events.map(([event, props]) => trackAnonymousServer(event, props)))
      results.forEach((result, i) => {
        if (result.status === 'rejected') {
          const e: unknown = result.reason
          console.error(`nps answer not counted in Amplitude: ${events[i][0]}`, e instanceof Error ? e.message : e)
        }
      })
    })
  }
  const res = npsAnswer(204)
  const answered = answeredLinksCookie(answeredLinks, linkId)
  res.cookies.set(NPS_ANSWERED_COOKIE, answered, { ...NPS_COOKIE_OPTIONS, maxAge: NPS_COOKIE_MAX_AGE })
  return res
}

// Only POST answers. Explicit, so a link scanner or a prefetch can never record a score.
export function GET() {
  return npsAnswer(405)
}

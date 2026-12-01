import { NextRequest } from 'next/server'
import { COMMENT_MAX_LENGTH, NPS_ERROR, cleanNpsComment } from '@/lib/nps'
import { callHjemNps, npsAnswer, readNpsRequest } from '@/lib/nps.server'

// The words a person writes under their NPS answer: POST {score, link, comment}, sent by the Send button on
// /anbefal/<n> (components/NpsAnswer.tsx). Stored by the Hjem API only. The text never goes to
// Amplitude or the logs. The Hjem API answers 409 not_answered when the token has no answer yet,
// 409 score_changed when its answer is another number than this page's and this page's number was
// not answered in the last 60 minutes, and 409 busy when it met
// another write for the token on each try (nothing stored: the page keeps the words for Send).

export const dynamic = 'force-dynamic'

const ROUTE = 'nps-comment'

/** 2000 characters, each escaped as \uXXXX in the worst case, and the JSON around them. */
const MAX_BODY_BYTES = 16 * 1024

export async function POST(req: NextRequest) {
  // readNpsRequest refuses a tab of another number or another tap (409 other-number).
  const read = await readNpsRequest(req, ROUTE, MAX_BODY_BYTES)
  if (!('token' in read)) return read
  // The score is the number tapped in the mail (readNpsRequest has checked the body's against
  // it): the Hjem API keeps the words with this number, and answers 409 score_changed only when it
  // now holds another and this one was not answered in the last 60 minutes, so words written long
  // after the person answered again never land as if made for the newer answer.
  const { token, score, body } = read

  // NULs go and a lone surrogate becomes U+FFFD, so the Hjem API only ever gets text it can store
  // (cleanNpsComment). The page cleans and measures with the same function before Send, so a 400
  // here for an empty or too long comment means the page and this route have drifted apart.
  const comment = typeof body.comment === 'string' ? cleanNpsComment(body.comment) : ''
  if (!comment || comment.length > COMMENT_MAX_LENGTH) return npsAnswer(400, { error: NPS_ERROR.invalid })

  const call = await callHjemNps(ROUTE, 'comment', { token, score, comment })
  if ('refusal' in call) return call.refusal
  return npsAnswer(204)
}

export function GET() {
  return npsAnswer(405)
}

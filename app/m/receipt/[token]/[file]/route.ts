import { ImageResponse } from 'next/og'
import { NextResponse } from 'next/server'
import { readReceipt } from '@/lib/energi-receipt.server'
import { receiptFonts } from '@/app/m/receipt/fonts'
import { receiptPicture, type Mail, type Screen } from '@/app/m/receipt/picture'

// https://www.altidhjem.dk/m/receipt/<token>/<file>: the receipt picture of a December mail, drawn
// per mail from the numbers the Hjem API keeps under the mail's token (app/m/receipt/picture.tsx).
// desk.png and mob.png are mail 1's block, ny-desk.png and ny-mob.png mail 9's. These URLs sit in
// sent mails: do not rename the route or its files.

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const FILES: Record<string, { mail: Mail; screen: Screen }> = {
  'desk.png': { mail: 'gift', screen: 'desk' },
  'mob.png': { mail: 'gift', screen: 'mob' },
  'ny-desk.png': { mail: 'newYear', screen: 'desk' },
  'ny-mob.png': { mail: 'newYear', screen: 'mob' },
}

/** A token is base64url, 43 characters for the API's 32 bytes. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/

const gone = () => new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; file: string }> }) {
  const { token, file } = await params
  const picture = Object.hasOwn(FILES, file) ? FILES[file] : undefined
  if (!picture || !TOKEN.test(token)) return gone()
  const receipt = await readReceipt(token)
  if (!receipt) return gone()
  const { element, width, height } = receiptPicture(picture.mail, picture.screen, receipt.bill, receipt.values)
  // Drawn whole before answering: ImageResponse draws while it streams, and a picture that fails
  // there would already have gone out as a 200 that mail apps keep. A height left undefined (the
  // phone's) is passed as such, so Satori sizes the picture to the block instead of next/og's 630.
  const png = await new ImageResponse(element, { width, height, fonts: await receiptFonts() }).arrayBuffer()
  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      // The receipt under a token is the mail's for good: mail apps, Gmail's proxy and Vercel's CDN
      // (s-maxage) may keep it, so a reopened mail does not ask the Hjem API again.
      'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
      'X-Robots-Tag': 'noindex',
    },
  })
}

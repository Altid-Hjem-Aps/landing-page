/** Draws the fixed average bill the waiting list gets with mail 1 (they have no account, so no
 * receipt from the API): the typical receipt of Østdanmark (DK2) as the API drew it on 15 Dec
 * 2026, its small print in the mail names the area. Run: npx tsx scripts/render-waitlist-receipt.tsx OUT_DIR */
import { writeFileSync } from 'node:fs'
import { ImageResponse } from 'next/og'
import { receiptPicture } from '../app/m/receipt/picture'
import { receiptFonts } from '../app/m/receipt/fonts'

const VALUES = {
  company: '5 elselskaber i snit',
  companies: 'Modstrøm, EWII, Norlys, Andel Energi og Vindstød',
  markup_company: '991', markup_strike: 'line-through',
  trading_fee_company: '7', trading_fee_strike: 'line-through',
  payment_fee_company: '83', payment_fee_strike: 'line-through',
  subscription_company: '235', subscription_strike: 'line-through', subscription_altid: '216',
  green_display: 'none', administration_display: 'none',
  total_company: '1.316', total_altid: '216', times_dearer: '6,1', yearly: '1.100',
}

async function main(out: string) {
for (const screen of ['desk', 'mob'] as const) {
  const { element, width, height } = receiptPicture('gift', screen, 'typical', VALUES)
  const png = Buffer.from(await new ImageResponse(element, { width, height, fonts: await receiptFonts() }).arrayBuffer())
  writeFileSync(`${out}/receipt_waitlist_dk2_${screen}_2.png`, png)
  console.log(screen, png.length)
}
}

void main(process.argv[2])

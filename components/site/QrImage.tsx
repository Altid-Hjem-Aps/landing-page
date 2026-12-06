'use client'

import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useGuide } from '@/components/StoreBadges'
import { DECEMBER_FOOTER_QR, GUIDE_QR_SOURCES, guideQrImage, isDecemberPage, qrImage, type GuideQrSource, type QrSource } from '@/lib/store-links'
import { QR } from './copy'

// A place's QR code (qrImage): on a guide, the guide's own code for the places that have one
// (GUIDE_QR_SOURCES), so a scan reaches the store with the guide's campaign (ALT-1713). On the
// December page the footer's code carries the Meta ads' campaign.
export default function QrImage({ source, size }: { source: QrSource; size: number }) {
  const guide = useGuide()
  const december = isDecemberPage(usePathname()) && source === 'footer'
  const own = guide && (GUIDE_QR_SOURCES as readonly QrSource[]).includes(source)
  const src = december ? DECEMBER_FOOTER_QR : own ? guideQrImage(guide, source as GuideQrSource) : qrImage(source)
  return <Image src={src} alt={QR.alt} width={size} height={size} />
}

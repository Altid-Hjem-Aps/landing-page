import type { Metadata } from 'next'
import { connection } from 'next/server'
import { DECEMBER_PAGE, NAV } from '@/components/site/copy'
import BillCheck from '@/components/site/BillCheck'
import DecemberFaq from '@/components/site/DecemberFaq'
import DecemberCompare from '@/components/site/DecemberCompare'
import DecemberHero from '@/components/site/DecemberHero'
import DecemberSteps from '@/components/site/DecemberSteps'
import EngagementTracker from '@/components/site/EngagementTracker'
import FinalCta from '@/components/site/FinalCta'
import { dmSans } from '@/components/site/fonts'
import { DecemberAdProvider } from '@/components/site/useDecemberAd'
import { MotionPrefs } from '@/components/site/MotionPrefs'
import Privacy from '@/components/site/Privacy'
import Proof from '@/components/site/Proof'
import Reveal from '@/components/site/Reveal'
import SiteFooter from '@/components/site/SiteFooter'
import SiteNav from '@/components/site/SiteNav'
import Story from '@/components/site/Story'
import Zoomer from '@/components/site/Zoomer'
import { decemberOfferSecondsLeft } from '@/lib/energi-offer'
import { DECEMBER_PAGE_PATH, decemberAdCode } from '@/lib/store-links'
import { SITE_IMAGE } from '@/lib/site-image'
import { getComparison } from '@/lib/elselskaber'
import '../site.css'

// The page the Meta ads for Altid Energi's December offer link to (5 Dec 2026): the front page's
// hero made over for the offer (the offer, the countdown, the store buttons, Energi's screens),
// the bill check with its calculator (read on the visitor's device, nothing uploaded), the front
// page's step guide told around the offer, its privacy block, its "from Altid Energi to Altid
// Hjem" block with the campaign's FAQ, and its final block. A real page, not a redirect: Meta refuses
// redirecting links for this kind of campaign. Its store links carry their own campaign
// (lib/store-links.ts DECEMBER_CAMPAIGN), so the ads' downloads can be told apart in the stores,
// and a visit from an ad also carries the ad's code on Google Play (decemberStoreLink: as
// utm_content; the App Store keeps the one campaign).
// Not for search: it is the ads' page for one month, so it stays out of the index and the
// sitemap.
//
// Rendered for each request, so the offer and its title follow the clock on the server too: the
// first paint says 3 months until 31 December 23:59, and the standing offer from 1 January.

const PAGE_URL = `https://www.altidhjem.dk${DECEMBER_PAGE_PATH}`

/** The offer's seconds left at this request (call after connection(), so it is never prerendered). */
const secondsLeftNow = () => decemberOfferSecondsLeft(Date.now())

export async function generateMetadata(): Promise<Metadata> {
  await connection()
  const december = secondsLeftNow() > 0
  const title = december ? DECEMBER_PAGE.meta.title : DECEMBER_PAGE.meta.standingTitle
  const description = december ? DECEMBER_PAGE.meta.description : DECEMBER_PAGE.meta.standingDescription
  return {
    title,
    description,
    alternates: { canonical: PAGE_URL },
    robots: { index: false, follow: true },
    openGraph: { title, description, url: PAGE_URL, siteName: 'Altid Hjem', locale: 'da_DK', type: 'website', images: [SITE_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [SITE_IMAGE] },
  }
}

export default async function DecemberPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection()
  const serverSeconds = secondsLeftNow()
  // The Meta ad the visit came from (utm_content), so the first HTML's store links carry it. An
  // address with a utm_content that is no ad code of ours says the visit came another way.
  const raw = (await searchParams).utm_content
  const content = Array.isArray(raw) ? raw[0] : raw
  const ad = decemberAdCode(content)
  const comparison = await getComparison()
  return (
    <div className={`site ${dmSans.variable}`}>
      <DecemberAdProvider ad={ad} named={content !== undefined}>
        <MotionPrefs>
          <a href="#indhold" className="skip">
            {NAV.skip}
          </a>
          <SiteNav base="/" getApp storesHere />
          <main id="indhold">
            <DecemberHero serverSeconds={serverSeconds} />
            {/* App of the Day and what people say about the app, right under the hero where visits
              decide (Thor 10 Dec 2026), standing still. */}
            <Proof still title={DECEMBER_PAGE.voicesTitle} voices={DECEMBER_PAGE.voices} />
            {/* altidenergi.dk's price comparison under the voices (Thor 11 Dec 2026). */}
            <DecemberCompare comparison={comparison} />
            <DecemberSteps serverSeconds={serverSeconds} />
            <BillCheck serverSeconds={serverSeconds} />
            <Privacy />
            {/* The front page's "from Altid Energi to Altid Hjem" block, zooming into the FAQ, here
              with the campaign's own questions until 31 December. */}
            <Zoomer>
              <Story />
              <DecemberFaq serverSeconds={serverSeconds} />
            </Zoomer>
            <FinalCta />
          </main>
          <EngagementTracker />
        </MotionPrefs>
        <SiteFooter />
        <Reveal />
      </DecemberAdProvider>
    </div>
  )
}

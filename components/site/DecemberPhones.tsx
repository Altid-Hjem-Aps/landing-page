'use client'

import { adCreative, adSoundFilm, isElprisAd } from '@/lib/store-links'
import { type AdScreen, DECEMBER_PAGE } from './copy'
import ClayPeek from './ClayPeek'
import CyclingPhone from './CyclingPhone'
import FilmPhone from './FilmPhone'
import { useDecemberAd } from './useDecemberAd'
import { useDecemberOn } from './useDecemberOffer'

// The December hero's two phones (DecemberHero): Energi in the app on the big one, the saving and
// the new agreement on the small one. Until 31 December 23:59 the saving carries its 3-month
// sticker; from then on the standing offer's receipt, also on a page left open over midnight.
// A visitor from one of the ads sees that ad again on the big phone (Thor 10 Dec 2026): its film,
// looped, with a button for its sound, or its picture; the small phone as for everyone. Visitors
// from the price ads (isElprisAd) also see the clay figure from those ads peeking in from the
// sides of the screen. Until the offer ends; after it, everyone gets the page's own phones.
export default function DecemberPhones({ serverSeconds }: { serverSeconds: number }) {
  const december = useDecemberOn(serverSeconds)
  const ad = useDecemberAd(true)
  const creative = adCreative(ad)
  if (december && creative) {
    const screen: AdScreen = DECEMBER_PAGE.adScreens[creative]
    return (
      <div className="h-phones" data-ad={creative}>
        {isElprisAd(ad) ? <ClayPeek left={DECEMBER_PAGE.clay.left} right={DECEMBER_PAGE.clay.right} /> : null}
        <div className="h-phone">
          {screen.film ? (
            <FilmPhone src={screen.film} poster={screen.poster} label={screen.label} sound={adSoundFilm(creative)} />
          ) : (
            <CyclingPhone screens={[{ src: screen.poster, alt: screen.label }]} sizes="(max-width: 767px) 52vw, 320px" preload />
          )}
        </div>
        <div className="h-second">
          <CyclingPhone screens={[DECEMBER_PAGE.billScreen]} sizes="(max-width: 767px) 44vw, 210px" />
        </div>
      </div>
    )
  }
  return (
    <div className="h-phones">
      <div className="h-phone">
        <CyclingPhone screens={DECEMBER_PAGE.mainScreens} sizes="(max-width: 767px) 62vw, 320px" preload />
      </div>
      <div className="h-second">
        {/* Only the bill, always (Thor 10 Dec 2026): the 3 months as a gift until 31 December, the
            first month free after. */}
        <CyclingPhone screens={[december ? DECEMBER_PAGE.billScreen : DECEMBER_PAGE.standingSaving]} sizes="(max-width: 767px) 44vw, 210px" />
      </div>
    </div>
  )
}

'use client'

import { DECEMBER_PAGE } from './copy'
import CyclingPhone from './CyclingPhone'
import { useDecemberOn } from './useDecemberOffer'

// The December hero's two phones (DecemberHero): Energi in the app on the big one, the saving and
// the new agreement on the small one. Until 31 December 23:59 the saving carries its 3-month
// sticker; from then on the standing offer's receipt, also on a page left open over midnight.
export default function DecemberPhones({ serverSeconds }: { serverSeconds: number }) {
  const december = useDecemberOn(serverSeconds)
  const agreement = DECEMBER_PAGE.secondScreens[1]
  return (
    <div className="h-phones">
      <div className="h-phone">
        <CyclingPhone screens={DECEMBER_PAGE.mainScreens} sizes="(max-width: 767px) 62vw, 320px" preload />
      </div>
      <div className="h-second">
        <CyclingPhone screens={december ? DECEMBER_PAGE.secondScreens : [DECEMBER_PAGE.standingSaving, agreement]} sizes="(max-width: 767px) 44vw, 210px" />
      </div>
    </div>
  )
}

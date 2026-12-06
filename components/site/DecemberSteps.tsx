'use client'

import { useMemo } from 'react'
import { DECEMBER_STEPS } from './copy'
import Steps from './Steps'
import { useDecemberOn } from './useDecemberOffer'

// The front page's step guide told around Altid Energi's December offer (DECEMBER_STEPS): the
// same photos and motion, without the front page's "Psst" icon and partner, which tell another
// story. Until 31 December 23:59 step 03 shows the saving with its 3-month sticker and step 04 is
// the 3 months; from then on the standing offer's receipt and words, also on a page left open
// over midnight.
export default function DecemberSteps({ serverSeconds }: { serverSeconds: number }) {
  const december = useDecemberOn(serverSeconds)
  // Once per change of offer: Steps listens to the page's scroll with these steps.
  const copy = useMemo(() => {
    if (december) return DECEMBER_STEPS
    const [one, two, three, four] = DECEMBER_STEPS.steps
    return {
      title: DECEMBER_STEPS.standingTitle,
      steps: [one, two, { ...three, ...DECEMBER_STEPS.standingStep3 }, { ...four, ...DECEMBER_STEPS.standingStep4 }],
    }
  }, [december])
  return <Steps copy={copy} psst={false} />
}

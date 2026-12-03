import type { TimeLeft } from '@/lib/energi-offer'
import { DECEMBER_OFFER } from './copy'

// The December offer's countdown as plain figures over their unit (OfferPopup, EnergiSticky), and
// as running text (EnergiOffer). Whole minutes: a page that counts seconds nags.

type Unit = keyof typeof DECEMBER_OFFER.clock.units

function withUnit(value: number, unit: Unit): [number, string] {
  const [one, many] = DECEMBER_OFFER.clock.units[unit]
  return [value, value === 1 ? one : many]
}

const parts = (left: TimeLeft, short: boolean) => [withUnit(left.days, 'days'), withUnit(left.hours, 'hours'), withUnit(left.minutes, short ? 'min' : 'minutes')]

/** "28 dage 10 timer 20 min.", a figure never parted from its unit. */
export const timeLeftText = (left: TimeLeft) =>
  parts(left, true)
    .map((part) => part.join(' '))
    .join(' ')

/** `short` writes "min." where the columns are narrow. */
export default function OfferClock({ left, short = false }: { left: TimeLeft; short?: boolean }) {
  return (
    <div className="oc">
      <p className="oc-label">{DECEMBER_OFFER.clock.label}</p>
      <p className="oc-row">
        {parts(left, short).map(([value, unit], i) => (
          <span key={i} className="oc-part">
            <b>{value}</b> <span>{unit}</span>
          </span>
        ))}
      </p>
    </div>
  )
}

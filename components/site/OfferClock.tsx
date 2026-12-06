import type { TimeLeft } from '@/lib/energi-offer'
import { DECEMBER_OFFER } from './copy'

// The December offer's countdown as plain figures over their unit (OfferPopup, EnergiSticky), and
// as running text (EnergiOffer). The seconds are for the eye: a screen reader gets the rest, so the
// card's name is not new every second.

type Unit = keyof typeof DECEMBER_OFFER.clock.units

const unitOf = (value: number, unit: Unit) => DECEMBER_OFFER.clock.units[unit][value === 1 ? 0 : 1]

/** Two figures, so the line keeps its width while the seconds run. */
const padded = (seconds: number) => String(seconds).padStart(2, '0')

/** "28 dage 10 timer 21 min. 05 sek.", a figure never parted from its unit. */
export function OfferTimeText({ left }: { left: TimeLeft }) {
  const parts = [
    [left.days, unitOf(left.days, 'days')],
    [left.hours, unitOf(left.hours, 'hours')],
    [left.minutes, unitOf(left.minutes, 'min')],
  ]
  return (
    <b>
      {parts.map((part) => part.join(' ')).join(' ')} <span aria-hidden="true">{`${padded(left.seconds)} ${unitOf(left.seconds, 'sec')}`}</span>
    </b>
  )
}

/** `short` writes "min." and "sek." where the columns are narrow. */
export default function OfferClock({ left, short = false }: { left: TimeLeft; short?: boolean }) {
  const parts = [
    { value: String(left.days), unit: unitOf(left.days, 'days') },
    { value: String(left.hours), unit: unitOf(left.hours, 'hours') },
    { value: String(left.minutes), unit: unitOf(left.minutes, short ? 'min' : 'minutes') },
    { value: padded(left.seconds), unit: unitOf(left.seconds, short ? 'sec' : 'seconds'), quiet: true },
  ]
  return (
    <div className="oc">
      <p className="oc-label">{DECEMBER_OFFER.clock.label}</p>
      <p className="oc-row">
        {parts.map(({ value, unit, quiet }, i) => (
          <span key={i} className="oc-part" aria-hidden={quiet}>
            <b>{value}</b> <span>{unit}</span>
          </span>
        ))}
      </p>
    </div>
  )
}

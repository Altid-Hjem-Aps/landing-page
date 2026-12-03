// Altid Energi's December offer: 3 months of the electricity subscription free instead of 1, for
// new customers who sign up through Altid Hjem by 31 December 2026 at 23:59 (agreed with Altid
// Energi 3 Dec 2026). This is the one place that knows when it ends. Everything that shows the
// offer asks here, so at midnight it all goes back to the first month free by itself, also on a
// page that is already open.

/** Midnight in Denmark, whatever time zone the visitor's clock is in. */
export const DECEMBER_OFFER_ENDS = Date.parse('2027-01-01T00:00:00+01:00')

/** Whole seconds left, rounded up so the last second reads 1 and 0 means it is over. */
export function decemberOfferSecondsLeft(now: number): number {
  return Math.max(0, Math.ceil((DECEMBER_OFFER_ENDS - now) / 1000))
}

export type TimeLeft = { days: number; hours: number; minutes: number; seconds: number }

export function splitSeconds(total: number): TimeLeft {
  return { days: Math.floor(total / 86_400), hours: Math.floor((total % 86_400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 }
}

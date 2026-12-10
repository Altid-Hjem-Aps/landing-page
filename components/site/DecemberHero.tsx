import StoreBadges from '@/components/StoreBadges'
import { DECEMBER_PAGE } from './copy'
import DecemberHeroCopy from './DecemberHeroCopy'
import DecemberNotes from './DecemberNotes'
import DecemberPhones from './DecemberPhones'
import GetAppButton from './GetAppButton'
import HeroFilm from './HeroFilm'
import HeroOrbit from './HeroOrbit'

// The top of the Meta ads' page (/december), the front page's hero made over for Altid Energi's
// December offer (Thor 5 Dec 2026), centred. Until the offer ends the film card (HeroFilm) sits centred
// right under the heading (Thor 10 Dec 2026): the offer as the heading, its 3 months marked, the film, the deadline and the countdown, the
// store pills (a QR code each on a computer, one button to the visitor's own store on a phone),
// Altid Energi's three promises under them (Thor 10 Dec 2026: more trust and value) and its
// customer count, with no App Store stars or app user count (Thor 10 Dec 2026: two counts side by
// side confuse, and the offer is Altid Energi's), then the two phones showing Energi and the bill saving in turn, the app's
// notifications about cheap hours coming in beside them and only Energi's icon circling them, a
// lap faster than the front page's four (Thor 5 Dec 2026: Energi only, notifications about when
// power costs least and saving tips, the icon faster since it is alone). On a phone
// the offer and the store button sit above the short cookie banner (CookieBanner on this page).
export default function DecemberHero({ serverSeconds }: { serverSeconds: number }) {
  return (
    <section id="top" data-b="hero" className="h dh" aria-labelledby="dh-title">
      <div className="h-text">
        <DecemberHeroCopy serverSeconds={serverSeconds} film={<HeroFilm serverSeconds={serverSeconds} />}>
          <div className="h-pills dh-pills" data-rise="2" data-hero-store>
            <StoreBadges position="hero" variant="cream" size="lg" className="store-row justify-center" motion qr />
            <GetAppButton position="hero" />
          </div>
          <ul className="dh-promises">
            {DECEMBER_PAGE.promises.map((promise) => (
              <li key={promise}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M3.2 8.4l3 3 6.6-6.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {promise}
              </li>
            ))}
          </ul>
          <p className="dh-trust">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <circle cx="8" cy="8" r="8" fill="currentColor" />
              <path d="M4.6 8.3l2.2 2.2 4.6-4.8" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {DECEMBER_PAGE.trust}
          </p>
        </DecemberHeroCopy>
      </div>
      <div className="h-bottom" data-fade>
        <DecemberNotes />
        <HeroOrbit only="energi" turnMs={{ wide: 12000, phone: 9000 }} />
        <DecemberPhones serverSeconds={serverSeconds} />
      </div>
    </section>
  )
}

import StoreBadges from '@/components/StoreBadges'
import AppRating from './AppRating'
import DecemberHeroCopy from './DecemberHeroCopy'
import DecemberNotes from './DecemberNotes'
import DecemberPhones from './DecemberPhones'
import GetAppButton from './GetAppButton'
import HeroOrbit from './HeroOrbit'

// The top of the Meta ads' page (/december), the front page's hero made over for Altid Energi's
// December offer (Thor 5 Dec 2026): the offer as the heading, the deadline and the countdown, the
// store pills (a QR code each on a computer, one button to the visitor's own store on a phone)
// and the stars, then the two phones showing Energi and the bill saving in turn, the app's
// notifications about cheap hours coming in beside them and only Energi's icon circling them, a
// lap faster than the front page's four (Thor 5 Dec 2026: Energi only, notifications about when
// power costs least and saving tips, the icon faster since it is alone). On a phone
// the offer and the store button sit above the short cookie banner (CookieBanner on this page).
export default function DecemberHero({ serverSeconds }: { serverSeconds: number }) {
  return (
    <section id="top" data-b="hero" className="h dh" aria-labelledby="dh-title">
      <div className="h-text">
        <DecemberHeroCopy serverSeconds={serverSeconds}>
          <div className="h-pills dh-pills" data-rise="2" data-hero-store>
            <StoreBadges position="hero" variant="cream" size="lg" className="store-row justify-center" motion qr />
            <GetAppButton position="hero" />
          </div>
          <AppRating />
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

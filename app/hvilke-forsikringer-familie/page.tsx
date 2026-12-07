import type { Metadata } from 'next'
import { SITE_IMAGE } from '@/lib/site-image'
import Guide, { type GuideFaq, GuideApp, GuideLink as A, GuideSteps } from '@/components/site/Guide'
import { GUIDES } from '@/lib/guides'

// Written by the recipe (docs/guide-recipe.md) in the SEO-kørsel of 7 Dec 2026 (ALT-2415). What the
// law requires is borger.dk's (motor vehicles) and the dog act's § 8; the lender's demands are
// Bolius' and borger.dk's; what Tænk recommends, the indbo cover and its price range are Forbrugerrådet
// Tænk's; the kasko average is FDM's; what a job's pension often includes is Ældre Sagen's.
export const metadata: Metadata = {
  title: 'Hvilke forsikringer har en familie brug for? | Altid Hjem',
  description:
    'Loven kræver kun 2 forsikringer: ansvar på bil, motorcykel eller knallert og på hunden. Indboforsikringen er den vigtigste for de fleste, skriver Tænk.',
  alternates: { canonical: 'https://www.altidhjem.dk/hvilke-forsikringer-familie' },
  openGraph: {
    title: 'Hvilke forsikringer har en familie brug for?',
    description:
      'Loven kræver kun 2 forsikringer: ansvar på bil, motorcykel eller knallert og på hunden. Indboforsikringen er den vigtigste for de fleste, skriver Tænk.',
    url: 'https://www.altidhjem.dk/hvilke-forsikringer-familie',
    type: 'article',
    images: [SITE_IMAGE],
  },
  twitter: { card: 'summary_large_image', images: [SITE_IMAGE] },
}

const BORGER_BIL = 'https://www.borger.dk/transport-trafik-rejser/biler-og-koerekort/biler/bilforsikringer'
const HUNDELOVEN = 'https://www.retsinformation.dk/eli/lta/2021/329'
const BOLIUS_BRAND = 'https://www.bolius.dk/brandforsikring-af-boligen-18406'
const TAENK_BEDST = 'https://taenk.dk/privatoekonomi/forsikringer/forsikring-bedst-billigst'
const TAENK_INDBO = 'https://taenk.dk/privatoekonomi/forsikringer/indboforsikring'
const TAENK_ULYKKE = 'https://taenk.dk/privatoekonomi/forsikringer/ulykkesforsikringer'
const TAENK_LOYAL = 'https://taenk.dk/privatoekonomi/forsikringer/det-er-dyrt-vaere-en-loyal-kunde-i-forsikringsselskaber'
const FDM_PRIS = 'https://fdm.dk/nyheder/nyt-om-trafik-og-biler/2025-02-derfor-stiger-prisen-paa-din-bilforsikring'
const AELDRE_SAGEN = 'https://www.aeldresagen.dk/viden-og-raadgivning/vaerd-at-vide/f/forsikring/inden-man-vaelger-forsikring'
const FORSIKRINGSGUIDEN = 'https://www.forsikringsguiden.dk'

// Hver forsikring efter, om loven kræver den. Priserne står kun, hvor en kilde giver dem.
const OVERSIGT: { forsikring: string; krav: string; hvornaar: string; pris: string }[] = [
  { forsikring: 'Ansvar på bil, motorcykel eller knallert', krav: 'Lovkrav', hvornaar: 'Når køretøjet kører på offentlig vej', pris: 'Ikke oplyst' },
  { forsikring: 'Hundeansvarsforsikring', krav: 'Lovkrav', hvornaar: 'Når I har hund', pris: 'Ikke oplyst' },
  { forsikring: 'Indboforsikring', krav: 'Anbefalet', hvornaar: 'De fleste husstande', pris: '1.700-3.000 kr. om året' },
  { forsikring: 'Husforsikring', krav: 'Krav fra banken', hvornaar: 'Når I ejer huset og har lån i det', pris: 'Ikke oplyst' },
  { forsikring: 'Kasko på bilen', krav: 'Krav ved billån', hvornaar: 'Når bilen er købt på lån', pris: '6.239 kr. i gennemsnit i 2024' },
  { forsikring: 'Rejseforsikring', krav: 'Anbefalet', hvornaar: 'Når I rejser', pris: 'Ikke oplyst' },
  { forsikring: 'Ulykkesforsikring', krav: 'Frivillig', hvornaar: 'Efter jeres behov', pris: 'Ikke oplyst' },
]

// FAQ bruges to steder: synligt på siden og som FAQPage-schema.
const FAQ: GuideFaq[] = [
  {
    q: 'Hvilke forsikringer har en familie brug for?',
    a: [
      'Loven kræver kun ansvarsforsikring på bil, motorcykel eller knallert og på hunden, hvis I har en. Ifølge Forbrugerrådet Tænk er indboforsikringen den vigtigste for de fleste.',
      'Ejer I huset og har lån i det, kræver banken næsten altid, at det er brandforsikret.',
    ],
  },
  {
    q: 'Er det lovpligtigt at have en indboforsikring?',
    a: ['Nej, indboforsikringen er frivillig. Den dækker til gengæld mere end jeres ting, for den indeholder også en ansvarsforsikring og en retshjælpsforsikring, skriver Forbrugerrådet Tænk.'],
  },
  {
    q: 'Er børnene dækket af forældrenes indboforsikring?',
    a: [
      'Ja. Indboforsikringen dækker som udgangspunkt alle i husstanden, både børn og voksne, ifølge Forbrugerrådet Tænk.',
      'Flytter et barn hjemmefra, kan det i visse selskaber stadig være dækket, til det fylder 18 eller 21 år.',
    ],
  },
  {
    q: 'Skal hunden have en ansvarsforsikring?',
    a: ['Ja. Ifølge hundelovens § 8 skal den, der har hunden, holde den ansvarsforsikret. Forsikringen betaler for skader, som hunden laver på andre.'],
  },
  {
    q: 'Hvor tit skal vi gennemgå vores forsikringer?',
    a: ['Mindst hvert andet år, anbefaler Forbrugerrådet Tænk. Gør det også, når familien ændrer sig, for eksempel når I flytter sammen, får børn eller køber bil eller hus.'],
  },
  {
    q: 'Hvad er Altid Hjem?',
    a: [
      'Altid Hjem er en dansk app, der samler madplan, strøm, forsikring og økonomi ét sted, så I får ét overblik, ét login.',
      'I kan hente den gratis i App Store og Google Play.',
    ],
  },
  {
    q: 'Koster Altid Hjem noget?',
    a: [
      'Nej, appen er gratis at hente, og det er gratis at oprette en profil.',
      'I betaler kun for det, I selv vælger at bruge, for eksempel strøm fra Altid Energi, hvis I bliver kunder.',
    ],
  },
]

export default function HvilkeForsikringerFamilie() {
  return (
    <Guide
      title={GUIDES['/hvilke-forsikringer-familie'].title}
      lead={
        <>
          <p>
            2 forsikringer kræver loven af en familie: ansvarsforsikring på bil, motorcykel eller knallert, ifølge borger.dk, og ansvarsforsikring på hunden, ifølge
            hundeloven. Resten vælger I selv.
          </p>
          <p>
            Ifølge Forbrugerrådet Tænk er indboforsikringen den vigtigste for de fleste. Ejer I huset og har lån i det, kræver banken næsten altid en brandforsikring.
          </p>
        </>
      }
      meta={<>Bygger på borger.dk, hundeloven, Forbrugerrådet Tænk og Bolius</>}
      answer={{
        label: 'Forsikringer, loven kræver',
        value: '2',
        unit: 'lovkrav',
        note: 'Ansvarsforsikring på bil, motorcykel eller knallert, og på hunden. Kun hvis I har dem, ifølge borger.dk og hundeloven.',
      }}
      factors={{ label: 'Det afgør behovet', items: ['Bil og hund', 'Ejer eller lejer', 'Børn i husstanden', 'Hvad jobbet dækker', 'Hvor meget I kan betale selv'] }}
      faq={FAQ}
      cta={{
        eyebrow: 'Alle familiens forsikringer ét sted',
        heading: 'Hent Altid Hjem, og saml familiens forsikringer',
        subtitle: 'Skriv jeres forsikringer, priser og fornyelser ind i appen, så kan I se, hvad I har, og nå at tjekke dem før næste fornyelse.',
      }}
      page={{
        path: '/hvilke-forsikringer-familie',
        description: metadata.description as string,
        published: GUIDES['/hvilke-forsikringer-familie'].published,
        updated: GUIDES['/hvilke-forsikringer-familie'].updated,
      }}
      sources={{
        checked: '2026-12-07',
        items: [
          { publisher: 'borger.dk', title: 'Bilforsikringer', href: BORGER_BIL, note: 'Læst 7. december 2026' },
          { publisher: 'Retsinformation', title: 'Bekendtgørelse af lov om hunde (hundeloven), § 8', href: HUNDELOVEN, note: 'Lovbekendtgørelse nr. 329 af 2. marts 2021' },
          { publisher: 'Bolius', title: 'Brandforsikring af boligen', href: BOLIUS_BRAND, note: 'Ajourført 22. juni 2023' },
          { publisher: 'Forbrugerrådet Tænk', title: 'Sådan finder du den bedste og billigste forsikring', href: TAENK_BEDST, note: '1. april 2025' },
          { publisher: 'Forbrugerrådet Tænk', title: 'Sådan finder du den bedste og billigste indboforsikring', href: TAENK_INDBO, note: '21. maj 2024' },
          { publisher: 'Forbrugerrådet Tænk', title: 'Ulykkesforsikring: Det skal du vide, før du tager stilling', href: TAENK_ULYKKE, note: '23. oktober 2026' },
          { publisher: 'Forbrugerrådet Tænk', title: 'Det er dyrt at være en loyal kunde i forsikringsselskaber', href: TAENK_LOYAL, note: '2. april 2025' },
          { publisher: 'FDM', title: 'Derfor stiger prisen på din bilforsikring', href: FDM_PRIS, note: '25. februar 2025. Gennemsnitspriser på data fra Samlino.dk' },
          { publisher: 'Ældre Sagen', title: 'Inden man vælger forsikring', href: AELDRE_SAGEN, note: 'Redigeret 14. januar 2026' },
          { publisher: 'Forsikringsguiden', title: 'Uvildig og nem sammenligning af forsikringer', href: FORSIKRINGSGUIDEN, note: 'Læst 7. december 2026' },
        ],
      }}
      related={['/hvad-koster-indboforsikring', '/hvad-koster-forsikring', '/skift-forsikringsselskab']}
    >
      <section>
        <h2>Hvilke forsikringer er et krav ved lov?</h2>
        <p>
          Kun få. Biler, motorcykler og knallerter, der kører på offentlig vej, skal have en lovpligtig ansvarsforsikring, skriver <A href={BORGER_BIL}>borger.dk</A>. Den
          betaler, hvis I laver skade på andre med køretøjet.
        </p>
        <p>
          Har I hund, skal den også være ansvarsforsikret. Det står i <A href={HUNDELOVEN}>hundelovens § 8</A>: Den, der har hunden, skal erstatte de skader, den laver, og
          skal holde den ansvarsforsikret.
        </p>
        <p>
          Andre krav kommer fra den, der låner jer penge. Har I lånt til bilen, kræver selskabet som regel kasko, skriver borger.dk. Brandforsikring af huset er ikke et
          lovkrav, men banker og realkreditinstitutter kræver stort set altid, at huset er brandforsikret, før I kan låne i det, skriver <A href={BOLIUS_BRAND}>Bolius</A>.
        </p>
      </section>
      <section>
        <h2>Hvilke forsikringer bør en familie have?</h2>
        <p>
          <A href={TAENK_BEDST}>Forbrugerrådet Tænk</A> nævner tre: indboforsikring, rejseforsikring og husforsikring, hvis I ejer jeres hus. Indboforsikringen er den
          vigtigste for de fleste, skriver Tænk, for selv om I ikke synes, I ejer meget, kan det blive dyrt at købe det hele igen.
        </p>
        <p>
          Tabellen samler, hvad der er et krav, og hvad der er et valg. En indboforsikring koster typisk 1.700 til 3.000 kroner om året for en gennemsnitsfamilie, ifølge{' '}
          <A href={TAENK_INDBO}>Forbrugerrådet Tænk</A>, og en kaskoforsikring kostede i gennemsnit 6.239 kroner i 2024, ifølge <A href={FDM_PRIS}>FDM</A>. Hvor der ikke
          findes en uafhængig pris, står der Ikke oplyst.
        </p>
        <div className="gd-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Forsikring</th>
                <th scope="col">Krav eller valg</th>
                <th scope="col">Hvornår</th>
                <th scope="col">Pris</th>
              </tr>
            </thead>
            <tbody>
              {OVERSIGT.map((f) => (
                <tr key={f.forsikring}>
                  <th scope="row">{f.forsikring}</th>
                  <td>{f.krav}</td>
                  <td>{f.hvornaar}</td>
                  <td>{f.pris}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2>Hvad dækker indboforsikringen for familien?</h2>
        <p>
          Mere end jeres ting. Ifølge <A href={TAENK_INDBO}>Forbrugerrådet Tænk</A> indeholder en indboforsikring også en ansvarsforsikring og en retshjælpsforsikring.
          Ansvarsforsikringen dækker, hvis en i familien kommer til at ødelægge andres ting eller skade andre. Retshjælpen dækker nogle af udgifterne til en sag, for
          eksempel med en nabo.
        </p>
        <p>
          Det er derfor, indboforsikringen betyder så meget for en familie med børn: Den dækker hele husstanden, så I har ansvar og retshjælp for alle i hjemmet på én
          police. Læs, <A href="/hvad-koster-indboforsikring">hvad en indboforsikring koster</A>, og hvad der afgør prisen.
        </p>
      </section>
      <section>
        <h2>Er børnene dækket af jeres forsikringer?</h2>
        <p>
          Af indboforsikringen, ja. Den dækker som udgangspunkt alle i husstanden, både børn og voksne, skriver <A href={TAENK_INDBO}>Forbrugerrådet Tænk</A>. Lejere og
          logerende er normalt ikke dækket.
        </p>
        <p>
          Flytter et barn hjemmefra, kan det i visse selskaber stadig være dækket af jeres indboforsikring, til det fylder 18 eller 21 år og bor alene, skriver Tænk.
          Spørg jeres selskab, før barnet flytter, så I ved, om det skal have sin egen.
        </p>
        <p>
          En ulykkesforsikring er anderledes. Hvem den dækker, står i policen, så se efter, om børnene er nævnt, før I regner med, at de er dækket.
        </p>
      </section>
      <section>
        <h2>Har familien brug for en ulykkesforsikring?</h2>
        <p>
          Det kommer an på jer. En ulykkesforsikring kan give et engangsbeløb efter en ulykke, men den dækker langt fra alle skader og er ikke nødvendigvis relevant for
          alle, skriver <A href={TAENK_ULYKKE}>Forbrugerrådet Tænk</A>.
        </p>
        <p>
          Tjek først, hvad I allerede har gennem jobbet. Mange har forsikringer i en pensionsordning fra arbejdspladsen, ofte med en sundhedsforsikring og en forsikring
          mod tab af erhvervsevne, skriver <A href={AELDRE_SAGEN}>Ældre Sagen</A>. Mange arbejdspladser har også en gruppelivsforsikring og en gruppeulykkesforsikring.
        </p>
        <p>Vælg derefter, om I vil dække det, der mangler. Tænk over, hvem i familien der har brug for dækningen, og hvad I ville gøre uden den.</p>
      </section>
      <section>
        <h2>Hvilke forsikringer kan familien vente med eller springe over?</h2>
        <p>
          Dem, der dækker noget, I allerede har dækket. Har I to hver jeres indboforsikring, efter I er flyttet sammen, kan I betale for den samme dækning to gange, for
          indboforsikringen dækker hele husstanden. Læg policerne ved siden af hinanden, og få selskaberne til at bekræfte, hvem der er dækket, før I opsiger noget.
        </p>
        <p>
          Det samme gælder sundheds- og ulykkesforsikringer, som jobbet måske allerede giver. Se også, om I har tilvalg på en forsikring, som I ikke bruger. Læs mere om
          dobbeltdækning i guiden om, <A href="/hvad-koster-forsikring">hvad forsikring koster i Danmark</A>.
        </p>
      </section>
      <section>
        <h2>Hvor tit skal I gennemgå familiens forsikringer?</h2>
        <p>
          Mindst hvert andet år, anbefaler <A href={TAENK_LOYAL}>Forbrugerrådet Tænk</A>, så I ikke betaler for meget. Ifølge Konkurrence- og Forbrugerstyrelsen, som Tænk
          citerer, er merprisen for at være loyal kunde steget de seneste fem til ti år.
        </p>
        <p>
          Gennemgå dem også, når familien ændrer sig: når I flytter sammen, får børn, køber bil eller hus, eller når et barn flytter hjemmefra. Behovet ændrer sig, men
          policerne gør det ikke af sig selv.
        </p>
        <p>
          Når I vil sammenligne, så hent tilbud med samme dækning og samme selvrisiko. På <A href={FORSIKRINGSGUIDEN}>Forsikringsguiden.dk</A> kan I sammenligne pris og
          dækning. En forsikring kan normalt opsiges med 30 dages varsel, og fortrydelsesretten er som udgangspunkt 14 dage, skriver{' '}
          <A href={TAENK_BEDST}>Forbrugerrådet Tænk</A>. Se, <A href="/skift-forsikringsselskab">hvordan I skifter forsikringsselskab</A>.
        </p>
      </section>
      <GuideSteps
        title="Sådan tjekker I familiens forsikringer"
        steps={[
          'Skriv alle forsikringer ned, også dem fra jobbet og pensionen.',
          'Sæt kryds ved dem, loven eller banken kræver.',
          'Se efter dobbeltdækning, når to har den samme forsikring.',
          'Tjek, om børnene er med på de forsikringer, der skal dække dem.',
          'Skriv fornyelsesdatoerne ned, så I kan nå at sammenligne i tide.',
        ]}
      />
      <section>
        <h2>Regneeksempel: hvad koster en families vigtigste forsikringer?</h2>
        <p>Et eksempel, ikke jeres regning. Det bygger på disse antagelser:</p>
        <ul>
          <li>Familien bor til leje og har én bil, købt på lån, så kasko er et krav.</li>
          <li>Indboforsikringen koster 2.400 kroner om året, inden for Tænks spænd på 1.700 til 3.000 kroner.</li>
          <li>Kaskoforsikringen koster 6.239 kroner om året, som var FDMs gennemsnit i 2024.</li>
          <li>Rejse- og ulykkesforsikring er ikke regnet med, fordi der ikke findes en uafhængig gennemsnitspris.</li>
        </ul>
        <p>
          I alt betaler familien så 8.639 kroner om året, eller cirka 720 kroner om måneden. Ejer familien også huset, kommer husforsikringen oveni. Hvad jeres egne
          forsikringer koster, kan I kun se ved at hente tilbud.
        </p>
      </section>
      <section>
        <h2>Hvordan kan Altid Hjem hjælpe?</h2>
        <p>
          Når forsikringerne ligger i hver sit selskab og bliver fornyet på hver sin dato, er det svært at se, hvad familien har, og hvad den mangler. Altid Hjem samler
          madplan, strøm, forsikring og økonomi i én app, så I får ét overblik, ét login.
        </p>
        <p>
          Skriv jeres forsikringer, priser og fornyelser ind i appen, så har I dem samlet ét sted og kan nå at sammenligne før næste fornyelse. I kan hente appen gratis
          i App Store og Google Play.
        </p>
        <GuideApp
          tone="mint"
          src="/site/app/regninger-top-hub.webp"
          alt="Regninger i Altid Hjem: faste regninger i en kalender, og hus- og indboforsikringen som næste store regning"
          caption="I appen: husstandens faste regninger i en kalender, her med hus- og indboforsikringen som den næste store regning."
        />
      </section>
    </Guide>
  )
}

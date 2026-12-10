// All copy for the new altidhjem.dk front page (ALT-1420). Alt texts are written here too, so nothing Danish lives in the components.
import type { AdCreative } from '@/lib/store-links'

export const NAV = {
  home: 'Altid Hjem, til forsiden',
  ariaMain: 'Forside',
  ariaMenu: 'Menu',
  links: [
    { href: '#tjenesterne', label: 'Tjenesterne' },
    { href: '/kontakt', label: 'Kontakt' },
  ],
  // Presse is not in the menus (Thor 11/11): the page is reached from the footer. Spørgsmål is
  // not in them either (Thor 14/11).
  sheet: [
    { href: '#tjenesterne', label: 'Tjenesterne' },
    { href: '#okonomi', label: 'Økonomi' },
    { href: '#mad', label: 'Mad' },
    { href: '#energi', label: 'Energi' },
    { href: '#forsikring', label: 'Forsikring' },
    { href: '/kontakt', label: 'Kontakt' },
  ],
  cta: 'Hent appen',
  skip: 'Spring til indhold',
  open: 'Åbn menu',
  close: 'Luk menu',
} as const

// How many have the app is read live (lib/user-count.ts) and shown in steps of 5.000: {plus} is
// the step reached (5.000+, 10.000+ from 10.000), {over} the step below the count (over 5.000,
// over 10.000 from 10.001). The hero, the reviews heading, the leave popup and the offer popup
// fill them in.

export const HERO = {
  title: 'Hele hjemmets økonomi i én app',
  // The line breaks are a phone's (Thor 15/11); on a computer the line runs on.
  line: 'Hent Altid Hjem gratis i dag, og få\noverblik over jeres mad, strøm,\nforsikring og økonomi.',
  // The line beside the stars. The stars' own name for screen readers carries the rating;
  // {average} comes from the App Store (AppRating.tsx).
  rating: '{plus}+ danskere har allerede appen',
  ratingStars: '{average} ud af 5 stjerner i App Store',
  // The single button phones see instead of the two store pills (GetAppButton).
  getApp: 'Hent appen gratis',
  // The small link under it to the other store (on an iPhone Google Play, on Android App Store).
  // The hero phones show these in turn: app 1.1.6 with the hub switcher (3 Dec 2026), a made-up
  // household, the app's beta pill painted out as in the gallery. The gallery, the steps and the
  // guides use the same pictures.
  mainScreens: [
    { src: '/site/app/hjem-top-hub.webp', alt: 'Forsiden i Altid Hjem: 4.485 kr. tilbage, søjler frem til løn og en besked om, at du er 1.117 kr. foran.' },
    { src: '/site/app/okonomi-top-hub.webp', alt: 'Økonomi i appen: 4.485 kr. tilbage til løn, og hvad der er brugt på dagligvarer, restaurant og takeaway, transport og tøj.' },
    { src: '/site/app/regninger-top-hub.webp', alt: 'Regninger i appen: 2.345 kr., 21.842 kr. i faste regninger om måneden og kalenderen for december.' },
  ],
  // The hero's story, one at a time: a paper bill in, the assistant's note out with an action,
  // then what was done. Bills as in
  // Thor's earlier bills mockup (made-up companies SikkerPlus and TeleNu); the notes are samples
  // and make no savings claims (Thor 11/11: none outside the Mad figure).
  lanes: [
    {
      bill: { title: 'Indboforsikring', from: 'SikkerPlus', date: '12. december', amount: '249 kr.', mail: false },
      note: 'Indboforsikringen fornyes snart. Vil du have et uforpligtende tilbud at sammenligne med?',
      action: 'Ja tak',
      done: 'Du bliver ringet op med et tilbud.',
    },
    {
      bill: { title: 'Mobilregning', from: 'TeleNu', date: '5. december', amount: '249 kr.', mail: true },
      note: 'Mobilregningen på 249 kr. er lagt ind under Regninger. Vil du se alle jeres faste udgifter?',
      action: 'Vis mig',
      done: 'Alle faste udgifter er samlet i kalenderen.',
    },
    {
      bill: { title: 'Bilforsikring', from: 'SikkerPlus', date: '15. december', amount: '659 kr.', mail: false },
      note: 'Bilforsikringen på 659 kr. trækkes 15. december. Skal jeg minde dig om det dagen før?',
      action: 'Ja tak',
      done: 'Du får en påmindelse 14. december.',
    },
    {
      bill: { title: 'Ulykkesforsikring', from: 'SikkerPlus', date: '6. december', amount: '139 kr.', mail: true },
      note: 'Ulykkesforsikringen er lagt ind under Forsikring. Vil I se alle jeres forsikringer samlet?',
      action: 'Vis mig',
      done: 'Jeres forsikringer er samlet ét sted.',
    },
  ] as const,
  secondScreens: [
    { src: '/site/app/mad-meal_plan-hub.webp', alt: 'Madplanen i appen: 308 kr. tilbage og ugens retter på en række tallerkener.', focus: '50% 34%' },
    { src: '/site/app/droemme-detail-dec.webp', alt: 'En drøm i appen: 7.000 kr. tilbage til Familieferie på Mallorca, 1.340 kr. om måneden.' },
    { src: '/site/app/energi-home-hub.webp', alt: 'Energi i appen: 1,44 kr. pr. kWh lige nu, og hvornår strømmen er billigst i morgen.' },
  ],
} as const


export const PROOF = {
  // Apple featured the app as App of the Day in Finance (Thor, 10 Nov 2026). Apple's own English wording.
  award: { lines: ['App of the Day', 'Finance'] },
  title: 'Hør, hvorfor over {over} danskere har appen',
  voicesLabel: 'Udtalelser',
  voiceLabel: (i: number) => `Gå til udtalelse ${i + 1}`,
} as const

export const OKONOMI = {
  // The old front page's heading for what is in the app (Thor 13/11): one short line, the
  // cards below show the rest.
  title: 'Hvad finder du i appen?',
  // The seven feature blocks of the launch mail (Figma 9366:329 and 9366:211), word for word,
  // each with its phone and lifted pieces exported from the same frames.
  cards: [
    {
      tone: 'mint',
      title: 'Se regningerne,\nfør de bliver trukket',
      body: 'Se alle jeres faste udgifter i en kalender, så I aldrig bliver overrasket af store regninger.',
      src: '/site/mail/regninger.webp',
      alt: 'Regninger i appen: 397 kr., 4.621 kr. i faste regninger om måneden og kalenderen for oktober.',
    },
    {
      tone: 'honey',
      title: '“Bruger vi for meget\npå takeaway?”',
      body: 'Forbind banken sikkert med MitID, og se\nhvordan pengene bliver brugt.',
      id: 'okonomi',
      src: '/site/mail/takeaway.webp',
      alt: 'Økonomi i appen: 1.955 kr. brugt siden løn, fordelt på Transport, Restaurant og takeaway, Andet og Tøj.',
    },
    {
      tone: 'lavender',
      title: 'Ikke mere\n“hvad skal vi spise?”',
      body: 'Få en komplet madplan på få minutter,\ntilpasset dig og din familie.',
      id: 'mad',
      src: '/site/mail/mad.webp',
      alt: 'Madplanen i appen: 437 kr. tilbage og ugens retter, blandt andet hjemmelavet pizza med tomat og mozzarella.',
    },
    {
      tone: 'sand',
      // The mail's headline for its shopping block ("Blok 04"), with its source line (Thor 11/11).
      title: 'Spar 11.207 kr. om\nåret på dagligvarer*',
      body: 'Appen finder automatisk de billigste varer\npå tværs af de butikker, I handler i.',
      // Thor's two lines on a phone too (15/11).
      phoneLines: true,
      source: { text: 'Baseret på Altid Mad Q3-rapporten', href: '/madrapport' },
      src: '/site/mail/indkob-liste.webp',
      alt: 'Indkøbslisten i appen: 47 varer tilbage, sorteret efter butik, med priser.',
    },
    {
      tone: 'sky',
      title: '“Hvornår skal opvasken sættes over?”',
      body: 'Følg elprisen time for time og få besked,\nnår strømmen er billigst.',
      id: 'energi',
      src: '/site/mail/energi.webp',
      alt: 'Elprisen i appen: 0,62 kr. pr. kWh lige nu og prisen time for time.',
    },
    {
      tone: 'rose',
      title: 'Alle jeres forsikringer\nsamlet ét sted',
      body: 'Se, hvad I betaler, og få et forsikringstjek.\nHelt gratis og uforpligtende.',
      // Thor's two lines on a phone too (15/11).
      phoneLines: true,
      id: 'forsikring',
      src: '/site/mail/forsikring.webp',
      alt: 'Forsikringer i appen: 1.397 kr. om måneden for bil, hus, indbo og ulykke.',
    },
    {
      tone: 'honey',
      title: '“Skat, hvornår skal vi\npå ferie igen?”',
      body: 'Spar op til det, som er vigtigst for jer. Sæt et mål, og se hver måned, hvor langt I er nået.',
      src: '/site/mail/droem.webp',
      alt: 'En drøm i appen: 9.600 kr. tilbage til Familieferie på Mallorca, 1.400 kr. om måneden, 62 % sparet op.',
    },
  ],
} as const

export const MAD = {
  // Real catalogue names, from public/site/plates/plates.json. The collage uses them.
  plates: [
    { src: '/site/plates/tacos.webp', name: 'Klassiske tacos med oksefars' },
    { src: '/site/plates/svamperisotto.webp', name: 'Svamperisotto med brune champignon' },
    { src: '/site/plates/kyllingewok.webp', name: 'Kyllingewok med æggenudler, broccoli og spidskål' },
    { src: '/site/plates/pizza.webp', name: 'Hjemmelavet pizza med tomat og mozzarella' },
    { src: '/site/plates/stegt-flaesk.webp', name: 'Stegt flæsk med kartofler og persillesovs' },
    { src: '/site/plates/butter-chicken.webp', name: 'Butter chicken med ris og naan' },
    { src: '/site/plates/kylling-i-karry.webp', name: 'Kylling i karry med æble, gulerod og ris' },
  ],
} as const


export const PRIVACY = {
  title: 'Jeres tal er jeres egne',
  // Thor's wording, 16/11.
  body: 'I forbinder jeres bank sikkert med MitID, og I bestemmer selv, hvilke bankkonti vi må se. Vi kan kun læse jeres transaktioner og kan aldrig flytte jeres penge. Forbindelsen går gennem en dansk partner, der er godkendt af Finanstilsynet, og jeres data bliver aldrig solgt videre. Det er jeres tal, og sådan bliver det ved med at være. Altid.',
  link: 'Læs privatlivspolitikken',
} as const

// Step photos: four moments from one family's Saturday in one home (Sofie on the sofa, at the
// dining table with a few bills and a child's drawing, and in the kitchen with the shopping, then
// Sofie and Mads together on the sofa), same daylight throughout, no faces and no children (a
// parent on the phone next to a child is the wrong picture, Thor 11/11). Made with ChatGPT's
// image tool on 11 Nov 2026 with empty green screens, then retouched by Thor in Photoshop (phone
// bezels, Dynamic Islands, the display masks); his PSDs are in the work folder under
// drafts/step-photos/round-9/psd/. Step 1 is exported flat, with the App Store screen he cleaned
// up in it. Steps 2 to 4 are exported without screens: `screens` names the app's own screenshots
// and Steps.tsx lays them on in the phone's perspective with his masks (stepScreens.ts), so the
// app shown is the real one and a screen is changed here. photoFocus says where each photo is
// cropped. The milk carton in the kitchen is Arla's, made from a packshot Thor supplied (his
// choice, 11/11). Step 4 has two phones that mirror each other, first names only: on Sofie's,
// Mads's half of the house is empty ("Mads' egne konti mangler"), on Mads's it says "Sofie har
// inviteret dig"; both are the app repo's own renders on main with the clock and signal marks
// of the other screens added. The briefs and the scripts are in the session's notes. A new
// round gets new file names: next/image keeps serving a cached picture under an old name.
export const STEPS = {
  title: 'Fire trin til ét overblik',
  steps: [
    { n: '01', photo: '/site/people/trin-1-sofa.webp', photoFocus: '90% 50%', screens: [], tone: 'mint', title: 'Hent appen', body: 'Gratis i App Store og Google Play.', src: '/site/app/appstore-4-5.webp', alt: 'Altid Hjem i App Store: gratis, 4,5 ud af 5 fra 8 vurderinger og skærmbilleder af appen.' },
    { n: '02', photo: '/site/people/trin-2-bord.webp', photoFocus: '70% 50%', screens: ['/site/app/okonomi-top-hub.webp'], tone: 'sky', title: 'Forbind banken', body: 'Log ind med MitID, og se, hvor pengene går hen.\nDet er frivilligt.', src: '/site/app/okonomi-top-hub.webp', alt: 'Økonomi i appen: 4.485 kr. tilbage til løn, og hvad der er brugt på dagligvarer, restaurant og takeaway, transport og tøj.' },
    { n: '03', photo: '/site/people/trin-3-koekken.webp', photoFocus: '40% 50%', screens: ['/site/app/mad-meal_plan-hub.webp'], tone: 'lavender', title: 'Vælg det, I vil bruge', body: 'Mad, energi, forsikring eller økonomi. Tag det, der passer jer.', src: '/site/app/mad-meal_plan-hub.webp', alt: 'Ugens madplan i appen: en ret til hver dag og 308 kr. tilbage.' },
    { n: '04', photo: '/site/people/trin-4-par.webp', photoFocus: '64% 50%', screens: ['/site/app/partner-venter.webp', '/site/app/partner-inviteret.webp'], tone: 'honey', title: 'Inviter din partner', body: 'Så har I et fælles overblik over hjemmets økonomi.', src: '/site/app/partner-venter.webp', alt: 'Et par i sofaen med hver sin telefon: på Sofies er Mads’ halvdel af huset tom, på Mads’ står der Sofie har inviteret dig.' },
  ],
  // The app's speech bubble while step 03 is open: Thor's line (13/11) in ChatGPT's smoother
  // version, which he asked for. A no-break space keeps the dots with Psst.
  psst: { lead: 'Psst ...', text: ' vi lancerer løbende flere tjenester. Snart kommer mobil, opladning og alarm.' },
} as const

// What the name Altid stands for: four values, and for each one what you always get and what
// you never meet (Thor 12/11).
export const VALUES = {
  title: 'På jeres side. Altid',
  body: 'Navnet Altid er et løfte. Vi står på forbrugernes side, og det skal kunne mærkes i alt, vi gør. Her er, hvad I altid kan forvente af os, og hvad I aldrig skal bekymre jer om.',
  always: 'Altid',
  never: 'Aldrig',
  rows: [
    { value: 'Fair', always: 'Frit valg af, hvad I vil bruge', never: 'Krav om at forbinde jeres bank' },
    { value: 'Gennemsigtigt', always: 'Klar besked om, hvad I betaler for og hvorfor', never: 'Skjulte gebyrer' },
    { value: 'Nemt', always: 'Ét overblik og ét login', never: 'Papirarbejde, når I skifter aftale' },
    { value: 'Billigt', always: 'Gratis at hente appen og oprette en konto', never: 'Betaling for noget, I ikke selv har valgt' },
  ],
} as const

export const BANKS = {
  title: 'Altid Hjem virker med en lang række danske banker',
  // Not "alle" (Thor 15/11): Subaio, which the app connects through, publishes no list of
  // Danish banks, so a claim of all, or most, cannot be backed up. Logos
  // from each bank's own website on 10 Nov 2026, see public/site/banks/sources.json.
  logos: [
    { name: 'Danske Bank', src: '/site/banks/white/danske-bank.png', ratio: 9.85 },
    { name: 'Nordea', src: '/site/banks/white/nordea.png', ratio: 4.76 },
    { name: 'Jyske Bank', src: '/site/banks/white/jyske-bank.png', ratio: 6.44 },
    { name: 'Nykredit', src: '/site/banks/white/nykredit.png', ratio: 6.42 },
    { name: 'Sydbank', src: '/site/banks/white/sydbank.png', ratio: 5.08 },
    { name: 'Spar Nord', src: '/site/banks/white/spar-nord.png', ratio: 2.83 },
    { name: 'Lunar', src: '/site/banks/white/lunar.png', ratio: 2.86 },
    { name: 'Sparekassen Kronjylland', src: '/site/banks/white/sparekassen-kronjylland.png', ratio: 4.89 },
    { name: 'Ringkjøbing Landbobank', src: '/site/banks/white/ringkjobing-landbobank.png', ratio: 2.37 },
  ],
} as const

export const PRESS = {
  label: 'Omtalt i Ekstra Bladet',
  title: 'Spar stort på dine dagligvarer: Ny app sammenligner priser',
  outlet: 'Ekstra Bladet',
  newTab: ' (åbner i en ny fane)',
  href: 'https://ekstrabladet.dk/forbrug/Teknologi/spar-stort-paa-dine-dagligvarer-ny-app-sammenligner-priser/11232767',
} as const

// The old site's Trust block (components/sections/Trust.tsx), word for word (Thor 11/11: the
// full paragraph back, with the logos and dots placed and moving as on altidhjem.dk), set in
// this site's type.
export const STORY = {
  quote: '“Vi startede med at gøre op med skjulte gebyrer i elmarkedet. Nu gør vi det samme på tværs af alle hjemmets faste udgifter.”',
  title: 'Fair, gennemsigtigt og billigt',
  body: 'Altid Hjem er skabt af teamet bag Altid Energi,\nsom gjorde op med skjulte gebyrer i elmarkedet. Med over 15.000 kunder har vi bevist, at fair og gennemsigtige priser virker. Nu tager vi samme tilgang til hjemmets faste udgifter, så du altid ved, hvad du betaler for, og hvorfor. Altid.',
  // The same words with Thor's line breaks for a phone (15/11). A test keeps them equal to the
  // computer's text above.
  phone: {
    title: 'Fair, gennemsigtigt og\nbilligt',
    quote: '“Vi startede med at gøre\nop med skjulte gebyrer i\nelmarkedet. Nu gør vi det\nsamme på tværs af alle\nhjemmets faste udgifter.”',
    body: 'Altid Hjem er skabt af teamet bag\nAltid Energi, som gjorde op med\nskjulte gebyrer i elmarkedet.\nMed over 15.000 kunder har vi\nbevist, at fair og gennemsigtige\npriser virker. Nu tager vi samme\ntilgang til hjemmets faste udgifter,\nså du altid ved, hvad du betaler\nfor, og hvorfor. Altid.',
  },
} as const

// One FAQ, one source: the visible answers and the JSON-LD both read this. `link` names
// the words in `a` that link somewhere.
export type FaqItem = { q: string; a: string; link?: { text: string; href: string } }
/** One ad's creative on the December hero's big phone: a film (with its poster) or a picture. */
export type AdScreen = { film?: string; poster: string; label: string }

// The old site's FAQ (components/sections/Faq.tsx), as Thor asked 10/11, with two answers changed
// on his 11/11 rules: plain service names, and no savings claim except the sourced Mad figure.
export const FAQ: { title: string; items: readonly FaqItem[] } = {
  title: 'Ofte stillede spørgsmål',
  items: [
    {
      q: 'Hvad er Altid Hjem?',
      a: 'Altid Hjem er en app, der samler hjemmets økonomi og faste udgifter ét sted: strøm, forsikring og mad. Du får ét overblik og ét login. Altid.',
    },
    {
      q: 'Er Altid Hjem klar?',
      a: 'Ja. Altid Hjem ligger i App Store og Google Play, og du kan hente appen nu.',
    },
    {
      q: 'Hvor kan jeg hente Altid Hjem?',
      a: 'I både App Store og Google Play. Du finder den ved at søge efter Altid Hjem, eller du kan bruge knapperne her på siden.',
    },
    {
      q: 'Hvor meget sparer jeg med Altid Hjem?',
      // Only the sourced Mad figure, in the store texts' words (Thor 11/11); no other savings claims.
      a: 'Det afhænger af jeres aftaler og vaner. På dagligvarer kan I spare i gennemsnit 11.207 kr. om året. Se beregningen i Altid Mad-rapporten.',
      link: { text: 'Altid Mad-rapporten', href: '/madrapport' },
    },
    {
      q: 'Er det gratis at bruge Altid Hjem?',
      a: 'Ja, appen er gratis at hente, og det er gratis at oprette en konto. Du betaler kun for det, du selv vælger at bruge, for eksempel strøm fra Altid Energi, hvis du bliver kunde.',
    },
    {
      q: 'Hvilke tjenester kan jeg samle i appen?',
      a: 'I appen finder du Mad, Energi og Forsikring sammen med et overblik over hjemmets økonomi. Tjenesterne er udvalgt på baggrund af kvalitet, pris og gennemsigtighed.',
    },
    {
      q: 'Skal jeg selv opsige mine gamle aftaler?',
      a: 'Nej, det klarer vi. Når du vælger en løsning gennem Altid Hjem, håndterer vi skiftet for dig, så du slipper for opsigelser og papirarbejde.',
    },
  ],
}

export const FINAL = {
  title: 'Hent Altid Hjem i dag',
  // The line under the heading, in Thor's two lines from his Figma gallery (10945:3); a phone
  // runs them together.
  body: ['Vi glæder os til at se jer. Appen er gratis at hente,', 'og det er gratis at oprette en konto.'],
  // The gallery around the text, as Thor laid it out by hand in Figma ("Galleri · 1440",
  // 10945:3): photos from life and app screens on toned cards (without their beta badges), the
  // coast painting, a dish and the assistant's notification. Where each tile sits is
  // FINAL_LAYOUT below, by `id`, in his order (a tile listed later lies on top). A photo's `crop`
  // is its picture's box inside the tile on a computer, in percent of the tile, from his frame;
  // `focus` is its object-position on a phone; `plain` leaves off the thin edge the other photos
  // have (his beach photo has none). The notification is decoration; the rest is named for screen
  // readers. `plate` is an index into MAD.plates.
  gallery: [
    { id: 'bamse', kind: 'photo', src: '/site/gallery/galleri-bamse.webp', alt: 'Uldsokker og en bamse på gulvtæppet', crop: { x: -31.6, y: 0, w: 157.46, h: 100 }, focus: '55% 50%' },
    { id: 'familie', kind: 'photo', src: '/faq-familie.jpg', alt: 'Far med datter på skuldrene i stuen', crop: { x: -22.75, y: 0, w: 220.31, h: 100 }, focus: '19% 50%' },
    { id: 'maleri', kind: 'photo', src: '/site/app/painting.webp', alt: 'Maleriet af en kystby fra drømmen om en familieferie.', crop: { x: -17.07, y: 0, w: 131.04, h: 100 }, focus: '55% 70%' },
    { id: 'droem', kind: 'screen', src: HERO.secondScreens[1].src, alt: HERO.secondScreens[1].alt, tone: 'rose' },
    { id: 'hjem', kind: 'screen', src: HERO.mainScreens[0].src, alt: HERO.mainScreens[0].alt, tone: 'mint' },
    { id: 'energi', kind: 'screen', src: HERO.secondScreens[2].src, alt: HERO.secondScreens[2].alt, tone: 'sky' },
    { id: 'besked', kind: 'note', title: 'Altid Hjem', time: 'nu', body: 'Jeres faste udgifter er faldet med 380 kr. siden sidste måned!', action: 'Se budget', tone: 'mint' },
    { id: 'elbil', kind: 'photo', src: '/site/gallery/galleri-elbil.webp', alt: 'En elbil lades op ved huset', crop: { x: -72.01, y: 0, w: 280.03, h: 100 }, focus: '40% 50%' },
    { id: 'strand', kind: 'photo', src: '/site/gallery/galleri-strand-hd.webp', alt: 'En familie går langs vandkanten på stranden', crop: { x: -44.93, y: -0.17, w: 219.96, h: 119.36 }, focus: '45% 50%', plain: true },
    { id: 'madplan', kind: 'screen', src: HERO.secondScreens[0].src, alt: HERO.secondScreens[0].alt, tone: 'lavender' },
    { id: 'tacos', kind: 'plate', plate: 0, tone: 'honey' },
    { id: 'okonomi', kind: 'screen', src: HERO.mainScreens[1].src, alt: HERO.mainScreens[1].alt, tone: 'lavender' },
    // Thor's addition in Figma (15/11), the phone's rows only.
    { id: 'sofa', kind: 'photo', src: '/site/gallery/galleri-sofa.webp', alt: 'En pige med høretelefoner ligger i sofaen med en tablet', crop: { x: 0, y: 0, w: 100, h: 100 }, focus: '50% 60%' },
  ],
  // The arrange panel (open the page with ?arrange): drag the tiles, then copy the layout.
  arrange: {
    title: 'Galleri',
    copy: 'Kopiér layout',
    copied: 'Kopieret',
    reset: 'Nulstil',
  },
} as const

// Where the final block's tiles sit (FinalGallery), by the tile's `id` in FINAL.gallery, in the
// order they lie (a tile listed later lies on top). `wall` is a computer's, Thor's Figma frame
// "Galleri · 1440" (10945:3): x and y the tile's left and top edges and w and h its size, in
// design px of that 1440 x 921 frame, which scales with the window. `phone` is a phone's, in
// bevel.health's grid: `col` 1 to 8 (`span` columns wide, 1 if left out), `top` in px from the top of the heading (or with `below`
// from the bottom of the text and button), `h` in px. The arrange mode (the page with ?arrange)
// copies a new layout in exactly this shape: paste it over the object below. `rows` is the phone's
// two sliding rows, in Thor's order from his Figma frame "Galleri · mobil 390" (11118:6); a
// picture may sit in both.
export const FINAL_LAYOUT = {
  "wall": {
    "bamse": { "x": 249.5, "y": 6, "w": 160, "h": 213.3 },
    "familie": { "x": 1052.3, "y": 48, "w": 160, "h": 266.7 },
    "maleri": { "x": 186.2, "y": 248.9, "w": 160, "h": 224 },
    "droem": { "x": 910, "y": 597, "w": 160, "h": 320 },
    "hjem": { "x": 63, "y": 523.2, "w": 160, "h": 320 },
    "energi": { "x": 485, "y": 639.2, "w": 160, "h": 277.3 },
    "besked": { "x": 446.8, "y": 130.1, "w": 329, "h": 160 },
    "elbil": { "x": 279, "y": 523, "w": 160, "h": 298.7 },
    "strand": { "x": 707, "y": 635, "w": 163, "h": 200 },
    "madplan": { "x": 1136, "y": 358, "w": 160, "h": 320 },
    "tacos": { "x": 1135, "y": 704, "w": 160, "h": 181.3 },
    "okonomi": { "x": 834, "y": 18, "w": 160, "h": 256 }
  },
  "phone": {
    "familie": { "col": 3, "span": 2, "top": -400, "h": 320 },
    "hjem": { "col": 5, "span": 2, "top": -430, "h": 370 },
    "okonomi": { "col": 3, "span": 2, "top": 40, "h": 370, "below": true },
    "strand": { "col": 5, "span": 2, "top": 80, "h": 320, "below": true }
  },
  "rows": {
    "top": ["familie", "okonomi", "strand", "droem", "bamse", "hjem"],
    "bottom": ["energi", "elbil", "madplan", "tacos", "okonomi", "sofa"]
  }
}

// One QR code for the app everywhere on the page: /qr sends an iPhone to the App Store and an
// Android phone to Google Play (app/qr/route.ts). On a computer it sits bottom right until
// Ekstra Bladet's card has scrolled past (GetAppSticky), the final block's store pills open
// into it (FinalPills), and the leave popup shows it too.
// A store button opened into its own store's QR code on a computer (PillQr; Thor 15/11).
export const PILL_QR = {
  copy: 'Kopiér link',
  copied: 'Kopieret',
  copyFailed: 'Kunne ikke kopiere',
  label: (store: string) => `QR-kode til ${store}`,
  alt: (store: string) => `QR-kode til Altid Hjem i ${store}`,
} as const

export const QR = {
  title: 'Hent appen',
  line: 'Scan koden med din telefon',
  alt: 'QR-kode til Altid Hjem i App Store og Google Play',
  close: 'Luk QR-koden',
} as const

// Altid Energi's first month free (EnergiOffer), the app's own floating "Bliv kunde" element
// over the Energi card's phone. It leads to the visitor's app store (Thor 15/11: every call to
// action goes to the App Store or Google Play; the customer signs up in the app).
export const ENERGI_OFFER = {
  title: 'Bliv kunde hos Altid Energi',
  line: 'Gebyrfri strøm til indkøbspris',
  badge: 'Første måned gratis',
  fine: '100 % rabat på elabonnementet den første måned, når du bliver kunde via Altid Hjem.',
} as const

// The Altid Energi offer pop-up (OfferPopup), on the front page and the guides. Title and body
// by ChatGPT from Thor's brief (15/11); the fine print and the button are the offer's and the
// hero's own.
export const OFFER_POPUP = {
  title: 'Altid Energi: Første måned gratis med appen',
  body: 'Hent Altid Hjem, og bliv Altid Energi-kunde direkte i appen med gebyrfri strøm til indkøbspris.',
  // Under the store button (Thor 15/11), {plus} as in the hero's rating line.
  proof: '{plus}+ danskere har allerede appen',
  // The photo is a real receipt from the app (Thor's own, 19/11), so screen readers get it too.
  photo: 'En telefon med Altid Hjem, der viser samme strøm til en lavere pris: I sparer ca. 353 kr. om året med Altid Energi.',
} as const

// Altid Energi's December offer (lib/energi-offer.ts): these stand in for the texts above until
// 31 December 2026 at 23:59, in the card on the Energi block, the slim card at the side and the
// pop-up. Never "kun i december" (the friend invitation gives 3 months all year) and never "gratis
// strøm": only the subscription is free.
export const DECEMBER_OFFER = {
  badge: '3 mdr. gratis elabonnement',
  ends: 'Slutter om',
  fine: 'Derefter fra 18\u00a0kr. om måneden.',
  side: { badge: '3 måneder gratis', title: 'Elabonnement hos\u00a0Altid Energi' },
  popup: {
    title: 'Altid Energi: 3\u00a0måneders gratis elabonnement med appen',
    terms: 'For nye kunder, der tilmelder sig i appen senest 31.\u00a0december 2026. Derefter fra 18\u00a0kr. om måneden.',
  },
  clock: {
    label: 'Tilbuddet slutter om',
    units: { days: ['dag', 'dage'], hours: ['time', 'timer'], minutes: ['minut', 'minutter'], seconds: ['sekund', 'sekunder'], min: ['min.', 'min.'], sec: ['sek.', 'sek.'] },
  },
} as const

// The Meta ads' page for the December offer (/december, app/december/page.tsx). The headline, the
// deadline and the terms are the ads' own words (5 Dec 2026), the terms word for word. From
// 1 January it shows the standing offer, as the front page does (ENERGI_OFFER).
export const DECEMBER_PAGE = {
  meta: {
    title: 'Altid Energi: 3 måneders gratis elabonnement med Altid Hjem',
    description: 'Tilmeld dig Altid Energi via Altid Hjem senest 31. december, og få 3 måneders gratis elabonnement. Hent appen gratis i App Store og Google Play.',
    standingTitle: 'Altid Energi: Første måned gratis med Altid Hjem',
    standingDescription: 'Bliv kunde hos Altid Energi via Altid Hjem, og få den første måned af elabonnementet gratis. Hent appen gratis i App Store og Google Play.',
  },
  title: '3\u00a0måneders gratis elabonnement',
  // The part of the title marked like a highlighter in the hero's offer card (Thor 10 Dec 2026: the 3 months stand out).
  titleMark: '3\u00a0måneders gratis',
  deadline: 'Tilmeld dig senest 31.\u00a0december',
  // The hero's line under the heading: how to get the offer, in two steps and with its deadline (Thor 10 Dec
  // 2026: clear text that explains it, worded through ChatGPT). It replaces the deadline line in the hero.
  explainer: 'Hent Altid Hjem-appen gratis og bliv kunde hos Altid Energi gennem appen senest 31.\u00a0december. Så får du 3\u00a0måneders gratis elabonnement.',
  // Trust under the promises on every December visit (Thor 10 Dec 2026), in Altid Energi's own words
  // from altidenergi.dk (read 10 Dec 2026: "15.000+ danskere har allerede skiftet til Altid Energi").
  trust: '15.000+ danskere har allerede skiftet til Altid Energi',
  // Altid Energi's own promises, under the store button (Thor 10 Dec 2026: more trust and value; in
  // altidenergi.dk's words, read 10 Dec 2026: "Ingen gebyrer / Intet spottillæg / Ingen binding").
  promises: ['Intet spottillæg', 'Ingen gebyrer', 'Ingen binding'],
  // The button on the ad film's phone that lets the film be heard (FilmPhone).
  sound: { on: 'Tænd lyd', off: 'Slå lyden fra' },
  // The hero's film (HeroFilm, Thor 10 Dec 2026: altidenergi.dk's hero on our page): Altid Energi's own film
  // "Vi fører ikke kunderne bag lyset" from altidenergi.dk to "nul gebyrer", then our ads' ending opening out
  // of its light bulb: the 3 months and the app's Energi page, where a finger presses Bliv kunde.
  heroFilm: {
    src: '/site/december/hero-film.mp4',
    poster: '/site/december/hero-film.webp',
    label: 'Film: Altid Energi har 0 kr. i spottillæg, ingen binding og nul gebyrer. Så 3 måneders gratis elabonnement i Altid Hjem-appen, hvor man trykker Bliv kunde.',
    play: 'Se filmen',
    mute: 'Slå lyden fra',
    length: '26 sek.',
  },
  // The block under the hero (Proof): Altid Energi customers' own words, quoted as they wrote them
  // on Trustpilot (trustpilot.com/review/altidenergi.dk, read 10 Dec 2026), whole sentences, the
  // first name Trustpilot shows. None that call Altid Energi the cheapest or cite a test (Thor
  // 10 Dec 2026: the page is about Altid Energi, so the quotes are too).
  // The heading over them, the front page's in Altid Energi's customer count (Thor 10 Dec 2026).
  voicesTitle: 'Hør, hvorfor over 15.000 danskere har Altid Energi',
  voices: [
    { quote: 'De har gjort elregningen overskuelig, og samtidig er det strøm til indkøbspris.', name: 'Dennis', job: 'Trustpilot, november 2026', initials: 'D' },
    { quote: 'Overflytning fra tidligere selskab gik hurtigt og nemt helt uden problemer. Det kører rigtig godt.', name: 'Tim', job: 'Trustpilot, september 2026', initials: 'T' },
    { quote: 'Retfærdige priser og gebyrer. Er fuldt ud tilfreds med deres kundeservice.', name: 'Ulla', job: 'Trustpilot, september 2026', initials: 'U' },
    { quote: 'Her spiller det bare. Gode priser og ingen snyd og humbuk.', name: 'Agger', job: 'Trustpilot, november 2026', initials: 'A' },
    { quote: 'Jeg har nu haft Altid Energi i 3/4 år, og jeg er fuldt ud tilfreds med min oplevelse af Altid Energi.', name: 'Iversen', job: 'Trustpilot, september 2026', initials: 'I' },
  ],
  // Under the voices, altidenergi.dk's own "Sammenlign med andre elselskaber" 1:1 (Thor 11 Dec
  // 2026), with Strømligning's prices (lib/elselskaber.ts). Its words as there, except "det
  // billigste elprodukt", which the campaign does not say.
  compare: {
    title: 'Sammenlign med andre elselskaber',
    homeChoice: 'Vælg bolig',
    ev: 'Elbil',
    heatPump: 'Varmepumpe',
    total: 'Samlet forbrug:',
    perYear: 'Kr./år',
    slightly: 'Lidt dyrere',
    dearer: 'dyrere',
    done: 'Sammenligning foretaget',
    source: 'baseret på prisinformation fra',
    sourceName: 'Strømligning.dk',
    sourceUrl: 'https://stromligning.dk/',
    // The leaf fold-out about green certificates is left out (Thor 11 Dec 2026).
    fold: {
      title: 'Sådan har vi regnet prisen ud.',
      body: 'Prissammenligningen vurderer kun omkostningerne til elselskabet. Det er nemlig det eneste, du kan påvirke ved at skifte, da de markedsbestemte omkostninger til strøm, Energinet, netselskab og stat er de samme hos alle elselskaber.',
    },
  },
  // What a visitor from one of the ads sees on the hero's big phone (Thor 10 Dec 2026: the ad they
  // clicked plays again on the page, and its sound is a tap away): the ad's own 9x16 film, made as
  // tall as the phone's screen and looped (each film's end blends into its start), or the ad's
  // picture. Which films have sound: AD_SOUND_FILMS. The clay figure from the price ads peeks in
  // at the screen's edges.
  adScreens: {
    f1: { film: '/site/december/annonce/f1.mp4', poster: '/site/december/annonce/f1.webp', label: 'Filmen fra annoncen: Træk i snoren.' },
    f2: { film: '/site/december/annonce/f2.mp4', poster: '/site/december/annonce/f2.webp', label: 'Filmen fra annoncen: Sådan lyder elprisen.' },
    f5: { film: '/site/december/annonce/f5.mp4', poster: '/site/december/annonce/f5.webp', label: 'Filmen fra annoncen: Hele hjemmet i én app.' },
    f6: { film: '/site/december/annonce/f6.mp4', poster: '/site/december/annonce/f6.webp', label: 'Filmen fra annoncen: Smid gebyrerne ud.' },
    f7: { film: '/site/december/annonce/f7.mp4', poster: '/site/december/annonce/f7.webp', label: 'Filmen fra annoncen: Stikkontakterne.' },
    f9: { film: '/site/december/annonce/f9.mp4', poster: '/site/december/annonce/f9.webp', label: 'Filmen fra annoncen: Kaffe til 30 kr.' },
    f10: { film: '/site/december/annonce/f10.mp4', poster: '/site/december/annonce/f10.webp', label: 'Filmen fra annoncen: Se din besparelse.' },
    f11: { film: '/site/december/annonce/f11.mp4', poster: '/site/december/annonce/f11.webp', label: 'Filmen fra annoncen: 3 måneders gratis elabonnement.' },
    f20: { film: '/site/december/annonce/f20.mp4', poster: '/site/december/annonce/f20.webp', label: 'Filmen fra annoncen: Alt for mange regninger.' },
    f22: { film: '/site/december/annonce/f22.mp4', poster: '/site/december/annonce/f22.webp', label: 'Filmen fra annoncen: Sådan lyder elprisen juleaften.' },
    f23: { film: '/site/december/annonce/f23.mp4', poster: '/site/december/annonce/f23.webp', label: 'Filmen fra annoncen: Hør, hvornår strømmen er dyrest.' },
    j12: { film: '/site/december/annonce/j12.mp4', poster: '/site/december/annonce/j12.webp', label: 'Filmen fra annoncen: Julelysene.' },
    j13: { film: '/site/december/annonce/j13.mp4', poster: '/site/december/annonce/j13.webp', label: 'Filmen fra annoncen: Elregningen under træet.' },
    j14: { film: '/site/december/annonce/j14.mp4', poster: '/site/december/annonce/j14.webp', label: 'Filmen fra annoncen: Huset som julekalender.' },
    b1: { poster: '/site/december/annonce/b1.webp', label: 'Billedet fra annoncen: Hvornår skal opvasken sættes over?' },
    b2: { poster: '/site/december/annonce/b2.webp', label: 'Billedet fra annoncen: Følg elprisen i Altid Hjem.' },
    b3: { poster: '/site/december/annonce/b3.webp', label: 'Billedet fra annoncen: Lerfiguren med pæren.' },
    b4: { poster: '/site/december/annonce/b4.webp', label: 'Billedet fra annoncen: Lerfiguren med pæren og 3 måneders gratis elabonnement.' },
    b5: { poster: '/site/december/annonce/b5.webp', label: 'Billedet fra annoncen: Lerfiguren med pæren, der viser, hvornår strømmen er dyrest.' },
  } satisfies Record<AdCreative, AdScreen>,
  clay: { left: '/site/december/ler-kik-venstre.webp', right: '/site/december/ler-kik-hoejre.webp' },

  // The hero's two phones (Thor 5 Dec 2026: "only energi related screenshots and the bill saving"):
  // the big one Energi in the app, the small one the saving and the new agreement. The saving's
  // 601 kr. is the Meta ad film's own example (Norlys, 4.000 kWh).
  mainScreens: [
    // The front page's Energi screen, with an alt text that keeps the campaign's copy rules (no "billigst").
    { src: HERO.secondScreens[2].src, alt: 'Energi i appen: 1,44 kr. pr. kWh lige nu, og hvornår strømmen koster mindst i morgen.' },
    { src: '/site/app/energi-saldo.webp', alt: 'Altid Energi i appen: 240 kr. på saldoen, forbruget måned for måned og en besked om, at forskellen udlignes ved næste indbetaling.' },
  ],
  // The notifications that come in beside the hero's phone (DecemberNotes), in the app's own
  // words for its tips (energiHomeSmartTipTitle, onboardingNotificationsTipPreviewBody):
  // when power costs least and what to run then.
  notes: [
    { note: 'Tænd opvaskemaskinen kl. 14, spar 4 kr.', action: 'Påmind mig', done: 'Vi siger til kl. 14.' },
    { note: 'Strømmen er billigst i nat kl. 2-5. Sæt elbilen til opladning der.', action: 'Påmind mig', done: 'Vi siger til kl. 2.' },
    { note: 'Dyr strøm kl. 17-20. Vent med vasketøjet til efter kl. 20.', action: 'Påmind mig', done: 'Vi siger til kl. 20.' },
    { note: 'Kør vaskemaskinen kl. 13 i morgen, spar 3 kr.', action: 'Påmind mig', done: 'Vi siger til i morgen kl. 13.' },
  ],
  // The hero's small phone: only the bill, with the 3 months as a gift on the receipt. The app's
  // average of three of the largest companies, so no single company is named (Thor 11 Dec 2026;
  // the app's golden dont_know_da after app pull request 1627, with the status bar from the
  // screen before and no island of its own, so only the phone's island shows).
  billScreen: {
    src: '/site/app/energi-besparelse-gennemsnit.webp',
    alt: 'Samme strøm, lavere pris: tre af de største elselskaber mod Altid Energi pr. år, 999 kr. mod 216 kr. Typisk sparer I ca. 783 kr. om året, og 3 mdr. gratis abonnement ligger som en gave på kvitteringen.',
  },
  // The bill check's photo (BillCheck) shows the first, whose 601 kr. is the calculator's own example.
  secondScreens: [
    { src: '/site/app/energi-besparelse.webp', alt: 'Samme strøm, lavere pris: Norlys mod Altid Energi pr. år, 817 kr. mod 216 kr. I sparer ca. 601 kr., med 3 mdr. gratis abonnement.' },
  ],
  // From 1 January the saving screen without the 3 months: the pop-up's receipt with its first
  // month free (DecemberPhones, BillCheck).
  standingSaving: { src: '/site/app/energi-besparelse-standing.webp', alt: 'Samme strøm, lavere pris: Andel Energi mod Altid Energi pr. år, 569 kr. mod 216 kr. I sparer ca. 353 kr., med 1. md. gratis abonnement.' },
  // Under the store buttons until 31 December, for those who would rather not use the app (Thor
  // 5 Dec 2026): Altid Energi's own form for the 3 months, filled in by hand.
  direct: { question: 'Vil du hellere tilmelde dig direkte?', link: 'Gå til tilmeldingen', href: 'https://tilmeld.altidenergi.dk/signup/altid-hjem-3m-saeraftale' },
} as const

// The December page's step guide (DecemberSteps), told around the offer (Thor 5 Dec 2026: "Hent
// appen, Forbind banken, Se din personlige besparelse, Få 3 måneders gratis elabonnement"). The
// front page's photos and screen masks (by step number), with Energi's screens in steps 03 and
// 04. From 1 January step 04 and the heading say the standing offer.
export const DECEMBER_STEPS = {
  title: 'Fire trin til 3\u00a0måneders gratis elabonnement',
  standingTitle: 'Fire trin til gebyrfri strøm',
  steps: [
    STEPS.steps[0],
    // The start flow's own bank step (the app's golden connect_bank_alone, with the status bar of a
    // simulator capture): what the bank shows you, the saving still to find and the MitID button.
    // Its card in focus says "Elregningen steg 112 kr." with "Skift" instead of the app's fitness
    // example (Thor 6 Dec 2026: about power), rendered by the app with those words.
    {
      ...STEPS.steps[1],
      screens: ['/site/app/energi-forbind-banken.webp'],
      body: 'Log ind med MitID. Så kan appen se, hvad du betaler for strøm i dag.',
      alt: 'To hænder holder telefonen med Altid Hjem: Spar ? kr. om året. Forbind banken sikkert via Subaio, godkendt af Finanstilsynet, og knappen Forbind bank med MitID.',
    },
    {
      ...STEPS.steps[2],
      screens: ['/site/app/energi-besparelse.webp'],
      title: 'Se din personlige besparelse',
      body: 'Appen regner ud, hvad du sparer om året hos Altid Energi i forhold til dit elselskab i dag.',
      alt: 'En hånd holder telefonen med Altid Hjem: samme strøm, lavere pris, Norlys mod Altid Energi. I sparer ca. 601 kr. om året.',
    },
    // Thor 6 Dec 2026: not the front page's couple; one phone, with Energi in the app as you see it
    // every day, the price right now and when power costs least. The photo is from the same series
    // as the other steps (round 8's sofa photo: the same woman and home, over her shoulder), closer
    // on the phone and warmer, as the others (Thor 6 Dec 2026).
    {
      ...STEPS.steps[3],
      // The screen is baked into this photo (trin4_bake.py in the session's notes folder: true
      // perspective, sharp), as step 01's is, so no screen is laid on it here.
      photo: '/site/people/trin-4-energi.webp',
      photoFocus: '62% 50%',
      screens: [],
      title: 'Få 3\u00a0måneders gratis elabonnement',
      body: 'Bliv kunde hos Altid Energi direkte i appen senest 31.\u00a0december.',
      alt: 'En kvinde i sofaen holder telefonen med Altid Hjem: Energi i appen, 1,44 kr. pr. kWh lige nu, og hvornår strømmen koster mindst i morgen.',
    },
  ],
  standingStep3: {
    screens: ['/site/app/energi-besparelse-standing.webp'],
    alt: 'En hånd holder telefonen med Altid Hjem: samme strøm, lavere pris, Andel Energi mod Altid Energi. I sparer ca. 353 kr. om året.',
  },
  standingStep4: { title: 'Bliv kunde hos Altid Energi', body: 'Direkte i appen, med den første måned af elabonnementet gratis.' },
} as const

// The bill check on the December page (BillCheck, Thor 5 Dec 2026: Altid Energi's own bill check
// rebuilt "without saving peoples PDF's", kept as simple and clean as theirs, in Altid Hjem's
// look). The words are the tested prototype's (drafts/energi-december/regningstjek/index.html),
// the layout Altid Energi's: the upload beside a phone with the saving, then "Ingen regning ved
// hånden?" opening their calculator ("Vælg forbrug", the slider, "Vælg selskab", "Vælg produkt",
// "Data fra uvildig 3. part"). No eyebrow, no extra words, no route to a person. Never "billigst"
// or "gratis strøm"; where Altid Energi costs more, it says so.
export const BILL_CHECK = {
  title: 'Tjek din elregning',
  body: 'Se på et øjeblik, hvad dit elselskab tager i tillæg og gebyrer, og hvad du kan spare hos Altid Energi.',
  pick: 'Vælg din regning',
  /** Shown only where a file can be dragged (a mouse), before the formats. */
  drop: 'Eller træk den hertil.',
  formats: 'PDF, foto eller screenshot.',
  /** Step 02's table photo beside the upload, with the app's saving in the phone. */
  photo: { n: '02', photo: '/site/people/trin-2-bord.webp', photoFocus: '67% 50%' },
  photoAlt: 'To hænder holder telefonen med Altid Hjem.',
  trust: ['Regningen bliver på din enhed', 'Gratis og uforpligtende'],
  privacy: 'Vi læser regningen her i din browser. Den sendes ikke til os eller andre, og den gemmes ikke.',
  reading: 'Læser din regning her på din enhed …',
  failed: 'Vi kunne ikke læse filen. Prøv et skarpere foto, eller vælg selskab og forbrug selv.',
  altidCustomer: 'Det ligner en regning fra Altid Energi. Så har du allerede strøm til indkøbspris.',
  // Under the upload: opens the calculator in the photo's place.
  noBill: 'Ingen regning ved hånden?',
  open: 'Beregn manuelt',
  usage: 'Vælg forbrug',
  presets: [
    { label: '1-2 personer i lejlighed', kwh: 3000 },
    { label: '2-3 personer i hus op til 150 kvm', kwh: 5000 },
    { label: '3-5 personer i hus over 150 kvm', kwh: 8000 },
    { label: '4-6 personer i hus over 200 kvm', kwh: 12000 },
  ],
  yearly: 'Mit årlige forbrug',
  company: 'Vælg selskab',
  product: 'Vælg produkt',
  companyMissing: 'Vi kunne ikke se selskabet. Vælg det her.',
  productMissing: 'Vi kunne ikke se, hvilket produkt du har. Vælg det her.',
  productGuess: 'Vi kunne ikke læse produktet, så vi har valgt det mest almindelige. Ret det, hvis det er et andet.',
  yearOnBill: 'Årsforbruget står på regningen',
  /** {kwh} and {days}: the bill's consumption and its period, made into a year. */
  yearFromPeriod: '{kwh} kWh på {days} dage, regnet om til et år',
  /** {kwh} and {days}: the period, when the bill's yearly figure did not fit it. */
  yearUnsure: 'Regningen viser to tal, der ikke passer sammen, så vi har regnet året ud fra {kwh} kWh på {days} dage. Ret det, hvis det ikke passer.',
  /** {kwh}: the consumption read, when the period is not on the bill. */
  periodQuestion: 'Vi læste {kwh} kWh, men ikke hvor lang tid det gælder. Er det for',
  periods: [
    { months: 1, label: '1 måned' },
    { months: 3, label: '3 måneder' },
    { months: 12, label: 'et helt år' },
  ],
  /** {kwh} and {period}: the answer to the period question, made into a year. */
  yearFromAnswer: '{kwh} kWh for {period}, regnet om til et år',
  kwhMissing: 'Vi kunne ikke se dit forbrug. Brug skyderen, eller vælg din bolig.',
  /** A yearly figure below 500 or above 50.000 kWh: not a home's year, so taken as misread. */
  kwhOff: 'Forbruget ligner ikke et års forbrug i et hjem, så vi har nok læst forkert. Brug skyderen, eller vælg din bolig.',
  prompt: 'Vælg dit elselskab, så regner vi efter.',
  usagePrompt: 'Vælg dit forbrug, så regner vi efter.',
  table: { perYear: 'Pr. år', surcharge: 'Tillæg til spotpris', trading: 'Handelsomkostninger', payment: 'Betalingsservice', subscription: 'Abonnement', power: 'Selve strømmen', same: 'den samme', total: 'I alt' },
  saving: 'Du sparer ca.',
  perYearUnit: 'kr. om året',
  /** {company}: where Altid Energi does not come out cheaper. */
  notCheaper: 'Med dit forbrug er Altid Energi ikke billigere end {company} på tillæg og abonnement. Du kan stadig følge elprisen time for time i Altid Hjem.',
  thirdParty: 'Data fra uvildig 3. part',
  stromligning: { label: 'Strømligning', href: 'https://stromligning.dk' },
  /** {date}: the price snapshot's date. */
  source: 'Priser fra Strømligning via Altid Energi, {date}. Med moms. Spotpris, nettarif og elafgift er de samme hos alle selskaber og er ikke med.',
  getApp: 'Hent Altid Hjem og få 3\u00a0måneders gratis elabonnement',
  getAppStanding: 'Hent Altid Hjem og få den første måned gratis',
} as const

// The December page's FAQ (FaqSection with these questions), only about the campaign. Every answer
// is said elsewhere already: the ads' terms (and the deck's terms for Mikkel), which the hero no
// longer prints since the FAQ says them (Thor 6 Dec 2026),
// the app's sign-up screens (drafts/energi-december/kilde/app-flow), Altid Energi's sign-up form
// and altidenergi.dk. Left out until Altid Energi answers (the deck's open questions for Mikkel):
// when the 3 months start, and whether a yes in December counts when MitID is approved in January.
export const DECEMBER_FAQ: { title: string; items: readonly FaqItem[] } = {
  title: 'Spørgsmål om tilbuddet',
  items: [
    {
      q: 'Hvem kan få 3 måneders gratis elabonnement?',
      a: 'Nye elkunder hos Altid Energi, der tilmelder sig via Altid Hjem senest 31. december 2026 kl. 23.59. Så er elabonnementet gratis de første 3 måneder.',
    },
    {
      q: 'Hvad koster det efter de 3 måneder?',
      a: 'Herefter koster elabonnementet fra 18 kr. om måneden afhængigt af forbrug (18 kr. op til 5.000 kWh om året). Du betaler fortsat for strøm, nettarif, afgifter og moms. Der er ingen binding.',
    },
    {
      q: 'Kan jeg få tilbuddet, hvis jeg allerede er kunde hos Altid Energi?',
      a: 'Nej, tilbuddet er til nye elkunder. Er du allerede kunde, kan du forbinde din konto i appen og se dit forbrug og dine priser dér.',
    },
    {
      q: 'Hvorfor skal jeg forbinde banken?',
      a: 'Så kan appen finde dine betalinger til dit elselskab og regne din personlige besparelse ud. Du logger ind med MitID, og det er frivilligt. Vi kan kun læse dine transaktioner og kan aldrig flytte dine penge.',
    },
    {
      q: 'Hvad er min personlige besparelse?',
      a: 'Det, du sparer om året i tillæg, gebyrer og abonnement hos Altid Energi i forhold til dit elselskab i dag, regnet ud fra dine betalinger og priser fra Strømligning. Selve strømmen koster det samme. Det er et skøn, og din besparelse kan blive en anden.',
    },
    {
      q: 'Hvordan bliver jeg kunde?',
      a: 'Du tilmelder dig via Altid Hjem og bekræfter med MitID. Altid Energi klarer resten, også opsigelsen hos dit nuværende elselskab, når du bliver boende.',
    },
    {
      q: 'Kan jeg tilmelde mig uden appen?',
      a: 'Ja, du kan også tilmelde dig direkte hos Altid Energi.',
      link: { text: 'tilmelde dig direkte hos Altid Energi', href: DECEMBER_PAGE.direct.href },
    },
    {
      q: 'Kan jeg opsige igen?',
      a: 'Ja. Der er ingen binding hos Altid Energi, så du kan skifte, når du vil.',
    },
  ],
}

export const LEAVE = {
  title: 'Gå ikke glip af overblikket over hjemmets økonomi',
  proof: 'Gør som over {over} andre danskere',
  body: 'Hent Altid Hjem gratis, og få overblik over jeres mad, strøm, forsikring og økonomi.',
  free: 'Gratis at hente.',
  always: 'Altid.',
  close: 'Luk',
} as const

// The Kontakt page (/kontakt) in the new site's look, like /presse (Thor 15/11). The words are
// the old page's, unchanged.
export const KONTAKT = {
  title: 'Support',
  lead: 'Har du brug for hjælp til Altid Hjem-appen? Skriv til os, så vender vi tilbage hurtigst muligt.',
  mail: { text: 'Skriv til hej@altidhjem.dk', href: 'mailto:hej@altidhjem.dk' },
  faqTitle: 'Ofte stillede spørgsmål',
  company: 'Altid Hjem ApS',
  address: 'Helsinkigade 29, 2150 Nordhavn',
  email: 'hej@altidhjem.dk',
} as const

export const FOOTER = {
  company: 'Altid Hjem ApS, CVR 45637476',
  home: 'Altid Hjem, til forsiden',
  // Alona's structure (Thor 15/11): company facts on the left, then the columns. No guides here:
  // the front page's blog cards link every one of them (components/sections/Blog.tsx).
  address: 'Helsinkigade 29, 2150 Nordhavn',
  email: 'hej@altidhjem.dk',
  // Typed into the newsletter field (Thor 15/11): the request first, then his approved examples,
  // Danish fictional characters, in a new order on each visit. Only ever shown, never sent:
  // frasnave.dk, ogkylling.dk and højben.dk are not registered, banden.dk and klump.dk are
  // someone's but have no mail records (checked 15/11).
  newsletterTyped: ['Indtast din e-mail', 'polle@frasnave.dk', 'bamse@ogkylling.dk', 'fætter@højben.dk', 'olsen@banden.dk', 'rasmus@klump.dk'],
  heads: { news: 'Få gode nyheder om din økonomi', service: 'Kundeservice', legal: 'Juridisk', social: 'Social', getApp: 'Hent appen' },
  press: { href: '/presse', label: 'Presse' },
  // The Kontakt page's facts, fitted to the footer (Thor 15/11): our address for questions about
  // the app, and Altid Energi's for the electricity bill, with their phone and hours. No link to
  // the Kontakt page itself: the nav has it on every page.
  service: {
    app: { label: 'Spørgsmål til appen?', text: 'hej@altidhjem.dk', href: 'mailto:hej@altidhjem.dk' },
    energi: {
      label: 'Elregning, forbrug og opladning',
      phone: { text: 'Altid Energi: 44 440 440', href: 'tel:+4544440440' },
      mail: { text: 'hej@altidenergi.dk', href: 'mailto:hej@altidenergi.dk' },
      hours: 'Mandag til fredag kl. 9.00 til 15.30',
    },
  },
  legal: [
    { href: '/privatlivspolitik', label: 'Privatlivspolitik' },
    { href: '/slet-konto', label: 'Slet konto' },
  ],
} as const

export const META = {
  title: 'Altid Hjem: hele hjemmets økonomi i én app',
  description: 'Altid Hjem samler jeres mad, strøm, forsikring og økonomi i én app. Ét overblik, ét login. Hent appen gratis i App Store og Google Play.',
  imageAlt: 'Download Altid Hjem. Tre telefoner med appen: madplanen, månedens forbrug og forsikringerne.',
} as const

// The press page (/presse), for all of Altid Hjem: the four parts of the app are categories
// under it, named as in the app and the store texts (Thor 11/11). Sources: the "about" lines
// are the live store text; the Økonomi and Energi lines are the launch mail's; the Mad line is
// Thor's (11/11); the Forsikring line says what is in the app at the hard launch, when this page
// goes live (a forsikringstjek, no longer "coming"); contact, photos and credit are from the PR
// brief (ALT-1349) and altidmad.dk/presse. No user numbers: none is cleared.
// The guides (the SEO pages) in the new site's look, like /presse. Every string here was already
// on those pages or on the front page; the pages keep their own text.
export const GUIDE = {
  faq: 'Ofte stillede spørgsmål',
  step: 'Trin',
  // Under the questions' heading, for whoever did not find the answer (Thor 15/11). The line and
  // the button are the Kontakt page's words.
  ask: {
    title: 'Fandt du ikke svaret?',
    line: 'Skriv til os på hej@altidhjem.dk, så vender vi tilbage hurtigst muligt.',
    button: 'Skriv til hej@altidhjem.dk',
    href: 'mailto:hej@altidhjem.dk',
  },
  // The parts from the guide recipe (docs/guide-recipe.md, ALT-1714).
  crumbs: { label: 'Du er her', home: 'Forside' },
  published: 'Udgivet',
  updated: 'Opdateret',
  related: 'Læs også',
  sources: 'Kilder',
  checked: 'Senest tjekket',
} as const

export const PRESSE = {
  meta: {
    title: 'Presse | Altid Hjem',
    description: 'Pressemateriale om Altid Hjem: kort om appen, skærmbilleder, pressefotos, logoer og pressekontakt.',
  },
  title: 'Presse',
  lead: 'Kort om appen, billeder og logoer til fri redaktionel brug, og hvem I kan kontakte.',
  about: {
    title: 'Kort om Altid Hjem',
    body: [
      'Altid Hjem samler hjemmets faste udgifter ét sted: mad, strøm, forsikring og økonomi. Hverdagsøkonomien bliver enkel, gennemskuelig og nem at handle på.',
      'Appen er gratis og ligger i App Store og Google Play. Bag Altid Hjem står teamet bag Altid Energi.',
    ],
    facts: [
      { label: 'Selskab', value: 'Altid Hjem ApS' },
      { label: 'CVR', value: '45637476' },
      { label: 'Adresse', value: 'Helsinkigade 29, 2150 Nordhavn' },
      { label: 'Pris', value: 'Gratis' },
      { label: 'Findes til', value: 'iPhone og Android' },
    ],
  },
  parts: {
    title: 'Hele hjemmets økonomi i én app',
    line: 'Skærmbilleder af hver del af appen. Hent dem enkeltvis.',
    download: 'Hent billede',
    // Not in the app yet (Thor 11/11): shown dimmed, name and label only, no promise of what they do.
    soon: {
      label: 'Kommer snart',
      items: [
        { tone: 'mint', name: 'Mobil' },
        { tone: 'sand', name: 'Alarm' },
        { tone: 'sky', name: 'Opladning' },
      ],
    },
    items: [
      { tone: 'honey', name: 'Økonomi', body: 'Forbind banken sikkert med MitID, og se hvordan pengene bliver brugt.', file: 'altid-hjem-okonomi.jpg', shot: '/site/mail/takeaway.webp', alt: 'Økonomi i Altid Hjem: 1.955 kr. brugt siden løn, fordelt på kategorier.' },
      { tone: 'lavender', name: 'Mad', body: 'Få en madplan for ugen og en indkøbsliste, der viser, hvor varerne er billigst.', file: 'altid-hjem-mad.jpg', shot: '/site/mail/mad.webp', alt: 'Mad i Altid Hjem: ugens madplan og 437 kr. tilbage af madbudgettet.' },
      { tone: 'sky', name: 'Energi', body: 'Følg elprisen time for time og få besked, når strømmen er billigst.', file: 'altid-hjem-energi.jpg', shot: '/site/mail/energi.webp', alt: 'Energi i Altid Hjem: elprisen lige nu og time for time.' },
      { tone: 'rose', name: 'Forsikring', body: 'Se, hvad I betaler, og få et forsikringstjek. Helt gratis og uforpligtende.', file: 'altid-hjem-forsikring.jpg', shot: '/site/mail/forsikring.webp', alt: 'Forsikring i Altid Hjem: 1.397 kr. om måneden for bil, hus, indbo og ulykke.' },
    ],
  },
  photos: {
    title: 'Pressefotos',
    // The credit is a condition for using the photos; it must stay next to them.
    line: 'Til fri redaktionel brug. Kreditering: Fotograf: Frank Lohmann.',
    caption: 'Werner Valeur. Foto: Frank Lohmann.',
    alt: 'Werner Valeur',
    web: 'Hent web',
    print: 'Hent tryk',
    // Web size only for 6 to 8: they come from the photographer's web folder (Werner's Dropbox,
    // "LAV OPLØSNING TIL WEB", mail of 19 Jun 2026). Thor ruled out the restaurant, window and
    // blue curtain photos from that folder on 11 Nov 2026. The print files are the ones
    // altidmad.dk/presse serves (23 to 27 MB each). Plain portraits come first; the last four
    // were taken for the Mad story (shopping bags, a shop).
    items: [
      { file: 'werner-valeur-6.jpg', web: '0,5 MB' },
      { file: 'werner-valeur-7.jpg', web: '0,6 MB' },
      { file: 'werner-valeur-8.jpg', web: '1,4 MB' },
      { file: 'werner-valeur-5.jpg', web: '0,3 MB', print: { href: 'https://altidmad.dk/presse/altid-mad-pressefoto-5-tryk.jpg', size: '25 MB' } },
      { file: 'werner-valeur-1.jpg', web: '0,9 MB', print: { href: 'https://altidmad.dk/presse/altid-mad-pressefoto-1-tryk.jpg', size: '26 MB' } },
      { file: 'werner-valeur-2.jpg', web: '0,8 MB', print: { href: 'https://altidmad.dk/presse/altid-mad-pressefoto-2-tryk.jpg', size: '23 MB' } },
      { file: 'werner-valeur-3.jpg', web: '0,9 MB' },
      { file: 'werner-valeur-4.jpg', web: '1,0 MB' },
    ],
  },
  logos: {
    title: 'Logoer',
    line: 'Brug logoet, som det er, og lad der være luft omkring det.',
    items: [
      { name: 'Logo, mørkt', surface: 'light', preview: 'altid-hjem-lockup-deep-forest.svg', svg: 'altid-hjem-lockup-deep-forest.svg', png: 'altid-hjem-lockup-deep-forest-1920.png', alt: 'Altid Hjems logo i mørkegrøn' },
      { name: 'Logo, hvidt', surface: 'dark', preview: 'altid-hjem-lockup-white.svg', svg: 'altid-hjem-lockup-white.svg', png: 'altid-hjem-lockup-white-1920.png', alt: 'Altid Hjems logo i hvid' },
      { name: 'App-ikon', surface: 'light', preview: 'altid-hjem-app-icon-rounded.svg', svg: 'altid-hjem-app-icon-rounded.svg', png: 'altid-hjem-app-icon-rounded-1024.png', alt: 'Altid Hjems app-ikon' },
    ],
  },
  coverage: {
    title: 'Omtale og dokumentation',
    items: [
      { label: 'Ekstra Bladet: “Spar stort på dine dagligvarer: Ny app sammenligner priser”', note: '25. juli 2026', href: 'https://ekstrabladet.dk/forbrug/Teknologi/spar-stort-paa-dine-dagligvarer-ny-app-sammenligner-priser/11232767', external: true },
      { label: 'Altid Mad-rapporten, 3. kvartal 2026', note: 'Prisanalysen bag tallene om dagligvarer', href: '/madrapport', external: false },
    ],
  },
  contact: {
    title: 'Pressekontakt',
    name: 'Werner Valeur',
    mail: 'w@madhousehq.com',
    phone: '31 31 00 04',
    phoneHref: 'tel:+4531310004',
  },
  staged: 'Skærmbilleder fra appen med eksempeldata.',
  newTab: ' (åbner i en ny fane)',
} as const

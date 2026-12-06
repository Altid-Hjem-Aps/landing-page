import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import PRISER from '@/lib/regningstjek-priser.json'
import { tjek, type Priser, type Tjek } from '@/lib/regningstjek'

// The bill reader's regression corpus. Every bill text it has been checked against stays here with
// what it must read, so a fix for one bill cannot quietly break another:
// - the 10 sample bills in test/fixtures/regninger: OCR or pdf.js text of public sample bills and
//   of real bills posted online with personal data blacked out (sources in
//   drafts/energi-december/regningstjek/testregninger/kilder.md; the customer and statement numbers
//   left on 02-velkommen are replaced by X);
// - every repro text and made-up bill from the review rounds of 6 Dec 2026 (r5: 27 bills,
//   r6: 20 bills and r7: 15 bills written like real ones, with the values a careful reader takes from them; a bill
//   whose only figure is labelled as the aconto estimate uses that estimate as the period).
// Read with today's price snapshot (lib/regningstjek-priser.json), which decides the product names.
// A known limit stays written as what is read today, with its reason in the review notes: the
// period on 01-vindstoed is the aconto forecast (the yearly figure is printed, so that is priced),
// and "Aflæst 30.09. 292 kWh" is dropped as a meter reading, as it reads the same as one.
const priser = PRISER as Priser

type Laest = Pick<Tjek, 'selskab' | 'produkt' | 'produktGaet' | 'periodeKwh' | 'aarsKwh' | 'kilde' | 'aarUsikker' | 'alleredeKunde'> & { dage: number | null }
const laes = (text: string): Laest => {
  const t = tjek(text, priser)
  return {
    selskab: t.selskab,
    produkt: t.produkt,
    produktGaet: t.produktGaet,
    periodeKwh: t.periodeKwh,
    dage: t.periode?.dage ?? null,
    aarsKwh: t.aarsKwh,
    kilde: t.kilde,
    aarUsikker: t.aarUsikker,
    alleredeKunde: t.alleredeKunde,
  }
}

const FIXTURES: [string, Laest][] = [
  ['01-vindstoed.pdf.txt', { selskab: 'Vindstød', produkt: 'DanskVind', produktGaet: false, periodeKwh: 436, dage: 91, aarsKwh: 1453, kilde: 'regning', aarUsikker: false, alleredeKunde: false }],
  [
    '02-velkommen.png.txt',
    { selskab: 'Velkommen', produkt: 'Vedvarende Fri', produktGaet: false, periodeKwh: 6752, dage: 31, aarsKwh: 69189, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  ['03-velkommen.png.txt', { selskab: 'Velkommen', produkt: 'GrønEl', produktGaet: false, periodeKwh: 108, dage: 31, aarsKwh: 1272, kilde: 'periode', aarUsikker: false, alleredeKunde: false }],
  [
    '04-budget-energi.png.txt',
    { selskab: 'Budget Energi', produkt: 'Variabel elpris', produktGaet: true, periodeKwh: 270, dage: 31, aarsKwh: 3179, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    '05-nordisk-energi.png.txt',
    { selskab: 'Nordisk Energi', produkt: 'Nordisk Energi', produktGaet: true, periodeKwh: 208, dage: 32, aarsKwh: 2373, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    '06-energiselskabet-elg.png.txt',
    { selskab: 'Energiselskabet Elg', produkt: 'Energiselskabet Elg', produktGaet: true, periodeKwh: 991, dage: 31, aarsKwh: 11668, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    '07-andel-energi.pdf.txt',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: 28, aarsKwh: 3454, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  ['08-norlys.pdf.txt', { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: 31, aarsKwh: 2484, kilde: 'periode', aarUsikker: false, alleredeKunde: false }],
  ['09-energi-fyn.pdf.txt', { selskab: 'Energi Fyn', produkt: 'SpotEL', produktGaet: true, periodeKwh: 339, dage: 30, aarsKwh: 4125, kilde: 'periode', aarUsikker: false, alleredeKunde: false }],
  ['10-clever.pdf.txt', { selskab: 'Clever', produkt: 'Clever Power', produktGaet: false, periodeKwh: 844, dage: 31, aarsKwh: 9937, kilde: 'periode', aarUsikker: false, alleredeKunde: false }],
]

const REPROS: [string, string, Laest][] = [
  [
    'probe1 norlys_month',
    'Norlys Energi A/S\nCVR 12345678\nFaktura nr. 99881  Fakturadato 05.11.2026  Forfaldsdato 20.11.2026\nAfregningsperiode 01.10.2026 - 31.10.2026\nProdukt: FlexEl\nElforbrug 312,45 kWh   312,45 kWh x 2,13 kr.\nNettarif Radius Elnet A/S\nElafgift 312,45 kWh\nAbonnement FlexEl 29,00 kr.\nForventet årligt forbrug 3.800 kWh\nKontakt os på norlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 312.45, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 andel_quarter',
    'Andel Energi\nFaktura  Fakturadato: 10.10.2026\nPeriode: 01.07.2026 - 30.09.2026\nDit produkt: TimeEnergi\nDin elpris er en variabel pris, der følger markedet.\nMålerstand start 01.07.2026: 45.120 kWh\nMålerstand slut 30.09.2026: 46.020 kWh\nForbrug i perioden 900 kWh\nElafgift 900 kWh\nTransport Cerius 900 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'TimeEnergi', produktGaet: false, periodeKwh: 900, dage: 92, aarsKwh: 3571, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 ok_year',
    'OK a.m.b.a.  Åhave Parkvej 27\nÅrsopgørelse for el\nPeriode 01.01.2025 - 31.12.2025\nOK El Spotpris\nDit forbrug for perioden 4.512 kWh\nSidste års forbrug 4.890 kWh\nForventet forbrug næste år 4.600 kWh\nOK takker for, at du er kunde. Det er helt OK at ringe.\nok.dk',
    { selskab: 'OK', produkt: 'OK El Spotpris', produktGaet: false, periodeKwh: 4512, dage: 365, aarsKwh: 4600, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 nrgi_month',
    'NRGi Elsalg A/S\nRegning for perioden 01-10-2026 til 31-10-2026\nNRGi Time\nForbrug 350 kWh\nSamme periode sidste år 410 kWh\nN1 A/S nettarif 350 kWh\nnrgi.dk',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 350, dage: 31, aarsKwh: 4121, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 orsted_month',
    'Ørsted Salg & Service A/S\nAfregning for el\nPeriode 01.10.2026 - 31.10.2026\nTimepris El\nForbrug 280,5 kWh\nDit årsforbrug (sidste 12 mdr.) 3.350 kWh\norsted.dk',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 280.5, dage: 31, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 ewii_month',
    'EWII Energi A/S\nFaktura 01.11.2026\nPeriode 01.10.2026 - 31.10.2026\nTimepris\nElforbrug 410 kWh\nForventet årsforbrug 4.900 kWh\nTREFOR El-net',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: true, periodeKwh: 410, dage: 31, aarsKwh: 4900, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 energifyn_month',
    'Energi Fyn Handel A/S\nFakturadato 04.11.2026\nPeriode: 01.10.2026 - 31.10.2026\nProdukt: SpotEL\nVi tilbyder variabel elpris uden binding.\nForbrug 300 kWh\nenergifyn.dk',
    { selskab: 'Energi Fyn', produkt: 'SpotEL', produktGaet: false, periodeKwh: 300, dage: 31, aarsKwh: 3532, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 vindstod_month',
    'Vindstød A/S\nFaktura\nPeriode 01.10.2026 - 31.10.2026\nSpotVind\nDin variabel elpris følger spotprisen time for time.\nForbrug 320 kWh\nvindstoed.dk',
    { selskab: 'Vindstød', produkt: 'SpotVind', produktGaet: false, periodeKwh: 320, dage: 31, aarsKwh: 3768, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 modstrom_month',
    'Modstrøm Danmark A/S\nPeriode 01.10.2026 - 31.10.2026\nProdukt: SpotEl\nDet er enkelt at være kunde hos os.\nForbrug 300 kWh\nmodstroem.dk',
    { selskab: 'Modstrøm', produkt: 'SpotEl', produktGaet: false, periodeKwh: 300, dage: 31, aarsKwh: 3532, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 velkommen_words',
    'Norlys Energi A/S\nVelkommen som kunde! Forskel på el? Det er OK.\nPeriode 01.10.2026 - 31.10.2026\nFlexEl\nForbrug 300 kWh\nVedvarende energi fra Forsyningen',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 300, dage: 31, aarsKwh: 3532, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 ocr_noisy',
    'N0rlys Energi A/S\nAfregnings periode 01.10.2026-31.10.2026\nProdukt:FlexEI\nElforbrug3\n12 kWh\nForventetårligtforbrug 3.\n800 kWh\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 12, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 ocr_noisy2',
    'ANDEL ENERGI\nPeriode0107.2026-30.09.2026\nForbrug i perioden 9OO kwh\nTimeEnergi\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'TimeEnergi', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe1 andel_year_lastyear',
    'Andel Energi\nÅrsopgørelse 2025\nPeriode 01.01.2025 - 31.12.2025\nFlexEnergi\nÅrsforbrug sidste år 5.200 kWh\nForbrug 4.800 kWh\nForventet årsforbrug 4.700 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 4800, dage: 365, aarsKwh: 4700, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 fyn_spotel_variabelt',
    'Energi Fyn Handel A/S\nPeriode 01.10.2026 - 31.10.2026\nSpotEL\nDit produkt er variabelt og følger markedet.\nForbrug 300 kWh',
    { selskab: 'Energi Fyn', produkt: 'SpotEL', produktGaet: false, periodeKwh: 300, dage: 31, aarsKwh: 3532, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 fyn_noproduct_variab',
    'Energi Fyn Handel A/S\nPeriode 01.10.2026 - 31.10.2026\nVariabel elpris time for time\nForbrug 300 kWh',
    { selskab: 'Energi Fyn', produkt: 'SpotEL', produktGaet: true, periodeKwh: 300, dage: 31, aarsKwh: 3532, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 vindstod_spotvind',
    'Vindstød A/S\nPeriode 01.10.2026 - 31.10.2026\nProdukt: SpotVind\nVariabel elpris\nForbrug 320 kWh',
    { selskab: 'Vindstød', produkt: 'SpotVind', produktGaet: false, periodeKwh: 320, dage: 31, aarsKwh: 3768, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 vindstod_dansk_vind',
    'Vindstød A/S\nPeriode 01.10.2026 - 31.10.2026\nProdukt: SpotVind\n100% dansk vindmøllestrøm\nForbrug 320 kWh',
    { selskab: 'Vindstød', produkt: 'SpotVind', produktGaet: false, periodeKwh: 320, dage: 31, aarsKwh: 3768, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 andel_flex_variabelpris',
    'Andel Energi\nPeriode 01.10.2026 - 31.10.2026\nFlexEnergi\nSpotpris er en variabel pris\nForbrug 320 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 320, dage: 31, aarsKwh: 3768, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 modstrom_enkelt',
    'Modstrøm Danmark A/S\nPeriode 01.10.2026 - 31.10.2026\nDet er enkelt at skifte.\nForbrug 300 kWh',
    { selskab: 'Modstrøm', produkt: 'EnkEL', produktGaet: true, periodeKwh: 300, dage: 31, aarsKwh: 3532, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 daily_avg',
    'Norlys Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nFlexEl\nForbrug 310 kWh\nGennemsnitligt forbrug pr. dag 10 kWh\nElafgift 310 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 310, dage: 31, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 daily_avg2',
    'Norlys Energi A/S\nPeriode 01.07.2026 - 30.09.2026\nFlexEl\nForbrug 900 kWh\nDit gennemsnitlige dagsforbrug 9,8 kWh\nGennemsnit pr. dag 9,8 kWh\nNettarif 900 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 900, dage: 92, aarsKwh: 3571, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 kwh_per_md',
    'Norlys Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nFlexEl\nForbrug 310 kWh\nGennemsnit 290 kWh/md',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 310, dage: 31, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 aars_aconto',
    'NRGi Elsalg A/S\nÅrsopgørelse\nFakturadato 15.01.2026\nPeriode 01.01.2025 - 31.12.2025\nNRGi Time\nDit elforbrug i perioden 3.950 kWh\nSidste år 4.120 kWh\nForventet elforbrug 2026: 4.000 kWh\nAconto pr. måned 450 kr.',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 3950, dage: 365, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 aars_no_forventet',
    'NRGi Elsalg A/S\nÅrsopgørelse\nPeriode 01.01.2025 - 31.12.2025\nNRGi Time\nElforbrug 3.950 kWh\nElafgift 3.950 kWh\nNettarif 3.950 kWh',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 3950, dage: 365, aarsKwh: 3950, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 ewii_table',
    'EWII Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nTimepris\nDit forbrug de seneste 12 måneder\nOkt 2025 380 kWh\nNov 2025 420 kWh\nForbrug 410 kWh\nElafgift 410 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: true, periodeKwh: 410, dage: 31, aarsKwh: 4827, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 altid_bill',
    'Altid Energi ApS\nPeriode 01.11.2026 - 30.11.2026\nStrøm til indkøbspris\nForbrug 300 kWh\naltidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'probe2 norlys_altid_ad',
    'Norlys Energi A/S\nFlexEl\nPeriode 01.11.2026 - 30.11.2026\nForbrug 300 kWh\nAltid Energi',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 big_house',
    'Norlys Energi A/S\nFlexEl\nÅrsopgørelse\nPeriode 01.01.2025 - 31.12.2025\nÅrsforbrug 22.500 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: null, dage: 365, aarsKwh: 22500, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 norlys_intro',
    'Norlys Energi A/S\nFlexEl Intro\nPeriode 01.11.2026 - 30.11.2026\nForbrug 300 kWh',
    { selskab: 'Norlys', produkt: null, produktGaet: null, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 andel_intro_dash',
    'Andel Energi\nFlexEnergi - Intro\nPeriode 01.11.2026 - 30.11.2026\nForbrug 300 kWh',
    { selskab: 'Andel Energi', produkt: null, produktGaet: null, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 ok_lavt',
    'OK a.m.b.a.\nOK El Lavt Forbrug\nPeriode 01.11.2026 - 30.11.2026\nForbrug 300 kWh',
    { selskab: 'OK', produkt: 'OK El Lavt Forbrug', produktGaet: false, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 ok_hojt_year',
    'OK a.m.b.a.\nOK El Højt Forbrug\nÅrsopgørelse\nPeriode 01.01.2025 - 31.12.2025\nForventet årsforbrug 18.000 kWh',
    { selskab: 'OK', produkt: 'OK El Højt Forbrug', produktGaet: false, periodeKwh: null, dage: 365, aarsKwh: 18000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 ocr_nospace',
    'NorlysEnergiA/S\nPeriode01.10.2026-31.10.2026\nFlexEl\nForbrug310kWh\nElafgift310kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 310, dage: 31, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 ocr_split_num',
    'Andel Energi\nPeriode 01.07.2026 - 30.09.2026\nTimeEnergi\nForbrug i perioden 1.\n050 kWh\nElafgift 1.050 kWh\nNettarif 1.050 kWh',
    { selskab: 'Andel Energi', produkt: 'TimeEnergi', produktGaet: false, periodeKwh: 1050, dage: 92, aarsKwh: 4166, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 ocr_year_split',
    'NRGi Elsalg A/S\nNRGi Time\nPeriode 01.10.2026 - 31.10.2026\nForbrug 350 kWh\nForventet årsforbrug 4.\n200 kWh',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 350, dage: 31, aarsKwh: 4200, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe2 ocr_t_for_f',
    'Ørsted Salg & Service A/S\nPeriode 01.10.2026 - 31.10.2026\nTimepris El\nårstorbrug 3 350 kWh\ntorbrug 280 kWh',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 280, dage: 31, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe3 ewii_12m_winter',
    'EWII Energi A/S\nPeriode 01.01.2026 - 31.01.2026\nTimepris\nDit forbrug de seneste 12 måneder\nJan 2025 620 kWh\nFeb 2025 540 kWh\nMar 2025 480 kWh\nForbrug 610 kWh\nElafgift 610 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: true, periodeKwh: 610, dage: 31, aarsKwh: 7182, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'probe3 norlys_year_split',
    'Norlys Energi A/S\nFlexEl\nPeriode 01.10.2026 - 31.10.2026\nForbrug 312 kWh\nForventet årligt forbrug 3.\n800 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys FlexEl 211 kWh',
    'Norlys Energi A/S\nFlexEl 211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys Flex El 211 kWh',
    'Norlys Energi A/S\nFlex El 211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys FIexEl 211 kWh',
    'Norlys Energi A/S\nFIexEl 211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys F1exEl 211 kWh',
    'Norlys Energi A/S\nF1exEl 211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys FlexEI 211 kWh',
    'Norlys Energi A/S\nFlexEI 211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys Produkt:FlexEl',
    'Norlys Energi A/S\nProdukt:FlexEl',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys Dit produkt er FlexEl',
    'Norlys Energi A/S\nDit produkt er FlexEl',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys FlexEl211 kWh',
    'Norlys Energi A/S\nFlexEl211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys FlexEl0,7974 kr',
    'Norlys Energi A/S\nFlexEl0,7974 kr',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr norlys Fl exEl 211 kWh',
    'Norlys Energi A/S\nFl exEl 211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr andel FlexEnergi, variabel 265 kWh',
    'Andel Energi\nFlexEnergi, variabel 265 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr andel Flex Energi, variabel 265 kWh',
    'Andel Energi\nFlex Energi, variabel 265 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr andel FIexEnergl, variabel 265 kWh',
    'Andel Energi\nFIexEnergl, variabel 265 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr andel FlexEnergi,variabel 265 kWh',
    'Andel Energi\nFlexEnergi,variabel 265 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr andel AaaFlexEnergi, variabel',
    'Andel Energi\nAaaFlexEnergi, variabel',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr andel Flex Energi Intro 265 kWh',
    'Andel Energi\nFlex Energi Intro 265 kWh',
    { selskab: 'Andel Energi', produkt: null, produktGaet: null, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr andel FlexEnergi Introtilbud 265 kWh',
    'Andel Energi\nFlexEnergi Introtilbud 265 kWh',
    { selskab: 'Andel Energi', produkt: null, produktGaet: null, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr aura Produkt: Light',
    'AURA A/S\nProdukt: Light',
    { selskab: 'AURA', produkt: 'Light', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr aura Light 300 kWh',
    'AURA A/S\nLight 300 kWh',
    { selskab: 'AURA', produkt: 'Light', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr aura Power 300 kWh',
    'AURA A/S\nPower 300 kWh',
    { selskab: 'AURA', produkt: 'Power', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr aura Flex El - Grøn 300 kWh',
    'AURA A/S\nFlex El - Grøn 300 kWh',
    { selskab: 'AURA', produkt: 'FlexEl - Grøn', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ocr aura FlexEl Grøn 300 kWh',
    'AURA A/S\nFlexEl Grøn 300 kWh',
    { selskab: 'AURA', produkt: 'FlexEl - Grøn', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEl Intro 211 kWh',
    'Strømlinet A/S\nFlexEl Intro 211 kWh',
    { selskab: 'Strømlinet', produkt: null, produktGaet: null, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEl (introtilbud) 211 kWh',
    'Strømlinet A/S\nFlexEl (introtilbud) 211 kWh',
    { selskab: 'Strømlinet', produkt: null, produktGaet: null, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEl - tilbud 211 kWh',
    'Strømlinet A/S\nFlexEl - tilbud 211 kWh',
    { selskab: 'Strømlinet', produkt: null, produktGaet: null, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEl - Kampagne',
    'Strømlinet A/S\nFlexEl - Kampagne',
    { selskab: 'Strømlinet', produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEl Introtilbud 211 kWh',
    'Norlys Energi A/S\nFlexEl Introtilbud 211 kWh',
    { selskab: 'Norlys', produkt: null, produktGaet: null, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEl introduktionspris 211 kWh',
    'Norlys Energi A/S\nFlexEl introduktionspris 211 kWh',
    { selskab: 'Norlys', produkt: null, produktGaet: null, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer SpotEL Intro 300 kWh',
    'Energi Fyn Handel A/S\nSpotEL Intro 300 kWh',
    { selskab: 'Energi Fyn', produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEnergi, variabel 265 kWh Her ser du hvad din introduktion koster',
    'Andel Energi\nFlexEnergi, variabel 265 kWh Her ser du hvad din introduktion koster',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'offer FlexEnergi, variabel 265 kWh 105,90 øre  Se vores kampagne på andelenergi.dk',
    'Andel Energi\nFlexEnergi, variabel 265 kWh 105,90 øre  Se vores kampagne på andelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    "punctuation go'måned vind 300 kWh",
    "go'energi A/S\ngo'måned vind 300 kWh",
    { selskab: "go'energi", produkt: "go'måned vind", produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    "punctuation go'kvartal energi - Intro 300 kWh",
    "go'energi A/S\ngo'kvartal energi - Intro 300 kWh",
    { selskab: "go'energi", produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'punctuation El til børspris + 10 øre/kWh 300 kWh',
    'Gasel A/S\nEl til børspris + 10 øre/kWh 300 kWh',
    { selskab: 'Gasel', produkt: 'El til børspris + 10 øre/kWh', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'punctuation TimeEl +Vind 300 kWh',
    'Ørsted A/S\nTimeEl +Vind 300 kWh',
    { selskab: 'Ørsted', produkt: 'TimeEl +Vind', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'punctuation b.energy b.fair 300 kWh',
    'Velkommen A/S\nb.energy b.fair 300 kWh',
    { selskab: 'Velkommen', produkt: 'b.energy b.fair', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'punctuation Sol & Vind uden aconto 300 kWh',
    'Nef A/S\nSol & Vind uden aconto 300 kWh',
    { selskab: 'Nef', produkt: 'Sol & Vind uden aconto', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'punctuation Variabel Garanti - 5,9 øres tillæg 300 kWh',
    'Cheap Energy ApS\nVariabel Garanti - 5,9 øres tillæg 300 kWh',
    { selskab: 'Cheap Energy', produkt: 'Variabel Garanti - 5,9 øres tillæg', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'punctuation Elforbundet.dk 2025 300 kWh',
    'Vindstød A/S\nElforbundet.dk 2025 300 kWh',
    { selskab: 'Vindstød', produkt: 'Elforbundet.dk 2025', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'punctuation Strøm til kostpris + 50 øre om dagen 300 kWh',
    'Energi Fyn Handel A/S\nStrøm til kostpris + 50 øre om dagen 300 kWh',
    { selskab: 'Energi Fyn', produkt: 'Strøm til kostpris + 50 øre om dagen', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ordinary-word name Elaftale: Enkel / Enkel 300 kWh a 1,20 kr',
    'TrygEnergi A/S\nElaftale: Enkel\nEnkel 300 kWh a 1,20 kr',
    { selskab: 'TrygEnergi', produkt: 'Enkel', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ordinary-word name Basis El 300 kWh a 1,20 kr',
    'EWII Energi A/S\nBasis El 300 kWh a 1,20 kr',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ordinary-word name Elaftale: Basis El',
    'EWII Energi A/S\nElaftale: Basis El',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ordinary-word name Flex 208 kWh å 0,95 kr',
    'Nordisk Energi ApS\nFlex 208 kWh å 0,95 kr',
    { selskab: 'Nordisk Energi', produkt: 'Flex', produktGaet: false, periodeKwh: 208, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ordinary-word name Aftale: EnkEL',
    'Modstrøm Danmark A/S\nAftale: EnkEL',
    { selskab: 'Modstrøm', produkt: 'EnkEL', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'ordinary-word name EnkEL / Forbrug 300 kWh',
    'Modstrøm Danmark A/S\nEnkEL\nForbrug 300 kWh',
    { selskab: 'Modstrøm', produkt: 'EnkEL', produktGaet: true, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forventet kvartalsforbrug 1.100 kWh',
    'Forventet kvartalsforbrug 1.100 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forventet periodeforbrug 1.100 kWh',
    'Forventet periodeforbrug 1.100 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forventet acontoforbrug 436 kWh',
    'Forventet acontoforbrug 436 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forventet totalforbrug 844 kWh',
    'Forventet totalforbrug 844 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forventet dagsforbrug 11 kWh',
    'Forventet dagsforbrug 11 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forventet ugeforbrug 80 kWh',
    'Forventet ugeforbrug 80 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forbrug seneste 12 måneder / 3.350 kWh',
    'Forbrug seneste 12 måneder\n3.350 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Dit årsforbrug (sidste 12 mdr.) / 3.350 kWh',
    'Dit årsforbrug (sidste 12 mdr.)\n3.350 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Årsforbrug / 3.350 kWh',
    'Årsforbrug\n3.350 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forbrug 01.07.-30.09. 292 kWh',
    'Forbrug 01.07.-30.09. 292 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 292, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forbrug 1.7.-30.9. 292 kWh',
    'Forbrug 1.7.-30.9. 292 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 292, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Aflæst 30.09. 292 kWh',
    'Aflæst 30.09. 292 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Note 2. / 250 kWh',
    'Note 2.\n250 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 250, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forbrug pr. 31. / 250 kWh',
    'Forbrug pr. 31.\n250 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 250, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'kwh words Forbrug 300 kWh / Side 1. / 250 kWh / 250 kWh',
    'Forbrug 300 kWh\nSide 1.\n250 kWh\n250 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 250, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'quarterly EWII',
    'EWII Energi A/S\nPeriode 01.10.2026 - 31.12.2026\nForbrug 1.100 kWh\nForventet kvartalsforbrug 1.050 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: true, periodeKwh: 1100, dage: 92, aarsKwh: 4364, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'quarterly Norlys aconto',
    'Norlys Energi A/S\nAcontoperiode 01.01.2027 - 31.03.2027\nForventet periodeforbrug 1.100 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: null, dage: 90, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 next-line number',
    'Antal dage 30\n350 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 350, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 meter readings',
    'Målerstand 45.123 kWh / 45.473 kWh / Forbrug 350 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 350, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 year then meter',
    'Forventet årsforbrug 4.000 kWh. Målerstand 45.123 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 yearly heading without figure',
    'Forventet årsforbrug\nForbrug i perioden 350 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 350, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Velkommen as a word',
    'Velkommen som kunde ... Andel Energi',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Vedvarende/Forskel words',
    'DCC Energi\nFlex - Vedvarende Energi\nForskel 12 kr.',
    { selskab: 'DCC Energi', produkt: 'Flex - Vedvarende Energi', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 ok as a word',
    'Alt er ok med din aftale.\nok el-pris',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Velkommen A/S',
    'Velkommen A/S\nForbrug 300 kWh',
    { selskab: 'Velkommen', produkt: 'Velkommen', produktGaet: true, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  ['r1 Forskel ApS', 'Forskel ApS', { selskab: 'Forskel', produkt: 'FlexEl', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false }],
  [
    'r1 OK a.m.b.a.',
    'OK a.m.b.a.\nOK El',
    { selskab: 'OK', produkt: 'OK El Flex', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Norlys bill naming Altid once',
    'Norlys Energi A/S\nElregning fra Norlys\nnorlys.dk\nSkift til Altid Energi',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Norlys and Altid once each',
    'Norlys\nAltid Energi',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 invoice dates before period',
    'Fakturadato 01.09.2026 Forfaldsdato 25.09.2026 Periode 01.08.2026 - 31.08.2026',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: 31, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 dates over 400 days',
    'Periode 01.01.2025 - 15.03.2026',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Norlys FlexEl month',
    'Norlys Energi A/S\nElregning\nProdukt: FlexEl\nAfregningsperiode 01.08.2026 - 31.08.2026\nForbrug 211 kWh\nFlexEl 211 kWh 0,7974 kr.\nNetabonnement 211 kWh\nRadius Elnet A/S',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 211, dage: 31, aarsKwh: 2484, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Vindstød yearly',
    'Vindstød A/S\nDanskVind\nPeriode 01.07.2026 - 30.09.2026\nForbrug 292 kWh\nForventet årsforbrug 1.453 kWh',
    { selskab: 'Vindstød', produkt: 'DanskVind', produktGaet: false, periodeKwh: 292, dage: 92, aarsKwh: 1453, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Norlys no product',
    'Norlys Energi A/S\nStrøm 211 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: 211, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 kwn',
    'Norlys\nForbrug 1.234 kwn\nOm året 1.234 kwn',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: 1234, dage: null, aarsKwh: 1234, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 no period',
    'Andel Energi\nFlexEnergi\nForbrug 265 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 265, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r1 Altid bill',
    'Altid Energi A/S\nStrøm til indkøbspris\nAltid Energi\nForbrug 300 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r2 EWII 30 days',
    'EWII\nPeriode 01.11.2026 - 30.11.2026\nForbrug 330 kWh\nForventet årligt forbrug 4.000 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: true, periodeKwh: 330, dage: 30, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 last year 92 days',
    'Andel Energi\nPeriode 01.07.2026 - 30.09.2026\nForbrug 1.020 kWh\nSidste års forbrug 3.800 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: true, periodeKwh: 1020, dage: 92, aarsKwh: 4047, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 same period last year',
    'Forbrug 1.020 kWh\nForbrug samme periode sidste år 3.800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 1020, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 sidste årsforbrug',
    'Forbrug 1.020 kWh\nSidste årsforbrug 3.800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 1020, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 last 12 mdr same line',
    'Forbrug 1.020 kWh\nForbrug sidste 12 mdr. 3.900 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 1020, dage: null, aarsKwh: 3900, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 per month',
    'Forventet forbrug pr. måned 300 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 om måneden after',
    'Forventet forbrug 300 kWh om måneden',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 for perioden',
    'Forventet forbrug for perioden 1.200 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 månedsforbrug',
    'Forventet månedsforbrug 300 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 Velkommen til Norlys',
    'Velkommen til Norlys Energi A/S, CVR 12345678',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 Velkommen CVR',
    'Velkommen, CVR 12345678',
    { selskab: 'Velkommen', produkt: 'Velkommen', produktGaet: true, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 OK Højt Forbrug',
    'OK a.m.b.a.\nOK El Højt Forbrug',
    { selskab: 'OK', produkt: 'OK El Højt Forbrug', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r2 Osmund Rolig band',
    'Osmund Energi A/S\nRolig 210 \u2013 500 kWh/md.',
    { selskab: 'Osmund Energi', produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  ['r2 ENLY Lejlighed', 'ENLY\nLejlighed', { selskab: 'ENLY', produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false }],
  [
    'r3 Velkommen Grsforbrug',
    'Velkommen A/S\nForventet Grsforbrug 69.189 kWh\n31.12.2024 01.12.2024 - 31.12.2024 6.752 kwh',
    { selskab: 'Velkommen', produkt: 'Velkommen', produktGaet: true, periodeKwh: 6752, dage: 31, aarsKwh: 69189, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  ['r3 KWH', 'Forbrug 6.752 KWH', { selskab: null, produkt: null, produktGaet: null, periodeKwh: 6752, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false }],
  [
    'r3 GronEl',
    'Velkommen A/S\nEl variabel pris (GronEl) 76,92 ore/kWh',
    { selskab: 'Velkommen', produkt: 'GrønEl', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Elg',
    'Energiselskabet Elg ApS\nStrøm 991 kWh',
    { selskab: 'Energiselskabet Elg', produkt: 'Energiselskabet Elg', produktGaet: true, periodeKwh: 991, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Nordisk Grøn Variabel',
    'Nordisk Energi ApS\nGrøn Variabel 208 kWh',
    { selskab: 'Nordisk Energi', produkt: 'Nordisk Energi', produktGaet: true, periodeKwh: 208, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Vindstød label + Variabel elpris',
    'Vindstød A/S\nProdukt: SpotVind\nVariabel elpris\nForbrug 320 kWh',
    { selskab: 'Vindstød', produkt: 'SpotVind', produktGaet: false, periodeKwh: 320, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Vindstød dansk vindmøllestrøm',
    'Vindstød A/S\nProdukt: SpotVind\n100% dansk vindmøllestrøm\nForbrug 320 kWh',
    { selskab: 'Vindstød', produkt: 'SpotVind', produktGaet: false, periodeKwh: 320, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Energi Fyn variabelt',
    'Energi Fyn Handel A/S\nProdukt: SpotEL\nDit produkt er variabelt',
    { selskab: 'Energi Fyn', produkt: 'SpotEL', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Andel TimeEnergi',
    'Andel Energi\nDit produkt: TimeEnergi\nDin elpris er en variabel pris',
    { selskab: 'Andel Energi', produkt: 'TimeEnergi', produktGaet: false, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Modstrøm enkelt',
    'Modstrøm Danmark A/S\nDet er enkelt at skifte.\nForbrug 300 kWh',
    { selskab: 'Modstrøm', produkt: 'EnkEL', produktGaet: true, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 Modstrøm Produkt EnkEL',
    'Modstrøm Danmark A/S\nProdukt: EnkEL\nForbrug 300 kWh',
    { selskab: 'Modstrøm', produkt: 'EnkEL', produktGaet: false, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 FlexEl kampagne',
    'Norlys Energi A/S\nProdukt: FlexEl (kampagne)',
    { selskab: 'Norlys', produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 12-month heading table',
    'Dit forbrug de seneste 12 måneder\nJan 2025 620 kWh\nFeb 2025 540 kWh\nMar 2025 500 kWh\nForbrug 610 kWh\nPeriode jan 2026',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 610, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 årsforbrug sidste 12 mdr same line',
    'Dit årsforbrug (sidste 12 mdr.) 3.350 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 3.\\n800',
    'Forventet årligt forbrug 3.\n800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 4.\\n200',
    'Forbrug 300 kWh\nForventet årligt forbrug 4.\n200 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: 4200, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r3 312,\\n45',
    'Elforbrug 312,\n45 kWh\nForbrug 300 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Årligt forbrug',
    'Forbrug 330 kWh\nÅrligt forbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Forventet årligt forbrug:',
    'Forbrug 330 kWh\nForventet årligt forbrug: 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Estimeret årligt forbrug',
    'Forbrug 330 kWh\nEstimeret årligt forbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Årligt elforbrug',
    'Forbrug 330 kWh\nÅrligt elforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Forventet årsforbrug',
    'Forbrug 330 kWh\nForventet årsforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Årsforbrug',
    'Forbrug 330 kWh\nÅrsforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase arsforbrug',
    'Forbrug 330 kWh\narsforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Grsforbrug',
    'Forbrug 330 kWh\nGrsforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Arsforbrug',
    'Forbrug 330 kWh\nArsforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase ärsforbrug',
    'Forbrug 330 kWh\närsforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Forventet Grsforbrug',
    'Forbrug 330 kWh\nForventet Grsforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'yearly phrase Forventet elforbrug',
    'Forbrug 330 kWh\nForventet elforbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 01 Norlys quarterly aconto + meter + last year',
    'Norlys Energi A/S\nCVR-nr. 25 11 83 59\nKvartalsopgørelse\nFakturadato 08.10.2026\nOpgørelsesperiode 01.07.2026 - 30.09.2026\nProdukt: FlexEl\nMåleraflæsning 01.07.2026 18.402 kWh\nMåleraflæsning 30.09.2026 19.287 kWh\nDit forbrug i perioden 885 kWh\nSamme periode sidste år 940 kWh\nBetalt aconto 2.100,00 kr.\nRadius Elnet A/S nettarif 885 kWh\nNy aconto beregnet ud fra forventet årsforbrug 3.600 kWh\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3600, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 02 Andel yearly statement',
    'Andel Energi A/S\nÅrsopgørelse el\nPeriode 01.01.2025 - 31.12.2025\nDit produkt: FlexEnergi\nForbrug 01.01.2025 - 31.12.2025 4.218 kWh\nHeraf betalt aconto 4.000 kWh\nForbrug sidste år 4.402 kWh\nForventet forbrug 2026 4.300 kWh\nCerius A/S transport 4.218 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 4218, dage: 365, aarsKwh: 4300, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 03 OK monthly noisy OCR',
    '0K a.m.b.a.  Åhave Parkvej 27 , 8260 Viby J\nFakturadato 03-11-2026\nFaktura for el perioden 01-10-2026 til 31-10-2026\n0K El Flex\nE1forbrug 287 kWh   287 kWh x 0,1890 kr\nNetabonnement N1 A/S\nElafgift 287 kWh\nok.dk  Kundeservice 70 10 20 33',
    { selskab: 'OK', produkt: 'OK El Flex', produktGaet: false, periodeKwh: 287, dage: 31, aarsKwh: 3379, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 04 NRGi quarterly with forecast',
    'NRGi Elsalg A/S\nDusager 22, 8200 Aarhus N\nRegning nr. 4471223\nPeriode 01.07.2026 - 30.09.2026\nNRGi Time\nForbrug i perioden 1.045 kWh\nForventet årsforbrug 4.700 kWh\nKonstant Net A/S nettarif 1.045 kWh\nnrgi.dk',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 1045, dage: 92, aarsKwh: 4700, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 05 Orsted monthly TimeEl +Vind',
    'Ørsted Salg & Service A/S\nNesa Allé 1, 2820 Gentofte\nDin elregning\nPeriode 01.10.2026 - 31.10.2026\nProdukt: TimeEl +Vind\nForbrug 245 kWh\nRadius Elnet A/S 245 kWh\nDit forbrug de seneste 12 måneder: 3.120 kWh\norsted.dk',
    { selskab: 'Ørsted', produkt: 'TimeEl +Vind', produktGaet: false, periodeKwh: 245, dage: 31, aarsKwh: 3120, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 06 EWII glued OCR',
    'EWIIEnergiA/S\nKokbjerg 30 6000 Kolding\nFaktura 01.11.2026\nPeriode01.10.2026-31.10.2026\nBasis El\nForbrug 402 kWh a 1,93 kr\nTREFOR El-net A/S 402 kWh\nArsforbrug 4.750 kWh\newii.dk',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 402, dage: 31, aarsKwh: 4750, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 07 Energi Fyn FleksibEl',
    'Energi Fyn Handel A/S\nSanderumvej 16, 5250 Odense SV\nOpgørelse\nPeriode 01.11.2026 - 30.11.2026\nFleksibEl lavt forbrug\nForbrug 196 kWh\nDagsforbrug i gennemsnit 6,5 kWh\nTREFOR El-net Øst A/S 196 kWh\nenergifyn.dk',
    { selskab: 'Energi Fyn', produkt: 'FleksibEl lavt forbrug', produktGaet: false, periodeKwh: 196, dage: 30, aarsKwh: 2385, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 08 Vindstod quarterly aconto',
    'Vindstød A/S\nVesterbrogade 1, 1620 København V\nAcontoopgørelse\nPeriode 01.04.2026 - 30.06.2026\nVE Strøm - Kvartal\nFaktisk forbrug 612 kWh\nAconto forbrug 700 kWh\nForventet årligt forbrug 2.900 kWh\nvindstoed.dk',
    { selskab: 'Vindstød', produkt: 'VE Strøm - Kvartal', produktGaet: false, periodeKwh: 612, dage: 91, aarsKwh: 2900, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 09 Modstrom monthly SpotEl',
    'Modstrøm Danmark A/S\nCVR 31 15 70 89\nAfregning\nPeriode 01.10.2026 - 31.10.2026\nSpotEl\nElforbrug 330 kWh\nCerius A/S 330 kWh\nmodstroem.dk',
    { selskab: 'Modstrøm', produkt: 'SpotEl', produktGaet: false, periodeKwh: 330, dage: 31, aarsKwh: 3885, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 10 Nordisk Energi Variabel strom',
    'Nordisk Energi ApS\nFaktura\nPeriode 01.11.2026 - 30.11.2026\nVariabel strøm 254 kWh a 0,84 kr\nForbrug i alt 254 kWh\nnordiskenergi.dk',
    { selskab: 'Nordisk Energi', produkt: 'Variabel strøm', produktGaet: false, periodeKwh: 254, dage: 30, aarsKwh: 3090, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 11 Clever monthly',
    'Clever A/S\nSydvestvej 21, 2600 Glostrup\nFaktura\nPeriode 01.10.2026 - 31.10.2026\nClever Power\nElforbrug hjemme 512 kWh\nHeraf ladning af elbil 210 kWh\nRadius Elnet A/S 512 kWh\nclever.dk',
    { selskab: 'Clever', produkt: 'Clever Power', produktGaet: false, periodeKwh: 512, dage: 31, aarsKwh: 6028, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 12 Velkommen Rakraft',
    'Velkommen A/S\nVelkommen som kunde hos os\nPeriode 01.11.2026 - 30.11.2026\nRåkraft\nForbrug 221 kWh\nDit forventede årsforbrug er 2.700 kWh\nvelkommen.dk',
    { selskab: 'Velkommen', produkt: 'Råkraft', produktGaet: false, periodeKwh: 221, dage: 30, aarsKwh: 2700, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 13 Altid Energi bill ApS',
    'Altid Energi ApS\nCVR 44 55 66 77\nDin elregning\nPeriode 01.11.2026 - 30.11.2026\nStrøm til indkøbspris - 38 kr/md\nForbrug 305 kWh\nRadius Elnet A/S 305 kWh\naltidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 305, dage: 30, aarsKwh: 3711, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 bill 14 Altid Energi OCR glued, no form',
    'AltidEnergi\nFaktura\nPeriode 01.10.2026 - 31.10.2026\nStrøm til indkøbspris\nForbrug 410 kWh\nCerius A/S 410 kWh\nSpørgsmål? Skriv til hej@altidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 410, dage: 31, aarsKwh: 4827, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 bill 15 Altid bill mentioning previous supplier Norlys twice',
    'Altid Energi ApS\nVelkommen til Altid Energi\nDu er flyttet fra Norlys. Din sidste regning fra Norlys kommer separat.\nPeriode 01.11.2026 - 30.11.2026\nStrøm til indkøbspris\nForbrug 280 kWh\naltidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 280, dage: 30, aarsKwh: 3407, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 bill 16 Energi Fyn 12 month on line',
    'Energi Fyn Handel A/S\nPeriode 01.10.2026 - 31.10.2026\nSpotEL\nForbrug 351 kWh\nForbrug sidste 12 måneder: 4.250 kWh\nenergifyn.dk',
    { selskab: 'Energi Fyn', produkt: 'SpotEL', produktGaet: false, periodeKwh: 351, dage: 31, aarsKwh: 4250, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 17 EWII year statement',
    'EWII Energi A/S\nÅrsopgørelse\nPeriode 01.01.2025 - 31.12.2025\nGrøn Basis El\nÅrets forbrug 3.980 kWh\nBetalt aconto for 4.200 kWh\nTREFOR El-net A/S',
    { selskab: 'EWII', produkt: 'Grøn Basis El', produktGaet: false, periodeKwh: 3980, dage: 365, aarsKwh: 3980, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 18 OK monthly table',
    'OK a.m.b.a.\nFaktura\nPeriode 01.11.2026 - 30.11.2026\nOK El Spotpris\nForbrug 402 kWh\nDit forbrug måned for måned\nSep 2026 330 kWh\nOkt 2026 371 kWh\nNov 2026 402 kWh\nok.dk',
    { selskab: 'OK', produkt: 'OK El Spotpris', produktGaet: false, periodeKwh: 402, dage: 30, aarsKwh: 4891, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 19 Norlys OCR N0rlys',
    'N0rlys Energi A/S\nOver Bækken 6 - 9000 Aalborg\nFakturadato 11.11.2026\nEl for perioden 01.10.2026 - 31.10.2026\nFIexEl 263 kWh a 0,7974 kr. 209,72 kr.\nTransportbetaling 263 kWh a 0.2845 kr.\nn0rlys.dk/elregning',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 263, dage: 31, aarsKwh: 3097, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 20 Vindstod daily avg',
    'Vindstød A/S\nPeriode 01.11.2026 - 30.11.2026\nDanskVind\nForbrug 294 kWh\nGennemsnitligt dagligt forbrug 9,8 kWh\nForbrug samme måned sidste år 310 kWh',
    { selskab: 'Vindstød', produkt: 'DanskVind', produktGaet: false, periodeKwh: 294, dage: 30, aarsKwh: 3577, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 21 NRGi Time Klimatilvalg monthly',
    'NRGi Elsalg A/S\nPeriode 01-11-2026 til 30-11-2026\nNRGi Time Klimatilvalg\nForbrug 01.11 - 30.11 312 kWh\nKlimatilvalg 312 kWh\nN1 A/S 312 kWh',
    { selskab: 'NRGi', produkt: 'NRGi Time Klimatilvalg', produktGaet: false, periodeKwh: 312, dage: 30, aarsKwh: 3796, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 22 Andel big house with heat pump',
    'SEAS-NVE / Andel Energi\nAndel Energi A/S, Hovedgaden 36, 4520 Svinninge\nPeriode 01.12.2026 - 31.12.2026\nDit produkt: TimeEnergi\nForbrug i perioden 1.512,3 kWh\nVarmepumpe-tilskud elafgift 1.512,3 kWh\nForventet årsforbrug 14.500 kWh',
    { selskab: 'Andel Energi', produkt: 'TimeEnergi', produktGaet: false, periodeKwh: 1512.3, dage: 31, aarsKwh: 14500, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 23 Modstrom quarterly meter readings',
    'Modstrøm Danmark A/S\nKvartalsafregning\nPeriode 01.07.2026 - 30.09.2026\nProdukt: NemEL\nAflæsning 01.07.2026 23.456 kWh\nAflæsning 30.09.2026 24.311 kWh\nForbrug 855 kWh\nmodstroem.dk',
    { selskab: 'Modstrøm', produkt: 'NemEL', produktGaet: false, periodeKwh: 855, dage: 92, aarsKwh: 3392, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 24 Orsted Timepris El with yearly expected and Radius',
    'Ørsted\nØrsted Salg & Service A/S, CVR 27 21 05 38\nPeriode 01.11.2026 - 30.11.2026\nTimepris El\nElforbrug 268 kWh\nForventet forbrug pr. år 3.300 kWh\nRadius Elnet A/S',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 268, dage: 30, aarsKwh: 3300, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 25 Nordisk Energi with Altid ad',
    'Nordisk Energi ApS\nPeriode 01.10.2026 - 31.10.2026\nNordisk Energi\nForbrug 199 kWh\nTip: Sammenlign din pris med Altid Energi på altidenergi.dk',
    { selskab: 'Nordisk Energi', produkt: 'Nordisk Energi', produktGaet: true, periodeKwh: 199, dage: 31, aarsKwh: 2343, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 26 Clever noisy OCR with clever.dk only',
    'CIever A/S\nFaktura nr 1882231\nPeriode 01.11.2026 - 30.11.2026\nCIever Power\nForbrug 433 kwh\nclever.dk/kundeservice',
    { selskab: 'Clever', produkt: 'Clever Power', produktGaet: false, periodeKwh: 433, dage: 30, aarsKwh: 5268, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 bill 27 Andel quarterly with Grsforbrug noisy',
    'Andel Energi\nPeriode 01.07.2026 - 30.09.2026\nFlexEnergi\nForbrug 812 kWh\nForventet Grsforbrug 3.\n400 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 812, dage: 92, aarsKwh: 3400, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case A Norlys quarterly aconto sentence "forventet forbrug på" next quarter',
    'Norlys Energi A/S\nOpgørelsesperiode 01.07.2026 - 30.09.2026\nProdukt: FlexEl\nForbrug 885 kWh\nDin nye aconto for næste kvartal er beregnet ud fra et forventet forbrug på 1.100 kWh.\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case B Andel "Forventet forbrug næste periode"',
    'Andel Energi A/S\nPeriode 01.07.2026 - 30.09.2026\nFlexEnergi\nForbrug i perioden 920 kWh\nForventet forbrug næste periode 1.050 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 920, dage: 92, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case C EWII column header Forbrug Årsforbrug',
    'EWII Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nBasis El\nPeriode Forbrug Årsforbrug\n01.10-31.10 312 kWh 3.800 kWh\newii.dk',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case D NRGi chart seneste 12 mdr kWh labels',
    'NRGi Elsalg A/S\nPeriode 01.11.2026 - 30.11.2026\nNRGi Time\nForbrug 352 kWh\nDit forbrug de seneste 12 måneder\n352 kWh\n318 kWh\n290 kWh\nnrgi.dk',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 352, dage: 30, aarsKwh: 4283, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case E OCR arligt (å lost)',
    'Vindstød A/S\nPeriode 01.10.2026 - 31.10.2026\nDanskVind\nForbrug 330 kWh\nForventet arligt forbrug 4.000 kWh',
    { selskab: 'Vindstød', produkt: 'DanskVind', produktGaet: false, periodeKwh: 330, dage: 31, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case F Altid once + previous supplier once',
    'Altid Energi\nPeriode 01.11.2026 - 30.11.2026\nStrøm til indkøbspris\nForbrug 300 kWh\nTidligere elleverandør: Andel Energi',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 case G Altid header + altidenergi.dk + Norlys move text twice',
    'Altid Energi\nVelkommen! Vi har overtaget din el fra Norlys. Norlys sender en slutopgørelse.\nPeriode 01.11.2026 - 30.11.2026\nStrøm til indkøbspris - 18 kr/md\nForbrug 300 kWh\naltidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 case H Ørsted bill with "Forventet forbrug i 2027" yearly',
    'Ørsted Salg & Service A/S\nPeriode 01.11.2026 - 30.11.2026\nTimepris El\nForbrug 268 kWh\nForventet forbrug i 2027: 3.300 kWh',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 268, dage: 30, aarsKwh: 3300, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case I Energi Fyn quarterly "Forventet forbrug for kvartalet"',
    'Energi Fyn Handel A/S\nPeriode 01.07.2026 - 30.09.2026\nSpotEL\nForbrug 790 kWh\nForventet forbrug for kvartalet 1.000 kWh',
    { selskab: 'Energi Fyn', produkt: 'SpotEL', produktGaet: false, periodeKwh: 790, dage: 92, aarsKwh: 3134, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case J Modstrøm monthly kWh pr dag in table',
    'Modstrøm Danmark A/S\nPeriode 01.11.2026 - 30.11.2026\nEnkEL\nForbrug 300 kWh\nGns. forbrug pr. dag 10 kWh',
    { selskab: 'Modstrøm', produkt: 'EnkEL', produktGaet: true, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case K Velkommen bill naming Vedvarende product + Norlys ad text',
    'Velkommen A/S\nPeriode 01.11.2026 - 30.11.2026\nVedvarende Fri\nForbrug 250 kWh\nSammenlignet med Norlys FlexEl sparer du penge',
    { selskab: 'Velkommen', produkt: 'Vedvarende Fri', produktGaet: false, periodeKwh: 250, dage: 30, aarsKwh: 3042, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case L Clever ordinary word bill without A/S (only clever.dk)',
    'Clever\nPeriode 01.11.2026 - 30.11.2026\nClever Power\nForbrug 433 kWh\nclever.dk',
    { selskab: 'Clever', produkt: 'Clever Power', produktGaet: false, periodeKwh: 433, dage: 30, aarsKwh: 5268, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case M OK glued "OKa.m.b.a." OCR',
    'OKa.m.b.a.\nPeriode 01.11.2026 - 30.11.2026\nOK El Variabelpris\nForbrug 350 kWh\nok.dk',
    { selskab: 'OK', produkt: 'OK El Variabelpris', produktGaet: false, periodeKwh: 350, dage: 30, aarsKwh: 4258, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case N Norlys glued with Radius grid count',
    'NorlysEnergiA/S\nPeriode 01.11.2026 - 30.11.2026\nFlexEl 263 kWh\nRadiusElnetA/S 263 kWh\nRadiusElnetA/S abonnement',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 263, dage: 30, aarsKwh: 3200, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case O Andel with SEAS-NVE grid "Cerius" and Ørsted mention (old)',
    'Andel Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nFlexEnergi\nForbrug 300 kWh\nTidligere Ørsted-kunde? Dine data er overført.',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 case P Year table aar on line above with figure',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nFlexEl\nForbrug denne måned 250 kWh\nForbrug seneste 12 måneder\n3.150 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 250, dage: 30, aarsKwh: 3150, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 Andel 12-month chart under heading',
    'Andel Energi A/S\nPeriode 01.12.2026 - 31.12.2026\nDit produkt: TimeEnergi\nForbrug 1.212 kWh\nDit forbrug de seneste 12 måneder\n1.212 kWh\n1.080 kWh\n640 kWh',
    { selskab: 'Andel Energi', produkt: 'TimeEnergi', produktGaet: false, periodeKwh: 1212, dage: 31, aarsKwh: 14270, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 Norlys 12-month figures on one line',
    'Norlys Energi A/S\nPeriode 01.12.2026 - 31.12.2026\nFlexEl\nForbrug 612 kWh\nForbrug seneste 12 måneder\n612 kWh 540 kWh 410 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 612, dage: 31, aarsKwh: 7206, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 Altid Energi · CVR',
    'Altid Energi · CVR 12345678\nNorlys\nForbrug 300 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 Altid Energi - CVR-nr.',
    'Altid Energi - CVR-nr. 12345678\nNorlys\nForbrug 300 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 yearly phrase arligt',
    'Forbrug 330 kWh\nForventet arligt forbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 yearly phrase ärligt',
    'Forbrug 330 kWh\nForventet ärligt forbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 yearly phrase Grligt',
    'Forbrug 330 kWh\nGrligt forbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 yearly phrase Årligt estimeret forbrug',
    'Forbrug 330 kWh\nÅrligt estimeret forbrug 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 330, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 forecast next quarter sentence',
    'Norlys Energi A/S\nForbrug 885 kWh\nDin nye aconto for næste kvartal er beregnet ud fra et forventet forbrug på 1.100 kWh.',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: 885, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 forecast next period',
    'Forbrug 920 kWh\nForventet forbrug næste periode 1.050 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 920, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 forecast for the quarter',
    'Forbrug 790 kWh\nForventet forbrug for kvartalet 1.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 790, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 forecast with aconto but yearly',
    'Forbrug 885 kWh\nNy aconto beregnet ud fra forventet årsforbrug 3.600 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 885, dage: null, aarsKwh: 3600, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 column header',
    'Periode Forbrug Årsforbrug\n01.10-31.10 312 kWh 3.800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 312, dage: null, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r5 previous supplier Andel',
    'Altid Energi\nForbrug 300 kWh\nTidligere elleverandør: Andel Energi',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r5 Altid ApS with Norlys move',
    'Altid Energi ApS\nDu er flyttet fra Norlys. Din sidste regning fra Norlys kommer separat.\nForbrug 280 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 280, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r6 bill 01 Verdo product row "Variabel pris (aconto)" with kWh',
    'Verdo A/S\nPeriode 01.10.2026 - 31.10.2026\nVariabel pris (aconto) 312 kWh 2,10 kr. 655,20 kr.\nNettarif 312 kWh',
    { selskab: 'Verdo', produkt: 'Variabel pris (aconto)', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3674, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 02 Nef product row "Basis med aconto"',
    'Nef A/S\nPeriode 01.10.2026 - 31.10.2026\nBasis med aconto 298 kWh 1,95 kr.\nnef.dk',
    { selskab: 'Nef', produkt: 'Basis med aconto', produktGaet: false, periodeKwh: 298, dage: 31, aarsKwh: 3509, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 03 Andel acontoopgørelse header on figure line (pdf.js join)',
    'Andel Energi A/S\nAcontoopgørelse 01.07.2026 - 30.09.2026 Forbrug 885 kWh\nDit produkt: FlexEnergi\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 04 Norlys "Afregning af aconto: faktisk forbrug"',
    'Norlys Energi A/S\nPeriode 01.07.2026 - 30.09.2026\nProdukt: FlexEl\nAfregning af aconto: faktisk forbrug 885 kWh\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 05 EWII quarterly aconto invoice, only the aconto estimate',
    'EWII Energi A/S\nAcontoregning\nPeriode 01.01.2027 - 31.03.2027\nBasis El\nAconto elforbrug 1.150 kWh x 2,05 kr. 2.357,50 kr.\newii.dk',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 1150, dage: 90, aarsKwh: 4664, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 06 OK kvartal: "Elforbrug (aconto) 01.10-31.12" only figure',
    'OK a.m.b.a.\nPeriode 01.10.2026 - 31.12.2026\nOK El Flex\nElforbrug (aconto) 1.050 kWh\nok.dk',
    { selskab: 'OK', produkt: 'OK El Flex', produktGaet: false, periodeKwh: 1050, dage: 92, aarsKwh: 4166, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 07 forecast and aconto per month on one pdf.js line',
    'NRGi Elsalg A/S\nPeriode 01.10.2026 - 31.10.2026\nNRGi Time\nForbrug 350 kWh\nForventet forbrug 4.000 kWh Aconto pr. måned 450 kr.\nnrgi.dk',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 350, dage: 31, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 08 period header joined before forecast',
    'Ørsted Salg & Service A/S\nAfregningsperiode 01.10.2026 - 31.10.2026 Forventet forbrug 3.800 kWh\nTimepris El\nForbrug 280 kWh',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 280, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 09 forecast used for aconto (yearly)',
    'Andel Energi A/S\nPeriode 01.07.2026 - 30.09.2026\nFlexEnergi\nForbrug i perioden 640 kWh\nForventet forbrug, som din aconto beregnes ud fra: 4.000 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 640, dage: 92, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 10 forecast for perioden that is a calendar year',
    'Andel Energi A/S\nÅrsopgørelse\nPeriode 01.01.2026 - 31.12.2026\nFlexEnergi\nForbrug i perioden 4.050 kWh\nForventet forbrug for perioden 01.01.2027 - 31.12.2027: 4.100 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 4050, dage: 365, aarsKwh: 4100, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 11 forecast with per-day note after',
    'EWII Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nBasis El\nForbrug 420 kWh\nForventet forbrug 4.000 kWh (ca. 11 kWh pr. dag)',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 420, dage: 30, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 12 Ørsted årsforbrug (sidste 12 mdr.) on line above, then a period figure',
    'Ørsted Salg & Service A/S\nPeriode 01.12.2026 - 31.12.2026\nTimepris El\nDit årsforbrug (sidste 12 mdr.)\n3.350 kWh\nForbrug i perioden 460 kWh',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 460, dage: 31, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 13 Årsforbrug (seneste 12 måneder) then gennemsnit pr dag',
    'NRGi Elsalg A/S\nPeriode 01.12.2026 - 31.12.2026\nNRGi Time\nForbrug 520 kWh\nÅrsforbrug (seneste 12 måneder)\n4.200 kWh\nGennemsnit pr. dag 11,5 kWh',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 520, dage: 31, aarsKwh: 4200, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 14 header with more labels than figures',
    'EWII Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nBasis El\nForbrug i perioden Forventet årsforbrug\n312 kWh 3.800 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 15 meter table header Start Slut Forbrug',
    'Norlys Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nProdukt: FlexEl\nMålernr. Start Slut Forbrug\n571234 18.402 kWh 18.714 kWh 312 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3674, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 16 Altid bill, header + altidenergi.dk, previous supplier in a different phrase',
    'Altid Energi\nVelkommen som kunde! Din aftale hos Andel Energi er opsagt.\nPeriode 01.11.2026 - 30.11.2026\nStrøm til indkøbspris - 18 kr/md\nForbrug 300 kWh\nandelenergi.dk har sendt din slutopgørelse',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r6 bill 17 Norlys bill with Altid ad in footer "Altid Energi | Skift i dag"',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 300 kWh\nAnnonce: Altid Energi - spar abonnementet. Altid Energi ApS samarbejder med Norlys om flytning.\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 18 Altid bill footer "Altid Energi ApS | CVR" + Ørsted moved',
    'Altid Energi\nPeriode 01.11.2026 - 30.11.2026\nForbrug 300 kWh\nDin el kom tidligere fra Ørsted Salg & Service A/S\nAltid Energi ApS | CVR 44556677 | altidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: 30, aarsKwh: 3650, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r6 bill 19 Ørsted OCR glued dates and labels',
    'Ørsted Salg & Service A/S\nPeriode01.10.2026-31.10.2026\nTimepris El\nForbrug280,5 kWh\nFakturadato05.11.2026',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 280.5, dage: 31, aarsKwh: 3303, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 bill 20 NRGi OCR glued, 0 for o, and forecast',
    'NRGi Elsalg A/S\nAfregningsperi0de01-10-2026til31-10-2026\nNRGi Time\nF0rbrug 350 kWh\nForventet arsforbrug 4.100 kWh\nnrgi.dk',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 350, dage: 31, aarsKwh: 4100, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 aconto Nef product row',
    'Nef A/S\nPeriode 01.10.2026 - 31.10.2026\nBasis med aconto 298 kWh 1,95 kr.',
    { selskab: 'Nef', produkt: 'Basis med aconto', produktGaet: false, periodeKwh: 298, dage: 31, aarsKwh: 3509, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 aconto Afregning af aconto',
    'Afregning af aconto: faktisk forbrug 885 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 885, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 aconto Acontoopgørelse heading',
    'Acontoopgørelse 01.07.2026 - 30.09.2026 Forbrug 885 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 aconto Kvartalsopgørelse - aconto Forbrug',
    'Kvartalsopgørelse - aconto Forbrug 885 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 885, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 aconto Variabel pris (aconto)',
    'Variabel pris (aconto) 312 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 312, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 aconto label Aconto elforbrug',
    'Forbrug 300 kWh\nAconto elforbrug 1.150 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 12m heading then period figure',
    'Dit årsforbrug (sidste 12 mdr.)\n3.350 kWh\nForbrug i perioden 460 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 460, dage: null, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 12m heading then gennemsnit',
    'Årsforbrug (seneste 12 måneder)\n4.200 kWh\nGennemsnit pr. dag 11,5 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 4200, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 12m heading then elafgift',
    'Dit årsforbrug (sidste 12 mdr.)\n3.350 kWh\nElafgift 460 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 460, dage: null, aarsKwh: 3350, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 forecast per-day note',
    'Forventet forbrug 4.000 kWh (ca. 11 kWh pr. dag)',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 forecast som din aconto',
    'Forventet forbrug, som din aconto beregnes ud fra: 4.000 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 forecast then aconto pr. måned',
    'Forventet forbrug 4.000 kWh Aconto pr. måned 450 kr.',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: 4000, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 forecast after period heading',
    'Afregningsperiode 01.10.2026 - 31.10.2026 Forventet forbrug 3.800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 forecast next period stays dropped',
    'Forventet forbrug næste periode 1.050 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: null, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 columns Forbrug i perioden Forventet årsforbrug',
    'Forbrug i perioden Forventet årsforbrug\n312 kWh 3.800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 312, dage: null, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 columns Elforbrug i perioden',
    'Elforbrug i perioden Forventet årsforbrug\n312 kWh 3.800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 312, dage: null, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 columns Forbrug for perioden Årsforbrug',
    'Forbrug for perioden Årsforbrug\n312 kWh 3.800 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 312, dage: null, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 Altid ApS in running text on a Norlys bill',
    'Norlys Energi A/S\nForbrug 300 kWh\nAltid Energi ApS samarbejder med Norlys',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: true, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r6 aftale hos opsagt',
    'Altid Energi\nDin aftale hos Norlys er opsagt.\nForbrug 300 kWh',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 300, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 A1 forecast for perioden with quarter dates',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nForventet forbrug for perioden 01.01.2027 - 31.03.2027: 1.150 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 A2 forecast for næste periode with quarter dates',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nForventet forbrug for næste periode 01.01.2027 - 31.03.2027 1.150 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 A3 Næste periode heading then forecast',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nNæste periode: 01.01.2027 - 31.03.2027 Forventet forbrug 1.150 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 B1 forecast, quarter after figure',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nForventet forbrug 1.100 kWh i næste kvartal',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 B2 forecast, period dates after figure',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nForventet forbrug 1.100 kWh for perioden 01.01.2027 - 31.03.2027',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 B3 forecast, per quarter after',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nForventet forbrug 1.100 kWh pr. kvartal',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 C1 forecast næste 90 dage',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nForventet forbrug de næste 90 dage 1.100 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 C2 forecast for de kommende dage',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 340 kWh\nForventet forbrug de kommende 30 dage: 360 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 D1 aconto, forventet forbrug (quarter bill)',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nAconto, forventet forbrug 1.100 kWh',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: true, alleredeKunde: false },
  ],
  [
    'r7 D2 ny aconto beregnet ud fra forventet forbrug',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nDin nye aconto er beregnet ud fra et forventet forbrug på 1.100 kWh.',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: true, alleredeKunde: false },
  ],
  [
    'r7 D3 Acontoberegning: forventet forbrug',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nAcontoberegning: Forventet forbrug 1.100 kWh x 2,05 kr.',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: true, alleredeKunde: false },
  ],
  [
    'r7 E1 årsforbrug heading over month chart',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 340 kWh\nDit årsforbrug de seneste 12 måneder\nDec 2025 455 kWh\nJan 2026 470 kWh\nFeb 2026 410 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 E2 Årsforbrug (sidste 12 mdr.) over chart, month only',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 340 kWh\nÅrsforbrug (sidste 12 mdr.)\nDec 455 kWh\nJan 470 kWh\nFeb 410 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 E3 årsforbrug heading over chart, figures first',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 340 kWh\nDit årsforbrug, seneste 12 måneder\n455 kWh 470 kWh 410 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 E4 årsforbrug heading over vertical chart',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 340 kWh\nDit årsforbrug, seneste 12 måneder\n455 kWh\n470 kWh\n410 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 E5 Årligt forbrug 12 mdr heading chart months after',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 340 kWh\nÅrligt forbrug seneste 12 måneder\n455 kWh Dec\n470 kWh Jan',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F1 Acontoforbrug glued vs faktisk',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nAcontoforbrug 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F2 Aconto for perioden',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nAconto for perioden 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F3 Opkrævet aconto',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nOpkrævet aconto 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F4 Aconto: 960',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nAconto: 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F5 Aconto 960 x2 lines',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nAconto 960 kWh x 2,05 kr.\nAconto elafgift 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F6 Acontoforbrug only on monthly, period from figure',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nAcontoforbrug 400 kWh\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 400, dage: 30, aarsKwh: 4867, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F7 Aconto-forbrug hyphen',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nAconto-forbrug 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F8 Betalt aconto (glued) 960',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\nBetalt acontoforbrug 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 F9 Faktisk forbrug vs Acontoforbrug, repeated aconto',
    'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nFaktisk forbrug 885 kWh\nAcontoforbrug 960 kWh\nAcontoforbrug i alt 960 kWh\n',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3511, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 G1 company + Slutopgørelse same line',
    'Norlys Energi A/S Slutopgørelse\nPeriode 01.11.2026 - 15.11.2026\nProdukt: FlexEl\nForbrug 140 kWh\nDin el leveres fremover af Andel Energi.',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 140, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 G2 one-line pdf with slutafregning',
    'Norlys Energi A/S Slutafregning Periode 01.11.2026 - 15.11.2026 Produkt: FlexEl Forbrug 140 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 140, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 G3 Slutopgørelse header + logo text only',
    'Slutopgørelse Norlys\nPeriode 01.11.2026 - 15.11.2026\nFlexEl\nForbrug 140 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 140, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 G4 Ørsted slutopgørelse header joined',
    'Ørsted Salg & Service A/S Slutopgørelse ved fraflytning\nPeriode 01.11.2026 - 15.11.2026\nTimepris El\nForbrug 140 kWh\nNorlys Energi A/S overtager din el.',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 140, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 H1 Altid sender line followed by lowercase',
    'Altid Energi ApS kundeservice@altidenergi.dk\nPeriode 01.11.2026 - 30.11.2026\nForbrug 340 kWh\nStrømmen leveres af Norlys Energi A/S.\nNorlys Energi A/S er balanceansvarlig.',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 H2 Altid sender with c/o',
    'Altid Energi ApS c/o Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nForbrug 340 kWh\nnorlys.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 H3 Altid ApS sender, Norlys named twice',
    'Altid Energi ApS\nPeriode 01.11.2026 - 30.11.2026\nForbrug 340 kWh\nNorlys Energi A/S leverer strømmen. Spørgsmål: norlys.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 H4 Altid ApS in text, Norlys twice, no sender form',
    'Altid Energi\nPeriode 01.11.2026 - 30.11.2026\nForbrug 340 kWh\nAltid Energi ApS er en del af Norlys. Norlys Energi A/S leverer.',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 I1 Altid bill, old supplier domain twice',
    'Altid Energi\nPeriode 01.11.2026 - 30.11.2026\nForbrug 340 kWh\nDit tidligere selskab norlys.dk har sendt din slutopgørelse via norlys.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 I2 Norlys bill norlys.dk + Altid ad twice',
    'Norlys\nPeriode 01.11.2026 - 30.11.2026\nFlexEl\nForbrug 340 kWh\nnorlys.dk\nAltid Energi: skift til Altid Energi i dag',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 I3 EWII logo-less bill ewii.dk + one Andel mention',
    'Periode 01.11.2026 - 30.11.2026\nBasis El\nForbrug 340 kWh\newii.dk\nEWII\nAndel Energi og Andel Energi har lignende produkter',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 J1 tidligere fra',
    'Norlys Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nProdukt: FlexEl\nForbrug 340 kWh\nKunde tidligere fra Andel Energi A/S, Andel Energi A/S',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 K1 columns, period col and kvartal mismatched',
    'EWII Energi A/S\nPeriode 01.10.2026 - 31.12.2026\nBasis El\nForbrug Pris Forventet årsforbrug\n885 kWh 2,05 kr 3.800 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 K2 columns: Aflæsning Forbrug Årsforbrug (3 figs)',
    'EWII Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nBasis El\nForbrug Årsforbrug\n34.512 kWh 312 kWh 3.800 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 K3 columns: Forbrug Årsforbrug with 2 period figures',
    'EWII Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nBasis El\nForbrug Årsforbrug\n156 kWh 156 kWh',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 156, dage: 31, aarsKwh: 1837, kilde: 'periode', aarUsikker: true, alleredeKunde: false },
  ],
  [
    'r7 K4 columns header with 3 labels but 2 figs',
    'Norlys Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nFlexEl\nForbrug Forventet årsforbrug Sidste år\n312 kWh 3.800 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3800, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 K5 columns Forbrug Sidste år Årsforbrug 2 figs',
    'Norlys Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nFlexEl\nForbrug i perioden Samme periode sidste år Årsforbrug\n312 kWh 3.800 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3674, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 K6 columns Forbrug Dagsforbrug Årsforbrug, 2 figs',
    'Norlys Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nFlexEl\nForbrug Gennemsnit Årsforbrug\n312 kWh 3.800 kWh',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3674, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N01 Norlys monthly FlexEl',
    'Norlys Energi A/S\nSkanderborgvej 1, 8260 Viby J\nCVR-nr. 25 11 83 59\nElregning\nFakturanr. 4412290 Fakturadato 05.11.2026\nAfregningsperiode 01.10.2026 - 31.10.2026\nProdukt: FlexEl\nElforbrug 312 kWh 312 kWh x 1,92 kr. 599,04 kr.\nNettarif Radius Elnet A/S 312 kWh\nElafgift 312 kWh x 0,90 kr.\nAbonnement 39,00 kr.\nDit årsforbrug (sidste 12 mdr.) 3.640 kWh\nMålerstand 01.10.2026 34.512 kWh\nMålerstand 31.10.2026 34.824 kWh\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 312, dage: 31, aarsKwh: 3640, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N02 Andel quarterly aconto, settled',
    'Andel Energi A/S\nCVR 43 43 49 12\nKvartalsopgørelse\nOpgørelsesperiode 01.07.2026 - 30.09.2026\nDit produkt: FlexEnergi\nFaktisk forbrug 885 kWh\nBetalt aconto for 960 kWh\nDifference -75 kWh\nDin nye aconto for næste kvartal er beregnet ud fra et forventet forbrug på 1.100 kWh.\nForventet årsforbrug 3.900 kWh\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 885, dage: 92, aarsKwh: 3900, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N03 OK yearly statement',
    'OK a.m.b.a.\nÅhave Parkvej 11, 8260 Viby J\nÅrsopgørelse for el\nPeriode 01.01.2026 - 31.12.2026\nProdukt: OK El Flex\nForbrug i perioden 4.120 kWh\nAconto betalt 4.000 kWh\nForbrug sidste år 3.980 kWh\nMåleraflæsning 31.12.2026 51.203 kWh\nok.dk',
    { selskab: 'OK', produkt: 'OK El Flex', produktGaet: false, periodeKwh: 4120, dage: 365, aarsKwh: 4120, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N04 EWII monthly with 12-month chart',
    'EWII Energi A/S\nCVR 33 07 84 42\nPeriode 01.11.2026 - 30.11.2026\nBasis El\nForbrug 402 kWh\nDit forbrug de seneste 12 måneder\nDec 2025 455 kWh\nJan 2026 470 kWh\nFeb 2026 410 kWh\nMar 2026 350 kWh\newii.dk',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 402, dage: 30, aarsKwh: 4891, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N05 Ørsted quarterly aconto invoice',
    'Ørsted Salg & Service A/S\nKraftværksvej 53, 7000 Fredericia\nAcontoregning\nPeriode 01.01.2027 - 31.03.2027\nProdukt: Timepris El\nAconto elforbrug 1.150 kWh x 2,05 kr. 2.357,50 kr.\nForventet årligt forbrug 4.200 kWh\norsted.dk',
    { selskab: 'Ørsted', produkt: 'Timepris El', produktGaet: false, periodeKwh: 1150, dage: 90, aarsKwh: 4200, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N06 NRGi monthly with columns',
    'NRGi Elsalg A/S\nCVR 25 28 92 99\nPeriode 01.10.2026 - 31.10.2026\nNRGi Time\nForbrug i perioden Forventet årsforbrug\n298 kWh 3.500 kWh\nElafgift 298 kWh\nnrgi.dk',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 298, dage: 31, aarsKwh: 3500, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N07 Vindstød monthly SpotVind, previous supplier line',
    'Vindstød A/S\nCVR 28 70 22 07\nVelkommen som kunde. Du er skiftet fra Norlys Energi.\nPeriode 01.10.2026 - 31.10.2026\nProdukt: SpotVind\nForbrug 320 kWh\nForventet forbrug 3.700 kWh\nvindstoed.dk',
    { selskab: 'Vindstød', produkt: 'SpotVind', produktGaet: false, periodeKwh: 320, dage: 31, aarsKwh: 3700, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N08 Altid Energi own bill, Norlys partner text',
    'Altid Energi ApS\nCVR 44 55 66 77\nElregning\nPeriode 01.11.2026 - 30.11.2026\nForbrug 340 kWh\nAltid Energi ApS samarbejder med Norlys om levering af strøm.\nDin aftale hos Andel Energi er opsagt.\naltidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 bill N09 Altid Energi bill in running text only',
    'Elregning\nPeriode 01.11.2026 - 30.11.2026\nTak fordi du er kunde hos Altid Energi.\nForbrug 340 kWh\nAbonnement 79 kr.\nAltid Energi\naltidenergi.dk',
    { selskab: null, produkt: null, produktGaet: null, periodeKwh: 340, dage: 30, aarsKwh: 4137, kilde: 'periode', aarUsikker: false, alleredeKunde: true },
  ],
  [
    'r7 bill N10 Andel bill mentioning Altid Energi ApS ad in text',
    'Andel Energi A/S\nPeriode 01.10.2026 - 31.10.2026\nDit produkt: FlexEnergi\nForbrug 290 kWh\nAndel Energi A/S, Hovedgaden 1\nVidste du, at Altid Energi ApS tilbyder strøm uden tillæg?\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 290, dage: 31, aarsKwh: 3415, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N11 Norlys slutopgørelse after moving to Andel',
    'Andel Energi A/S\nPeriode 01.11.2026 - 30.11.2026\nDit produkt: FlexEnergi\nForbrug 305 kWh\nSlutopgørelse fra Norlys Energi A/S er sendt separat.\nandelenergi.dk',
    { selskab: 'Andel Energi', produkt: 'FlexEnergi', produktGaet: false, periodeKwh: 305, dage: 30, aarsKwh: 3711, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N12 Norlys own slutopgørelse (moving out)',
    'Norlys Energi A/S\nSlutopgørelse\nPeriode 01.11.2026 - 15.11.2026\nProdukt: FlexEl\nForbrug 140 kWh\nnorlys.dk',
    { selskab: 'Norlys', produkt: 'FlexEl', produktGaet: false, periodeKwh: 140, dage: null, aarsKwh: null, kilde: null, aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N13 OK monthly aconto only, label after',
    'OK a.m.b.a.\nPeriode 01.12.2026 - 31.12.2026\nOK El Flex\nElforbrug (aconto) 380 kWh\nAfregnes ved næste kvartalsopgørelse.\nok.dk',
    { selskab: 'OK', produkt: 'OK El Flex', produktGaet: false, periodeKwh: 380, dage: 31, aarsKwh: 4474, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N14 EWII yearly statement with 12m heading over figure + chart',
    'EWII Energi A/S\nÅrsopgørelse\nPeriode 01.01.2026 - 31.12.2026\nBasis El\nDit årsforbrug (sidste 12 mdr.)\n4.380 kWh\nJan 520 kWh\nFeb 480 kWh\nElafgift 4.380 kWh\newii.dk',
    { selskab: 'EWII', produkt: 'Basis El', produktGaet: false, periodeKwh: 4380, dage: 365, aarsKwh: 4380, kilde: 'regning', aarUsikker: false, alleredeKunde: false },
  ],
  [
    'r7 bill N15 NRGi quarterly, forecast for next quarter, period forbrug',
    'NRGi Elsalg A/S\nKvartalsopgørelse\nPeriode 01.07.2026 - 30.09.2026\nNRGi Time\nElforbrug for perioden 870 kWh\nForventet forbrug for næste kvartal 1.050 kWh\nAconto forbrug 900 kWh\nnrgi.dk',
    { selskab: 'NRGi', produkt: 'NRGi Time', produktGaet: false, periodeKwh: 870, dage: 92, aarsKwh: 3452, kilde: 'periode', aarUsikker: false, alleredeKunde: false },
  ],
]

describe('the sample bills', () => {
  it.each(FIXTURES)('reads %s', (fil, laest) => {
    expect(laes(readFileSync(join(__dirname, 'fixtures', 'regninger', fil), 'utf8'))).toEqual(laest)
  })
})

describe('the review repros', () => {
  it.each(REPROS)('%s', (_navn, text, laest) => {
    expect(laes(text)).toEqual(laest)
  })
})

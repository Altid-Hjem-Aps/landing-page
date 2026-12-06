import { describe, expect, it } from 'vitest'
import PRISER from '@/lib/regningstjek-priser.json'
import { altidAbonnement, beregn, findKwh, findPeriode, findProdukt, findSelskab, tal, tjek, type Priser } from '@/lib/regningstjek'

// The bill check's reader and prices (lib/regningstjek.ts, the tested prototype's logic). The
// risks: the wrong company, a guessed product shown as
// read, a month's consumption taken for a year, an Altid Energi bill priced against itself, or a
// price that differs from the app's receipt and the Meta ad film 10.
// The bills below are made up for the test, one line of each kind a real bill has.
const priser = PRISER as Priser

describe('the price of a year', () => {
  it('is the app’s receipt and film 10’s: Norlys FlexEl at 4.000 kWh, 817 kr. against 216 kr.', () => {
    const flexEl = priser.selskaber.find((c) => c.name === 'Norlys')?.products.find((p) => p.name === 'FlexEl')
    const r = beregn(flexEl!, 4000, priser)
    expect([r.dem.iAlt, r.altid.iAlt, r.besparelse]).toEqual([817, 216, 601])
  })

  it.each([
    [2500, 14.4],
    [5000, 14.4],
    [5001, 30.4],
    [8000, 30.4],
    [12000, 46.4],
    [20000, 78.4],
    [20001, 101.6],
    [25000, 101.6],
    [25001, 124.8],
    [50000, 217.6],
  ])('gives Altid Energi’s subscription step for %s kWh a year', (kwh, monthly) => {
    expect(altidAbonnement(kwh, priser)).toBe(monthly)
  })

  it('stops when the snapshot has no Altid Energi subscription steps', () => {
    const uden = { ...priser, selskaber: priser.selskaber.map((c) => (c.name === 'Altid Energi' ? { ...c, products: c.products.map((p) => ({ ...p, abonnementTrin: null })) } : c)) }
    expect(() => altidAbonnement(4000, uden)).toThrow('no Altid Energi subscription steps')
  })
})

describe('the price snapshot', () => {
  const alle = priser.selskaber.flatMap((c) => c.products.map((p) => ({ selskab: c.name, ...p })))

  it('has no time-limited offers and no negative subscription', () => {
    expect(alle.filter((p) => /intro|kampagne|black\s*weeks?|tilbud/i.test(p.name) || p.abonnement < 0).map((p) => `${p.selskab} ${p.name}`)).toEqual([])
  })

  it('has no surcharge above 1 kr. per kWh', () => {
    expect(alle.filter((p) => p.tillaeg + p.handel > 1).map((p) => `${p.selskab} ${p.name}`)).toEqual([])
  })

  it('weighs a surcharge for some hours by its share of the day: Modstrøm SpotEl', () => {
    // (6 x 0,045 + 11 x 0,18 + 4 x 0,6894 + 3 x 0,18) / 24 + 0,11 net administration
    expect(alle.find((p) => p.selskab === 'Modstrøm' && p.name === 'SpotEl')?.tillaeg).toBeCloseTo(0.34115, 5)
  })

  it('makes a yearly subscription a monthly one: Struer Energi Flex, 100 kr. a year', () => {
    expect(alle.find((p) => p.selskab === 'Struer Energi' && p.name === 'Flex')?.abonnement).toBe(8.33)
  })

  it('leaves out flat-rate bundles that include the power: ENLY Lejlighed and Hus', () => {
    expect(alle.filter((p) => p.selskab === 'ENLY').map((p) => p.name)).not.toContain('Lejlighed')
  })

  it('leaves out products sold by a band of monthly consumption: Osmund Energi Rolig', () => {
    expect(alle.filter((p) => /kWh\/md/.test(p.name))).toEqual([])
    expect(priser.selskaber.find((c) => c.name === 'Osmund Energi')?.udeladt).toEqual(['Rolig'])
  })

  it('prices OK El Højt Forbrug’s surcharge on the part above 15.000 kWh a year only', () => {
    const hoej = alle.find((p) => p.selskab === 'OK' && p.name === 'OK El Højt Forbrug')!
    expect([hoej.tillaeg, hoej.tillaegOver]).toEqual([0, { fra: 15000, tillaeg: 0.08 }])
    expect(beregn(hoej, 10000, priser).dem.tillaeg).toBe(0)
    expect(beregn(hoej, 20000, priser).dem.tillaeg).toBe(500) // 5.000 kWh x 0,08 kr. x 1,25
  })
})

describe('a Danish number', () => {
  it.each([
    ['4.000,50', 4000.5],
    ['2 500', 2500],
    ['2500', 2500],
    ['', NaN],
    ['5000 kWh', NaN],
    ['1e9', NaN],
    ['0x10', NaN],
  ])('reads %j as %s', (s, n) => {
    expect(tal(s)).toBe(n)
  })
})

describe('reading a bill', () => {
  it('finds the company and the product on the bill and makes the period’s kWh a year', () => {
    const t = tjek(
      'Norlys Energi A/S\nElregning\nProdukt: FlexEl\nAfregningsperiode 01.08.2026 - 31.08.2026\nForbrug 211 kWh\nFlexEl 211 kWh 0,7974 kr.\nNetabonnement 211 kWh\nRadius Elnet A/S',
      priser,
    )
    expect([t.selskab, t.produkt, t.produktGaet, t.periodeKwh, t.periode?.dage, t.aarsKwh, t.kilde]).toEqual(['Norlys', 'FlexEl', false, 211, 31, Math.round((211 * 365) / 31), 'periode'])
    expect(t.resultat?.besparelse).toBeGreaterThan(0)
  })

  it('takes the yearly consumption when the bill gives one', () => {
    const t = tjek('Vindstød A/S\nDanskVind\nPeriode 01.07.2026 - 30.09.2026\nForbrug 292 kWh\nForventet årsforbrug 1.453 kWh', priser)
    expect([t.selskab, t.aarsKwh, t.kilde]).toEqual(['Vindstød', 1453, 'regning'])
  })

  it('guesses the company’s ordinary variable product when no product stands on the bill, and says it is a guess', () => {
    const t = tjek('Norlys Energi A/S\nStrøm 211 kWh', priser)
    expect([t.produkt, t.produktGaet]).toEqual(['FlexEl', true])
  })

  it('reads kWh written by OCR as kwn', () => {
    expect(tjek('Norlys\nForbrug 1.234 kwn\nOm året 1.234 kwn', priser).aarsKwh).toBe(1234)
  })

  it('leaves the year open when the bill has a consumption but no period', () => {
    const t = tjek('Andel Energi\nFlexEnergi\nForbrug 265 kWh', priser)
    expect([t.periodeKwh, t.aarsKwh, t.resultat]).toEqual([265, null, null])
  })

  it('knows an Altid Energi bill', () => {
    expect(tjek('Altid Energi A/S\nStrøm til indkøbspris\nAltid Energi\nForbrug 300 kWh', priser).alleredeKunde).toBe(true)
  })

  it('does not take a Norlys bill that names Altid Energi once for an Altid Energi bill', () => {
    expect(findSelskab('Norlys Energi A/S\nElregning fra Norlys\nnorlys.dk\nSkift til Altid Energi', priser)).toEqual({ selskab: 'Norlys', alleredeKunde: false })
  })

  it('takes a bill that names Norlys and Altid Energi once each for an Altid Energi bill only when Altid Energi stands as a company', () => {
    expect(findSelskab('Norlys\nAltid Energi', priser)).toEqual({ selskab: 'Norlys', alleredeKunde: false })
    expect(findSelskab('Norlys\nAltid Energi A/S', priser)).toEqual({ selskab: null, alleredeKunde: true })
    expect(findSelskab('Norlys Energi A/S\nFlexEl\nPeriode 01.11.2026 - 30.11.2026\nForbrug 300 kWh\nAltid Energi', priser).alleredeKunde).toBe(false)
  })

  it.each([
    ['NorlysEnergiA/S', 'Norlys'],
    ['AndelEnergiA/S', 'Andel Energi'],
    ['NRGiA/S', 'NRGi'],
  ])('finds the company when OCR glued its legal name: %s', (text, selskab) => {
    expect(findSelskab(`${text}\nForbrug 300 kWh`, priser).selskab).toBe(selskab)
  })

  it('does not take an ordinary word before a glued legal name for a company', () => {
    expect(findSelskab('Velkommen til NorlysEnergiA/S', priser).selskab).toBe('Norlys')
    expect(findSelskab('Forskel på elpriser\nAndelEnergiA/S', priser).selskab).toBe('Andel Energi')
  })

  it.each([
    ['Andel Energi', 'FlexEnergi'],
    ['Norlys', 'FlexEl'],
    ['EWII', 'Basis El'],
    ['Modstrøm', 'EnkEL'],
    ['Vindstød', 'TimeEl'],
    ['Energi Fyn', 'SpotEL'],
  ])('guesses the everyday product %s is compared with when the bill names none', (selskab, navn) => {
    expect(findProdukt(`${selskab}\nForbrug 300 kWh`, selskab, priser)).toEqual({ produkt: expect.objectContaining({ name: navn }), gaet: true })
  })

  it('does not join a number to the kWh on the next line', () => {
    expect(findKwh('Antal dage 30\n350 kWh').periodeKwh).toBe(350)
  })

  it('does not take a meter reading for the consumption', () => {
    expect(findKwh('Målerstand 45.123 kWh / 45.473 kWh / Forbrug 350 kWh').periodeKwh).toBe(350)
  })

  it('takes the yearly figure right after "årsforbrug", not a meter reading after it', () => {
    expect(findKwh('Forventet årsforbrug 4.000 kWh. Målerstand 45.123 kWh')).toEqual({ aarsKwh: 4000, periodeKwh: null })
  })

  it('does not take a consumption after a yearly heading without a figure for the year', () => {
    expect(findKwh('Forventet årsforbrug\nForbrug i perioden 350 kWh')).toEqual({ aarsKwh: null, periodeKwh: 350 })
  })

  it('does not take an ordinary word for a company of that name', () => {
    expect(findSelskab('Velkommen som kunde ... Andel Energi', priser).selskab).toBe('Andel Energi')
    expect(findSelskab('DCC Energi\nFlex - Vedvarende Energi\nForskel 12 kr.', priser).selskab).toBe('DCC Energi')
    expect(findSelskab('Alt er ok med din aftale.\nok el-pris', priser).selskab).toBe(null)
  })

  it('takes a company named like an ordinary word when it stands as a company', () => {
    expect(findSelskab('Velkommen A/S\nForbrug 300 kWh', priser).selskab).toBe('Velkommen')
    expect(findSelskab('Forskel ApS', priser).selskab).toBe('Forskel')
    expect(findSelskab('OK a.m.b.a.\nOK El', priser).selskab).toBe('OK')
  })

  it('never picks an intro offer, even when the snapshot has one', () => {
    const intro = {
      ...priser,
      selskaber: [
        { name: 'Testselskab', products: [{ id: 'x', name: 'Flex Intro', tillaeg: 0, tillaegOver: null, handel: 0, abonnement: 0, abonnementTrin: null, betalingsservice: 0 }], udeladt: [] },
      ],
    }
    expect(findProdukt('Testselskab\nFlex Intro', 'Testselskab', intro)).toBe(null)
  })

  it.each(['Årligt forbrug', 'Forventet årligt forbrug:', 'Estimeret årligt forbrug', 'Årligt elforbrug', 'Forventet årsforbrug', 'Årsforbrug'])(
    'takes "%s" for the yearly figure, not the period’s',
    (ord) => {
      expect(findKwh(`Forbrug 330 kWh\n${ord} 4.000 kWh`)).toEqual({ aarsKwh: 4000, periodeKwh: 330 })
    },
  )

  it.each(['Årsforbrug', 'arsforbrug', 'Grsforbrug', 'Arsforbrug', 'ärsforbrug', 'Forventet Grsforbrug', 'Forventet elforbrug'])('takes OCR’s "%s" for the yearly figure', (ord) => {
    expect(findKwh(`Forbrug 330 kWh\n${ord} 4.000 kWh`)).toEqual({ aarsKwh: 4000, periodeKwh: 330 })
  })

  it('reads the Velkommen bill whose OCR made Årsforbrug Grsforbrug and kWh kwh', () => {
    const t = tjek('Velkommen A/S\nForventet Grsforbrug 69.189 kWh\n31.12.2024 01.12.2024 - 31.12.2024 6.752 kwh', priser)
    expect([t.selskab, t.periodeKwh, t.periode?.dage, t.aarsKwh, t.kilde]).toEqual(['Velkommen', 6752, 31, 69189, 'regning'])
    expect(findKwh('Forbrug 6.752 KWH').periodeKwh).toBe(6752)
  })

  it('reads a product OCR wrote without the mark on ø, not the product named like the company', () => {
    expect(findProdukt('Velkommen A/S\nEl variabel pris (GronEl) 76,92 ore/kWh', 'Velkommen', priser)).toEqual({ produkt: expect.objectContaining({ name: 'GrønEl' }), gaet: false })
    expect(findProdukt('Energiselskabet Elg ApS\nStrøm 991 kWh', 'Energiselskabet Elg', priser)).toEqual({ produkt: expect.objectContaining({ name: 'Energiselskabet Elg' }), gaet: true })
    // Nordisk Energi's bill names "Grøn Variabel" with a surcharge of 0,05 kr. with VAT, the product named like the company
    expect(findProdukt('Nordisk Energi ApS\nGrøn Variabel 208 kWh', 'Nordisk Energi', priser)).toEqual({ produkt: expect.objectContaining({ name: 'Nordisk Energi', tillaeg: 0.04 }), gaet: true })
  })

  it.each([
    ['Vindstød', 'Vindstød A/S\nProdukt: SpotVind\nVariabel elpris\nForbrug 320 kWh', 'SpotVind'],
    ['Vindstød', 'Vindstød A/S\nProdukt: SpotVind\n100% dansk vindmøllestrøm\nForbrug 320 kWh', 'SpotVind'],
    ['Energi Fyn', 'Energi Fyn Handel A/S\nProdukt: SpotEL\nDit produkt er variabelt', 'SpotEL'],
    ['Andel Energi', 'Andel Energi\nDit produkt: TimeEnergi\nDin elpris er en variabel pris', 'TimeEnergi'],
  ])('reads the product after its label, not an ordinary word that is also a product name (%s)', (selskab, text, navn) => {
    expect(findProdukt(text, selskab, priser)).toEqual({ produkt: expect.objectContaining({ name: navn }), gaet: false })
  })

  it('does not read an ordinary word as a product: "Det er enkelt at skifte" gives Modstrøm’s EnkEL only as a guess', () => {
    // EnkEL is Modstrøm's everyday product, so it is the guess, but a guess, not read
    expect(findProdukt('Modstrøm Danmark A/S\nDet er enkelt at skifte.\nForbrug 300 kWh', 'Modstrøm', priser)).toEqual({ produkt: expect.objectContaining({ name: 'EnkEL' }), gaet: true })
  })

  it('reads an ordinary-word product name after a product label', () => {
    expect(findProdukt('Modstrøm Danmark A/S\nProdukt: EnkEL\nForbrug 300 kWh', 'Modstrøm', priser)).toEqual({ produkt: expect.objectContaining({ name: 'EnkEL' }), gaet: false })
  })

  it('asks for the product when the bill names an offer of it, however it is written', () => {
    expect(findProdukt('Norlys Energi A/S\nFlexEl Intro\nForbrug 300 kWh', 'Norlys', priser)).toBe(null)
    expect(findProdukt('Andel Energi\nFlexEnergi - Intro', 'Andel Energi', priser)).toBe(null)
    expect(findProdukt('Norlys Energi A/S\nProdukt: FlexEl (kampagne)', 'Norlys', priser)).toBe(null)
  })

  it('does not take the first month under a "seneste 12 måneder" heading for a yearly figure', () => {
    expect(findKwh('Dit forbrug de seneste 12 måneder\nJan 2025 620 kWh\nFeb 2025 540 kWh\nMar 2025 500 kWh\nForbrug 610 kWh\nPeriode jan 2026')).toEqual({ aarsKwh: null, periodeKwh: 610 })
    expect(findKwh('Dit årsforbrug (sidste 12 mdr.) 3.350 kWh').aarsKwh).toBe(3350)
  })

  it('joins a thousands point that OCR broke onto the next line', () => {
    expect(findKwh('Forventet årligt forbrug 3.\n800 kWh')).toEqual({ aarsKwh: 3800, periodeKwh: null })
    expect(findKwh('Forbrug 300 kWh\nForventet årligt forbrug 4.\n200 kWh')).toEqual({ aarsKwh: 4200, periodeKwh: 300 })
    expect(findKwh('Elforbrug 312,\n45 kWh\nForbrug 300 kWh')).toEqual({ aarsKwh: null, periodeKwh: 300 })
  })

  it('takes the yearly figure on an EWII bill of 30 days, not the period’s made a year', () => {
    const t = tjek('EWII\nPeriode 01.11.2026 - 30.11.2026\nForbrug 330 kWh\nForventet årligt forbrug 4.000 kWh', priser)
    expect([t.periodeKwh, t.periode?.dage, t.aarsKwh, t.kilde]).toEqual([330, 30, 4000, 'regning'])
  })

  it('does not take last year’s consumption for this period’s', () => {
    const t = tjek('Andel Energi\nPeriode 01.07.2026 - 30.09.2026\nForbrug 1.020 kWh\nSidste års forbrug 3.800 kWh', priser)
    expect([t.periodeKwh, t.periode?.dage, t.aarsKwh, t.kilde]).toEqual([1020, 92, Math.round((1020 * 365) / 92), 'periode'])
    expect(findKwh('Forbrug 1.020 kWh\nForbrug samme periode sidste år 3.800 kWh')).toEqual({ aarsKwh: null, periodeKwh: 1020 })
    expect(findKwh('Forbrug 1.020 kWh\nSidste årsforbrug 3.800 kWh')).toEqual({ aarsKwh: null, periodeKwh: 1020 })
  })

  it('takes the last 12 months for a yearly figure', () => {
    expect(findKwh('Forbrug 1.020 kWh\nForbrug sidste 12 mdr. 3.900 kWh')).toEqual({ aarsKwh: 3900, periodeKwh: 1020 })
  })

  it('does not take a month’s or the period’s expected consumption for a year', () => {
    expect(findKwh('Forventet forbrug pr. måned 300 kWh')).toEqual({ aarsKwh: null, periodeKwh: null })
    expect(findKwh('Forventet forbrug 300 kWh om måneden')).toEqual({ aarsKwh: null, periodeKwh: null })
    expect(findKwh('Forventet forbrug for perioden 1.200 kWh')).toEqual({ aarsKwh: null, periodeKwh: null })
    expect(findKwh('Forventet månedsforbrug 300 kWh')).toEqual({ aarsKwh: null, periodeKwh: null })
  })

  it('takes "Velkommen" only right before its legal form or CVR', () => {
    expect(findSelskab('Velkommen til Norlys Energi A/S, CVR 12345678', priser).selskab).toBe('Norlys')
    expect(findSelskab('Velkommen, CVR 12345678', priser).selskab).toBe('Velkommen')
  })

  it('reads a high-use product the bill names, and asks for the product when the bill names one the prices leave out', () => {
    expect(findProdukt('OK a.m.b.a.\nOK El Højt Forbrug', 'OK', priser)).toEqual({ produkt: expect.objectContaining({ name: 'OK El Højt Forbrug' }), gaet: false })
    expect(findProdukt('Osmund Energi A/S\nRolig 210 – 500 kWh/md.', 'Osmund Energi', priser)).toBe(null)
    expect(findProdukt('ENLY\nLejlighed', 'ENLY', priser)).toBe(null)
  })
})

describe('the billing period', () => {
  it('skips the invoice and due dates before the period', () => {
    expect(findPeriode('Fakturadato 01.09.2026 Forfaldsdato 25.09.2026 Periode 01.08.2026 - 31.08.2026')?.dage).toBe(31)
  })

  it('has none when the two dates are more than 400 days apart', () => {
    expect(findPeriode('Periode 01.01.2025 - 15.03.2026')).toBe(null)
  })
})

describe('reading time', () => {
  // A bill's text comes from the visitor's file, so a crafted text must not lock the page.
  const kort = (text: string) => {
    const t0 = performance.now()
    tjek(text, priser)
    return performance.now() - t0
  }

  it('reads 20.000 characters of noisy text in under 500 ms', () => {
    const toks = [
      'Forbrug',
      'kWh',
      'kwh',
      'Produkt:',
      'FlexEl',
      'Flex',
      'El',
      'Norlys',
      'A/S',
      'Variabel',
      'pris',
      'forventet',
      'årsforbrug',
      'seneste',
      '12',
      'måneder',
      '1.',
      '23.',
      '456',
      '0,7974',
      '01.08.2023',
      '-',
      'Intro',
      '\n',
      ' ',
      'I',
      'l',
      '1',
      'O',
      '0',
      '|',
      'pr.',
      'aflæst',
      '3.',
      '\n800',
    ]
    let seed = 42
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    let text = ''
    while (text.length < 20000) text += toks[Math.floor(rnd() * toks.length)] + (rnd() < 0.7 ? ' ' : '')
    expect(kort(text.slice(0, 20000))).toBeLessThan(500)
  })

  it('reads a crafted text of product labels and names in under 500 ms', () => {
    expect(kort('Norlys Energi A/S\n' + 'produkt'.repeat(1000) + ' a FlexEl'.repeat(700))).toBeLessThan(500)
  })
})

describe('a yearly figure that does not fit the period', () => {
  const kvartal = 'Andel Energi A/S\nKvartalsopgørelse\nPeriode 01.10.2026 - 31.12.2026\nDit produkt: FlexEnergi\nForbrug 885 kWh\n'

  it('is not trusted: the year is made from the period and marked as unsure', () => {
    const t = tjek(kvartal + 'Din nye aconto er beregnet ud fra et forventet forbrug på 1.100 kWh.', priser)
    expect([t.aarsKwh, t.kilde, t.aarUsikker]).toEqual([Math.round((885 * 365) / 92), 'periode', true])
  })

  it('is trusted when it fits', () => {
    const t = tjek(kvartal + 'Forventet årsforbrug 3.900 kWh', priser)
    expect([t.aarsKwh, t.kilde, t.aarUsikker]).toEqual([3900, 'regning', false])
  })

  it('stands when the period makes a year no home uses, as the period figure is then the misread one', () => {
    const t = tjek('Norlys Energi A/S\nAfregnings periode 01.10.2026-31.10.2026\nElforbrug3\n12 kWh\nForventet årligt forbrug 3.800 kWh', priser)
    expect([t.periodeKwh, t.aarsKwh, t.kilde, t.aarUsikker]).toEqual([12, 3800, 'regning', false])
  })
})

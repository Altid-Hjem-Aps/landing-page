import { fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CompareChart, { dearerTag } from '@/components/site/CompareChart'
import DecemberCompare from '@/components/site/DecemberCompare'
import { allConsumptions, consumption, getComparison, pickProduct, pricesFrom, readComparison, type Prices } from '@/lib/elselskaber'

// Next's cache needs a running server: here it runs the read every time, and the test sees how it
// was asked to keep it.
const cacheOptions = vi.hoisted(() => [] as { keys: string[]; revalidate?: number }[])
vi.mock('next/cache', () => ({
  unstable_cache: (read: () => Promise<unknown>, keys: string[], options: { revalidate?: number }) => {
    cacheOptions.push({ keys, revalidate: options.revalidate })
    return read
  },
}))

// The December page's price comparison, altidenergi.dk's own 1:1 (Thor 11 Dec 2026). The
// companies below are shaped like Strømligning's answer, with its figures for 2.500 kWh in
// Vestdanmark read on 11 Dec 2026, so the page must show what altidenergi.dk showed that day.
const companies = (scale = 1) => [
  {
    slug: 'altid-energi',
    products: [
      { name: 'Strøm til indkøbspris', productType: 'variable', totalCost: 172.8 * scale, excludeInComparison: true },
      { name: 'Strøm til indkøbspris - 18 kr/md', productType: 'variable', totalCost: 172.8 * scale },
    ],
  },
  {
    slug: 'ewii',
    products: [
      { name: 'Fastpris', productType: 'fixed', totalCost: 144 * scale },
      { name: 'Basis El', productType: 'variable', totalCost: 330.4 * scale },
    ],
  },
  {
    slug: 'modstroem',
    products: [
      { name: 'NemEL', productType: 'variable', totalCost: 260 * scale, excludeInComparison: true },
      { name: 'EnkEL', productType: 'variable', totalCost: 296 * scale },
    ],
  },
  {
    slug: 'norlys',
    products: [
      { name: 'FlexEl', productType: 'variable', totalCost: 537.2 * scale },
      { name: 'FlexEl - Intro', productType: 'variable', totalCost: 57.2 * scale, introductoryOffer: true },
    ],
  },
  {
    slug: 'andel-energi',
    products: [
      { name: 'TimeEnergi', productType: 'variable', totalCost: 544.4 * scale, excludeInComparison: true },
      { name: 'FlexEnergi', productType: 'variable', totalCost: 561.4 * scale },
      { name: 'SolEnergi', productType: 'variable', totalCost: 688.2 * scale },
      { name: 'FastEnergi 12 mdr.', productType: 'fixed', totalCost: 343.8 * scale },
    ],
  },
  {
    slug: 'vindstoed',
    products: [
      { name: 'SpotVind', productType: 'variable', totalCost: 1090.4 * scale, excludeInComparison: true },
      { name: 'TimeEl', productType: 'variable', totalCost: 1386.4 * scale },
    ],
  },
  { slug: 'ok', products: [{ name: 'OK El', productType: 'variable', totalCost: 400 * scale }] },
]

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the prices', () => {
  it('picks the product altidenergi.dk compares, with VAT, in whole kroner, by the same rules', () => {
    expect(pricesFrom(companies()).map((c) => [c.name, c.product, c.price])).toEqual([
      ['Altid Energi', 'Strøm til indkøbspris', 216],
      ['EWII', 'Basis El', 413],
      ['Modstrøm', 'EnkEL', 370],
      ['Norlys', 'FlexEl', 672],
      // Its TimeEnergi is left out of Strømligning's comparisons, so its lowest variable product.
      ['Andel Energi', 'FlexEnergi', 702],
      ['Vindstød', 'TimeEl', 1733],
    ])
  })

  it('never compares an introductory offer, a left-out product, a promotion at 0 kr. or less, or one without a yearly cost', () => {
    expect(
      pickProduct(
        [
          { name: 'Gratis', productType: 'variable', totalCost: 0 },
          { name: 'Minus', productType: 'variable', totalCost: -70 },
        ],
        'x',
      ),
    ).toBeNull()
    expect(pickProduct([{ name: 'X - Intro', productType: 'variable', totalCost: 1, introductoryOffer: true }], 'x')).toBeNull()
    expect(
      pickProduct(
        [
          { name: 'A', totalCost: null },
          { name: 'B', productType: 'fixed', totalCost: 5 },
          { name: 'C', productType: 'fixed', totalCost: 3 },
        ],
        'z',
      )?.name,
    ).toBe('C')
  })

  it('adds a car and a heat pump to each home as altidenergi.dk does, and asks once per consumption', () => {
    expect(consumption(2500, false, false)).toBe(2500)
    expect(consumption(5000, true, false)).toBe(8000)
    expect(consumption(8000, true, true)).toBe(16500)
    expect(consumption(2500, false, true)).toBe(4500)
    // A house with a car and a large house without one are both 8.000 kWh: asked once.
    expect(allConsumptions()).toEqual([2500, 4500, 5500, 7500, 5000, 9000, 8000, 12000, 13500, 11000, 16500])
  })

  it('reads every consumption from Strømligning in Vestdanmark, keeps the finished comparison for an hour, with when it was read', async () => {
    vi.setSystemTime('2026-12-11T09:30:00+01:00')
    const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(companies(Number(new URL(url).searchParams.get('yearlyConsumption')) / 2500))))
    vi.stubGlobal('fetch', fetch)
    const comparison = await getComparison()
    expect(fetch).toHaveBeenCalledTimes(allConsumptions().length)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://stromligning.dk/api/companies?yearlyConsumption=2500&region=dk1&periodMonths=12')
    // The large answers themselves are not kept, only the comparison made from them.
    expect(init.cache).toBe('no-store')
    expect(cacheOptions).toEqual([{ keys: ['elselskaber-comparison'], revalidate: 3600 }])
    expect(comparison?.readAt).toBe(Date.now())
    expect(comparison?.prices[2500].find((c) => c.ours)?.price).toBe(216)
    expect(comparison?.prices[5000].find((c) => c.ours)?.price).toBe(432)
    vi.useRealTimers()
  })

  it('dates the comparison by when its prices were read, not by the visit', () => {
    vi.setSystemTime('2026-12-14T12:00:00+01:00')
    const readAt = new Date('2026-12-11T23:30:00+01:00').getTime()
    const html = renderToString(DecemberCompare({ comparison: { prices: chartPrices(), readAt } }))
    expect(html).toMatch(/<strong>11\. december 2026<\/strong>/)
    vi.useRealTimers()
  })

  it('fails the read, not shows a part, when Strømligning lacks a company', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(companies().filter((c) => c.slug !== 'norlys')))),
    )
    await expect(readComparison()).rejects.toThrow('Strømligning manglede selskaber for 2500 kWh')
  })

  it('is left out when Strømligning fails, and then not asked again for five minutes; visits at the same time share one read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.setSystemTime('2026-12-11T10:00:00+01:00')
    const refuse = vi.fn(async () => new Response('slow down', { status: 429 }))
    vi.stubGlobal('fetch', refuse)
    const [one, two] = await Promise.all([getComparison(), getComparison()])
    expect([one, two]).toEqual([null, null])
    expect(refuse).toHaveBeenCalledTimes(allConsumptions().length)
    vi.setSystemTime('2026-12-11T10:04:59+01:00')
    expect(await getComparison()).toBeNull()
    expect(refuse).toHaveBeenCalledTimes(allConsumptions().length)
    const answer = vi.fn(async (url: string) => new Response(JSON.stringify(companies(Number(new URL(url).searchParams.get('yearlyConsumption')) / 2500))))
    vi.stubGlobal('fetch', answer)
    vi.setSystemTime('2026-12-11T10:05:00+01:00')
    expect((await getComparison())?.prices[2500][0].price).toBe(216)
    expect(DecemberCompare({ comparison: null })).toBeNull()
    vi.useRealTimers()
  })

  it('fails the read on a price that is not a real number or rounds to under 1 kr.', async () => {
    const bad = (cost: unknown) => companies().map((c) => (c.slug === 'ewii' ? { ...c, products: [{ name: 'Basis El', productType: 'variable', totalCost: cost }] } : c))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(bad('1e999')))),
    )
    await expect(readComparison()).rejects.toThrow('manglede selskaber')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(bad(0.1)))),
    )
    await expect(readComparison()).rejects.toThrow('under 1 kr.')
  })
})

const chartPrices = (): Prices => Object.fromEntries(allConsumptions().map((kwh) => [kwh, pricesFrom(companies(kwh / 2500))]))

describe('the chart', () => {
  const comparison = chartPrices

  it('says how much dearer, in Danish, from a tenth above the lowest', () => {
    expect(dearerTag(370, 216)).toBe('1,7x dyrere')
    expect(dearerTag(230, 216)).toBe('Lidt dyrere')
    expect(dearerTag(216, 216)).toBeNull()
  })

  it('shows the six by price for a flat, and the new total and prices as the home, car and heat pump change', () => {
    const { container } = render(<CompareChart prices={comparison()} />)
    const bars = () =>
      [...container.querySelectorAll('.cmp-bar')].map((b) => [b.querySelector('.cmp-name')?.textContent, b.querySelector('.cmp-price')?.textContent, b.querySelector('.cmp-tag')?.textContent ?? null])
    expect(bars()).toEqual([
      ['Altid Energi', '216 kr.', null],
      ['Modstrøm', '370 kr.', '1,7x dyrere'],
      ['EWII', '413 kr.', '1,9x dyrere'],
      ['Norlys', '672 kr.', '3,1x dyrere'],
      ['Andel Energi', '702 kr.', '3,3x dyrere'],
      ['Vindstød', '1.733 kr.', '8,0x dyrere'],
    ])
    expect(screen.getByText('Samlet forbrug: 2.500 kWh/år')).toBeTruthy()
    expect(container.querySelector('.cmp-bar[data-ours="true"] .cmp-name')?.textContent).toBe('Altid Energi')

    fireEvent.click(screen.getByLabelText(/^Hus/))
    fireEvent.click(screen.getByLabelText(/Elbil/))
    expect(screen.getByText('Samlet forbrug: 8.000 kWh/år')).toBeTruthy()
    expect(bars()[0]).toEqual(['Altid Energi', '691 kr.', null])
    // The heat pump adds more to a house than to a flat.
    expect(screen.getByText('(+4.000 kWh/år)')).toBeTruthy()
    fireEvent.click(screen.getByLabelText(/Varmepumpe/))
    expect(screen.getByText('Samlet forbrug: 12.000 kWh/år')).toBeTruthy()

    // The phone's menu chooses the same homes.
    fireEvent.change(container.querySelector('.cmp-menu select') as HTMLSelectElement, { target: { value: '8000' } })
    expect(screen.getByText('Samlet forbrug: 16.500 kWh/år')).toBeTruthy()
  })

  it('draws the tallest bar 300 px high and the rest in proportion, as altidenergi.dk', () => {
    const { container } = render(<CompareChart prices={comparison()} />)
    const heights = [...container.querySelectorAll<HTMLElement>('.cmp-col')].map((c) => parseFloat(c.style.height))
    expect(heights.at(-1)).toBe(300)
    expect(heights[0]).toBeCloseTo((216 / 1733) * 300, 1)
  })
})

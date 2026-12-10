import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { deviceKind, GUIDE_PATHS, guideSlug, pageGroup, parseSiteCount, SITE_PAGES, sitePage } from '@/lib/site-counts'

// The cookie-free visit count (Page Visited) groups pages; a group must follow the site.
describe('pageGroup', () => {
  it('groups the new site’s pages', () => {
    expect(pageGroup('/')).toBe('front')
    expect(pageGroup('/hvad-koster-indboforsikring')).toBe('guide')
    expect(pageGroup('/hvad-koster-indboforsikring/')).toBe('guide')
    expect(pageGroup('/kontakt')).toBe('kontakt')
    expect(pageGroup('/presse')).toBe('presse')
    expect(pageGroup('/privatlivspolitik')).toBe('legal')
    expect(pageGroup('/slet-konto')).toBe('legal')
    expect(pageGroup('/december')).toBe('december')
    expect(pageGroup('/bekraeft')).toBe('other')
  })

  it('lists every page built on the guide layout, so a new guide never lands as "other"', () => {
    const app = join(process.cwd(), 'app')
    const guides = readdirSync(app, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .filter((d) => {
        try {
          return readFileSync(join(app, d.name, 'page.tsx'), 'utf8').includes("from '@/components/site/Guide'")
        } catch {
          return false
        }
      })
      .map((d) => `/${d.name}`)
      .sort()
    expect([...GUIDE_PATHS].sort()).toEqual(guides)
  })

  it('is accepted by the count route only with a known group and a known page name', () => {
    const visit = { event: 'Page Visited', props: { page: 'guide', slug: 'hvad-koster-indboforsikring' } }
    expect(parseSiteCount(visit)).toEqual(visit)
    // A tab opened before the page name came (16 Nov) still counts, without one.
    expect(parseSiteCount({ event: 'Page Visited', props: { page: 'guide' } })).toEqual({ event: 'Page Visited', props: { page: 'guide' } })
    expect(parseSiteCount({ event: 'Page Visited', props: { slug: 'front' } })).toBeNull()
    expect(parseSiteCount({ event: 'Page Visited', props: { page: 'guide', slug: 'front', extra: 'x' } })).toBeNull()
    expect(parseSiteCount({ event: 'Page Visited', props: { page: '/hvad-koster-indboforsikring', slug: 'front' } })).toBeNull()
    expect(parseSiteCount({ event: 'Page Visited', props: { page: 'guide', slug: '/hvad-koster-indboforsikring' } })).toBeNull()
    expect(parseSiteCount({ event: 'Page Visited', props: { page: 'guide', slug: 'en-side-vi-ikke-har' } })).toBeNull()
    expect(parseSiteCount({ event: 'Page Visited', props: {} })).toBeNull()
  })

  it('keeps the Meta ad on a December visit only, in its exact shape, and counts the visit either way', () => {
    const december = { page: 'december', slug: 'december' }
    expect(parseSiteCount({ event: 'Page Visited', props: { ...december, ad: 's1_f6' } })).toEqual({ event: 'Page Visited', props: { ...december, ad: 's1_f6' } })
    for (const ad of ['s1_f6_smid-gebyrerne-ud', 'someone@example.com', 'S1_F6', 6, null]) {
      expect(parseSiteCount({ event: 'Page Visited', props: { ...december, ad } })).toEqual({ event: 'Page Visited', props: december })
    }
    // Off the December page an ad is dropped, never kept.
    expect(parseSiteCount({ event: 'Page Visited', props: { page: 'front', slug: 'front', ad: 's1_f6' } })).toEqual({ event: 'Page Visited', props: { page: 'front', slug: 'front' } })
    // Both names must say December: a count that says one page in one field and another in the other keeps no ad.
    expect(parseSiteCount({ event: 'Page Visited', props: { page: 'front', slug: 'december', ad: 's1_f6' } })).toEqual({ event: 'Page Visited', props: { page: 'front', slug: 'december' } })
    // Only a visit takes an ad: on any other count it is an unknown property.
    expect(parseSiteCount({ event: 'Bill Check Used', props: { result: 'read', ad: 's1_f6' } })).toBeNull()
  })
})

// The December page's reach for every visitor (EngagementTracker): a block and a kind of device,
// both from fixed lists, nothing else.
describe('Section Seen', () => {
  it('takes a December block and a kind of device, and nothing outside the lists', () => {
    expect(parseSiteCount({ event: 'Section Seen', props: { section: 'billcheck', device: 'android' } })).toEqual({ event: 'Section Seen', props: { section: 'billcheck', device: 'android' } })
    expect(parseSiteCount({ event: 'Section Seen', props: { section: 'proof', device: 'ios' } })).toEqual({ event: 'Section Seen', props: { section: 'proof', device: 'ios' } })
    expect(parseSiteCount({ event: 'Section Seen', props: { section: 'values', device: 'ios' } })).toBeNull()
    expect(parseSiteCount({ event: 'Section Seen', props: { section: 'hero', device: 'Mozilla/5.0 (iPhone)' } })).toBeNull()
    expect(parseSiteCount({ event: 'Section Seen', props: { section: 'hero' } })).toBeNull()
    expect(parseSiteCount({ event: 'Section Seen', props: { section: 'hero', device: 'ios', ad: 's1_f2' } })).toBeNull()
  })

  it('names the device from the browser: iPhone and iPad as iOS, Android, anything else a computer', () => {
    expect(deviceKind('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', 5)).toBe('ios')
    expect(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 5)).toBe('ios')
    expect(deviceKind('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 0)).toBe('computer')
    expect(deviceKind('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', 5)).toBe('android')
    expect(deviceKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', 0)).toBe('computer')
  })
})

// ALT-1713: each guide by its own name, every other page by its group.
describe('sitePage and guideSlug', () => {
  it('name a guide by its path without the slash, with or without a trailing slash', () => {
    expect(sitePage('/billigste-elselskab')).toBe('billigste-elselskab')
    expect(sitePage('/billigste-elselskab/')).toBe('billigste-elselskab')
    expect(guideSlug('/madbudget')).toBe('madbudget')
  })

  it('name every other page by its group, and know no guide there', () => {
    expect(sitePage('/')).toBe('front')
    expect(sitePage('/kontakt')).toBe('kontakt')
    expect(sitePage('/slet-konto')).toBe('legal')
    expect(sitePage('/noget-andet')).toBe('other')
    expect(guideSlug('/')).toBeNull()
    expect(guideSlug('/kontakt')).toBeNull()
    expect(guideSlug(null)).toBeNull()
  })

  it('give every guide a name on the fixed list', () => {
    for (const path of GUIDE_PATHS) expect(SITE_PAGES).toContain(sitePage(path))
  })
})

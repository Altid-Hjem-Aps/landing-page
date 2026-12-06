import { describe, expect, it } from 'vitest'
import { GUIDE_SLUGS } from '@/lib/site-counts'
import { decemberAdCode, decemberStoreLink, guideCampaign, isDecemberAdCode, storeLink } from '@/lib/store-links'
import { detectPlatform, PLATFORM_SCRIPT, type Platform } from '@/lib/platform'

// Store attribution is lost silently if a campaign parameter goes missing:
// the badge still works, the numbers just stop adding up.

describe('storeLink', () => {
  it('App Store link is the exact ALT-894 string', () => {
    expect(storeLink('appstore')).toBe(
      'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_altidhjem_dk&mt=8',
    )
  })

  it('Google Play link is the exact ALT-894 string', () => {
    expect(storeLink('play')).toBe(
      'https://play.google.com/store/apps/details?id=dk.altidhjem.app&referrer=utm_source%3Daltidhjem_dk%26utm_campaign%3Dah_1_altidhjem_dk',
    )
  })
})

// The December page's Meta ad (utm_content={{ad.name}}): only our ad codes reach Google Play and
// the count, and the App Store keeps the page's one campaign (Apple drops rows under 5 devices).
describe('the December page’s ad code', () => {
  it.each([
    ['s1_f20_alt-for-mange-regninger', 's1_f20'],
    ['S1_F20_Alt-for-mange', 's1_f20'],
    ['  s2_j13 elregningen under træet', 's2_j13'],
    ['s1_b1-hvornaar', 's1_b1'],
    ['s1_f20', 's1_f20'],
    ['s99_abc999_x', 's99_abc999'],
    ['s1_f20 | Alt for mange', 's1_f20'],
    ['s1_f20.alt', 's1_f20'],
  ])('reads %j as %j', (name, code) => expect(decemberAdCode(name)).toBe(code))

  it.each([['s1_f20x'], ['s100_f1'], ['s1_abcd1'], ['s1'], ['brand'], ['m1_android_annonce_1'], [''], [null], [undefined]])('drops %j', (name) => expect(decemberAdCode(name)).toBeNull())

  it('takes only an ad code’s exact shape on the server', () => {
    expect(isDecemberAdCode('s1_f20')).toBe(true)
    for (const value of ['s1_f20_alt', 'S1_F20', 's1_f20 ', 7, null]) expect(isDecemberAdCode(value)).toBe(false)
  })

  // The Play referrer below is the contract with the API: altid-hjem-api AdReferrer reads exactly this
  // string (its AdReferrerTests row with ah_1_meta_dec_s1_f20); change both together.
  it('keeps the App Store on the page’s one campaign, and gives Google Play the ad beside it', () => {
    expect(decemberStoreLink('appstore', 's99_abc999')).toBe('https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_meta_dec&mt=8')
    expect(new URL(decemberStoreLink('play', 's1_f20')).searchParams.get('referrer')).toBe('utm_source=altidhjem_dk&utm_campaign=ah_1_meta_dec&utm_content=s1_f20')
    expect(decemberStoreLink('appstore', null)).toContain('&ct=ah_1_meta_dec&')
    expect(new URL(decemberStoreLink('play', null)).searchParams.get('referrer')).toBe('utm_source=altidhjem_dk&utm_campaign=ah_1_meta_dec')
  })
})

// ALT-1713: a guide's store links carry the guide's own campaign.
describe('storeLink on a guide', () => {
  it('App Store: the guide campaign in ct', () => {
    expect(storeLink('appstore', 'billigste-elselskab')).toBe(
      'https://apps.apple.com/dk/app/altid-hjem/id6794330094?pt=129212732&ct=ah_1_guide_billigste_elselskab&mt=8',
    )
  })

  it('Google Play: the site as the source, so the app server still files it as the site, and the guide as the campaign', () => {
    expect(storeLink('play', 'madbudget')).toBe(
      'https://play.google.com/store/apps/details?id=dk.altidhjem.app&referrer=utm_source%3Daltidhjem_dk%26utm_campaign%3Dah_1_guide_madbudget',
    )
  })

  it('no guide: the site campaign', () => {
    expect(storeLink('appstore', null)).toBe(storeLink('appstore'))
  })

  it('every guide campaign fits Apple’s 40 characters and uses only letters, digits and underscores', () => {
    for (const slug of GUIDE_SLUGS) {
      expect(guideCampaign(slug).length, slug).toBeLessThanOrEqual(40)
      expect(guideCampaign(slug)).toMatch(/^[a-z0-9_]+$/)
    }
  })
})

const DEVICES: { name: string; userAgent: string; maxTouchPoints: number; expected: Platform }[] = [
  {
    name: 'iPhone Safari',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
    expected: 'ios',
  },
  {
    name: 'iPad on iPadOS (reports Macintosh)',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    maxTouchPoints: 5,
    expected: 'ios',
  },
  {
    name: 'Mac Safari',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    maxTouchPoints: 0,
    expected: 'desktop',
  },
  {
    name: 'Android Chrome',
    userAgent:
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
    maxTouchPoints: 5,
    expected: 'android',
  },
  {
    name: 'Android Chrome in desktop mode',
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    maxTouchPoints: 5,
    expected: 'desktop',
  },
]

describe('detectPlatform', () => {
  it.each(DEVICES)('$name is $expected', ({ userAgent, maxTouchPoints, expected }) => {
    expect(detectPlatform(userAgent, maxTouchPoints)).toBe(expected)
  })
})

describe('PLATFORM_SCRIPT', () => {
  // The head script cannot import detectPlatform (it runs before any bundle),
  // so it repeats the rules. Running it against the same devices keeps the two
  // from drifting apart.
  it.each(DEVICES)('sets the same platform as detectPlatform for $name', ({ userAgent, maxTouchPoints }) => {
    const fakeDocument = { documentElement: { dataset: {} as Record<string, string> } }
    new Function('navigator', 'document', PLATFORM_SCRIPT)({ userAgent, maxTouchPoints }, fakeDocument)
    expect(fakeDocument.documentElement.dataset.platform).toBe(detectPlatform(userAgent, maxTouchPoints))
  })
})

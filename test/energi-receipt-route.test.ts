// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { GET } from '@/app/m/receipt/[token]/[file]/route'

// The receipt picture of the December gift mails (/m/receipt/<token>/desk.png and mob.png): the
// route reads the mail's receipt from the Hjem API by its token and draws it. Risks: a token or
// file name the mail never sends reaching the API, a token the API does not know drawing anything,
// an API failure passed off as a picture, or the picture cached so a fix never reaches a mail.

const TOKEN = 'k3Zb9QxWq0sT2vYn8LmR4pJc6HdF1gAe5uIo7yKtXwE'
const API = 'https://api.example.test'

const VALUES = {
  company: 'Norlys',
  markup_company: '360', markup_strike: 'line-through',
  trading_fee_company: '28', trading_fee_strike: 'line-through',
  payment_fee_company: '81', payment_fee_strike: 'line-through',
  subscription_company: '348', subscription_strike: 'line-through', subscription_altid: '216',
  green_display: 'none', administration_display: 'table-row', administration_company: '49',
  total_company: '817', total_altid: '216', times_dearer: '3,8', yearly: '601',
}

const get = (token: string, file: string) =>
  GET(new Request(`https://www.altidhjem.dk/m/receipt/${token}/${file}`), { params: Promise.resolve({ token, file }) })

/** The PNG's width and height, from its IHDR chunk. */
async function sizeOf(res: Response) {
  const png = Buffer.from(await res.arrayBuffer())
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}

/** The Hjem API; every other fetch (next/og loads its WebAssembly by fetch) goes through. */
let api: Mock<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', API)
  api = vi.fn()
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).startsWith(API) ? api(input, init) : realFetch(input, init),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('/m/receipt/<token>/<file>', () => {
  it('draws the receipt the API keeps under the token, 2x at the mail width, cached for good', async () => {
    api.mockImplementation(async () => Response.json({ bill: 'own', values: VALUES }))

    const desk = await get(TOKEN, 'desk.png')
    expect(desk.status).toBe(200)
    expect(desk.headers.get('content-type')).toBe('image/png')
    expect(desk.headers.get('cache-control')).toContain('immutable')
    // One optional row (Administration) makes the paper one row taller than Figma's 404.1.
    expect(await sizeOf(desk)).toEqual({ width: 1072, height: Math.round((404.1 + 23.333) * 2) })

    const [url, init] = api.mock.calls[0]
    expect(url).toBe(`${API}/api/EnergiCampaign/receipt`)
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' })
    expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN })

    const mob = await get(TOKEN, 'mob.png')
    expect((await sizeOf(mob)).width).toBe(716)
  })

  it('answers 404 without asking the API for a file or token the mail never sends', async () => {
    for (const [token, file] of [[TOKEN, 'desk.jpg'], [TOKEN, 'index.png'], ['short', 'desk.png'], [`${TOKEN}=`, 'mob.png']]) {
      const res = await get(token, file)
      expect(res.status, `${token}/${file}`).toBe(404)
      expect(res.headers.get('cache-control')).toBe('no-store')
    }
    expect(api).not.toHaveBeenCalled()
  })

  it('answers 404, not cached, for a token the API does not know', async () => {
    api.mockResolvedValue(new Response(JSON.stringify({ error: 'not_found' }), { status: 404 }))
    const res = await get(TOKEN, 'desk.png')
    expect(res.status).toBe(404)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('fails when the API fails or breaks the contract, never drawing a wrong receipt', async () => {
    api.mockResolvedValueOnce(new Response('', { status: 500 }))
    await expect(get(TOKEN, 'desk.png')).rejects.toThrow('answered 500')

    api.mockResolvedValueOnce(Response.json({ bill: 'ad', values: VALUES }))
    await expect(get(TOKEN, 'desk.png')).rejects.toThrow('bill ad')

    const noSaving = Object.fromEntries(Object.entries(VALUES).filter(([key]) => key !== 'yearly'))
    api.mockResolvedValueOnce(Response.json({ bill: 'own', values: noSaving }))
    await expect(get(TOKEN, 'desk.png')).rejects.toThrow('no yearly')
  })
})

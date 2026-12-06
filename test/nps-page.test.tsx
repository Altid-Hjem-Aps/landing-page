import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, StrictMode } from 'react'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { hydrateRoot, type Root } from 'react-dom/client'
import NpsAnswer, { __resetForTests } from '@/components/NpsAnswer'
import { navigateTo } from '@/lib/navigate'

// jsdom cannot navigate: the store tap's navigation is recorded instead, with how many calls had
// been sent by then (the store tap must already be on its way).
const navigations: Array<{ url: string; sentBefore: string[] }> = []
vi.mock('@/lib/navigate', () => ({
  navigateTo: vi.fn((url: string) => {
    navigations.push({ url, sentBefore: posts.map((p) => p.path) })
  }),
}))

// The /anbefal/<n> page as a person sees it. Boundaries faked: fetch (the site's own NPS routes),
// the clipboard and the user agent. Risks: the answer not recorded when the page opens, Send
// before the answer is stored (the Hjem API answers 409), a 9-10 not offered the store, the text
// not copied, the wrong store on Android, and a dead link answered with a form that cannot work.

type Reply = { status: number; body?: unknown; reject?: true }
let replies: Record<string, Reply[]> = {}
let posts: Array<{ path: string; body: unknown; keepalive?: boolean }> = []
/** How each call was made: its Content-Type and credentials. */
let inits: Array<{ path: string; type: string | null; credentials: RequestCredentials | undefined; method: string | undefined }> = []
/** The tap's link id proxy.ts puts in the URL fragment (/anbefal/<n>#<id>). */
const LINK = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
/** The readable mark proxy.ts sets next to the httpOnly cookie on a tap (lib/nps.ts NPS_COOKIE_MARK). */
const MARK = 'nps_cookies=1; path=/anbefal'
const clearMark = () => {
  document.cookie = 'nps_cookies=; path=/anbefal; max-age=0'
}

/** A browser that keeps no cookies: document.cookie reads empty and drops every write. Answers the
 * writes it dropped. Undone in afterEach (the own property shadows jsdom's). */
function blockCookies(): string[] {
  const dropped: string[] = []
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => '',
    set: (v: string) => {
      dropped.push(v)
    },
  })
  return dropped
}

/** Every write to document.cookie from here on, passed on to jsdom's cookie jar. */
function watchCookieWrites(): string[] {
  const writes: string[] = []
  const jar = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')!
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => jar.get!.call(document),
    set: (v: string) => {
      writes.push(v)
      jar.set!.call(document, v)
    },
  })
  return writes
}

function reply(path: string, ...r: Reply[]) {
  replies[path] = r
}

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

let writeText: ReturnType<typeof vi.fn>

beforeEach(() => {
  posts = []
  inits = []
  navigations.length = 0
  vi.mocked(navigateTo).mockClear()
  replies = {}
  window.sessionStorage.clear()
  window.history.replaceState(null, '', `/anbefal/7#${LINK}`)
  document.cookie = MARK
  // The answer route answers a stored answer with 204 and no body.
  reply('/api/nps/answer', { status: 204 })
  reply('/api/nps/comment', { status: 204 })
  reply('/api/nps/store-click', { status: 204 })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit) => {
      posts.push({ path, body: JSON.parse(String(init.body)), ...(init.keepalive ? { keepalive: true } : {}) })
      inits.push({ path, type: new Headers(init.headers).get('content-type'), credentials: init.credentials, method: init.method })
      const queue = replies[path]
      const r = queue.length > 1 ? queue.shift()! : queue[0]
      if (r.reject) throw new TypeError('Failed to fetch')
      return r.body === undefined ? new Response(null, { status: r.status }) : Response.json(r.body, { status: r.status })
    }),
  )
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE)
  writeText = vi.fn(async () => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  delete (document as { cookie?: string }).cookie
  clearMark()
  // An answer a test left on its way must not hold back the next test's (same link id).
  __resetForTests()
  window.sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const sendButton = () => screen.getByRole('button', { name: 'Send' })
/** Send is aria-disabled (not disabled) until the answer is stored, so it stays in the tab order. */
const sendReady = () => expect(sendButton()).toHaveAttribute('aria-disabled', 'false')

async function openPage(score: number) {
  render(<NpsAnswer score={score} />)
  await waitFor(sendReady)
}

function write(text: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
}

describe('/anbefal/<n>', () => {
  it('thanks from the first paint, says nothing about the number until the answer is stored, and Send says it is waiting', async () => {
    render(<NpsAnswer score={7} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Tak for dit svar!' })).toBeInTheDocument()
    expect(screen.queryByText('Et øjeblik …')).toBeNull()
    expect(screen.queryByText(/Du svarede/)).toBeNull()
    const waiting = screen.getByRole('button', { name: 'Gemmer dit svar …' })
    expect(waiting).toHaveAttribute('aria-disabled', 'true')
    expect(waiting).toBeEnabled()
    fireEvent.click(waiting)
    await waitFor(sendReady)
    expect(screen.getByRole('heading', { level: 1, name: 'Tak for dit svar!' })).toBeInTheDocument()
    expect(screen.getByText('Du svarede 7')).toBeInTheDocument()
    // keepalive: a tap on the number and the tab closed at once still answers. The tap on Send
    // while it waited sent nothing.
    expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
  })

  it('says "Sender …" on Send while the words are on their way', async () => {
    let release: (r: Response) => void = () => {}
    await openPage(7)
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((res) => (release = res)))
    write('Godt')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('button', { name: 'Sender …' })).toHaveAttribute('aria-disabled', 'true')
    release(new Response(null, { status: 204 }))
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
  })

  it('records nothing in an automated browser (a mail scanner\'s sandbox), and says so instead of waiting', async () => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => true })
    try {
      render(<NpsAnswer score={9} />)
      expect(await screen.findByRole('heading', { level: 2, name: 'Vi kunne ikke gemme dit svar' })).toBeInTheDocument()
      expect(screen.getByText(/Tryk på tallet i mailen i en anden browser/)).toBeInTheDocument()
      expect(screen.queryByText('9-tusind tak!')).toBeNull()
      expect(screen.queryByRole('textbox')).toBeNull()
      await new Promise((r) => setTimeout(r, 20))
      expect(posts).toEqual([])
    } finally {
      delete (navigator as { webdriver?: boolean }).webdriver
    }
  })

  // The page is served as static HTML and hydrated: the server render cannot see
  // navigator.webdriver, so the check must come before the answer is sent, not after.
  async function hydrate(score: number): Promise<{ container: HTMLElement; root: Root }> {
    const container = document.createElement('div')
    container.innerHTML = renderToString(<NpsAnswer score={score} />)
    document.body.appendChild(container)
    let root: Root | undefined
    await act(async () => {
      root = hydrateRoot(container, <NpsAnswer score={score} />)
    })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    return { container, root: root! }
  }

  it('sends nothing when the server-rendered page hydrates in an automated browser, and shows the refused state', async () => {
    Object.defineProperty(navigator, 'webdriver', { configurable: true, get: () => true })
    const { container, root } = await hydrate(9)
    try {
      expect(fetch).not.toHaveBeenCalled()
      expect(posts.filter((p) => p.path === '/api/nps/answer')).toEqual([])
      expect(within(container).getByRole('heading', { level: 2, name: 'Vi kunne ikke gemme dit svar' })).toBeInTheDocument()
      expect(within(container).queryByRole('textbox')).toBeNull()
    } finally {
      delete (navigator as { webdriver?: boolean }).webdriver
      act(() => root.unmount())
      container.remove()
    }
  })

  it('records once when the server-rendered page hydrates in a browser a person uses', async () => {
    const { container, root } = await hydrate(9)
    try {
      expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 9, link: LINK }, keepalive: true }])
      expect(within(container).getByRole('heading', { level: 1, name: '9-tusind tak!' })).toBeInTheDocument()
    } finally {
      act(() => root.unmount())
      container.remove()
    }
  })

  it.each([
    ['no fragment', '/anbefal/7'],
    ['a fragment that is not a link id', '/anbefal/7#hej'],
  ])('asks for a new tap on the number, sending nothing, when the URL has %s (not opened from the mail)', async (_, url) => {
    window.history.replaceState(null, '', url)
    render(<NpsAnswer score={7} />)
    const focused = await screen.findByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })
    await waitFor(() => expect(focused).toHaveFocus())
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(posts).toEqual([])
  })

  it('says the answer was not stored, and offers "Prøv igen", when the answer route has not answered in 15 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let signal: AbortSignal | undefined
    try {
      vi.mocked(fetch).mockImplementationOnce(
        (_path, init) =>
          new Promise<Response>((_, reject) => {
            signal = init?.signal ?? undefined
            signal?.addEventListener('abort', () => reject(signal?.reason))
          }),
      )
      render(<NpsAnswer score={7} />)
      await act(() => vi.advanceTimersByTimeAsync(14999))
      expect(screen.getByRole('button', { name: 'Gemmer dit svar …' })).toBeInTheDocument()
      expect(signal?.aborted).toBe(false)
      await act(() => vi.advanceTimersByTimeAsync(1))
      expect(signal?.aborted).toBe(true)
      expect(screen.getByRole('heading', { level: 2, name: 'Noget gik galt' })).toBeInTheDocument()
      expect(console.error).toHaveBeenCalledWith('nps answer not sent', expect.objectContaining({ message: 'the answer route did not answer within 15000 ms' }))
    } finally {
      vi.useRealTimers()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Prøv igen' }))
    await waitFor(sendReady)
    expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
  })

  it('keeps the words and says they were not sent when the comment route has not answered in 15 s, and sends them again on Send', async () => {
    await openPage(7)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let signal: AbortSignal | undefined
    try {
      vi.mocked(fetch).mockImplementationOnce(
        (path, init) =>
          new Promise<Response>((_, reject) => {
            posts.push({ path: String(path), body: JSON.parse(String(init?.body)) })
            signal = init?.signal ?? undefined
            signal?.addEventListener('abort', () => reject(signal?.reason))
          }),
      )
      write('Overblikket over el')
      fireEvent.click(sendButton())
      await act(() => vi.advanceTimersByTimeAsync(14999))
      expect(screen.getByRole('button', { name: 'Sender …' })).toBeInTheDocument()
      expect(signal?.aborted).toBe(false)
      await act(() => vi.advanceTimersByTimeAsync(1))
      expect(signal?.aborted).toBe(true)
      expect(screen.getByRole('alert')).toHaveTextContent('Dine ord blev ikke sendt. Prøv igen.')
      expect(screen.getByRole('textbox')).toHaveValue('Overblikket over el')
      expect(console.error).toHaveBeenCalledWith('nps comment not sent', expect.objectContaining({ message: 'the comment route did not answer within 15000 ms' }))
    } finally {
      vi.useRealTimers()
    }
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/comment', '/api/nps/comment'])
  })

  it('tells a browser without JavaScript that the answer needs it, and where else to go', () => {
    const html = renderToStaticMarkup(<NpsAnswer score={9} />)
    const main = html.slice(html.indexOf('<main'))
    const noscript = /<noscript>([\s\S]*?)<\/noscript>/.exec(main)?.[1] ?? ''
    expect(noscript).toContain('Dit svar kræver JavaScript. Tryk på tallet i mailen i en anden browser, eller skriv til os på')
    expect(noscript).toContain('href="mailto:hej@altidhjem.dk"')
    // The same link as every other card's, with its keyboard focus ring.
    expect(noscript).toContain('focus-visible:outline-[#003c16]')
  })

  it('waits until the page is shown before it records (a prerender or a background tab)', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    render(<NpsAnswer score={7} />)
    await new Promise((r) => setTimeout(r, 20))
    expect(posts).toEqual([])
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(sendReady)
    expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
  })

  it('records nothing while Chrome prerenders the page, and records once it is shown', async () => {
    Object.defineProperty(document, 'prerendering', { configurable: true, get: () => true })
    try {
      render(<NpsAnswer score={7} />)
      await new Promise((r) => setTimeout(r, 20))
      expect(posts).toEqual([])
      Object.defineProperty(document, 'prerendering', { configurable: true, get: () => false })
      document.dispatchEvent(new Event('prerenderingchange'))
      await waitFor(sendReady)
      expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
    } finally {
      delete (document as { prerendering?: boolean }).prerendering
    }
  })

  it('names the text field with the question and keeps the comment away from Amplitude autocapture', async () => {
    await openPage(7)
    const field = screen.getByRole('textbox', { name: 'Hvad mangler der, før du giver os et 10-tal?' })
    expect(field.closest('[data-amp-mask]')).not.toBeNull()
  })

  it.each([
    [0, 'Åh nej!', 'Vi skal blive bedre. Hvordan bliver vi det?', 'Du svarede 0'],
    [5, 'Åh nej!', 'Vi skal blive bedre. Hvordan bliver vi det?', 'Du svarede 5'],
    [6, 'Tak for dit svar!', 'Vi skal blive bedre. Hvordan bliver vi det?', 'Du svarede 6'],
    [7, 'Tak for dit svar!', 'Hvad mangler der, før du giver os et 10-tal?', 'Du svarede 7'],
    [8, 'Tak for dit svar!', 'Hvad mangler der, før du giver os et 10-tal?', 'Du svarede 8'],
    [9, '9-tusind tak!', 'Hvad er det bedste ved Altid Hjem?', null],
    [10, '10-tusind tak!', 'Hvad er det bedste ved Altid Hjem?', null],
  ])('asks %i with its own title and question', async (score, title, question, chip) => {
    await openPage(score)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: question })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Skriv gerne et par ord')).toBeInTheDocument()
    if (chip) expect(screen.getByText(chip)).toBeInTheDocument()
    else expect(screen.queryByText(/Du svarede/)).toBeNull()
  })

  it('sends the words of a 0-8 and thanks', async () => {
    await openPage(7)
    write('  Flere elselskaber  ')
    fireEvent.click(sendButton())
    const thanks = await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })
    await waitFor(() => expect(thanks).toHaveFocus())
    expect(screen.getByText('Vi læser alle svar selv.')).toBeInTheDocument()
    expect(posts[1]).toEqual({ path: '/api/nps/comment', body: { score: 7, link: LINK, comment: 'Flere elselskaber' } })
    expect(posts).toHaveLength(2)
  })

  it('thanks without a comment call when nothing is written', async () => {
    await openPage(4)
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
  })

  it('offers a 9-10 the App Store with their words, copies them and counts the tap', async () => {
    await openPage(10)
    write('Jeg sparer penge hver måned')
    fireEvent.click(sendButton())
    const focused = await screen.findByRole('heading', { name: 'Vil du skrive det samme i App Store?' })
    await waitFor(() => expect(focused).toHaveFocus())
    expect(screen.getByText('Det hjælper andre med at finde Altid Hjem.')).toBeInTheDocument()
    expect(screen.getByText('“Jeg sparer penge hver måned”').closest('[data-amp-mask]')).not.toBeNull()
    expect(screen.getByText('“Jeg sparer penge hver måned”')).toBeInTheDocument()
    const rate = screen.getByRole('link', { name: 'Kopiér og bedøm' })
    expect(rate).toHaveAttribute('href', 'itms-apps://apps.apple.com/app/id6794330094?action=write-review')
    // Same tab: an in-app browser that ignores target="_blank" must not count a tap that opened nothing.
    expect(rate).not.toHaveAttribute('target')
    // The copy is a promise: the click is awaited, so the label's listeners are in place.
    await act(async () => {
      fireEvent.click(rate)
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Teksten er kopieret. Sæt den ind i App Store.')
    expect(writeText).toHaveBeenCalledWith('Jeg sparer penge hver måned')
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/comment', '/api/nps/store-click'])
    expect(posts[2]).toEqual({ path: '/api/nps/store-click', body: { score: 10, link: LINK }, keepalive: true })
    // The store opens in this tab, after the words are copied and the tap is on its way.
    expect(navigations).toEqual([
      {
        url: 'itms-apps://apps.apple.com/app/id6794330094?action=write-review',
        sentBefore: ['/api/nps/answer', '/api/nps/comment', '/api/nps/store-click'],
      },
    ])
    expect(screen.getByRole('link', { name: 'Åbner App Store …' })).toBeInTheDocument()
    // Back from the store, the button reads as before.
    window.dispatchEvent(new Event('focus'))
    expect(await screen.findByRole('link', { name: 'Kopiér og bedøm' })).toBeInTheDocument()
  })

  it('copies and says so even when the store tap could not be counted', async () => {
    reply('/api/nps/store-click', { status: 502, body: { error: 'upstream' } })
    await openPage(10)
    write('Godt')
    fireEvent.click(sendButton())
    fireEvent.click(await screen.findByRole('link', { name: 'Kopiér og bedøm' }))
    expect(await screen.findByText('Teksten er kopieret. Sæt den ind i App Store.')).toBeInTheDocument()
    // The store still opens: a failed count never holds the person on the page.
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6794330094?action=write-review'))
  })

  it('opens the store and logs it when the store-tap request itself fails', async () => {
    const error = vi.mocked(console.error)
    reply('/api/nps/store-click', { status: 0, reject: true })
    await openPage(10)
    write('Godt')
    fireEvent.click(sendButton())
    fireEvent.click(await screen.findByRole('link', { name: 'Kopiér og bedøm' }))
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6794330094?action=write-review'))
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(JSON.stringify(error.mock.calls)).not.toContain('Godt')
  })

  it('tells the person to copy by hand when the browser has no clipboard, stays on the page, and opens the store on the next tap', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    await openPage(9)
    write('Fint')
    fireEvent.click(sendButton())
    fireEvent.click(await screen.findByRole('link', { name: 'Kopiér og bedøm' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Kunne ikke kopiere automatisk. Markér teksten ovenfor, og kopiér den selv.')
    // The words are on this page to copy: it does not leave, and no store tap is counted yet.
    expect(navigateTo).not.toHaveBeenCalled()
    expect(posts.map((p) => p.path)).not.toContain('/api/nps/store-click')
    fireEvent.click(screen.getByRole('link', { name: 'Åbn App Store' }))
    await waitFor(() => expect(navigateTo).toHaveBeenCalledTimes(1))
    expect(navigations[0].sentBefore).toEqual(['/api/nps/answer', '/api/nps/comment', '/api/nps/store-click'])
  })

  it('sends Android to Google Play', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID)
    await openPage(9)
    write('Godt overblik')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Vil du skrive det samme i Google Play?' })).toBeInTheDocument()
    const rate = screen.getByRole('link', { name: 'Kopiér og bedøm' })
    expect(rate).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=dk.altidhjem.app')
    fireEvent.click(rate)
    expect(await screen.findByRole('status')).toHaveTextContent('Teksten er kopieret. Sæt den ind i Google Play.')
    expect(navigateTo).toHaveBeenCalledWith('https://play.google.com/store/apps/details?id=dk.altidhjem.app')
  })

  it('asks a 9-10 without words to rate, with nothing to copy', async () => {
    await openPage(9)
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { level: 2, name: 'Vil du bedømme Altid Hjem i App Store?' })).toBeInTheDocument()
    expect(screen.queryByText(/skrive det samme/)).toBeNull()
    fireEvent.click(await screen.findByRole('link', { name: 'Bedøm Altid Hjem' }))
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6794330094?action=write-review'))
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/store-click'])
  })

  it('sends an iPad (a Mac user agent with a touch screen) to the App Store', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC)
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => 5 })
    try {
      await openPage(10)
      write('Fint')
      fireEvent.click(sendButton())
      expect(await screen.findByRole('link', { name: 'Kopiér og bedøm' })).toHaveAttribute('href', 'itms-apps://apps.apple.com/app/id6794330094?action=write-review')
    } finally {
      delete (navigator as { maxTouchPoints?: number }).maxTouchPoints
    }
  })

  it('thanks a 9-10 on a computer for their words, shows them, and asks to rate from the phone, with no store button and no store tap counted', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC)
    await openPage(10)
    write('Overblikket')
    fireEvent.click(sendButton())
    const focused = await screen.findByRole('heading', { level: 2, name: 'Tak, vi har fået dit svar.' })
    await waitFor(() => expect(focused).toHaveFocus())
    const card = focused.parentElement!
    expect(card.textContent).toBe(
      'Tak, vi har fået dit svar.“Overblikket”Vil du også bedømme Altid Hjem? Det hjælper andre med at finde os.Kopiér gerne dine ord, før du åbner mailen på telefonen.Åbn mailen på din telefon, og tryk på dit tal igen. Så kan du bedømme appen dér.',
    )
    expect(within(card).getByText('“Overblikket”').closest('[data-amp-mask]')).not.toBeNull()
    expect(screen.queryByRole('link', { name: /bedøm/i })).toBeNull()
    // Nothing to do on the computer: no button at all, not even "Nej tak".
    expect(screen.queryByRole('button')).toBeNull()
    // The thank-you mail (n1t) must still reach this person: no store tap was recorded.
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/comment'])
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('asks a 9-10 on a computer without words to rate from the phone', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC)
    await openPage(9)
    fireEvent.click(sendButton())
    const heading = await screen.findByRole('heading', { level: 2, name: 'Vil du bedømme Altid Hjem?' })
    expect(heading.parentElement!.textContent).toBe(
      'Vil du bedømme Altid Hjem?Det hjælper andre med at finde Altid Hjem.Åbn mailen på din telefon, og tryk på dit tal igen. Så kan du bedømme appen dér.',
    )
    expect(screen.queryByText(/“/)).toBeNull()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
  })

  it('wraps long words without spaces in every quote of the person\'s words, and keeps their line breaks', async () => {
    const long = `${'x'.repeat(300)}\nnæste linje`
    // The rate card on a phone.
    await openPage(10)
    write(long)
    fireEvent.click(sendButton())
    const quote = await screen.findByText((_, el) => el?.tagName === 'P' && el.textContent === `“${long}”`)
    expect(quote).toHaveClass('[overflow-wrap:anywhere]', 'whitespace-pre-wrap')
  })

  it('wraps the quote on a computer too', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC)
    const long = 'y'.repeat(300)
    await openPage(9)
    write(long)
    fireEvent.click(sendButton())
    expect(await screen.findByText(`“${long}”`)).toHaveClass('[overflow-wrap:anywhere]', 'whitespace-pre-wrap')
  })

  it('wraps the words kept on the broken-link page', async () => {
    reply('/api/nps/comment', { status: 404, body: { error: 'unknown-token' } })
    await openPage(7)
    const long = 'z'.repeat(300)
    write(long)
    fireEvent.click(sendButton())
    await screen.findByRole('heading', { level: 1, name: 'Linket virker ikke længere' })
    expect(screen.getByText(long)).toHaveClass('[overflow-wrap:anywhere]', 'whitespace-pre-wrap')
  })

  it('sends one store tap and opens the store once on a double tap, and marks the button disabled while it opens', async () => {
    let releaseCopy: () => void = () => {}
    writeText.mockImplementationOnce(() => new Promise<void>((res) => (releaseCopy = res)))
    await openPage(10)
    write('Fint')
    fireEvent.click(sendButton())
    const rate = await screen.findByRole('link', { name: 'Kopiér og bedøm' })
    expect(rate).toHaveAttribute('aria-disabled', 'false')
    // The second tap lands while the words are still being copied, the third once the store opens.
    await act(async () => {
      fireEvent.click(rate)
      fireEvent.click(rate)
    })
    await act(async () => {
      releaseCopy()
    })
    const opening = await screen.findByRole('link', { name: 'Åbner App Store …' })
    expect(opening).toHaveAttribute('aria-disabled', 'true')
    await act(async () => {
      fireEvent.click(opening)
    })
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(posts.filter((p) => p.path === '/api/nps/store-click')).toHaveLength(1)
    expect(navigateTo).toHaveBeenCalledTimes(1)
    // Back from the store, a new tap opens it again.
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    const again = await screen.findByRole('link', { name: 'Kopiér og bedøm' })
    expect(again).toHaveAttribute('aria-disabled', 'false')
    await act(async () => {
      fireEvent.click(again)
    })
    expect(navigateTo).toHaveBeenCalledTimes(2)
  })

  it('tells the person to copy by hand when the clipboard says no, and does not leave the page', async () => {
    writeText.mockRejectedValueOnce(new Error('denied'))
    await openPage(10)
    write('Fint')
    fireEvent.click(sendButton())
    fireEvent.click(await screen.findByRole('link', { name: 'Kopiér og bedøm' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Kunne ikke kopiere automatisk. Markér teksten ovenfor, og kopiér den selv.')
    expect(screen.getByRole('link', { name: 'Åbn App Store' })).toBeInTheDocument()
    expect(navigateTo).not.toHaveBeenCalled()
    expect(posts.map((p) => p.path)).not.toContain('/api/nps/store-click')
  })

  it('thanks a 9-10 who says no to the store', async () => {
    await openPage(9)
    write('Fint')
    fireEvent.click(sendButton())
    fireEvent.click(await screen.findByRole('button', { name: 'Nej tak' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toHaveFocus())
    expect(posts.map((p) => p.path)).not.toContain('/api/nps/store-click')
  })

  it.each([
    [401, 'no-token'],
    [409, 'other-number'],
  ])('asks for a new tap on the number in the mail when the answer gets %i %s, with no form', async (status, error) => {
    reply('/api/nps/answer', { status, body: { error } })
    render(<NpsAnswer score={8} />)
    const focused = await screen.findByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })
    await waitFor(() => expect(focused).toHaveFocus())
    expect(screen.getByText(/Så gemmer vi dit svar/)).toBeInTheDocument()
    expect(screen.queryByText('Linket virker ikke længere')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('link', { name: 'hej@altidhjem.dk' })).toHaveAttribute('href', 'mailto:hej@altidhjem.dk')
  })

  it('says the link no longer works only when the Hjem API does not know the token (404 unknown-token)', async () => {
    reply('/api/nps/answer', { status: 404, body: { error: 'unknown-token' } })
    render(<NpsAnswer score={8} />)
    const focused = await screen.findByRole('heading', { level: 1, name: 'Linket virker ikke længere' })
    await waitFor(() => expect(focused).toHaveFocus())
    expect(screen.queryByText(/Tryk på tallet i mailen igen/)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('link', { name: 'hej@altidhjem.dk' })).toHaveAttribute('href', 'mailto:hej@altidhjem.dk')
  })

  it('asks for a new tap on the number when a later tap in the mail replaced this tab\'s number', async () => {
    reply('/api/nps/comment', { status: 409, body: { error: 'other-number' } })
    await openPage(9)
    write('Overblikket')
    fireEvent.click(sendButton())
    const focused = await screen.findByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })
    await waitFor(() => expect(focused).toHaveFocus())
  })

  it('keeps the words on the broken-link page, so they can go in a mail to hej@', async () => {
    reply('/api/nps/comment', { status: 409, body: { error: 'other-number' } })
    await openPage(9)
    write('  Overblikket over el  ')
    fireEvent.click(sendButton())
    await screen.findByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })
    expect(screen.getByText('Det du skrev:')).toBeInTheDocument()
    expect(screen.getByText('Overblikket over el').closest('[data-amp-mask]')).not.toBeNull()
  })

  it('says the answer has changed, and keeps the words, when the person answered another number since (409 score-changed)', async () => {
    reply('/api/nps/comment', { status: 409, body: { error: 'score-changed' } })
    await openPage(9)
    write('  Overblikket over el  ')
    fireEvent.click(sendButton())
    const focused = await screen.findByRole('heading', { level: 1, name: 'Dit svar er ændret' })
    await waitFor(() => expect(focused).toHaveFocus())
    expect(screen.getByText('Du har givet et andet tal siden. Tryk på tallet i mailen igen, hvis du vil skrive til det.')).toBeInTheDocument()
    expect(screen.getByText('Det du skrev:')).toBeInTheDocument()
    expect(screen.getByText('Overblikket over el').closest('[data-amp-mask]')).not.toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    // Not thanked, and not the relink or dead-link card.
    expect(screen.queryByText('Tak, vi har fået dit svar.')).toBeNull()
    expect(screen.queryByText(/Så gemmer vi dit svar/)).toBeNull()
    expect(screen.queryByText(/hvis du vil give os dit svar/)).toBeNull()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/comment'])
  })

  it.each([
    ['the Hjem API met another write for the token (409 busy)', 'busy'],
    ['another number answered since (409 score-changed, which the Hjem API no longer sends for a store tap)', 'score-changed'],
  ])('still opens the store and only logs it when the store tap meets %s', async (_why, code) => {
    reply('/api/nps/store-click', { status: 409, body: { error: code } })
    await openPage(10)
    write('Godt')
    fireEvent.click(sendButton())
    const rate = await screen.findByRole('link', { name: 'Kopiér og bedøm' })
    await act(async () => {
      fireEvent.click(rate)
    })
    expect(posts[2]).toEqual({ path: '/api/nps/store-click', body: { score: 10, link: LINK }, keepalive: true })
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6794330094?action=write-review'))
    await waitFor(() => expect(console.error).toHaveBeenCalledWith('nps store click refused: 409'))
    // The rate card stays as it was: the tap's count is the only thing that failed.
    expect(screen.queryByRole('heading', { name: 'Dit svar er ændret' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Vil du skrive det samme i App Store?' })).toBeInTheDocument()
  })

  it('says the comment was not sent when a 409 carries a code the page does not know', async () => {
    reply('/api/nps/comment', { status: 409, body: { error: 'conflict' } })
    await openPage(7)
    write('Hurtigere svar')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Dine ord blev ikke sendt. Prøv igen.')
    expect(console.error).toHaveBeenCalledWith('nps comment refused: 409 conflict')
  })

  it('says so, with no retry, when the answer route takes the browser for a bot (403)', async () => {
    reply('/api/nps/answer', { status: 403 })
    render(<NpsAnswer score={9} />)
    const heading = await screen.findByRole('heading', { level: 2, name: 'Vi kunne ikke gemme dit svar' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(screen.getByText(/Tryk på tallet i mailen i en anden browser/)).toBeInTheDocument()
    // Focus on the heading reads the card; an alert as well would read it twice.
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Prøv igen' })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('reserves the cookie banner\'s height below the page, so Send can be scrolled above it', async () => {
    const banner = document.createElement('div')
    banner.setAttribute('aria-labelledby', 'cookie-banner-title')
    vi.spyOn(banner, 'getBoundingClientRect').mockReturnValue({ height: 300 } as DOMRect)
    document.body.appendChild(banner)
    try {
      const { container } = render(<NpsAnswer score={7} />)
      await waitFor(sendReady)
      expect((container.firstChild as HTMLElement).style.paddingBottom).toBe('calc(312px + env(safe-area-inset-bottom))')
    } finally {
      banner.remove()
    }
  })

  it('asks for a new tap on the number when the comment finds no cookie (401 no-token)', async () => {
    reply('/api/nps/comment', { status: 401, body: { error: 'no-token' } })
    await openPage(2)
    write('Dårlig')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })).toBeInTheDocument()
  })

  it('says the link no longer works when the comment finds the token gone', async () => {
    reply('/api/nps/comment', { status: 404, body: { error: 'unknown-token' } })
    await openPage(2)
    write('Dårlig')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { level: 1, name: 'Linket virker ikke længere' })).toBeInTheDocument()
  })

  it('says so when the answer could not be stored, and stores it on "Prøv igen"', async () => {
    reply('/api/nps/answer', { status: 502, body: { error: 'upstream' } }, { status: 204 })
    render(<NpsAnswer score={6} />)
    const heading = await screen.findByRole('heading', { level: 2, name: 'Noget gik galt' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(screen.getByText('Vi kunne ikke gemme dit svar. Prøv igen.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Prøv igen' }))
    await waitFor(sendReady)
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Vi skal blive bedre. Hvordan bliver vi det?' })).toHaveFocus())
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/answer'])
  })

  it('offers "Prøv igen" when the Hjem API met another write for the token (409 busy), and stores the answer on it', async () => {
    reply('/api/nps/answer', { status: 409, body: { error: 'busy' } }, { status: 204 })
    render(<NpsAnswer score={6} />)
    const heading = await screen.findByRole('heading', { level: 2, name: 'Noget gik galt' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(screen.getByText('Vi kunne ikke gemme dit svar. Prøv igen.')).toBeInTheDocument()
    // Not the dead-link, relink or changed card: the link is fine.
    expect(screen.queryByRole('heading', { level: 1, name: 'Linket virker ikke længere' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Dit svar er ændret' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Prøv igen' }))
    await waitFor(sendReady)
    expect(screen.getByText('Du svarede 6')).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/answer'])
  })

  it('keeps the words and sends them again on Send when the Hjem API met another write for the token (409 busy)', async () => {
    reply('/api/nps/comment', { status: 409, body: { error: 'busy' } }, { status: 204 })
    await openPage(7)
    write('Hurtigere svar')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Dine ord blev ikke sendt. Prøv igen.')
    expect(screen.getByRole('textbox')).toHaveValue('Hurtigere svar')
    expect(screen.queryByRole('heading', { level: 1, name: 'Linket virker ikke længere' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Dit svar er ændret' })).toBeNull()
    await waitFor(sendReady)
    fireEvent.click(sendButton())
    expect(await screen.findByText('Tak, vi har fået dit svar.')).toBeInTheDocument()
    expect(posts.filter((p) => p.path === '/api/nps/comment').map((p) => p.body)).toEqual([
      { score: 7, link: LINK, comment: 'Hurtigere svar' },
      { score: 7, link: LINK, comment: 'Hurtigere svar' },
    ])
  })

  it('says so when the answer could not leave the browser at all', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<NpsAnswer score={5} />)
    expect(await screen.findByRole('heading', { level: 2, name: 'Noget gik galt' })).toBeInTheDocument()
    expect(screen.getByText('Vi kunne ikke gemme dit svar. Prøv igen.')).toBeInTheDocument()
  })

  it('says there were too many tries and to wait an hour when the answer gets 429, with no "Prøv igen" that would only meet the limit again', async () => {
    reply('/api/nps/answer', { status: 429, body: { error: 'too-many-requests' } })
    render(<NpsAnswer score={9} />)
    const heading = await screen.findByRole('heading', { level: 2, name: 'For mange forsøg' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(screen.getByText('Du har prøvet for mange gange. Vent en time, og prøv så igen.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prøv igen' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText('9-tusind tak!')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
  })

  it.each([
    [429, 'too-many-requests', 'Du har prøvet for mange gange. Vent en time, og prøv så igen.'],
    [409, 'not-answered', 'Vi har ikke fået dit tal endnu. Tryk på tallet i mailen igen.'],
  ])('keeps the words and says why when the comment gets %i', async (status, error, line) => {
    reply('/api/nps/comment', { status, body: { error } })
    await openPage(8)
    write('Mere om forsikring')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(line)
    expect(screen.getByRole('textbox')).toHaveValue('Mere om forsikring')
  })

  it('keeps the words and says so when the comment could not be sent', async () => {
    reply('/api/nps/comment', { status: 502, body: { error: 'upstream' } })
    await openPage(7)
    write('Hurtigere svar')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Dine ord blev ikke sendt. Prøv igen.')
    expect(screen.getByRole('textbox')).toHaveValue('Hurtigere svar')
    expect(screen.queryByText('Tak, vi har fået dit svar.')).toBeNull()
  })

  it('reads "Kopiér og bedøm" again 4 s after the tap when the store opened without this tab losing focus', async () => {
    await openPage(10)
    write('Fint')
    fireEvent.click(sendButton())
    const rate = await screen.findByRole('link', { name: 'Kopiér og bedøm' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      // The label changes once the words are copied (a promise), so the click is awaited.
      await act(async () => {
        fireEvent.click(rate)
      })
      expect(screen.getByRole('link', { name: 'Åbner App Store …' })).toBeInTheDocument()
      await act(() => vi.advanceTimersByTimeAsync(3999))
      expect(screen.getByRole('link', { name: 'Åbner App Store …' })).toBeInTheDocument()
      await act(() => vi.advanceTimersByTimeAsync(1))
      expect(screen.getByRole('link', { name: 'Kopiér og bedøm' })).toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('reads "Kopiér og bedøm" again when the person comes back to the tab from the store, not while away', async () => {
    await openPage(10)
    write('Fint')
    fireEvent.click(sendButton())
    fireEvent.click(await screen.findByRole('link', { name: 'Kopiér og bedøm' }))
    await screen.findByRole('link', { name: 'Åbner App Store …' })
    // Let the opening state's effect add its visibilitychange listener before the events go.
    await act(async () => {})
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByRole('link', { name: 'Åbner App Store …' })).toBeInTheDocument()
    visibility.mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByRole('link', { name: 'Kopiér og bedøm' })).toBeInTheDocument()
  })

  it('never puts the words in console.error or console.warn when the comment fails', async () => {
    const words = 'Mit hemmelige svar om økonomien'
    reply('/api/nps/comment', { status: 502, body: { error: 'upstream' } }, { status: 409, body: { error: 'conflict' } }, { status: 500 })
    await openPage(7)
    write(words)
    for (let i = 0; i < 3; i++) {
      fireEvent.click(sendButton())
      await screen.findByRole('alert')
      await waitFor(sendReady)
    }
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fireEvent.click(sendButton())
    await waitFor(() => expect(console.error).toHaveBeenCalledWith('nps comment not sent', expect.any(TypeError)))
    const logged = [...vi.mocked(console.error).mock.calls, ...vi.mocked(console.warn).mock.calls]
      .flat()
      .map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack}` : typeof arg === 'string' ? arg : JSON.stringify(arg)))
      .join('\n')
    expect(logged).toContain('nps comment refused: 409 conflict')
    expect(logged).not.toContain('hemmelige')
  })

  it('keeps the words and says so when the comment could not leave the browser', async () => {
    await openPage(7)
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    write('Hurtigere svar')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Dine ord blev ikke sendt. Prøv igen.')
    expect(screen.getByRole('textbox')).toHaveValue('Hurtigere svar')
  })

  it('sends every call as JSON with the same-origin cookie (the mail link\'s token rides in it)', async () => {
    await openPage(10)
    write('Fint')
    fireEvent.click(sendButton())
    fireEvent.click(await screen.findByRole('link', { name: 'Kopiér og bedøm' }))
    await waitFor(() => expect(navigateTo).toHaveBeenCalled())
    expect(inits).toEqual(
      ['/api/nps/answer', '/api/nps/comment', '/api/nps/store-click'].map((path) => ({
        path,
        type: 'application/json',
        credentials: 'same-origin',
        method: 'POST',
      })),
    )
  })

  it('sends the words once when Send is tapped again while they are on their way', async () => {
    let release: (r: Response) => void = () => {}
    await openPage(7)
    vi.mocked(fetch).mockImplementationOnce(async (path, init) => {
      posts.push({ path: String(path), body: JSON.parse(String(init?.body)) })
      return new Promise<Response>((res) => (release = res))
    })
    write('Godt')
    fireEvent.click(sendButton())
    const busy = await screen.findByRole('button', { name: 'Sender …' })
    fireEvent.click(busy)
    fireEvent.submit(busy.closest('form')!)
    release(new Response(null, { status: 204 }))
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/comment'])
  })

  it('stores each tap\'s answer once: a reload or a restored tab of the same tap shows it as stored and sends nothing', async () => {
    const first = render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    first.unmount()
    // The same tab again (reload, or restored with its fragment): the answer is not sent again,
    // which would overwrite a newer answer from another device.
    render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    expect(screen.getByRole('heading', { level: 1, name: 'Tak for dit svar!' })).toBeInTheDocument()
    expect(screen.getByText('Du svarede 7')).toBeInTheDocument()
    expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
    // The words can still be sent.
    write('Godt')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/comment'])
  })

  it('shows the answer as stored when the answer route says this tap is already answered (409 answered), and sends it no more', async () => {
    // A restored tab whose sessionStorage is gone: the answered cookie still lists the tap.
    reply('/api/nps/answer', { status: 409, body: { error: 'answered' } })
    const first = render(<NpsAnswer score={8} />)
    await waitFor(sendReady)
    expect(screen.getByRole('heading', { level: 1, name: 'Tak for dit svar!' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Noget gik galt' })).toBeNull()
    expect(console.error).not.toHaveBeenCalled()
    first.unmount()
    render(<NpsAnswer score={8} />)
    await waitFor(sendReady)
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
  })

  it.each([
    ['204 (stored)', { status: 204 }],
    ['409 answered', { status: 409, body: { error: 'answered' } }],
  ])('writes the answered mark even when the page has gone before the answer route\'s %s arrives', async (_, r) => {
    let release: (res: Response) => void = () => {}
    vi.mocked(fetch).mockImplementationOnce(async (path, init) => {
      posts.push({ path: String(path), body: JSON.parse(String(init?.body)) })
      return new Promise<Response>((res) => (release = res))
    })
    const page = render(<NpsAnswer score={7} />)
    await waitFor(() => expect(posts).toHaveLength(1))
    page.unmount()
    const reply = r as { status: number; body?: unknown }
    await act(async () => {
      release(reply.body === undefined ? new Response(null, { status: reply.status }) : Response.json(reply.body, { status: reply.status }))
    })
    await waitFor(() => expect(window.sessionStorage.getItem(`nps-answered:${LINK}`)).toBe('1'))
    // A restored tab of the same tap sends nothing.
    render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    expect(posts).toHaveLength(1)
  })

  it('sends the answer and logs it when sessionStorage cannot be read, and the answer route still guards a second answer', async () => {
    const error = new DOMException('The operation is insecure.', 'SecurityError')
    // Blocked storage (site data off, some private modes): reading throws.
    vi.spyOn(window, 'sessionStorage', 'get').mockReturnValue({
      getItem: () => {
        throw error
      },
      setItem: () => {},
      clear: () => {},
    } as unknown as Storage)
    render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    expect(screen.getByText('Du svarede 7')).toBeInTheDocument()
    expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
    expect(console.error).toHaveBeenCalledWith('nps answered mark could not be read', error)
  })

  it('shows the answer as stored and logs it when sessionStorage cannot be written', async () => {
    const error = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    // Full or read-only storage: reading works, writing throws.
    vi.spyOn(window, 'sessionStorage', 'get').mockReturnValue({
      getItem: () => null,
      setItem: () => {
        throw error
      },
      clear: () => {},
    } as unknown as Storage)
    render(<NpsAnswer score={8} />)
    await waitFor(sendReady)
    expect(screen.getByRole('heading', { level: 1, name: 'Tak for dit svar!' })).toBeInTheDocument()
    expect(screen.getByText('Du svarede 8')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Noget gik galt' })).toBeNull()
    expect(console.error).toHaveBeenCalledWith('nps answered mark could not be stored', error)
    // The words still go.
    write('Godt')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
  })

  it('still sends a new tap\'s answer: the mark is per link id', async () => {
    const first = render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    first.unmount()
    const next = 'ffeeddccbbaa99887766554433221100'
    window.history.replaceState(null, '', `/anbefal/7#${next}`)
    render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    expect(posts.map((p) => p.body)).toEqual([
      { score: 7, link: LINK },
      { score: 7, link: next },
    ])
  })

  it.each([
    ['#dead (the mail\'s token was mangled)', '/anbefal/7#dead'],
    ['an empty ?t= the proxy never saw', '/anbefal/7?t='],
  ])('says the link no longer works, sending nothing, for %s', async (_, url) => {
    window.history.replaceState(null, '', url)
    render(<NpsAnswer score={7} />)
    const focused = await screen.findByRole('heading', { level: 1, name: 'Linket virker ikke længere' })
    await waitFor(() => expect(focused).toHaveFocus())
    expect(screen.queryByText(/Tryk på tallet i mailen igen/)).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(posts).toEqual([])
  })

  it('keeps the space of "Du svarede" while the answer is on its way, so the form does not jump, and marks no part of the form busy', async () => {
    render(<NpsAnswer score={7} />)
    const form = screen.getByRole('textbox').closest('form')!
    const chip = form.previousElementSibling as HTMLElement
    expect(chip).toHaveClass('invisible')
    expect(chip).toHaveAttribute('aria-hidden', 'true')
    expect(form).not.toHaveAttribute('aria-busy')
    await waitFor(sendReady)
    expect(form.previousElementSibling).toBe(chip)
    expect(chip).not.toHaveClass('invisible')
    expect(chip).not.toHaveAttribute('aria-hidden')
    expect(chip).toHaveTextContent('Du svarede 7')
    expect(form).not.toHaveAttribute('aria-busy')
  })

  it('says the words did not get through in its own small error line', async () => {
    reply('/api/nps/comment', { status: 502, body: { error: 'upstream' } })
    await openPage(7)
    write('Hurtigere svar')
    fireEvent.click(sendButton())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Dine ord blev ikke sendt. Prøv igen.')
    expect(alert).toHaveClass('text-[15px]', 'text-[#b3261e]')
  })

  it('sends the answer once under StrictMode, whose effect runs twice, and still shows it as stored', async () => {
    render(
      <StrictMode>
        <NpsAnswer score={7} />
      </StrictMode>,
    )
    await waitFor(sendReady)
    expect(screen.getByText('Du svarede 7')).toBeInTheDocument()
    expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
  })

  it('sends the answer once when the page mounts again while it is on its way, and the new page gets its reply', async () => {
    let release: (r: Response) => void = () => {}
    vi.mocked(fetch).mockImplementationOnce(async (path, init) => {
      posts.push({ path: String(path), body: JSON.parse(String(init?.body)), keepalive: true })
      return new Promise<Response>((res) => (release = res))
    })
    const first = render(<NpsAnswer score={7} />)
    await waitFor(() => expect(posts).toHaveLength(1))
    first.unmount()
    render(<NpsAnswer score={7} />)
    await new Promise((r) => setTimeout(r, 20))
    expect(posts).toHaveLength(1)
    await act(async () => release(new Response(null, { status: 204 })))
    await waitFor(sendReady)
    expect(screen.getByText('Du svarede 7')).toBeInTheDocument()
    expect(posts).toHaveLength(1)
  })

  it('sends the answer again on "Prøv igen" after the first try failed: only an answer on its way is held back', async () => {
    reply('/api/nps/answer', { status: 502, body: { error: 'upstream' } }, { status: 204 })
    render(
      <StrictMode>
        <NpsAnswer score={7} />
      </StrictMode>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Prøv igen' }))
    await waitFor(sendReady)
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/answer'])
  })

  it('says the browser keeps no cookies, sending nothing, when a page opened from a tap finds no mark from proxy.ts and a probe cookie does not stick', async () => {
    clearMark()
    const dropped = blockCookies()
    render(<NpsAnswer score={9} />)
    const heading = await screen.findByRole('heading', { level: 2, name: 'Cookies er slået fra' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(heading.parentElement!.textContent).toBe(
      'Cookies er slået fraDin browser gemmer ikke cookies, så vi kan ikke gemme dit svar her. Åbn mailen i en anden browser, eller skriv til os på hej@altidhjem.dk.',
    )
    expect(within(heading.parentElement!).getByRole('link', { name: 'hej@altidhjem.dk' })).toHaveAttribute('href', 'mailto:hej@altidhjem.dk')
    expect(screen.getByRole('heading', { level: 1, name: 'Hov!' })).toBeInTheDocument()
    // Never "tap the number again": a new tap meets the same browser.
    expect(screen.queryByText(/Tryk på tallet i mailen igen/)).toBeNull()
    expect(screen.queryByText('9-tusind tak!')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(posts).toEqual([])
    // It asked the browser with a short-lived probe on the page's own path, and then deleted it.
    expect(dropped).toEqual(['nps_probe=1; max-age=60; path=/anbefal; secure; samesite=lax', 'nps_probe=; max-age=0; path=/anbefal; secure; samesite=lax'])
  })

  it('sends the answer when the mark is missing but a probe cookie sticks (another browser than the tap\'s, or cookies cleared), and deletes the probe', async () => {
    clearMark()
    const writes = watchCookieWrites()
    render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    expect(screen.getByText('Du svarede 7')).toBeInTheDocument()
    expect(screen.queryByText('Cookies er slået fra')).toBeNull()
    expect(posts).toEqual([{ path: '/api/nps/answer', body: { score: 7, link: LINK }, keepalive: true }])
    expect(writes).toEqual(['nps_probe=1; max-age=60; path=/anbefal; secure; samesite=lax', 'nps_probe=; max-age=0; path=/anbefal; secure; samesite=lax'])
    expect(document.cookie).not.toContain('nps_probe')
  })

  it('asks for a new tap on the number when the mark is missing, the probe sticks and the answer route finds no cookie (401 no-token): a new tap works in this browser', async () => {
    clearMark()
    reply('/api/nps/answer', { status: 401, body: { error: 'no-token' } })
    render(<NpsAnswer score={9} />)
    const focused = await screen.findByRole('heading', { level: 1, name: 'Tryk på tallet i mailen igen' })
    await waitFor(() => expect(focused).toHaveFocus())
    expect(screen.queryByText('Cookies er slået fra')).toBeNull()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
    expect(document.cookie).not.toContain('nps_probe')
  })

  it('reads the mark among other cookies without a probe, and takes no other value for it', async () => {
    document.cookie = 'other=1; path=/'
    try {
      const writes = watchCookieWrites()
      const page = render(<NpsAnswer score={7} />)
      await waitFor(sendReady)
      expect(posts).toHaveLength(1)
      // The mark was found: no probe was needed.
      expect(writes).toEqual([])
      page.unmount()
      window.sessionStorage.clear()
      document.cookie = 'nps_cookies=0; path=/anbefal'
      writes.length = 0
      render(<NpsAnswer score={7} />)
      // nps_cookies=0 is no mark: the page probed before it sent.
      await waitFor(() => expect(posts).toHaveLength(2))
      expect(writes[0]).toMatch(/^nps_probe=1;/)
    } finally {
      document.cookie = 'other=; path=/; max-age=0'
    }
  })

  it('still sends the answer of a tap without the cookie mark when the answer is stored in this tab already: the mark is only read before sending', async () => {
    window.sessionStorage.setItem(`nps-answered:${LINK}`, '1')
    clearMark()
    render(<NpsAnswer score={7} />)
    await waitFor(sendReady)
    expect(screen.getByText('Du svarede 7')).toBeInTheDocument()
    expect(posts).toEqual([])
  })

  it('tells a screen reader, in a polite live region, when the answer goes from on its way to stored', async () => {
    let release: (r: Response) => void = () => {}
    vi.mocked(fetch).mockImplementationOnce(async (path, init) => {
      posts.push({ path: String(path), body: JSON.parse(String(init?.body)) })
      return new Promise<Response>((res) => (release = res))
    })
    render(<NpsAnswer score={7} />)
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()
    await act(async () => release(new Response(null, { status: 204 })))
    await waitFor(sendReady)
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('Dit svar er gemt.')
    expect(region).toHaveClass('sr-only')
  })

  it('keeps two-line titles apart: the page title is not set solid', async () => {
    render(<NpsAnswer score={10} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1).toHaveClass('leading-[1.05]')
    expect(h1).not.toHaveClass('leading-none')
    await waitFor(sendReady)
  })

  it('keeps the label of an aria-disabled button at full strength: only the green fades', () => {
    render(<NpsAnswer score={7} />)
    const waiting = screen.getByRole('button', { name: 'Gemmer dit svar …' })
    expect(waiting).toHaveAttribute('aria-disabled', 'true')
    expect(waiting.className).not.toMatch(/opacity/)
    expect(waiting).toHaveClass('text-[#163223]', 'aria-disabled:bg-[#90ff7c]/60')
  })

  it('gives the static page the same thanks as the page once its script runs, so the title never changes on load', () => {
    const html = renderToStaticMarkup(<NpsAnswer score={9} />)
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]
    expect(h1).toBe('9-tusind tak!')
  })

  it('thanks no one without JavaScript, where nothing is stored', () => {
    const html = renderToStaticMarkup(<NpsAnswer score={9} />)
    expect(html).toMatch(/<h1[^>]*noscript:hidden[^>]*>9-tusind tak!<\/h1><noscript><h1[^>]*>Dit svar<\/h1><\/noscript>/)
  })
})

describe('/anbefal/<n>: words the comment route would refuse', () => {
  it('announces the too-long line again on a second Send while the words are still too long', async () => {
    await openPage(7)
    write('x'.repeat(2005))
    fireEvent.click(sendButton())
    const first = await screen.findByRole('alert')
    write('x'.repeat(2003))
    fireEvent.click(sendButton())
    await waitFor(() => expect(screen.getByRole('alert')).not.toBe(first))
    expect(screen.getByRole('alert')).toHaveTextContent('Dine ord er for lange.')
  })

  it('never sends words longer than the comment route takes, and asks for shorter ones instead of "Prøv igen"', async () => {
    await openPage(7)
    write('x'.repeat(2001))
    fireEvent.click(sendButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Dine ord er for lange. Gør dem lidt kortere, og prøv igen.')
    expect(screen.queryByText(/Prøv igen\./)).toBeNull()
    expect(screen.getByRole('textbox')).toHaveValue('x'.repeat(2001))
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
    // Shorter words go.
    write('x'.repeat(2000))
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer', '/api/nps/comment'])
  })

  it('counts what the comment route counts: 2000 characters after NULs and the trim go, sent as cleaned', async () => {
    await openPage(7)
    write(`  ${'x'.repeat(1000)}\u0000${'y'.repeat(1000)}\u0000  `)
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts[1]).toEqual({ path: '/api/nps/comment', body: { score: 7, link: LINK, comment: `${'x'.repeat(1000)}${'y'.repeat(1000)}` } })
  })

  it('takes words of only NULs and spaces as no words: thanks, with no comment call the route would refuse', async () => {
    await openPage(4)
    write(' \u0000 \u0000 ')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
  })

  it('ties the line that says the words are too long to the text field, and takes it away once they are short enough again', async () => {
    await openPage(7)
    const box = screen.getByRole('textbox')
    expect(box).not.toHaveAttribute('aria-describedby')
    expect(box).not.toHaveAttribute('aria-invalid')
    write('x'.repeat(2001))
    fireEvent.click(sendButton())
    const error = await screen.findByRole('alert')
    expect(box).toHaveAttribute('aria-describedby', error.id)
    expect(box).toHaveAttribute('aria-invalid', 'true')
    expect(box).toHaveAccessibleDescription('Dine ord er for lange. Gør dem lidt kortere, og prøv igen.')
    // Still too long, counted as the route counts: the line stays.
    write(` ${'x'.repeat(2001)} `)
    expect(screen.getByRole('alert')).toBe(error)
    // Short enough after the trim: the line goes, and the field is no longer marked.
    write(`  ${'x'.repeat(2000)}  `)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(box).not.toHaveAttribute('aria-describedby')
    expect(box).not.toHaveAttribute('aria-invalid')
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
  })

  it('ties a line that says the words were not sent to the text field, without marking the words as wrong, and keeps it while the person writes', async () => {
    reply('/api/nps/comment', { status: 502, body: { error: 'upstream' } })
    await openPage(7)
    write('Overblikket')
    fireEvent.click(sendButton())
    const error = await screen.findByRole('alert')
    expect(error).toHaveTextContent('Dine ord blev ikke sendt. Prøv igen.')
    const box = screen.getByRole('textbox')
    expect(box).toHaveAttribute('aria-describedby', error.id)
    expect(box).not.toHaveAttribute('aria-invalid')
    write('Overblikket over el')
    expect(screen.getByRole('alert')).toBe(error)
  })

  it('takes words of only U+0085 (NEL), which the Hjem API\'s Trim() takes off, as no words: thanks, with no comment call', async () => {
    await openPage(4)
    write('\u0085 \u0085\u0085')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('heading', { name: 'Tak, vi har fået dit svar.' })).toBeInTheDocument()
    expect(posts.map((p) => p.path)).toEqual(['/api/nps/answer'])
  })

  it('sends and quotes the words without U+0085 (NEL) around them, as the Hjem API stores them', async () => {
    await openPage(10)
    write('\u0085Overblikket over el\u0085 ')
    fireEvent.click(sendButton())
    expect(await screen.findByText('“Overblikket over el”')).toBeInTheDocument()
    expect(posts[1]).toEqual({ path: '/api/nps/comment', body: { score: 10, link: LINK, comment: 'Overblikket over el' } })
  })

  it('asks for shorter words, not "Prøv igen", when the comment route still says 400 invalid, and logs it without the words', async () => {
    reply('/api/nps/comment', { status: 400, body: { error: 'invalid' } })
    await openPage(8)
    write('Mit hemmelige svar')
    fireEvent.click(sendButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Dine ord er for lange. Gør dem lidt kortere, og prøv igen.')
    expect(screen.getByRole('textbox')).toHaveValue('Mit hemmelige svar')
    expect(console.error).toHaveBeenCalledWith('nps comment refused: 400 invalid')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('hemmelige')
  })
})

describe('/anbefal/<n>: the words written while the answer was on its way', () => {
  it.each([
    [429, { error: 'too-many-requests' }, 'For mange forsøg'],
    [403, undefined, 'Vi kunne ikke gemme dit svar'],
  ])('keeps them on the card when the answer gets %i', async (status, body, heading) => {
    let release: (r: Response) => void = () => {}
    vi.mocked(fetch).mockImplementationOnce(async (path, init) => {
      posts.push({ path: String(path), body: JSON.parse(String(init?.body)) })
      return new Promise<Response>((res) => (release = res))
    })
    render(<NpsAnswer score={9} />)
    write('  Overblikket over el  ')
    await act(async () => release(body === undefined ? new Response(null, { status }) : Response.json(body, { status })))
    const h2 = await screen.findByRole('heading', { level: 2, name: heading })
    const card = h2.parentElement!
    expect(within(card).getByText('Det du skrev:')).toBeInTheDocument()
    const words = within(card).getByText('Overblikket over el')
    expect(words).toHaveClass('[overflow-wrap:anywhere]', 'whitespace-pre-wrap')
    expect(words.closest('[data-amp-mask]')).not.toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('shows no empty words block when nothing was written', async () => {
    reply('/api/nps/answer', { status: 429, body: { error: 'too-many-requests' } })
    render(<NpsAnswer score={9} />)
    await screen.findByRole('heading', { level: 2, name: 'For mange forsøg' })
    expect(screen.queryByText('Det du skrev:')).toBeNull()
  })
})

describe('/anbefal/<n>: the page title of each view', () => {
  const none = () => {}
  const answerGets = (r: Reply) => () => reply('/api/nps/answer', r)
  const sent = async () => {
    await waitFor(sendReady)
    fireEvent.click(sendButton())
  }

  // [view, score, before the page opens, until the view shows, its title]
  it.each<[string, number, () => void, () => Promise<unknown>, string]>([
    ['ask, the answer on its way', 7, none, async () => screen.getByRole('button', { name: 'Gemmer dit svar …' }), 'Tak for dit svar!'],
    ['ask, the answer stored', 7, none, () => waitFor(sendReady), 'Tak for dit svar!'],
    ['thanks', 7, none, async () => (await sent(), screen.findByRole('heading', { level: 2, name: 'Tak, vi har fået dit svar.' })), 'Tak for dit svar!'],
    ['rate', 9, none, async () => (await sent(), screen.findByRole('link', { name: 'Bedøm Altid Hjem' })), '9-tusind tak!'],
    ['relink', 7, answerGets({ status: 401, body: { error: 'no-token' } }), () => screen.findByText(/Så gemmer vi dit svar/), 'Tryk på tallet i mailen igen'],
    ['dead', 7, answerGets({ status: 404, body: { error: 'unknown-token' } }), () => screen.findByText(/hvis du vil give os dit svar/), 'Linket virker ikke længere'],
    [
      'blocked',
      7,
      () => {
        clearMark()
        blockCookies()
      },
      () => screen.findByRole('heading', { level: 2, name: 'Cookies er slået fra' }),
      'Hov!',
    ],
    ['failed', 7, answerGets({ status: 502, body: { error: 'upstream' } }), () => screen.findByRole('heading', { level: 2, name: 'Noget gik galt' }), 'Hov!'],
    ['limited', 9, answerGets({ status: 429, body: { error: 'too-many-requests' } }), () => screen.findByRole('heading', { level: 2, name: 'For mange forsøg' }), 'Hov!'],
    ['refused', 9, answerGets({ status: 403 }), () => screen.findByRole('heading', { level: 2, name: 'Vi kunne ikke gemme dit svar' }), 'Hov!'],
  ])('%s', async (_, score, before, shown, title) => {
    before()
    render(<NpsAnswer score={score} />)
    await shown()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title)
  })
})

describe('the /anbefal/<n> route', () => {
  it('builds one static page per number from 0 to 10, and nothing else', async () => {
    const { default: Page, generateStaticParams, dynamicParams } = await import('@/app/anbefal/[n]/page')
    expect(generateStaticParams()).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map((n) => ({ n })))
    // Any other /anbefal/<n> is a 404 without a render.
    expect(dynamicParams).toBe(false)
    for (const { n } of generateStaticParams()) {
      await expect(Page({ params: Promise.resolve({ n }) }), n).resolves.toBeTruthy()
    }
  })

  it('has a tab title that thanks no one, as the answer may still be on its way or not stored', async () => {
    const { metadata } = await import('@/app/anbefal/[n]/page')
    expect(metadata.title).toBe('Dit svar | Altid Hjem')
  })

  it('is a 404 for anything but 0 to 10, and is kept out of search', async () => {
    const { default: Page, metadata } = await import('@/app/anbefal/[n]/page')
    for (const n of ['11', '-1', '09', 'ti']) {
      await expect(Page({ params: Promise.resolve({ n }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/)
    }
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })
})

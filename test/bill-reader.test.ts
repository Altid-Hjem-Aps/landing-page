import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PRISER from '@/lib/regningstjek-priser.json'
import type { Priser } from '@/lib/regningstjek'

// The bill reader (lib/bill-reader.ts) with pdf.js and tesseract.js faked where the page loads
// them from public/vendor. The risks: a visitor stuck on "reading" because the OCR never answers,
// a broken OCR worker reused for the next bill, memory held after the read, and slow OCR run on
// PDFs whose own text already gives the company and the consumption.
const priser = PRISER as Priser

const pdf = vi.hoisted(() => ({
  lines: [] as string[],
  failText: false,
  stallOpen: false,
  stallRender: false,
  destroy: vi.fn(async () => undefined),
  cancel: vi.fn(),
}))

vi.mock('/vendor/regningstjek/pdf.min.mjs', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: () => ({
    destroy: pdf.destroy,
    promise: (pdf.stallOpen ? new Promise(() => undefined) : Promise.resolve()).then(() => ({
      numPages: 1,
      getPage: async () => ({
        getTextContent: async () => {
          if (pdf.failText) throw new Error('broken page')
          return { items: pdf.lines.map((str, i) => ({ str, transform: [1, 0, 0, 1, 0, 800 - i * 20] })) }
        },
        getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
        render: () => ({ promise: pdf.stallRender ? new Promise(() => undefined) : Promise.resolve(), cancel: pdf.cancel }),
      }),
    })),
  }),
}))

import { OCR_PAGE_TIMEOUT_MS, OCR_START_TIMEOUT_MS, PDF_OPEN_TIMEOUT_MS, PDF_PAGE_TIMEOUT_MS, readBill } from '@/lib/bill-reader'

type FakeWorker = { setParameters: ReturnType<typeof vi.fn>; recognize: ReturnType<typeof vi.fn>; terminate: ReturnType<typeof vi.fn> }
let workers: FakeWorker[]
let ocrText: string
let seen: [number, number][]
let createWorker: ReturnType<typeof vi.fn>

function fakeWorker(): FakeWorker {
  const w: FakeWorker = {
    setParameters: vi.fn(async () => undefined),
    recognize: vi.fn(async (img: HTMLCanvasElement) => {
      seen.push([img.width, img.height])
      return { data: { text: ocrText } }
    }),
    terminate: vi.fn(async () => undefined),
  }
  workers.push(w)
  return w
}

const pdfFile = () => new File(['%PDF-1.7'], 'regning.pdf', { type: 'application/pdf' })
const photo = () => new File(['jpeg'], 'regning.jpg', { type: 'image/jpeg' })

beforeEach(() => {
  workers = []
  seen = []
  ocrText = 'Norlys Energi A/S\nForbrug 211 kWh'
  pdf.lines = []
  pdf.failText = false
  pdf.stallOpen = false
  pdf.stallRender = false
  pdf.destroy = vi.fn(async () => undefined)
  pdf.cancel = vi.fn()
  createWorker = vi.fn(async () => fakeWorker())
  ;(window as unknown as { Tesseract: unknown }).Tesseract = { createWorker }
  // jsdom has no canvas drawing and no image decoding.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D)
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 4000, height: 3000, close: vi.fn() })),
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (window as unknown as { Tesseract?: unknown }).Tesseract
})

describe('a PDF', () => {
  it('uses its own text when it names the company and a yearly consumption, without OCR, and closes the document', async () => {
    pdf.lines = ['Norlys Energi A/S', 'Forventet årsforbrug 4.000 kWh']
    const t = await readBill(pdfFile(), priser)
    expect(t).toContain('Forventet årsforbrug 4.000 kWh')
    expect(createWorker).not.toHaveBeenCalled()
    expect(pdf.destroy).toHaveBeenCalledTimes(1)
  })

  it('uses its own text when it gives a period’s consumption, even with the product only guessed', async () => {
    pdf.lines = ['Norlys Energi A/S', 'Forbrug 211 kWh']
    await readBill(pdfFile(), priser)
    expect(createWorker).not.toHaveBeenCalled()
  })

  it('reads the drawn pages with OCR when its text lacks the consumption, and returns the OCR text alone', async () => {
    pdf.lines = ['Norlys Energi A/S', 'Elregning']
    ocrText = 'Norlys Energi A/S\nForventet årsforbrug 3.100 kWh'
    const t = await readBill(pdfFile(), priser)
    expect(t.trim()).toBe(ocrText)
    expect(seen).toEqual([[1500, 2000]])
    expect(workers[0].terminate).toHaveBeenCalledTimes(1)
    expect(pdf.destroy).toHaveBeenCalledTimes(1)
  })

  it('keeps its own text when OCR finds less than it', async () => {
    pdf.lines = ['Norlys Energi A/S', 'Elregning']
    ocrText = 'utydeligt'
    const t = await readBill(pdfFile(), priser)
    expect(t).toContain('Norlys Energi A/S')
  })

  it('that does not open in time fails the read and is closed', async () => {
    vi.useFakeTimers()
    pdf.stallOpen = true
    const read = expect(readBill(pdfFile(), priser)).rejects.toThrow(/Opening the PDF took longer than 30 s/)
    await vi.advanceTimersByTimeAsync(PDF_OPEN_TIMEOUT_MS)
    await read
    expect(pdf.destroy).toHaveBeenCalledTimes(1)
  })

  it('whose page does not draw in time fails the read, stops the drawing and is closed', async () => {
    vi.useFakeTimers()
    pdf.lines = ['Norlys Energi A/S', 'Elregning']
    pdf.stallRender = true
    const read = expect(readBill(pdfFile(), priser)).rejects.toThrow(/Drawing page 1 of the PDF took longer than 30 s/)
    await vi.advanceTimersByTimeAsync(PDF_PAGE_TIMEOUT_MS)
    await read
    expect(pdf.cancel).toHaveBeenCalledTimes(1)
    expect(pdf.destroy).toHaveBeenCalledTimes(1)
  })

  it('gives the text at once while closing it runs on, and logs a close that never finishes', async () => {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    pdf.lines = ['Norlys Energi A/S', 'Forventet årsforbrug 4.000 kWh']
    pdf.destroy.mockImplementationOnce(() => new Promise(() => undefined))
    // No time passes: the text does not wait for the close.
    await expect(readBill(pdfFile(), priser)).resolves.toContain('Forventet årsforbrug 4.000 kWh')
    expect(pdf.destroy).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(warn).toHaveBeenCalledWith('Closing the PDF failed after the read', expect.objectContaining({ message: expect.stringContaining('Closing the PDF took longer than') }))
  })

  it('that fails to read still fails when closing it fails too, with the reading error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    pdf.failText = true
    pdf.destroy.mockRejectedValueOnce(new Error('worker gone'))
    await expect(readBill(pdfFile(), priser)).rejects.toThrow('broken page')
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('Closing the PDF failed after the read', expect.objectContaining({ message: 'worker gone' })))
  })

  it('is closed even when reading it fails', async () => {
    pdf.failText = true
    await expect(readBill(pdfFile(), priser)).rejects.toThrow('broken page')
    expect(pdf.destroy).toHaveBeenCalledTimes(1)
  })
})

describe('a photo', () => {
  it('is turned by its EXIF data, scaled to 2000 px and read, and the worker is ended afterwards', async () => {
    const t = await readBill(photo(), priser)
    expect(t).toBe(ocrText)
    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(File), { imageOrientation: 'from-image' })
    expect(seen).toEqual([[2000, 1500]])
    expect(workers).toHaveLength(1)
    expect(workers[0].terminate).toHaveBeenCalledTimes(1)
  })

  it('that the browser cannot open fails the read', async () => {
    vi.mocked(createImageBitmap).mockRejectedValueOnce(new DOMException('cannot decode', 'InvalidStateError'))
    await expect(readBill(photo(), priser)).rejects.toThrow(/could not open the picture/)
    expect(createWorker).not.toHaveBeenCalled()
  })
})

describe('the OCR worker', () => {
  it('that cannot be ended after a good read still gives the text, and logs it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    createWorker.mockImplementationOnce(async () => {
      const w = fakeWorker()
      w.terminate.mockRejectedValueOnce(new Error('worker already gone'))
      return w
    })
    await expect(readBill(photo(), priser)).resolves.toBe(ocrText)
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith('Ending the OCR worker failed after the read', expect.objectContaining({ message: 'worker already gone' })))
  })

  it('that cannot be ended after a failed read still fails the read with the reading error', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    createWorker.mockImplementationOnce(async () => {
      const w = fakeWorker()
      w.recognize.mockRejectedValueOnce(new Error('wasm out of memory'))
      w.terminate.mockRejectedValueOnce(new Error('worker already gone'))
      return w
    })
    await expect(readBill(photo(), priser)).rejects.toThrow('wasm out of memory')
  })

  it('is not reused after a failed read: the next bill starts a new one', async () => {
    createWorker.mockImplementationOnce(async () => {
      const w = fakeWorker()
      w.recognize.mockRejectedValueOnce(new Error('wasm out of memory'))
      return w
    })
    await expect(readBill(photo(), priser)).rejects.toThrow('wasm out of memory')
    expect(workers[0].terminate).toHaveBeenCalledTimes(1)

    await expect(readBill(photo(), priser)).resolves.toBe(ocrText)
    expect(createWorker).toHaveBeenCalledTimes(2)
    expect(workers[1].recognize).toHaveBeenCalledTimes(1)
  })

  it('fails the read when it does not start in time, and is ended if it starts later', async () => {
    vi.useFakeTimers()
    let started: (w: FakeWorker) => void = () => undefined
    createWorker.mockImplementationOnce(() => new Promise((ok) => (started = ok)))
    const read = expect(readBill(photo(), priser)).rejects.toThrow(/Starting the OCR took longer than 60 s/)
    await vi.advanceTimersByTimeAsync(OCR_START_TIMEOUT_MS)
    await read

    const late = fakeWorker()
    started(late)
    await vi.advanceTimersByTimeAsync(0)
    expect(late.terminate).toHaveBeenCalledTimes(1)
  })

  it('that starts too late and then cannot be ended is logged, not left as an unhandled rejection', async () => {
    vi.useFakeTimers()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    let started: (w: FakeWorker) => void = () => undefined
    createWorker.mockImplementationOnce(() => new Promise((ok) => (started = ok)))
    const read = expect(readBill(photo(), priser)).rejects.toThrow(/Starting the OCR/)
    await vi.advanceTimersByTimeAsync(OCR_START_TIMEOUT_MS)
    await read

    const late = fakeWorker()
    late.terminate.mockRejectedValueOnce(new Error('worker already gone'))
    started(late)
    await vi.advanceTimersByTimeAsync(0)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be ended'), expect.objectContaining({ message: 'worker already gone' }))
  })

  it('fails the read and is ended when a picture takes too long', async () => {
    vi.useFakeTimers()
    createWorker.mockImplementationOnce(async () => {
      const w = fakeWorker()
      w.recognize.mockImplementationOnce(() => new Promise(() => undefined))
      return w
    })
    const read = expect(readBill(photo(), priser)).rejects.toThrow(/Reading the picture took longer than 60 s/)
    await vi.advanceTimersByTimeAsync(OCR_PAGE_TIMEOUT_MS)
    await read
    expect(workers[0].terminate).toHaveBeenCalledTimes(1)
  })
})

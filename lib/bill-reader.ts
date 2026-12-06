import { tjek, type Priser, type Tjek } from './regningstjek'

// Reads the text of an electricity bill in the visitor's own browser, for the December page's bill
// check (components/site/BillCheck.tsx): a PDF's text with pdf.js, a photo or screenshot with
// tesseract.js, in Danish and English. The prototype's reading (drafts/energi-december/
// regningstjek/index.html, tested on 10 real bills). The libraries and their data are served from
// this site (public/vendor/regningstjek) and load only when someone picks a file; the file itself
// never leaves the device and is not stored.
//
// This is the boundary to the two libraries: the page's tests fake this module, and
// test/bill-reader.test.ts fakes the libraries under it.

const VENDOR = '/vendor/regningstjek'

// How long the OCR may take before the read fails and the page says it could not read the file.
// Starting covers loading the script, the wasm and the Danish and English data (about 11 MB on the
// first read, from the browser cache after that) and setting the worker up.
export const OCR_START_TIMEOUT_MS = 60_000
// One picture: a photo scaled to PHOTO_MAX_PX, or one PDF page drawn at PDF_OCR_SCALE.
export const OCR_PAGE_TIMEOUT_MS = 60_000
// A 12 MP camera photo is about 4000 x 3000 px; half that is enough for the text and much faster.
const PHOTO_MAX_PX = 2000
// pdf.js: loading the library and opening the file each, and each page (its text, or drawing it
// for OCR). A broken or huge PDF fails the read instead of leaving the page on "reading".
export const PDF_OPEN_TIMEOUT_MS = 30_000
export const PDF_PAGE_TIMEOUT_MS = 30_000
// Closing waits on pdf.js's worker, which a stuck file can keep busy.
const PDF_CLOSE_TIMEOUT_MS = 10_000
const PDF_OCR_SCALE = 2.5
const PDF_TEXT_PAGES = 6
const PDF_OCR_PAGES = 3

type TextItem = { str: string; transform: number[] }
type PdfPage = {
  getTextContent: () => Promise<{ items: TextItem[] }>
  getViewport: (o: { scale: number }) => { width: number; height: number }
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void>; cancel: () => void }
}
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPage> }
// Destroying the loading task destroys the document too, and also works while it is still opening.
type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument: (o: { data: Uint8Array }) => { promise: Promise<PdfDoc>; destroy: () => Promise<void> }
}
type TesseractWorker = {
  setParameters: (p: Record<string, string>) => Promise<unknown>
  recognize: (img: unknown) => Promise<{ data: { text: string } }>
  terminate: () => Promise<unknown>
}
type TesseractGlobal = { createWorker: (langs: string[], oem: number, options: Record<string, unknown>) => Promise<TesseractWorker> }
type Ocr = (img: HTMLCanvasElement) => Promise<string>

function isPdf(file: File) {
  return /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)
}

/** Frees what a read used, in the background: the visitor gets the read's result (or its error) at
 * once, without waiting for pdf.js or tesseract to shut down. A failure or timeout here comes after
 * the bill was read (or failed to be), so it is logged instead of turning a good read into an error
 * or hiding the error that ended a bad one. */
function cleanUp(what: string, free: () => Promise<unknown>): void {
  // An async wrapper, so a free() that throws at once is caught like one that rejects.
  ;(async () => free())().catch((e) => console.warn(`${what} failed after the read`, e))
}

/** The promise, or an Error once `ms` has passed without it settling. */
function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new Error(`${what} took longer than ${ms / 1000} s`)), ms)
  })
  return Promise.race([p, late]).finally(() => clearTimeout(timer))
}

function canvas(width: number, height: number): { cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const cv = document.createElement('canvas')
  cv.width = Math.round(width)
  cv.height = Math.round(height)
  const ctx = cv.getContext('2d')
  if (!ctx) throw new Error('The browser gave no canvas to draw the bill on')
  return { cv, ctx }
}

/** Gives the canvas's memory back at once instead of when it is collected. */
function release(cv: HTMLCanvasElement) {
  cv.width = 0
  cv.height = 0
}

/** How much of what the check needs the text gives: the company (or that it is an Altid Energi
 * bill) and some consumption, for a year or for the bill's period. */
function found(t: Tjek): number {
  return (t.selskab || t.alleredeKunde ? 1 : 0) + (t.aarsKwh || t.periodeKwh ? 1 : 0)
}

async function pdfText(file: File, priser: Priser): Promise<string> {
  const pdfjs: PdfJs = await within(import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ `${VENDOR}/pdf.min.mjs`), PDF_OPEN_TIMEOUT_MS, 'Loading the PDF reader')
  pdfjs.GlobalWorkerOptions.workerSrc = `${VENDOR}/pdf.worker.min.mjs`
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const doc = await within(task.promise, PDF_OPEN_TIMEOUT_MS, 'Opening the PDF')
    let t = ''
    for (let i = 1; i <= Math.min(doc.numPages, PDF_TEXT_PAGES); i++) {
      const c = await within(
        doc.getPage(i).then((page) => page.getTextContent()),
        PDF_PAGE_TIMEOUT_MS,
        `Reading page ${i} of the PDF`,
      )
      let y: number | null = null
      for (const it of c.items) {
        if (y !== null && Math.abs(it.transform[5] - y) > 2) t += '\n'
        else if (t && !t.endsWith(' ')) t += ' '
        t += it.str
        y = it.transform[5]
      }
      t += '\n'
    }
    // The text layer is exact, so it is used whenever it names the company and some consumption;
    // a product that is only guessed is no reason to read the pages again, since OCR rarely finds
    // a product name the text layer missed.
    const fraTekst = tjek(t, priser)
    if (found(fraTekst) === 2) return t
    // Some PDFs carry only part of the bill as text (the figures are drawn as shapes), and scanned
    // PDFs carry none: draw the first pages and read them as pictures. The check then ranks the
    // OCR text alone, since adding it to the text layer would count every name and kWh twice. The
    // text layer is kept only when OCR finds less of what the check needs (and is not empty).
    const o = await withOcr(async (ocr) => {
      let all = ''
      for (let i = 1; i <= Math.min(doc.numPages, PDF_OCR_PAGES); i++) {
        const page = await within(doc.getPage(i), PDF_PAGE_TIMEOUT_MS, `Opening page ${i} of the PDF`)
        const v = page.getViewport({ scale: PDF_OCR_SCALE })
        const { cv, ctx } = canvas(v.width, v.height)
        try {
          const drawing = page.render({ canvasContext: ctx, viewport: v })
          try {
            await within(drawing.promise, PDF_PAGE_TIMEOUT_MS, `Drawing page ${i} of the PDF`)
          } catch (e) {
            drawing.cancel()
            throw e
          }
          all += (await ocr(cv)) + '\n'
        } finally {
          release(cv)
        }
      }
      return all
    })
    return t.trim() && found(fraTekst) > found(tjek(o, priser)) ? t : o
  } finally {
    cleanUp('Closing the PDF', () => within(task.destroy(), PDF_CLOSE_TIMEOUT_MS, 'Closing the PDF'))
  }
}

/** A photo or screenshot as a canvas: turned the way the camera says (EXIF) and scaled down to
 * PHOTO_MAX_PX on its longer side. Rejects when the browser cannot decode the file (HEIC, for
 * example, outside Safari), so the page asks for another picture. */
async function photoCanvas(file: File): Promise<HTMLCanvasElement> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (e) {
    throw new Error(`The browser could not open the picture (${file.type || file.name})`, { cause: e })
  }
  try {
    const k = Math.min(1, PHOTO_MAX_PX / Math.max(bmp.width, bmp.height))
    const { cv, ctx } = canvas(bmp.width * k, bmp.height * k)
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height)
    return cv
  } finally {
    bmp.close()
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((ok, no) => {
    const s = document.createElement('script')
    s.src = src
    s.onload = () => ok()
    s.onerror = () => {
      s.remove()
      no(new Error(`Could not load ${src}`))
    }
    document.head.appendChild(s)
  })
}

async function startWorker(): Promise<TesseractWorker> {
  const win = window as unknown as { Tesseract?: TesseractGlobal }
  // The script stays loaded after the first read; only the worker is started again.
  if (!win.Tesseract) await loadScript(`${VENDOR}/tess/tesseract.min.js`)
  if (!win.Tesseract) throw new Error('The OCR script loaded but did not set up Tesseract')
  const w = await win.Tesseract.createWorker(['dan', 'eng'], 1, { workerPath: `${VENDOR}/tess/worker.min.js`, corePath: `${VENDOR}/tess`, langPath: `${VENDOR}/tess`, gzip: false })
  try {
    // One block of text: keeps a bill's table rows together (tested on 10 real bills).
    await w.setParameters({ tessedit_pageseg_mode: '6' })
  } catch (e) {
    cleanUp('Ending the OCR worker', () => w.terminate())
    throw e
  }
  return w
}

/** Runs `read` with an OCR worker that starts on the first picture and is always ended afterwards,
 * whether the read worked or not. Each read starts its own worker, so a broken or timed-out one is
 * never reused, and the wasm heap and language data are not held for the rest of the visit (in-app
 * browsers such as Facebook's and Instagram's have little memory); a second bill gets the files
 * from the browser cache. */
async function withOcr<T>(read: (ocr: Ocr) => Promise<T>): Promise<T> {
  const run: { starting: Promise<TesseractWorker> | null; worker: TesseractWorker | null } = { starting: null, worker: null }
  const ocr: Ocr = async (img) => {
    if (!run.worker) {
      run.starting = startWorker()
      run.worker = await within(run.starting, OCR_START_TIMEOUT_MS, 'Starting the OCR')
    }
    return (await within(run.worker.recognize(img), OCR_PAGE_TIMEOUT_MS, 'Reading the picture')).data.text
  }
  try {
    return await read(ocr)
  } finally {
    const w = run.worker
    if (w) cleanUp('Ending the OCR worker', () => w.terminate())
    else if (run.starting) {
      // The start timed out or failed and the read has already rejected for it. A start that
      // finishes later is ended then. A late failure, of the start or of ending it, has no read left
      // to fail, so it is logged instead of surfacing as an unhandled rejection.
      run.starting.then((w) => w.terminate()).catch((e) => console.warn('An OCR worker from a timed-out or failed start could not be ended', e))
    }
  }
}

/** The text of the bill: a PDF's own text (or its pages read as pictures when that text lacks the
 * company or the consumption), or a photo or screenshot read with OCR. */
export async function readBill(file: File, priser: Priser): Promise<string> {
  if (isPdf(file)) return pdfText(file, priser)
  const cv = await photoCanvas(file)
  try {
    return await withOcr((ocr) => ocr(cv))
  } finally {
    release(cv)
  }
}

# Vendor files for the December page's bill check

The bill check (components/site/BillCheck.tsx, lib/bill-reader.ts) reads a visitor's electricity bill
in their own browser. These files are served from altidhjem.dk itself, so nothing is fetched from
another domain and the bill never leaves the device. They load only when someone picks a file.

They are the files the tested prototype used (drafts/energi-december/regningstjek, 5 Dec 2026, tested
on 10 real bills), so the reading stays as tested, except that pdf.js is the same version's legacy
build: the modern build needs Promise.withResolvers, which iPhones before iOS 17.4 do not have.

- `pdf.min.mjs`, `pdf.worker.min.mjs`: pdf.js 4.10.38 (pdfjs-dist, `legacy/build`), Apache-2.0,
  Mozilla Foundation.
- `tess/tesseract.min.js`, `tess/worker.min.js`: tesseract.js 5.1.1, Apache-2.0.
- `tess/tesseract-core-simd-lstm.wasm.js`, `tess/tesseract-core-lstm.wasm.js`: tesseract.js-core,
  Apache-2.0. The engine with its WebAssembly inside; the reader asks for LSTM only (OEM 1), so the
  other core builds are not needed. The SIMD one runs where the browser supports SIMD.
- `tess/dan.traineddata`, `tess/eng.traineddata`: Tesseract's Danish and English data,
  Apache-2.0, loaded uncompressed (gzip off).

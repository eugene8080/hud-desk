// pdf.js for the phone's 'Open a file' (2026-12-19, reader-file-phone.ts), loaded only when a PDF is opened: Vite puts the
// dynamic import in its own chunk, so the app's start does not load or parse it. The worker file is an asset next to it;
// where the Even app's WebView cannot start a module worker, pdf.js runs the same file on the page ('fake worker').
import type { PdfJs } from './reader-file-phone';

let loading: Promise<PdfJs> | null = null;
export function loadPdfJs(): Promise<PdfJs> {
  loading ??= (async () => {
    const [pdfjs, worker] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs as unknown as PdfJs;
  })().catch(error => { loading = null; throw error; });
  return loading;
}

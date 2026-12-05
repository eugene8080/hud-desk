// HUD Desk Reader (2026-11-30): CPU-heavy conversions in a worker thread.
// Parsing a large web page or PDF takes from milliseconds to many seconds of JavaScript; on the
// bridge's own thread that would stall every answer to the glasses meanwhile. Each task gets a fresh
// worker, so a timeout can terminate it outright and a crash or a memory spike stays inside it.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const TASKS = {
  // { html, url } -> { title, markdown, length } | null
  article: async ({ html, url }) => (await import('./reader-markdown.mjs')).articleFromHtml(html, url),
  // A page sent from a browser (2026-11-30): snapshots recognised, their toolbars removed first.
  page: async ({ html, url }) => (await import('./reader-markdown.mjs')).pageArticle(html, url),
  // { bytes } -> { markdown, title, pages }
  pdfText: async ({ bytes }) => (await import('./reader-pdf.mjs')).pdfToMarkdown(bytes),
  pdfStructure: async ({ bytes, starts, markdown, engine }) => (await import('./reader-pdf.mjs')).pdfStructure(bytes, starts, markdown, engine),
  epub: async ({ bytes }) => (await import('./reader-epub.mjs')).epubToMarkdown(bytes),
  findInDocument: async ({ text, structure, words }) => (await import('./reader-structure.mjs')).findInDocument(text, structure, words),
  // { bytes, from, to } -> { pictures: [{ page, png }], pages }
  pdfPages: async ({ bytes, from, to }) => (await import('./reader-pdf.mjs')).renderPdfPages(bytes, { from, to }),
  pdfPageCount: async ({ bytes }) => (await import('./reader-pdf.mjs')).pdfPageCount(bytes),
};

export class WorkerTaskError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// Runs TASKS[kind](payload) in a new worker. Rejects with WorkerTaskError: the task's own short
// reason (PdfError codes), 'timeout', or 'conversion failed' for anything else.
export function runInWorker(kind, payload, { timeoutMs = 120_000, memoryMb = 1536 } = {}) {
  if (!Object.hasOwn(TASKS, kind)) return Promise.reject(new WorkerTaskError('conversion failed'));
  const message = { ...payload };
  const transfer = [];
  if (payload.bytes) {
    // A copy with its own buffer: a Node Buffer may be a slice of a shared pool, which cannot move.
    message.bytes = new Uint8Array(payload.bytes);
    transfer.push(message.bytes.buffer);
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { hudDeskReaderTask: kind }, resourceLimits: { maxOldGenerationSizeMb: memoryMb },
      stdout: true, stderr: true,
    });
    // Library warnings printed inside the worker stay there: they can quote document content.
    worker.stdout.resume();
    worker.stderr.resume();
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate().catch(() => {});
      if (error) reject(error);
      else resolve(value);
    };
    const timer = setTimeout(() => finish(new WorkerTaskError('timeout')), timeoutMs);
    worker.once('message', reply => finish(reply.error ? new WorkerTaskError(reply.error) : null, reply.result));
    worker.once('error', () => finish(new WorkerTaskError('conversion failed')));
    worker.once('exit', () => finish(new WorkerTaskError('conversion failed')));
    worker.postMessage(message, transfer);
  });
}

if (!isMainThread && workerData?.hudDeskReaderTask) {
  parentPort.once('message', async payload => {
    try {
      const result = await TASKS[workerData.hudDeskReaderTask](payload);
      const transfer = (result?.pictures ?? []).map(picture => picture.png.buffer);
      parentPort.postMessage({ result }, transfer);
    } catch (error) {
      // Only fixed conversion reasons travel back. Other errors could quote the document.
      parentPort.postMessage({ error: ['PdfError', 'EpubError'].includes(error?.constructor?.name) ? error.code : 'conversion failed' });
    }
  });
}

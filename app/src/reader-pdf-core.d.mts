// Types for reader-pdf-core.mjs (a PDF's text layer as the Reader's Markdown; shared by the bridge and the app).
export class PdfError extends Error { code: string; constructor(code: string); }
export type PdfLine = { y: number; x: number; size: number; text: string; end: number; chars: number };
export function pageLines(items: unknown[]): PdfLine[];
export function linesToMarkdown(pages: PdfLine[][], pageStarts?: number[]): string;
export function usableTitle(value: unknown): string;
export function pdfNavigation(doc: unknown, starts: number[], annotations: unknown[]): Promise<{
  pages: number[]; contents: { title: string; level: number; offset: number }[]; links: { title?: string; offset: number; target: number }[];
}>;
export function pdfTextLayer(doc: unknown, progress?: (done: number, total: number) => void): Promise<{
  markdown: string; title: string; pages: number; starts: number[]; annotations: unknown[]; lines: PdfLine[][];
}>;

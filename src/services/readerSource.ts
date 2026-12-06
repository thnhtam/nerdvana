// Nguồn nội dung cho phòng đọc: PDF (PDF.js) hoặc EPUB (đã chia trang). Phần còn lại của phòng đọc dùng chung.
import type { PDFDocumentProxy } from './pdfService';
import { openPdf, closePdf } from './pdfService';
import { openEpub, EPUB_PAGE, type OpenEpub } from './epubService';
import type { BookFormat } from '../database/db';

export interface PageSize { w: number; h: number }

export type ReaderSource =
  | { kind: 'pdf'; doc: PDFDocumentProxy; count: number; sizes: PageSize[]; close(): void }
  | { kind: 'epub'; epub: OpenEpub; count: number; sizes: PageSize[]; close(): void };

export async function openSource(format: BookFormat, data: ArrayBuffer): Promise<ReaderSource> {
  if (format === 'epub') {
    const epub = await openEpub(new Uint8Array(data));
    return { kind: 'epub', epub, count: epub.pages.length, sizes: epub.pages.map(() => ({ w: EPUB_PAGE.w, h: EPUB_PAGE.h })), close: () => epub.close() };
  }
  const doc = await openPdf(data);
  const sizes: PageSize[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const v = (await doc.getPage(i)).getViewport({ scale: 1 });
    sizes.push({ w: v.width, h: v.height });
  }
  return { kind: 'pdf', doc, count: doc.numPages, sizes, close: () => { closePdf(doc); } };
}

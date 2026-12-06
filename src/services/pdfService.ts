// Mọi việc với PDF.js: mở tài liệu, render trang, tạo ảnh bìa, kiểm tra lớp văn bản.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export type { PDFDocumentProxy, PDFPageProxy };

export class PdfError extends Error {
  constructor(public kind: 'not-pdf' | 'password' | 'broken', message: string) { super(message); }
}

export async function openPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const bytes = new Uint8Array(data);
  const head = new TextDecoder().decode(bytes.subarray(0, 1024));
  if (!head.includes('%PDF')) throw new PdfError('not-pdf', 'Tệp không phải PDF.');
  try {
    // Truyền bản sao vì PDF.js chuyển quyền sở hữu buffer sang worker.
    return await pdfjs.getDocument({ data: bytes.slice(), enableXfa: false }).promise;
  } catch (e) {
    if ((e as Error)?.name === 'PasswordException') throw new PdfError('password', 'PDF có mật khẩu: bản này chưa hỗ trợ.');
    throw new PdfError('broken', 'Không đọc được PDF (tệp có thể bị hỏng).');
  }
}

export async function renderPage(page: PDFPageProxy, canvas: HTMLCanvasElement, cssWidth: number, resolution: number) {
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: (cssWidth / base.width) * resolution });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const task = page.render({ canvas, viewport: vp });
  return task;
}

export async function makeCover(doc: PDFDocumentProxy, width = 300): Promise<Blob> {
  const page = await doc.getPage(1);
  const canvas = document.createElement('canvas');
  await (await renderPage(page, canvas, width, 1)).promise;
  return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Không tạo được ảnh bìa'))), 'image/jpeg', 0.85));
}

/** Có lớp văn bản không: xem vài trang đầu có chữ nào không. */
export async function detectTextLayer(doc: PDFDocumentProxy, pagesToCheck = 3): Promise<boolean> {
  for (let i = 1; i <= Math.min(pagesToCheck, doc.numPages); i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    if (tc.items.some(it => 'str' in it && it.str.trim().length > 0)) return true;
  }
  return false;
}

export async function getTitle(doc: PDFDocumentProxy, fileName: string): Promise<string> {
  try {
    const { info } = await doc.getMetadata();
    const t = (info as { Title?: string })?.Title?.trim();
    if (t && !/^untitled$/i.test(t)) return t;
  } catch { /* không có metadata thì dùng tên tệp */ }
  return fileName.replace(/\.pdf$/i, '');
}

/** Đóng tài liệu và giải phóng worker. */
export const closePdf = (doc: PDFDocumentProxy) => doc.loadingTask.destroy();

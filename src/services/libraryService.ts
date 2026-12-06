// Quản lý thư viện: nạp PDF/EPUB thành sách, xóa sách kèm dữ liệu liên quan.
import { db, type Book } from '../database/db';
import { openPdf, makeCover, detectTextLayer, getTitle, closePdf, PdfError } from './pdfService';
import { openEpub, makeEpubCover, EpubError } from './epubService';

export interface AddResult { added: Book[]; errors: { file: string; message: string }[] }

export const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export const isEpub = (f: File) => f.type === 'application/epub+zip' || /\.epub$/i.test(f.name);
export const ACCEPT = 'application/pdf,.pdf,application/epub+zip,.epub';

const PER_FILE_TIMEOUT_MS = 120_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((res, rej) => {
    const id = setTimeout(() => rej(new Error('timeout')), ms);
    p.then(v => { clearTimeout(id); res(v); }, e => { clearTimeout(id); rej(e); });
  });
}

/** Lý do dễ hiểu cho người dùng, kèm tên lỗi gốc để dễ dò. */
export function explainError(e: unknown): string {
  if (e instanceof PdfError || e instanceof EpubError) return e.message;
  const err = e as { name?: string; message?: string; inner?: { name?: string } };
  const name = err?.inner?.name ?? err?.name ?? '';
  if (name === 'QuotaExceededError' || /quota/i.test(err?.message ?? '')) return 'Bộ nhớ trình duyệt đã đầy. Hãy xóa bớt sách, hoặc thoát chế độ ẩn danh.';
  if (err?.message === 'timeout') return 'Xử lý quá lâu nên đã dừng (tệp có thể quá lớn).';
  if (name === 'NotReadableError') return 'Trình duyệt không đọc được tệp (tệp có thể đang ở trên mạng, chưa tải về máy).';
  if (name === 'InvalidStateError' || name === 'UnknownError' || name === 'DatabaseClosedError' || name === 'OpenFailedError')
    return `Bộ nhớ của trình duyệt đang lỗi (${name}). Hãy tải lại trang rồi thử lại.`;
  return `Không nạp được tệp này${name ? ` (${name})` : ''}.`;
}

async function bookFromPdf(file: File, data: ArrayBuffer): Promise<Book> {
  const doc = await openPdf(data);
  try {
    return {
      id: crypto.randomUUID(), title: await getTitle(doc, file.name), fileName: file.name, format: 'pdf', size: file.size,
      cover: await makeCover(doc), pageCount: doc.numPages, lastPage: 1, zoom: 1,
      hasTextLayer: await detectTextLayer(doc), createdAt: Date.now(), lastOpenedAt: null,
    };
  } finally { await closePdf(doc); }
}

async function bookFromEpub(file: File, data: ArrayBuffer): Promise<Book> {
  const ep = await openEpub(new Uint8Array(data));
  try {
    const title = ep.title || file.name.replace(/\.epub$/i, '');
    return {
      id: crypto.randomUUID(), title, fileName: file.name, format: 'epub', size: file.size,
      cover: await makeEpubCover(ep, title), pageCount: ep.pages.length, lastPage: 1, zoom: 1,
      hasTextLayer: true, createdAt: Date.now(), lastOpenedAt: null,
    };
  } finally { ep.close(); }
}

export async function addBookFiles(files: File[], onProgress?: (done: number, total: number) => void): Promise<AddResult> {
  const result: AddResult = { added: [], errors: [] };
  await requestPersistentStorage();
  let done = 0;
  for (const file of files) {
    try {
      if (!isPdf(file) && !isEpub(file)) throw new PdfError('not-pdf', 'Chỉ nhận tệp PDF hoặc EPUB.');
      const free = await storageFree();
      if (free !== null && file.size * 1.2 > free) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      const book = await withTimeout((async () => {
        const data = await file.arrayBuffer();
        const b = isEpub(file) ? await bookFromEpub(file, data) : await bookFromPdf(file, data);
        const type = isEpub(file) ? 'application/epub+zip' : 'application/pdf';
        await db.transaction('rw', [db.books, db.files], async () => {
          await db.files.put({ id: b.id, data: new Blob([data], { type }) });
          await db.books.add(b);
        });
        return b;
      })(), PER_FILE_TIMEOUT_MS);
      result.added.push(book);
    } catch (e) {
      console.error('Nạp tệp lỗi:', file.name, e);
      result.errors.push({ file: file.name, message: explainError(e) });
    }
    onProgress?.(++done, files.length);
  }
  return result;
}

/** Xóa sách, tệp gốc và mọi highlight, bookmark của nó trong cùng một giao dịch. */
export async function deleteBook(id: string) {
  await db.transaction('rw', [db.books, db.files, db.bookmarks, db.highlights], async () => {
    await db.bookmarks.where('bookId').equals(id).delete();
    await db.highlights.where('bookId').equals(id).delete();
    await db.files.delete(id);
    await db.books.delete(id);
  });
}

export async function requestPersistentStorage() {
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* bỏ qua */ }
}

async function storageFree(): Promise<number | null> {
  const u = await storageUsage();
  return u && u.quota > 0 ? u.quota - u.used : null;
}

export async function storageUsage(): Promise<{ used: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate();
    return e ? { used: e.usage ?? 0, quota: e.quota ?? 0 } : null;
  } catch { return null; }
}

export const formatBytes = (n: number) =>
  n < 1024 ** 2 ? `${(n / 1024).toFixed(0)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(1)} GB`;

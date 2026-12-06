// Đệm kết quả render theo trang: lật trang không phải vẽ lại, và hiệu ứng lật có sẵn ảnh trang kế tiếp.
import { renderPage, type PDFDocumentProxy } from './pdfService';

const MAX = 24;
const cache = new Map<string, Promise<HTMLCanvasElement>>();

const keyOf = (doc: PDFDocumentProxy, page: number, width: number, res: number) =>
  `${doc.fingerprints[0]}:${page}:${Math.round(width)}:${res.toFixed(2)}`;

export function getPageBitmap(doc: PDFDocumentProxy, page: number, width: number, res: number): Promise<HTMLCanvasElement> {
  const key = keyOf(doc, page, width, res);
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }     // đưa lên đầu (LRU)
  const p = (async () => {
    const pg = await doc.getPage(page);
    const c = document.createElement('canvas');
    await (await renderPage(pg, c, width, res)).promise;
    return c;
  })();
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  while (cache.size > MAX) cache.delete(cache.keys().next().value!);
  return p;
}

export function peekPageBitmap(doc: PDFDocumentProxy, page: number, width: number, res: number) {
  return cache.has(keyOf(doc, page, width, res));
}

export function clearPageCache() { cache.clear(); }

// Đọc sách EPUB: giải nén, lấy mục lục đọc (spine), làm sạch HTML, rồi chia thành các trang cố định
// bằng CSS nhiều cột. Mỗi trang EPUB có cùng kích thước logic nên dùng chung được với lật trang, zoom, highlight.
import { unzipSync, strFromU8 } from 'fflate';

export const EPUB_PAGE = { w: 600, h: 860, pad: 48 };
const COL_W = EPUB_PAGE.w - EPUB_PAGE.pad * 2;
const COL_H = EPUB_PAGE.h - EPUB_PAGE.pad * 2;
const GAP = EPUB_PAGE.pad * 2;

export class EpubError extends Error {}

interface RawEpub {
  title: string;
  author: string;
  coverPath: string | null;
  chapters: { path: string; xml: string }[];
  files: Record<string, Uint8Array>;
}

export interface OpenEpub {
  title: string;
  chapters: string[];                       // HTML đã làm sạch, ảnh trỏ tới blob URL
  pages: { chapter: number; col: number }[];
  coverUrl: string | null;
  close(): void;
}

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

function resolvePath(base: string, rel: string): string {
  const clean = decodeURIComponent(rel.split('#')[0].split('?')[0]);
  const parts = (clean.startsWith('/') ? [] : base.split('/').slice(0, -1)).concat(clean.split('/'));
  const out: string[] = [];
  for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
  return out.join('/');
}

function parseXml(text: string, type: DOMParserSupportedType = 'application/xml'): Document {
  const doc = new DOMParser().parseFromString(text, type);
  if (doc.getElementsByTagName('parsererror').length && type !== 'text/html') return new DOMParser().parseFromString(text, 'text/html');
  return doc;
}

const byLocal = (root: Document | Element, name: string) => [...root.getElementsByTagName('*')].filter(e => e.localName === name);

export function readEpub(data: Uint8Array): RawEpub {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(data); } catch { throw new EpubError('Tệp EPUB bị hỏng (không giải nén được).'); }
  const container = files['META-INF/container.xml'];
  if (!container) throw new EpubError('Không phải EPUB hợp lệ (thiếu container.xml).');
  const opfPath = byLocal(parseXml(strFromU8(container)), 'rootfile')[0]?.getAttribute('full-path');
  if (!opfPath || !files[opfPath]) throw new EpubError('Không phải EPUB hợp lệ (thiếu tệp OPF).');
  if (files['META-INF/encryption.xml'] && strFromU8(files['META-INF/encryption.xml']).includes('EncryptedData')
      && !strFromU8(files['META-INF/encryption.xml']).includes('http://www.idpf.org/2008/embedding')) {
    throw new EpubError('EPUB có khóa bản quyền (DRM), không mở được.');
  }
  const opf = parseXml(strFromU8(files[opfPath]));
  const manifest = new Map<string, { href: string; type: string; props: string }>();
  for (const it of byLocal(opf, 'item')) {
    manifest.set(it.getAttribute('id') ?? '', {
      href: resolvePath(opfPath, it.getAttribute('href') ?? ''), type: it.getAttribute('media-type') ?? '', props: it.getAttribute('properties') ?? '',
    });
  }
  const chapters = byLocal(opf, 'itemref')
    .filter(r => r.getAttribute('linear') !== 'no')
    .map(r => manifest.get(r.getAttribute('idref') ?? ''))
    .filter((m): m is NonNullable<typeof m> => !!m && /x?html/.test(m.type) && !!files[m.href])
    .map(m => ({ path: m.href, xml: strFromU8(files[m.href]) }));
  if (!chapters.length) throw new EpubError('EPUB không có nội dung đọc được.');
  const title = byLocal(opf, 'title')[0]?.textContent?.trim() || '';
  const author = byLocal(opf, 'creator')[0]?.textContent?.trim() || '';
  let coverPath: string | null = [...manifest.values()].find(m => m.props.split(/\s+/).includes('cover-image'))?.href ?? null;
  if (!coverPath) {
    const id = byLocal(opf, 'meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content');
    coverPath = (id && manifest.get(id)?.href) || null;
  }
  return { title, author, coverPath: coverPath && files[coverPath] ? coverPath : null, chapters, files };
}

// ---------- Làm sạch HTML: chỉ giữ thẻ trình bày, bỏ script, sự kiện, liên kết, kiểu ngoài ----------
const KEEP = new Set(['p', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'em', 'strong', 'b', 'i', 'u', 's', 'sub', 'sup', 'br', 'hr',
  'blockquote', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'img', 'figure',
  'figcaption', 'pre', 'code', 'section', 'article', 'aside', 'header', 'footer', 'small', 'big', 'cite', 'q', 'abbr', 'ruby', 'rt', 'rp',
  'center', 'mark', 'del', 'ins', 'var', 'kbd', 'samp', 'time', 'main', 'a']);
const DROP = new Set(['script', 'style', 'link', 'meta', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea',
  'audio', 'video', 'canvas', 'template', 'noscript', 'head', 'title', 'math', 'frame', 'frameset', 'base', 'applet']);
const KEEP_ATTR = new Set(['alt', 'colspan', 'rowspan', 'lang', 'dir']);

export function sanitizeChapter(xml: string, path: string, urlFor: (zipPath: string) => string | null): string {
  const doc = parseXml(xml, 'application/xhtml+xml');
  const body = doc.getElementsByTagName('body')[0] ?? doc.documentElement;
  const out = document.createElement('div');

  const walk = (src: Node, dst: Node) => {
    for (const n of [...src.childNodes]) {
      if (n.nodeType === Node.TEXT_NODE) { dst.appendChild(document.createTextNode(n.textContent ?? '')); continue; }
      if (n.nodeType !== Node.ELEMENT_NODE) continue;
      const el = n as Element; const tag = el.localName.toLowerCase();
      if (DROP.has(tag)) continue;
      if (tag === 'svg') {   // bìa thường là <svg><image href=...>: đổi thành <img>
        const im = byLocal(el, 'image')[0];
        const href = im?.getAttribute('href') ?? im?.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
        const url = href ? urlFor(resolvePath(path, href)) : null;
        if (url) { const img = document.createElement('img'); img.src = url; img.className = 'epub-fullimg'; dst.appendChild(img); }
        continue;
      }
      if (!KEEP.has(tag)) { walk(el, dst); continue; }           // thẻ lạ: giữ chữ bên trong
      const ne = document.createElement(tag === 'a' ? 'span' : tag);
      for (const a of [...el.attributes]) if (KEEP_ATTR.has(a.name)) ne.setAttribute(a.name, a.value);
      if (tag === 'img') {
        const url = urlFor(resolvePath(path, el.getAttribute('src') ?? ''));
        if (!url) continue;
        ne.setAttribute('src', url);
      }
      const align = (el.getAttribute('style') ?? '').match(/text-align\s*:\s*(center|right|justify|left)/i);
      if (align) (ne as HTMLElement).style.textAlign = align[1];
      if (el.getAttribute('class')?.match(/center/i)) (ne as HTMLElement).style.textAlign = 'center';
      walk(el, ne);
      dst.appendChild(ne);
    }
  };
  walk(body, out);
  return out.innerHTML;
}

// ---------- Chia trang ----------
export const EPUB_FLOW_STYLE: Partial<CSSStyleDeclaration> = {
  width: `${COL_W}px`, height: `${COL_H}px`, columnWidth: `${COL_W}px`, columnGap: `${GAP}px`, columnFill: 'auto',
};
export const EPUB_STEP = COL_W + GAP;

function makeFlow(html: string): HTMLDivElement {
  const flow = document.createElement('div');
  flow.className = 'epubText';
  Object.assign(flow.style, EPUB_FLOW_STYLE);
  flow.innerHTML = html;
  return flow;
}

async function paginate(chapters: string[]): Promise<{ chapter: number; col: number }[]> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none;';
  document.body.appendChild(host);
  const pages: { chapter: number; col: number }[] = [];
  try {
    for (let c = 0; c < chapters.length; c++) {
      const flow = makeFlow(chapters[c]);
      host.replaceChildren(flow);
      await Promise.all([...flow.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
      const text = flow.textContent?.trim() ?? '';
      if (!text && !flow.querySelector('img')) continue;              // chương rỗng
      const cols = Math.max(1, Math.round((flow.scrollWidth + GAP) / EPUB_STEP));
      for (let i = 0; i < cols; i++) pages.push({ chapter: c, col: i });
      if (c % 5 === 4) await new Promise(r => setTimeout(r));          // nhường luồng cho giao diện
    }
  } finally { host.remove(); }
  return pages;
}

/** Mở EPUB để đọc: tạo blob URL cho ảnh, làm sạch các chương, chia trang. Nhớ gọi close() khi xong. */
export async function openEpub(data: Uint8Array): Promise<OpenEpub> {
  const raw = readEpub(data);
  const urls = new Map<string, string>();
  const urlFor = (p: string) => {
    if (urls.has(p)) return urls.get(p)!;
    const bytes = raw.files[p]; if (!bytes) return null;
    const ext = p.split('.').pop()?.toLowerCase() ?? '';
    if (!MIME[ext]) return null;
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME[ext] }));
    urls.set(p, u); return u;
  };
  const chapters = raw.chapters.map(ch => sanitizeChapter(ch.xml, ch.path, urlFor));
  const pages = await paginate(chapters);
  if (!pages.length) { urls.forEach(u => URL.revokeObjectURL(u)); throw new EpubError('EPUB không có nội dung đọc được.'); }
  return {
    title: raw.title,
    chapters, pages,
    coverUrl: raw.coverPath ? urlFor(raw.coverPath) : null,
    close: () => urls.forEach(u => URL.revokeObjectURL(u)),
  };
}

/** Ảnh bìa nhỏ cho giá sách: ảnh bìa của EPUB, hoặc tự vẽ bìa có tên sách. */
export async function makeEpubCover(book: OpenEpub, title: string): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = 300; c.height = 430;
  const ctx = c.getContext('2d')!;
  let drawn = false;
  if (book.coverUrl) {
    try {
      const img = new Image(); img.src = book.coverUrl; await img.decode();
      const s = Math.max(c.width / img.width, c.height / img.height);
      ctx.drawImage(img, (c.width - img.width * s) / 2, (c.height - img.height * s) / 2, img.width * s, img.height * s);
      drawn = true;
    } catch { /* vẽ bìa chữ */ }
  }
  if (!drawn) {
    const g = ctx.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#3a2f4a'); g.addColorStop(1, '#1d1b19');
    ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#e8a33d'; ctx.fillRect(24, 40, 4, 120);
    ctx.fillStyle = '#f2ede6'; ctx.font = 'bold 26px Georgia, serif';
    const words = title.split(/\s+/); let line = ''; let y = 70;
    for (const w of words) {
      if (ctx.measureText(line + w).width > 230 && line) { ctx.fillText(line.trim(), 40, y); y += 34; line = ''; }
      line += w + ' ';
    }
    ctx.fillText(line.trim(), 40, y);
    ctx.font = '14px system-ui'; ctx.fillStyle = '#a59d93'; ctx.fillText('EPUB', 40, c.height - 30);
  }
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('cover'))), 'image/jpeg', 0.85));
}

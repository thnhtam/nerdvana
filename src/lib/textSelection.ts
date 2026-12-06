// Chọn văn bản trên lớp văn bản của PDF.js và chuyển vùng chọn thành highlight (toạ độ theo tỉ lệ trang 0–1).
// Dùng cho cả chuột (vùng chọn sẵn có của trình duyệt) lẫn cử chỉ (tự dựng vùng chọn từ toạ độ con trỏ ảo).

export interface PageRects { page: number; text: string; rects: { x: number; y: number; w: number; h: number }[] }

const WORD = /[\p{L}\p{N}_'’-]/u;

interface Caret { node: Text; offset: number }

/** Vị trí ký tự dưới một điểm màn hình, chỉ nhận nếu nằm trong lớp văn bản. */
export function caretAt(x: number, y: number): Caret | null {
  const d = document as Document & { caretRangeFromPoint?(x: number, y: number): Range | null };
  let node: Node | null = null; let offset = 0;
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    if (p) { node = p.offsetNode; offset = p.offset; }
  } else if (d.caretRangeFromPoint) {
    const r = d.caretRangeFromPoint(x, y);
    if (r) { node = r.startContainer; offset = r.startOffset; }
  }
  if (!node) return null;
  if (node.nodeType !== Node.TEXT_NODE) {
    // Rơi vào khoảng trống giữa các span: lấy span gần nhất trong cùng trang
    const el = (node as Element).closest?.('.textLayer');
    if (!el) return null;   // EPUB: con trỏ thường rơi đúng vào chữ; ngoài chữ thì bỏ qua
    const span = nearestSpan(el, x, y);
    if (!span?.firstChild) return null;
    const r = span.getBoundingClientRect();
    const t = span.firstChild as Text;
    return { node: t, offset: x <= r.left ? 0 : x >= r.right ? t.length : Math.round(((x - r.left) / r.width) * t.length) };
  }
  if (!(node.parentElement?.closest('.textLayer, .epubText'))) return null;
  return { node: node as Text, offset };
}

function nearestSpan(layer: Element, x: number, y: number): Element | null {
  let best: Element | null = null; let bestD = Infinity;
  for (const s of layer.querySelectorAll('span')) {
    if (!s.firstChild || s.firstChild.nodeType !== Node.TEXT_NODE) continue;
    const r = s.getBoundingClientRect();
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    const dd = dy * 4 + dx;                       // ưu tiên cùng dòng
    if (dd < bestD) { bestD = dd; best = s; }
  }
  return best;
}

/** Nới vị trí ra ranh giới từ: về đầu từ (dir = -1) hoặc cuối từ (dir = 1). Chịu được tay rung. */
export function snapToWord(c: Caret, dir: -1 | 1): Caret {
  const s = c.node.data; let i = c.offset;
  if (dir < 0) { while (i > 0 && WORD.test(s[i - 1])) i--; }
  else { while (i < s.length && WORD.test(s[i])) i++; }
  return { node: c.node, offset: i };
}

const pageOf = (n: Node) => n.parentElement?.closest('[data-page-view]') ?? null;

/** Dựng vùng chọn từ điểm bắt đầu tới điểm hiện tại (bám theo từ), giữ trong cùng một trang. */
export function selectBetween(anchor: Caret, x: number, y: number): boolean {
  const focus = caretAt(x, y);
  if (!focus || pageOf(focus.node) !== pageOf(anchor.node)) return false;
  const r = document.createRange();
  r.setStart(anchor.node, anchor.offset); r.setEnd(focus.node, focus.offset);
  const backwards = r.collapsed && !(anchor.node === focus.node && anchor.offset === focus.offset);
  const [a, b] = backwards ? [snapToWord(focus, -1), snapToWord(anchor, 1)] : [snapToWord(anchor, -1), snapToWord(focus, 1)];
  const sel = getSelection(); if (!sel) return false;
  sel.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
  return true;
}

/** Chuyển vùng chọn hiện tại thành các hình chữ nhật theo tỉ lệ trang, nhóm theo trang. */
export function selectionToPageRects(sel: Selection | null): PageRects[] {
  if (!sel || sel.isCollapsed || !sel.rangeCount) return [];
  const range = sel.getRangeAt(0);
  const groups = new Map<Element, PageRects>();
  for (const r of range.getClientRects()) {
    if (r.width < 1 || r.height < 1) continue;
    const el = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).find(e => e.hasAttribute('data-page-view'));
    if (!el) continue;
    const pr = el.getBoundingClientRect();
    const g = groups.get(el) ?? { page: Number(el.getAttribute('data-page-view')), text: '', rects: [] };
    g.rects.push({ x: (r.left - pr.left) / pr.width, y: (r.top - pr.top) / pr.height, w: r.width / pr.width, h: r.height / pr.height });
    groups.set(el, g);
  }
  const text = sel.toString().trim();
  return [...groups.values()].map(g => ({ ...g, text, rects: mergeRects(g.rects) }));
}

/** Gộp các hình chữ nhật chồng nhau trên cùng một dòng để highlight liền mạch. */
export function mergeRects(rects: PageRects['rects']): PageRects['rects'] {
  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: PageRects['rects'] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    const sameLine = last && Math.abs(last.y + last.h / 2 - (r.y + r.h / 2)) < Math.min(last.h, r.h) * 0.5;
    if (last && sameLine && r.x <= last.x + last.w + 0.01) {
      const x = Math.min(last.x, r.x), y = Math.min(last.y, r.y);
      last.w = Math.max(last.x + last.w, r.x + r.w) - x; last.h = Math.max(last.y + last.h, r.y + r.h) - y;
      last.x = x; last.y = y;
    } else out.push({ ...r });
  }
  return out;
}

/** Nới vùng chọn (của chuột) ra trọn từ ở hai đầu. */
export function snapSelectionToWords(sel: Selection | null) {
  if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const r = sel.getRangeAt(0);
  if (r.startContainer.nodeType !== Node.TEXT_NODE || r.endContainer.nodeType !== Node.TEXT_NODE) return;
  const a = snapToWord({ node: r.startContainer as Text, offset: r.startOffset }, -1);
  const b = snapToWord({ node: r.endContainer as Text, offset: r.endOffset }, 1);
  sel.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
}

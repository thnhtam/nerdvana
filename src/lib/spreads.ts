// Bố cục trang.
// - Hai trang ("double"): như sách thật. Bìa (trang 1) nằm ở nửa phải, nửa trái trống;
//   sau đó các cặp (2,3), (4,5)... Lật một tờ giấy = sang cặp kế tiếp.
// - Một trang ("single"): mỗi lần lật đúng một trang.
// "Trang hiện tại" là trang đầu tiên có nội dung của cặp đang mở.

export type PageLayout = 'double' | 'single';
export type Slot = number | null;   // null = nửa trống (bên trái bìa, bên phải trang cuối)

export function slotsOf(page: number, count: number, layout: PageLayout): Slot[] {
  const p = Math.max(1, Math.min(count, page));
  if (layout === 'single') return [p];
  if (p <= 1) return [null, 1];
  const left = p % 2 === 0 ? p : p - 1;
  return [left, left + 1 <= count ? left + 1 : null];
}

export const visiblePages = (page: number, count: number, layout: PageLayout) =>
  slotsOf(page, count, layout).filter((s): s is number => s !== null);

export const startOf = (page: number, count: number, layout: PageLayout) => visiblePages(page, count, layout)[0];

export function nextOf(page: number, count: number, layout: PageLayout): number {
  const v = visiblePages(page, count, layout);
  const n = v[v.length - 1] + 1;
  return n > count ? startOf(page, count, layout) : startOf(n, count, layout);
}

export function prevOf(page: number, count: number, layout: PageLayout): number {
  const s = startOf(page, count, layout);
  if (s <= 1) return 1;
  return layout === 'single' ? s - 1 : s === 2 ? 1 : s - 2;
}

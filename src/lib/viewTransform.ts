// Toán của zoom và pan, tách riêng để test được.
// Nội dung (hai trang sách) có kích thước contentW × contentH ở mức zoom 1 (vừa khít khung nhìn).
// Hiển thị bằng CSS: translate(tx, ty) scale(s), transform-origin ở góc trên trái.

export interface View { s: number; tx: number; ty: number }
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;

export const clampZoom = (s: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s));

/**
 * Giới hạn pan: khối nội dung được lệch khỏi mép khung tối đa bằng đúng lề của nó ở 100%.
 * Ở 100% điều này tự căn giữa; khi zoom thì điểm dưới con trỏ giữ được đứng yên mà không lộ vùng trống lớn.
 */
export function clampPan(v: View, contentW: number, contentH: number, viewW: number, viewH: number): View {
  const fit = (t: number, base: number, view: number) => {
    const margin = Math.max(0, (view - base) / 2);
    const lo = view - base * v.s - margin, hi = margin;
    return lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, t));
  };
  return { s: v.s, tx: fit(v.tx, contentW, viewW), ty: fit(v.ty, contentH, viewH) };
}

/**
 * Đổi mức zoom sao cho điểm nội dung đang nằm dưới (ax, ay) — toạ độ trong khung nhìn — đứng yên.
 * Điểm nội dung c dưới con trỏ: a = t + c·s  =>  c = (a − t)/s. Muốn a giữ nguyên với s': t' = a − c·s'.
 */
export function zoomAt(v: View, newScale: number, ax: number, ay: number): View {
  const s2 = clampZoom(newScale);
  const k = s2 / v.s;
  return { s: s2, tx: ax - (ax - v.tx) * k, ty: ay - (ay - v.ty) * k };
}

/** Tốc độ pan khi con trỏ gần mép: 0 ở ngoài vùng mép, tăng dần (bình phương) khi càng sát mép. */
export function edgeSpeed(pos: number, size: number, margin = 0.12, maxSpeed = 900): number {
  const m = size * margin;
  if (pos < m) return maxSpeed * Math.pow(1 - pos / m, 2);            // dương: nội dung trôi về phía +
  if (pos > size - m) return -maxSpeed * Math.pow(1 - (size - pos) / m, 2);
  return 0;
}

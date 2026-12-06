// Trang trí Giáng sinh: khung dây lá thông quanh màn hình + tuyết rơi ở nền.
//
// - Tuyết vẽ trên canvas nằm SAU nội dung (z-index âm): trang sách đục nên tuyết chỉ hiện ở khoảng trống.
// - Dây lá thông nằm trong dải viền (nội dung app được thụt vào bằng padding), nên khi đứng yên không che trang sách.
//   Canvas dây không bắt sự kiện; chỉ khi bấm chuột (hoặc khép chữ V bằng cử chỉ) sát dây mới "nắm" dây để kéo.
// - Dây là chuỗi điểm Verlet: lò xo giữa các điểm kề nhau (co giãn được), lò xo kéo về chỗ cũ, móc treo cố định.
//   Vị trí móc treo, độ dài và độ lượn từng đoạn ngẫu nhiên mỗi lần tải trang cho tự nhiên.
// - Mọi chi tiết (cụm lá, quả châu, nơ, quả thông, đèn, bông tuyết) được vẽ sẵn thành ảnh nhỏ một lần.
//   Khi dây đứng yên thì không vẽ lại dây; chỉ đèn (~6 lần/giây) và tuyết (~24 khung/giây) chuyển động,
//   để nhường máy cho nhận diện tay. Khi đang kéo thì vẽ đầy đủ 60 khung/giây.
import { useEffect, useRef } from 'react';
import { usePrefs } from '../../lib/prefs';
import { VCURSOR_EVENT } from './SparkleTrail';

/** Sự kiện con trỏ cử chỉ gửi khi khép chữ V và kéo: start (dây "nhận" bằng preventDefault), move, end. */
export const VGRAB_EVENT = 'nerdvana:vgrab';
export interface VGrabDetail { phase: 'start' | 'move' | 'end'; x: number; y: number }

const MOUSE_GRAB_R = 1.1;                     // bán kính nắm (nhân với độ dày dây) cho chuột
const HAND_GRAB_R = 2.4;                      // con trỏ tay kém chính xác hơn nên vùng nắm rộng hơn
const MAX_PULL = 280;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Số ngẫu nhiên có hạt giống: hình vẽ sẵn (lá, bông tuyết) ổn định giữa các lần tải. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

function sprite(size: number, dpr: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(size * dpr);
  const ctx = c.getContext('2d')!; ctx.scale(dpr, dpr); draw(ctx, size);
  c.dataset.size = String(size);                                  // kích thước hiển thị (không phụ thuộc độ phân giải vẽ)
  return c;
}

// ---------- Các chi tiết của dây ----------
// Ánh sáng giả định chiếu từ trên-trái. Mỗi chi tiết được vẽ một lần thành ảnh nhỏ (độ phân giải gấp đôi cho mịn).
const HQ = 2;                                                     // vẽ chi tiết ở độ phân giải gấp đôi rồi thu nhỏ
const NEEDLE_TIPS = ['#3f7d45', '#4b8a4c', '#5b9550', '#2f6b4a', '#6a9a48', '#3d7357', '#7aa65a'];
const mix = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

/** Một chùm cành thông: vài cành con nâu, mỗi cành mọc hai hàng lá kim thuôn nhọn, gốc tối, ngọn sáng. */
function pineSprite(R: number, dpr: number, seed: number, layer: 'back' | 'front') {
  const r = rng(seed); const size = R * 3.2;
  return sprite(size, dpr * HQ, (c, s) => {
    const cx = s / 2, cy = s / 2;
    const twigs = layer === 'back' ? 5 : 3;
    const dark = layer === 'back' ? 0.45 : 0;
    for (let k = 0; k < twigs; k++) {
      // cành con hướng ra ngoài từ tâm, hơi cong
      const a = (k / twigs) * Math.PI * 2 + r() * 0.9;
      const len = R * (0.55 + r() * 0.4) * (layer === 'back' ? 1.05 : 0.8);
      const bend = (r() - 0.5) * 0.6;
      const pt = (u: number) => {
        const ang = a + bend * u;
        return { x: cx + Math.cos(ang) * len * u, y: cy + Math.sin(ang) * len * u, ang };
      };
      c.strokeStyle = mix('#5a3d22', '#1a120a', dark); c.lineWidth = R * 0.07; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx, cy); for (let u = 0.1; u <= 1; u += 0.1) { const q = pt(u); c.lineTo(q.x, q.y); } c.stroke();
      // lá kim hai bên cành
      const count = Math.round(14 + r() * 8);
      for (let i = 0; i < count; i++) {
        const u = 0.08 + (i / count) * 0.95;
        const q = pt(u);
        for (const side of [-1, 1]) {
          const na = q.ang + side * (0.55 + r() * 0.5) + (r() - 0.5) * 0.25;
          const nl = R * (0.36 + r() * 0.26) * (1 - u * 0.35);
          const ex = q.x + Math.cos(na) * nl, ey = q.y + Math.sin(na) * nl;
          // lá hướng lên trên (gần nguồn sáng) sáng hơn
          const lit = Math.max(0, -Math.sin(na)) * 0.35 + Math.max(0, -Math.cos(na)) * 0.15;
          const tip = NEEDLE_TIPS[Math.floor(r() * NEEDLE_TIPS.length)];
          const g = c.createLinearGradient(q.x, q.y, ex, ey);
          g.addColorStop(0, mix('#0d2614', '#050d07', dark));
          g.addColorStop(0.55, mix(tip, '#0b1a0e', dark + 0.25 - lit * 0.5));
          g.addColorStop(1, mix(tip, '#e6f2d0', Math.max(0, lit - dark) * 0.6));
          c.fillStyle = g;
          const wdt = R * (0.035 + r() * 0.02);
          const px = -Math.sin(na) * wdt, py = Math.cos(na) * wdt;
          // lá kim thuôn nhọn, hơi cong
          const mx = (q.x + ex) / 2 + px * 1.5 * side, my = (q.y + ey) / 2 + py * 1.5 * side;
          c.beginPath(); c.moveTo(q.x + px, q.y + py); c.quadraticCurveTo(mx + px, my + py, ex, ey);
          c.quadraticCurveTo(mx - px, my - py, q.x - px, q.y - py); c.closePath(); c.fill();
        }
      }
    }
  });
}

/** Bóng đổ mềm của dây xuống nền (vẽ trước, lệch xuống dưới). */
function shadowSprite(R: number, dpr: number) {
  const size = R * 3;
  return sprite(size, dpr, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(0.55, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  });
}

type Finish = 'glass' | 'metal' | 'matte';
/** Quả châu: thân cầu có đổ bóng, phản chiếu khung cửa sổ, viền sáng hắt từ đèn, nắp kim loại có khía + móc. */
function baubleSprite(R: number, dpr: number, base: string, finish: Finish, seed: number) {
  const r = rng(seed);
  const rad = R * 0.5; const size = rad * 2 + R * 0.8;
  return sprite(size, dpr * HQ, (c, s) => {
    const cx = s / 2, cy = s / 2 + R * 0.18;
    // thân
    const g = c.createRadialGradient(cx - rad * 0.4, cy - rad * 0.45, rad * 0.05, cx + rad * 0.1, cy + rad * 0.15, rad * 1.05);
    if (finish === 'metal') {
      g.addColorStop(0, '#fffbe8'); g.addColorStop(0.18, mix(base, '#ffffff', 0.45)); g.addColorStop(0.5, base);
      g.addColorStop(0.8, mix(base, '#000000', 0.55)); g.addColorStop(1, mix(base, '#000000', 0.8));
    } else {
      g.addColorStop(0, mix(base, '#ffffff', finish === 'matte' ? 0.35 : 0.55)); g.addColorStop(0.35, base);
      g.addColorStop(0.85, mix(base, '#000000', 0.6)); g.addColorStop(1, mix(base, '#000000', 0.82));
    }
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.fill();
    if (finish === 'matte') {                                     // nhũ kim tuyến lấm tấm
      for (let i = 0; i < 90; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad * 0.95;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        const lit = 1 - Math.hypot(x - (cx - rad * 0.4), y - (cy - rad * 0.4)) / (rad * 1.8);
        c.fillStyle = `rgba(255,${230 + r() * 25},${180 + r() * 60},${Math.max(0, lit) * 0.8 * r()})`;
        c.fillRect(x, y, 0.6 + r(), 0.6 + r());
      }
    }
    // viền sáng ấm hắt từ đèn ở mép dưới-phải
    c.save(); c.beginPath(); c.arc(cx, cy, rad, 0, Math.PI * 2); c.clip();
    const rim = c.createRadialGradient(cx - rad * 0.3, cy - rad * 0.3, rad * 0.75, cx, cy, rad * 1.02);
    rim.addColorStop(0, 'rgba(255,200,120,0)'); rim.addColorStop(1, `rgba(255,205,130,${finish === 'matte' ? 0.18 : 0.38})`);
    c.fillStyle = rim; c.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    if (finish !== 'matte') {
      // phản chiếu "cửa sổ" cong theo mặt cầu
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.beginPath();
      c.moveTo(cx - rad * 0.62, cy - rad * 0.2);
      c.quadraticCurveTo(cx - rad * 0.6, cy - rad * 0.62, cx - rad * 0.22, cy - rad * 0.72);
      c.lineTo(cx - rad * 0.14, cy - rad * 0.55);
      c.quadraticCurveTo(cx - rad * 0.45, cy - rad * 0.45, cx - rad * 0.48, cy - rad * 0.12);
      c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.95)';                    // điểm phản chiếu gắt
      c.beginPath(); c.arc(cx - rad * 0.3, cy - rad * 0.38, rad * 0.07, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.18)';                    // phản chiếu mờ phía dưới
      c.beginPath(); c.ellipse(cx + rad * 0.25, cy + rad * 0.55, rad * 0.35, rad * 0.12, -0.4, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    // nắp kim loại + móc
    const capW = rad * 0.52, capH = rad * 0.3, capY = cy - rad - capH * 0.55;
    const cg = c.createLinearGradient(cx - capW / 2, 0, cx + capW / 2, 0);
    cg.addColorStop(0, '#6b5a2a'); cg.addColorStop(0.3, '#f6e7a6'); cg.addColorStop(0.55, '#b8963d'); cg.addColorStop(1, '#4a3a16');
    c.fillStyle = cg; c.beginPath(); c.roundRect(cx - capW / 2, capY, capW, capH, capH * 0.25); c.fill();
    c.strokeStyle = 'rgba(60,40,10,0.6)'; c.lineWidth = 0.6;
    for (let i = 1; i < 5; i++) { const x = cx - capW / 2 + (capW * i) / 5; c.beginPath(); c.moveTo(x, capY + 1); c.lineTo(x, capY + capH - 1); c.stroke(); }
    c.strokeStyle = '#a8a8a8'; c.lineWidth = 1;
    c.beginPath(); c.arc(cx, capY - rad * 0.12, rad * 0.14, Math.PI * 0.9, Math.PI * 2.1); c.stroke();
  });
}

/** Nơ satin: hai vòng có nếp gấp sáng tối, nút thắt, hai đuôi cắt chữ V. */
function bowSprite(R: number, dpr: number) {
  const size = R * 3.2;
  return sprite(size, dpr * HQ, (c, s) => {
    const cx = s / 2, cy = s / 2 - R * 0.2, w = R * 1.05, h = R * 0.62;
    const satin = (x0: number, y0: number, x1: number, y1: number) => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#6e0a0e'); g.addColorStop(0.3, '#c8141c'); g.addColorStop(0.5, '#ff5a5a');
      g.addColorStop(0.62, '#d01820'); g.addColorStop(1, '#5a0609');
      return g;
    };
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = R * 0.25; c.shadowOffsetY = R * 0.1;
    for (const d of [-1, 1]) {                                     // đuôi nơ
      c.fillStyle = satin(cx, cy, cx + d * w * 0.6, cy + R * 1.3);
      c.beginPath(); c.moveTo(cx - d * w * 0.05, cy);
      c.bezierCurveTo(cx + d * w * 0.2, cy + R * 0.5, cx + d * w * 0.35, cy + R * 0.9, cx + d * w * 0.6, cy + R * 1.3);
      c.lineTo(cx + d * w * 0.38, cy + R * 1.12); c.lineTo(cx + d * w * 0.22, cy + R * 1.34);
      c.bezierCurveTo(cx + d * w * 0.12, cy + R * 0.9, cx + d * w * 0.05, cy + R * 0.4, cx + d * w * 0.12, cy);
      c.closePath(); c.fill();
    }
    for (const d of [-1, 1]) {                                     // hai vòng nơ
      c.fillStyle = satin(cx, cy - h, cx + d * w * 0.3, cy + h);
      c.beginPath(); c.moveTo(cx, cy);
      c.bezierCurveTo(cx + d * w * 0.35, cy - h * 1.45, cx + d * w * 1.3, cy - h * 1.05, cx + d * w * 1.02, cy - h * 0.05);
      c.bezierCurveTo(cx + d * w * 1.25, cy + h * 0.95, cx + d * w * 0.38, cy + h * 0.9, cx, cy);
      c.fill();
      c.shadowColor = 'transparent';
      c.fillStyle = 'rgba(60,0,4,0.45)';                          // lòng vòng nơ tối
      c.beginPath(); c.ellipse(cx + d * w * 0.55, cy - h * 0.05, w * 0.22, h * 0.32, d * 0.3, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,170,170,0.5)'; c.lineWidth = R * 0.05;   // nếp gấp sáng
      c.beginPath(); c.moveTo(cx + d * w * 0.15, cy - h * 0.3); c.quadraticCurveTo(cx + d * w * 0.6, cy - h * 1.0, cx + d * w * 0.95, cy - h * 0.55); c.stroke();
      c.shadowColor = 'rgba(0,0,0,0.45)';
    }
    c.fillStyle = satin(cx - w * 0.2, cy - h * 0.5, cx + w * 0.2, cy + h * 0.5);   // nút thắt
    c.beginPath(); c.roundRect(cx - w * 0.2, cy - h * 0.45, w * 0.4, h * 0.9, w * 0.12); c.fill();
  });
}

/** Quả thông: các vảy xếp chồng, mỗi vảy có gradient và mép sáng. */
function coneSprite(R: number, dpr: number) {
  const size = R * 2;
  return sprite(size, dpr * HQ, (c, s) => {
    const cx = s / 2, cy = s / 2, w = R * 0.36, h = R * 0.68;
    c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = R * 0.2; c.shadowOffsetY = R * 0.08;
    c.fillStyle = '#2a170a'; c.beginPath(); c.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2); c.fill();
    c.shadowColor = 'transparent';
    for (let row = 0; row < 9; row++) {                             // từ đáy lên đỉnh
      const v = 1 - row / 8, y = cy + (v - 0.5) * h * 1.7;
      const rowW = w * Math.sin(Math.PI * (0.15 + 0.75 * (row / 8)));
      const n = row % 2 ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const x = cx + (k - (n - 1) / 2) * rowW * 0.55;
        const g = c.createLinearGradient(x, y - h * 0.12, x, y + h * 0.1);
        g.addColorStop(0, '#3a2210'); g.addColorStop(0.6, '#8a5a2c'); g.addColorStop(1, '#c08a50');
        c.fillStyle = g;
        c.beginPath(); c.ellipse(x, y, rowW * 0.32, h * 0.11, 0, 0, Math.PI); c.fill();
      }
    }
  });
}

function berriesSprite(R: number, dpr: number) {
  const size = R * 1.6;
  return sprite(size, dpr * HQ, (c, s) => {
    c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = R * 0.12; c.shadowOffsetY = R * 0.05;
    for (const [x, y, k] of [[0, 0, 1], [0.32, 0.12, 0.9], [-0.28, 0.2, 0.95], [0.05, -0.3, 0.85], [-0.1, 0.38, 0.8], [0.3, -0.18, 0.75]]) {
      const px = s / 2 + x * R, py = s / 2 + y * R, rr = R * 0.17 * k;
      const g = c.createRadialGradient(px - rr * 0.35, py - rr * 0.35, rr * 0.05, px, py, rr);
      g.addColorStop(0, '#ffb0a0'); g.addColorStop(0.25, '#e02a2a'); g.addColorStop(1, '#4a0303');
      c.fillStyle = g; c.beginPath(); c.arc(px, py, rr, 0, Math.PI * 2); c.fill();
    }
  });
}

/** Đèn: quầng sáng ấm lớn (vẽ cộng sáng) + bóng đèn nhỏ sáng gắt ở giữa. */
function glowSprite(R: number, dpr: number) {
  const size = R * 2.4;
  return sprite(size, dpr, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,236,190,0.9)'); g.addColorStop(0.06, 'rgba(255,214,140,0.75)');
    g.addColorStop(0.22, 'rgba(255,170,70,0.22)'); g.addColorStop(0.5, 'rgba(255,140,40,0.06)'); g.addColorStop(1, 'rgba(255,120,30,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  });
}
function bulbSprite(R: number, dpr: number) {
  const size = R * 0.6;
  return sprite(size, dpr * HQ, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.32);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#fff4c8'); g.addColorStop(1, 'rgba(255,200,110,0)');
    c.fillStyle = g; c.beginPath(); c.ellipse(s / 2, s / 2, s * 0.2, s * 0.3, 0, 0, Math.PI * 2); c.fill();
  });
}

// ---------- Bông tuyết: 6 cánh, mỗi cánh có nhánh phụ; vài kiểu khác nhau ----------
function flakeSprite(size: number, dpr: number, seed: number, blur: number) {
  const r = rng(seed);
  const style = seed % 4;
  return sprite(size + blur * 4, dpr, (c, s) => {
    if (blur && 'filter' in c) c.filter = `blur(${blur}px)`;
    const cx = s / 2, cy = s / 2, L = size * 0.46;
    c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineCap = 'round'; c.lineJoin = 'round';
    c.lineWidth = Math.max(1, size * (style === 3 ? 0.075 : 0.055));
    const branches = [0.3 + r() * 0.15, 0.55 + r() * 0.15, 0.78];
    const blen = [0.38, 0.3, 0.18].map(v => v * (0.8 + r() * 0.5));
    const ang = style === 2 ? 0.75 : 1.05;
    for (let k = 0; k < 6; k++) {
      c.save(); c.translate(cx, cy); c.rotate((k * Math.PI) / 3);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -L);
      branches.forEach((b, i) => {
        if (style === 1 && i === 2) return;
        const y = -L * b, l = L * blen[i];
        c.moveTo(0, y); c.lineTo(Math.sin(ang) * l, y - Math.cos(ang) * l);
        c.moveTo(0, y); c.lineTo(-Math.sin(ang) * l, y - Math.cos(ang) * l);
      });
      c.stroke();
      if (style === 3) { c.beginPath(); c.arc(0, -L, size * 0.05, 0, Math.PI * 2); c.fill(); }
      c.restore();
    }
    if (style !== 1) {                                             // tâm lục giác
      c.beginPath();
      for (let k = 0; k <= 6; k++) { const a = (k * Math.PI) / 3, rr = L * 0.16; if (k) c.lineTo(cx + Math.sin(a) * rr, cy - Math.cos(a) * rr); else c.moveTo(cx, cy - rr); }
      c.stroke();
    }
  });
}

// ---------- Mô hình dây ----------
interface Node { x: number; y: number; px: number; py: number; rx: number; ry: number; pin: boolean; spr: number; rot: number; front: boolean }
type DecoKind = 'red' | 'redMatte' | 'gold' | 'goldMatte' | 'green' | 'silver' | 'cone' | 'berries' | 'bow';
interface Deco { i: number; kind: DecoKind; off: number; along: number; scale: number }
interface Light { i: number; off: number; ph: number; f: number }

function buildRope(w: number, h: number, R: number) {
  const nodes: Node[] = []; const hooks: number[] = [];
  const step = R * 0.62;
  const r = Math.random;
  // Đi vòng quanh khung; móc treo đặt ở khoảng cách ngẫu nhiên, mỗi đoạn lượn một kiểu (lồi/lõm, nhiều/ít).
  const edges: [number, number, number, number, number, number][] = [
    [R, R, w - R, R, 0, 1], [w - R, R, w - R, h - R, -1, 0], [w - R, h - R, R, h - R, 0, -1], [R, h - R, R, R, 1, 0],
  ];
  for (const [x0, y0, x1, y1, nx, ny] of edges) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    let pos = 0;
    while (pos < len - 1) {
      let seg = 120 + r() * 260;
      if (len - pos - seg < 90) seg = len - pos;                  // không để lại đoạn quá ngắn ở cuối cạnh
      const per = Math.max(4, Math.round(seg / step));
      const amp = (r() < 0.25 ? -1 : 1) * R * (0.12 + r() * 0.3); // phần lớn võng vào trong, đôi khi lồi ra ngoài
      const lean = (r() - 0.5) * 0.5;                               // điểm võng sâu nhất lệch trái/phải
      hooks.push(nodes.length);
      for (let i = 0; i < per; i++) {
        const u = i / per, t = (pos + seg * u) / len;
        const wave = Math.sin(Math.PI * Math.pow(u, 1 + lean)) * amp;
        const x = x0 + (x1 - x0) * t + nx * wave, y = y0 + (y1 - y0) * t + ny * wave;
        nodes.push({ x, y, px: x, py: y, rx: x, ry: y, pin: i === 0, spr: Math.floor(r() * 8), rot: r() * Math.PI * 2, front: r() < 0.45 });
      }
      pos += seg;
    }
  }
  // Nơ ở vài móc ngẫu nhiên (luôn có ít nhất 3), còn lại rải quả châu, quả thông, quả mọng ở khoảng cách ngẫu nhiên.
  const decos: Deco[] = [];
  for (const i of hooks) if (r() < 0.3) decos.push({ i, kind: 'bow', off: 0, along: 0, scale: 0.9 + r() * 0.2 });
  while (decos.length < 3) decos.push({ i: hooks[Math.floor(r() * hooks.length)], kind: 'bow', off: 0, along: 0, scale: 0.9 + r() * 0.2 });
  const kinds: DecoKind[] = ['red', 'redMatte', 'gold', 'goldMatte', 'red', 'gold', 'green', 'silver', 'cone', 'berries'];
  const bows = new Set(decos.map(d => d.i));
  for (let i = 3; i < nodes.length; i += 3 + Math.floor(r() * 7)) {
    if ([...bows].some(b => Math.abs(b - i) < 4)) continue;
    decos.push({ i, kind: kinds[Math.floor(r() * kinds.length)], off: (r() - 0.5) * R * 0.9, along: (r() - 0.5) * step, scale: 0.8 + r() * 0.4 });
  }
  for (const d of decos) for (let j = -1; j <= 1; j++) nodes[(d.i + j + nodes.length) % nodes.length].front = false;   // lá trước không che kín quả châu
  const lights: Light[] = [];
  for (let i = 0; i < nodes.length; i += 2) lights.push({ i, off: (r() - 0.5) * R * 1.1, ph: r() * 6.28, f: 1.5 + r() * 2.5 });
  return { nodes, decos, lights };
}

export default function HolidayDecor() {
  const { prefs } = usePrefs();
  const snowRef = useRef<HTMLCanvasElement>(null);
  const ropeRef = useRef<HTMLCanvasElement>(null);
  const lightRef = useRef<HTMLCanvasElement>(null);
  const on = prefs.holiday;

  useEffect(() => {
    if (!on) return;
    const root = document.getElementById('root')!;
    const html = document.documentElement;
    const snow = snowRef.current!, rope = ropeRef.current!, lightC = lightRef.current!;
    const sctx = snow.getContext('2d')!, rctx = rope.getContext('2d')!, lctx = lightC.getContext('2d')!;
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    const still = reduced();

    let w = 0, h = 0, R = 16;
    let nodes: Node[] = [], decos: Deco[] = [], lights: Light[] = [];
    let pines: HTMLCanvasElement[] = [], fronts: HTMLCanvasElement[] = [];
    let deco = {} as Record<DecoKind, HTMLCanvasElement>;
    let glow: HTMLCanvasElement, bulb: HTMLCanvasElement, shadow: HTMLCanvasElement;
    let ropeDirty = true;                                         // sợi dây cần vẽ lại (đang động hoặc vừa đổi cỡ)
    interface Flake { x: number; y: number; v: number; sway: number; ph: number; rot: number; vr: number; a: number; img: HTMLCanvasElement | null; r: number }
    let flakes: Flake[] = [];

    const resize = () => {
      w = innerWidth; h = innerHeight;
      R = Math.round(Math.min(20, Math.max(12, Math.min(w, h) * 0.021)));
      root.style.boxSizing = 'border-box'; root.style.padding = `${R * 2}px`;
      for (const c of [rope, lightC]) { c.width = w * dpr; c.height = h * dpr; c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0); }
      snow.width = w; snow.height = h;                            // tuyết ở nền không cần độ nét cao: vẽ ở độ phân giải 1x cho nhẹ
      ({ nodes, decos, lights } = buildRope(w, h, R));
      pines = Array.from({ length: 8 }, (_, i) => pineSprite(R, dpr, 11 + i * 97, 'back'));
      fronts = Array.from({ length: 5 }, (_, i) => pineSprite(R, dpr, 503 + i * 61, 'front'));
      deco = {
        red: baubleSprite(R, dpr, '#b5121b', 'glass', 1), redMatte: baubleSprite(R, dpr, '#9e1018', 'matte', 2),
        gold: baubleSprite(R, dpr, '#c9971f', 'metal', 3), goldMatte: baubleSprite(R, dpr, '#b8862a', 'matte', 4),
        green: baubleSprite(R, dpr, '#16703a', 'glass', 5), silver: baubleSprite(R, dpr, '#9aa4ae', 'metal', 6),
        cone: coneSprite(R, dpr), berries: berriesSprite(R, dpr), bow: bowSprite(R, dpr),
      };
      glow = glowSprite(R, dpr); bulb = bulbSprite(R, dpr); shadow = shadowSprite(R, dpr);
      ropeDirty = true;
      // Tuyết: chấm nhỏ + bông rõ nét + bông mờ phía xa + vài bông to mờ phía trước (bokeh)
      const mid = Array.from({ length: 6 }, (_, i) => flakeSprite(32, dpr, 3 + i * 31, 0));
      const far = Array.from({ length: 4 }, (_, i) => flakeSprite(28, dpr, 5 + i * 17, 1.2));
      const near = Array.from({ length: 3 }, (_, i) => flakeSprite(80, dpr, 9 + i * 13, 3));
      const area = w * h, rand = Math.random, pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
      const make = (n: number, f: () => Partial<Flake>) => Array.from({ length: n }, () => ({
        x: rand() * w, y: rand() * h, ph: rand() * 6.28, rot: rand() * 6.28, vr: (rand() - 0.5) * 0.6, img: null, r: 1, v: 30, sway: 10, a: 1, ...f(),
      }) as Flake);
      flakes = [
        ...make(Math.max(3, Math.round(area / 260000)), () => ({ img: pick(near), r: 26 + rand() * 26, v: 34 + rand() * 20, a: 0.1 + rand() * 0.1, sway: 18 })),
        ...make(Math.round(area / 30000), () => ({ img: pick(far), r: 8 + rand() * 8, v: 12 + rand() * 12, a: 0.28 + rand() * 0.2, sway: 8 })),
        ...make(Math.round(area / 5200), () => ({ r: 0.6 + rand() * 1.5, v: 20 + rand() * 38, a: 0.35 + rand() * 0.6, sway: 8 })),
        ...make(Math.round(area / 24000), () => ({ img: pick(mid), r: 6 + rand() * 11, v: 24 + rand() * 26, a: 0.7 + rand() * 0.3, sway: 14 })),
      ];
    };
    resize();

    // ---- Nắm và kéo dây (chuột hoặc con trỏ cử chỉ) ----
    let grab: { i: number; x: number; y: number; src: 'mouse' | 'hand' } | null = null;
    let handNear = -1;
    const nearest = (x: number, y: number, radius: number) => {
      let best = -1, bd = radius * radius;
      for (let i = 0; i < nodes.length; i++) {
        const d = (nodes[i].x - x) ** 2 + (nodes[i].y - y) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0 && nodes[best].pin) best = (best + 1) % nodes.length;   // móc treo cố định: nắm điểm kế bên
      return best;
    };
    const BLOCK = 'button, a, input, select, textarea, label, [role=button], [data-testid=camera-panel], [data-testid=help-panel]';
    const blocked = (t: EventTarget | null) => !!(t as Element)?.closest?.(BLOCK);
    const blockedAt = (x: number, y: number) => blocked(document.elementFromPoint(x, y));

    const startGrab = (i: number, x: number, y: number, src: 'mouse' | 'hand') => {
      grab = { i, x, y, src }; html.dataset.tinsel = 'drag'; handNear = -1; wake();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || blocked(e.target)) return;
      const i = nearest(e.clientX, e.clientY, R * MOUSE_GRAB_R);
      if (i < 0) return;
      e.preventDefault(); e.stopPropagation();
      startGrab(i, e.clientX, e.clientY, 'mouse');
    };
    const onMove = (e: PointerEvent) => {
      if (grab?.src === 'mouse') { grab.x = e.clientX; grab.y = e.clientY; e.preventDefault(); e.stopPropagation(); return; }
      if (e.pointerType !== 'mouse' || grab) return;
      const near = !blocked(e.target) && nearest(e.clientX, e.clientY, R * MOUSE_GRAB_R) >= 0;
      if (near) html.dataset.tinsel = 'hover'; else if (html.dataset.tinsel) delete html.dataset.tinsel;
    };
    const release = () => { grab = null; delete html.dataset.tinsel; wake(); };
    const onUp = (e: PointerEvent) => { if (grab?.src === 'mouse') { e.stopPropagation(); release(); } };
    const onVGrab = (e: Event) => {                               // con trỏ cử chỉ: khép chữ V sát dây rồi kéo
      const d = (e as CustomEvent<VGrabDetail>).detail;
      if (d.phase === 'start') {
        if (grab || blockedAt(d.x, d.y)) return;
        const i = nearest(d.x, d.y, R * HAND_GRAB_R);
        if (i < 0) return;
        e.preventDefault();                                       // báo lớp cử chỉ: dây đã nhận cú kéo này
        startGrab(i, d.x, d.y, 'hand');
      } else if (grab?.src === 'hand') {
        if (d.phase === 'move') { grab.x = d.x; grab.y = d.y; } else release();
      }
    };
    const onVCursor = (e: Event) => {                             // con trỏ tay đến gần dây: hiện vòng sáng chỗ sẽ nắm
      const p = (e as CustomEvent<{ x: number; y: number }>).detail;
      if (grab?.src === 'hand') return;
      const n = nearest(p.x, p.y, R * HAND_GRAB_R);
      if (n !== handNear) { handNear = n; wake(); }
    };
    addEventListener('pointerdown', onDown, true);
    addEventListener('pointermove', onMove, true);
    addEventListener('pointerup', onUp, true);
    addEventListener('pointercancel', onUp, true);
    addEventListener(VGRAB_EVENT, onVGrab);
    addEventListener(VCURSOR_EVENT, onVCursor);

    // ---- Mô phỏng ----
    let energy = 0;
    const simulate = (dt: number) => {
      const k = 38, damp = 0.94;                                  // dây nặng: lò xo mềm hơn, giữ quán tính lâu hơn
      energy = 0;
      for (const n of nodes) {
        if (n.pin) continue;
        const ax = k * (n.rx - n.x), ay = k * (n.ry - n.y) + 420;          // trọng lực: dây võng xuống khi bị kéo
        const vx = (n.x - n.px) * damp, vy = (n.y - n.py) * damp;
        n.px = n.x; n.py = n.y;
        n.x += vx + ax * dt * dt; n.y += vy + ay * dt * dt;
        energy += Math.abs(vx) + Math.abs(vy) + (Math.abs(n.x - n.rx) + Math.abs(n.y - n.ry)) * 0.02;
      }
      if (grab) {
        const g = nodes[grab.i];
        const dx = grab.x - g.rx, dy = grab.y - g.ry, d = Math.hypot(dx, dy);
        const s = d > MAX_PULL ? MAX_PULL / d : 1;
        g.x = g.px = g.rx + dx * s; g.y = g.py = g.ry + dy * s;
      }
      const N = nodes.length;
      for (let it = 0; it < 5; it++) {
        for (let i = 0; i < N; i++) {
          const a = nodes[i], b = nodes[(i + 1) % N];
          const rest = Math.hypot(b.rx - a.rx, b.ry - a.ry);
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          const diff = ((d - rest) / d) * 0.32;                   // mềm: dây giãn ra được
          const wa = a.pin || grab?.i === i ? 0 : 1, wb = b.pin || grab?.i === (i + 1) % N ? 0 : 1;
          if (!wa && !wb) continue;
          const f = diff / (wa + wb);
          a.x += dx * f * wa; a.y += dy * f * wa; b.x -= dx * f * wb; b.y -= dy * f * wb;
        }
      }
      if (!grab && energy < 0.5) {                                // gần như dừng: đặt về đúng chỗ để lưu ảnh dây
        for (const n of nodes) { n.x = n.px = n.rx; n.y = n.py = n.ry; }
        energy = 0;
      }
    };

    // ---- Vẽ dây ----
    const frameAt = (i: number) => {
      const a = nodes[(i - 1 + nodes.length) % nodes.length], b = nodes[(i + 1) % nodes.length];
      const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
      return { tx: tx / l, ty: ty / l, nx: -ty / l, ny: tx / l, ang: Math.atan2(ty, tx) };
    };
    const put = (c: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, ang = 0, scale = 1) => {
      const s = Number(img.dataset.size) * scale;
      if (ang) { c.save(); c.translate(x, y); c.rotate(ang); c.drawImage(img, -s / 2, -s / 2, s, s); c.restore(); }
      else c.drawImage(img, x - s / 2, y - s / 2, s, s);
    };
    const drawGarland = (c: CanvasRenderingContext2D) => {
      const N = nodes.length, restStep = R * 0.62;
      // 1) bóng đổ mềm xuống nền, lệch xuống dưới-phải (ánh sáng từ trên-trái)
      for (let i = 0; i < N; i += 2) put(c, shadow, nodes[i].x + R * 0.2, nodes[i].y + R * 0.45);
      // 2) lớp lá phía sau (tối hơn); đoạn bị kéo dài thì rải thêm cụm lá để dây vẫn dày
      for (let i = 0; i < N; i++) {
        const n = nodes[i], m = nodes[(i + 1) % N];
        const extra = Math.min(14, Math.floor(Math.hypot(m.x - n.x, m.y - n.y) / restStep));
        for (let j = 0; j < Math.max(1, extra); j++) {
          const f = j / Math.max(1, extra);
          put(c, pines[(n.spr + j) % pines.length], n.x + (m.x - n.x) * f, n.y + (m.y - n.y) * f, n.rot + j * 1.3);
        }
      }
      // 3) dây điện của đèn luồn trong lá
      c.strokeStyle = 'rgba(14,22,10,0.55)'; c.lineWidth = 1.2; c.beginPath();
      lights.forEach((l, k) => { const n = nodes[l.i], q = frameAt(l.i); const x = n.x + q.nx * l.off, y = n.y + q.ny * l.off; if (k) c.lineTo(x, y); else c.moveTo(x, y); });
      c.stroke();
      // 4) đồ trang trí
      for (const dc of decos) {
        const n = nodes[dc.i], q = frameAt(dc.i);
        put(c, deco[dc.kind], n.x + q.nx * dc.off + q.tx * dc.along, n.y + q.ny * dc.off + q.ty * dc.along, dc.kind === 'cone' ? q.ang + 1.2 : 0, dc.scale);
      }
      // 5) vài cành lá phía trước, phủ nhẹ lên chân quả châu cho có chiều sâu
      for (let i = 0; i < N; i++) {
        const n = nodes[i];
        if (n.front) put(c, fronts[n.spr % fronts.length], n.x, n.y, n.rot + 2.1);
      }
    };
    const drawLights = (c: CanvasRenderingContext2D, t: number) => {
      c.globalCompositeOperation = 'lighter';                    // quầng sáng cộng dồn như ánh đèn thật
      for (const l of lights) {
        const n = nodes[l.i], q = frameAt(l.i);
        c.globalAlpha = still ? 0.8 : 0.45 + 0.5 * Math.sin(t * l.f + l.ph) ** 2;
        put(c, glow, n.x + q.nx * l.off, n.y + q.ny * l.off);
      }
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      for (const l of lights) {
        const n = nodes[l.i], q = frameAt(l.i);
        put(c, bulb, n.x + q.nx * l.off, n.y + q.ny * l.off, q.ang + Math.PI / 2);
      }
      if (handNear >= 0 && !grab) {
        const n = nodes[handNear];
        c.strokeStyle = 'rgba(255,230,150,0.95)'; c.lineWidth = 3;
        c.beginPath(); c.arc(n.x, n.y, R * 1.2, 0, Math.PI * 2); c.stroke();
      }
    };
    // Sợi dây nằm trên canvas riêng, chỉ vẽ lại khi dây động; đèn nhấp nháy ở canvas mỏng phía trên.
    const renderRope = () => { rctx.clearRect(0, 0, w, h); drawGarland(rctx); ropeDirty = false; };
    const renderLights = (t: number) => { lctx.clearRect(0, 0, w, h); drawLights(lctx, t); };

    // ---- Vẽ tuyết ----
    const renderSnow = (dt: number, t: number) => {
      sctx.clearRect(0, 0, w, h);
      sctx.fillStyle = '#fff';
      for (const f of flakes) {
        if (!still) {
          f.y += f.v * dt; f.x += Math.sin(t * 0.7 + f.ph) * f.sway * dt; f.rot += f.vr * dt;
          const m = f.r * 2 + 4;
          if (f.y > h + m) { f.y = -m; f.x = Math.random() * w; }
          if (f.x < -m) f.x = w + m; else if (f.x > w + m) f.x = -m;
        }
        sctx.globalAlpha = f.a;
        if (!f.img) { sctx.beginPath(); sctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); sctx.fill(); continue; }
        const s = f.r * 2.4;
        sctx.save(); sctx.translate(f.x, f.y); sctx.rotate(f.rot); sctx.drawImage(f.img, -s / 2, -s / 2, s, s); sctx.restore();
      }
      sctx.globalAlpha = 1;
    };

    // ---- Vòng lặp ----
    let raf = 0, last = performance.now(), lastSnow = 0, lastLights = 0;
    const frame = (now: number) => {
      raf = 0;
      const moving = !!grab || energy > 0;
      if (moving) {                                               // đang kéo / còn đung đưa: 60 khung/giây
        simulate(Math.min(Math.max((now - last) / 1000, 1 / 120), 1 / 30));
        ropeDirty = true;
      }
      if (ropeDirty) renderRope();
      if (moving || now - lastLights > 160) { lastLights = now; renderLights(now / 1000); }   // đèn: ~6 lần/giây khi rảnh
      if (!still && now - lastSnow > 41) {                        // tuyết: ~24 khung/giây
        renderSnow(Math.min(0.05, (now - lastSnow) / 1000), now / 1000); lastSnow = now;
      }
      last = now;
      if (!still || grab || energy > 0) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (grab) energy = Math.max(energy, 1);
      lastLights = 0;
      if (!raf) { last = performance.now(); lastSnow = last - 34; raf = requestAnimationFrame(frame); }
    };
    const onResize = () => { resize(); renderSnow(0, 0); renderRope(); renderLights(0); wake(); };
    addEventListener('resize', onResize);
    renderSnow(0, 0); renderRope(); renderLights(0); wake();

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', onResize);
      removeEventListener('pointerdown', onDown, true); removeEventListener('pointermove', onMove, true);
      removeEventListener('pointerup', onUp, true); removeEventListener('pointercancel', onUp, true);
      removeEventListener(VGRAB_EVENT, onVGrab); removeEventListener(VCURSOR_EVENT, onVCursor);
      delete html.dataset.tinsel; root.style.padding = '';
    };
  }, [on]);

  if (!on) return null;
  return (
    <>
      <canvas ref={snowRef} data-testid="snow" aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />
      <canvas ref={ropeRef} data-testid="tinsel" aria-hidden className="pointer-events-none fixed inset-0 z-[28] h-full w-full" />
      <canvas ref={lightRef} aria-hidden className="pointer-events-none fixed inset-0 z-[28] h-full w-full" />
    </>
  );
}

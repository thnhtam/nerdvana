// Trang trí Giáng sinh: khung dây kim tuyến quanh màn hình + tuyết rơi ở nền.
//
// - Tuyết vẽ trên canvas nằm SAU nội dung (z-index âm): trang sách đục nên tuyết chỉ hiện ở khoảng trống.
// - Dây kim tuyến nằm trong dải viền FRAME_PAD px (nội dung app được thụt vào bằng padding), nên khi đứng yên
//   không che trang sách. Canvas dây không bắt sự kiện; chỉ khi bấm chuột sát sợi dây mới "cầm" dây để kéo.
// - Dây là chuỗi điểm Verlet: lò xo giữa các điểm kề nhau (co giãn được), lò xo kéo về vị trí nghỉ, móc treo cố định.
// - Chạy ~30 khung hình/giây khi rảnh để nhường máy cho nhận diện tay; 60 khi đang kéo.
import { useEffect, useRef } from 'react';
import { usePrefs } from '../../lib/prefs';

export const FRAME_PAD = 18;                 // độ dày dải viền dành cho dây
const LINE = 8;                              // dây chạy giữa dải viền
const SAG = 5;                               // độ võng giữa hai móc (vào trong)
const STEP = 9;                              // khoảng cách giữa các điểm trên dây
const HOOK_GAP = 210;                        // khoảng cách giữa các móc treo
const GRAB_R = 18;                           // bấm trong bán kính này quanh dây là cầm được
const COLORS = ['#f4c542', '#e63946', '#2fb36b', '#dfe7f2', '#f4c542', '#c13cff'];

interface Node { x: number; y: number; px: number; py: number; rx: number; ry: number; pin: boolean; c: number; strands: number[]; ph: number }

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Đường dây nghỉ: vòng quanh màn hình, võng nhẹ vào trong giữa các móc. */
function buildRope(w: number, h: number): Node[] {
  const nodes: Node[] = [];
  const edges: [number, number, number, number, number, number][] = [   // từ (x0,y0) tới (x1,y1), pháp tuyến vào trong (nx,ny)
    [LINE, LINE, w - LINE, LINE, 0, 1],
    [w - LINE, LINE, w - LINE, h - LINE, -1, 0],
    [w - LINE, h - LINE, LINE, h - LINE, 0, -1],
    [LINE, h - LINE, LINE, LINE, 1, 0],
  ];
  let colorIdx = 0;
  for (const [x0, y0, x1, y1, nx, ny] of edges) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const swags = Math.max(1, Math.round(len / HOOK_GAP));
    const per = Math.max(4, Math.round(len / swags / STEP));
    for (let s = 0; s < swags; s++) {
      for (let i = 0; i < per; i++) {
        const t = (s + i / per) / swags;
        const sag = Math.sin(Math.PI * (i / per)) * SAG;
        const x = x0 + (x1 - x0) * t + nx * sag, y = y0 + (y1 - y0) * t + ny * sag;
        const strands: number[] = [];
        for (let k = 0; k < 9; k++) strands.push(Math.random() * Math.PI * 2, 3.5 + Math.random() * 4.5);
        nodes.push({ x, y, px: x, py: y, rx: x, ry: y, pin: i === 0, c: colorIdx % COLORS.length, strands, ph: Math.random() * 6.28 });
      }
      colorIdx++;
    }
  }
  return nodes;
}

export default function HolidayDecor() {
  const { prefs } = usePrefs();
  const snowRef = useRef<HTMLCanvasElement>(null);
  const ropeRef = useRef<HTMLCanvasElement>(null);
  const on = prefs.holiday;

  // Thụt nội dung app vào trong để chừa chỗ cho dây.
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root || !on) return;
    root.style.boxSizing = 'border-box'; root.style.padding = `${FRAME_PAD}px`;
    return () => { root.style.padding = ''; };
  }, [on]);

  useEffect(() => {
    if (!on) return;
    const snow = snowRef.current!, rope = ropeRef.current!;
    const sctx = snow.getContext('2d')!, rctx = rope.getContext('2d')!;
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    let w = 0, h = 0; let nodes: Node[] = [];
    let flakes: { x: number; y: number; r: number; v: number; a: number; ph: number }[] = [];

    const resize = () => {
      w = innerWidth; h = innerHeight;
      for (const c of [snow, rope]) { c.width = w * dpr; c.height = h * dpr; c.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0); }
      nodes = buildRope(w, h);
      const n = Math.round((w * h) / 9000);
      flakes = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.4,
        v: 18 + Math.random() * 40, a: 0.35 + Math.random() * 0.55, ph: Math.random() * 6.28,
      }));
    };
    resize(); addEventListener('resize', resize);

    // ---- Cầm và kéo dây ----
    let grab: { i: number; x: number; y: number } | null = null;
    const nearest = (x: number, y: number) => {
      let best = -1, bd = GRAB_R * GRAB_R;
      for (let i = 0; i < nodes.length; i++) {
        const d = (nodes[i].x - x) ** 2 + (nodes[i].y - y) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0 && nodes[best].pin) best = (best + 1) % nodes.length;   // móc treo cố định: cầm điểm kế bên
      return best;
    };
    const blocked = (t: EventTarget | null) =>
      !!(t as Element)?.closest?.('button, a, input, select, textarea, label, [role=button], [data-testid=camera-panel]');
    const html = document.documentElement;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || blocked(e.target)) return;
      const i = nearest(e.clientX, e.clientY);
      if (i < 0) return;
      e.preventDefault(); e.stopPropagation();
      grab = { i, x: e.clientX, y: e.clientY };
      html.dataset.tinsel = 'drag';
    };
    const onMove = (e: PointerEvent) => {
      if (grab) { grab.x = e.clientX; grab.y = e.clientY; e.preventDefault(); e.stopPropagation(); return; }
      if (e.pointerType !== 'mouse') return;
      const near = !blocked(e.target) && nearest(e.clientX, e.clientY) >= 0;
      if (near) html.dataset.tinsel = 'hover'; else if (html.dataset.tinsel) delete html.dataset.tinsel;
    };
    const onUp = (e: PointerEvent) => {
      if (!grab) return;
      grab = null; delete html.dataset.tinsel; e.stopPropagation();
      wake();
    };
    // Bắt ở pha capture để lớp đọc (chọn chữ, kéo trang) không nhận cú bấm vào dây.
    addEventListener('pointerdown', onDown, true);
    addEventListener('pointermove', onMove, true);
    addEventListener('pointerup', onUp, true);
    addEventListener('pointercancel', onUp, true);

    // ---- Mô phỏng ----
    const still = reduced();
    let energy = 0;                                   // dây còn dao động thì tiếp tục mô phỏng
    const simulate = (dt: number, t: number) => {
      const k = 55, damp = 0.9;                       // lò xo về chỗ cũ và độ tắt dần
      energy = 0;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.pin) continue;
        // gió nhẹ cho dây khẽ đung đưa (tắt khi giảm chuyển động)
        const sway = still ? 0 : Math.sin(t * 1.3 + n.ph) * 6;
        const ax = k * (n.rx - n.x), ay = k * (n.ry - n.y) + sway;
        const vx = (n.x - n.px) * damp, vy = (n.y - n.py) * damp;
        n.px = n.x; n.py = n.y;
        n.x += vx + ax * dt * dt; n.y += vy + ay * dt * dt;
        energy += Math.abs(vx) + Math.abs(vy);
      }
      if (grab) {
        const g = nodes[grab.i];
        const dx = grab.x - g.rx, dy = grab.y - g.ry, d = Math.hypot(dx, dy), max = 260;   // kéo tối đa 260px
        const s = d > max ? max / d : 1;
        g.x = g.px = g.rx + dx * s; g.y = g.py = g.ry + dy * s;
      }
      // Ràng buộc khoảng cách giữa các điểm kề nhau (mềm: dây co giãn được)
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i], b = nodes[(i + 1) % nodes.length];
          const rest = Math.hypot(b.rx - a.rx, b.ry - a.ry);
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          const diff = ((d - rest) / d) * 0.35;
          const wa = a.pin || (grab && grab.i === i) ? 0 : 1;
          const wb = b.pin || (grab && grab.i === (i + 1) % nodes.length) ? 0 : 1;
          if (!wa && !wb) continue;
          const f = diff / (wa + wb);
          a.x += dx * f * wa; a.y += dy * f * wa;
          b.x -= dx * f * wb; b.y -= dy * f * wb;
        }
      }
    };

    // ---- Vẽ ----
    const drawRope = (t: number) => {
      rctx.clearRect(0, 0, w, h);
      rctx.lineCap = 'round';
      // lõi dây
      rctx.lineWidth = 2.5; rctx.strokeStyle = 'rgba(150,115,40,0.75)';
      rctx.beginPath();
      nodes.forEach((n, i) => (i ? rctx.lineTo(n.x, n.y) : rctx.moveTo(n.x, n.y)));
      rctx.closePath(); rctx.stroke();
      // sợi kim tuyến lấp lánh
      rctx.lineWidth = 1.3;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i], m = nodes[(i + 1) % nodes.length];
        const glint = still ? 0.85 : 0.6 + 0.4 * Math.sin(t * 4 + n.ph);
        rctx.globalAlpha = glint;
        rctx.strokeStyle = COLORS[n.c];
        rctx.beginPath();
        // Đoạn dây bị kéo dài thì rải thêm chùm sợi dọc theo nó để dây vẫn dày như kim tuyến thật.
        const rest = Math.hypot(m.rx - n.rx, m.ry - n.ry) || STEP;
        const extra = Math.min(12, Math.floor(Math.hypot(m.x - n.x, m.y - n.y) / rest));
        for (let j = 0; j < Math.max(1, extra); j++) {
          const f = j / Math.max(1, extra);
          const cx = n.x + (m.x - n.x) * f, cy = n.y + (m.y - n.y) * f;
          for (let k = 0; k < n.strands.length; k += 2) {
            const a = n.strands[k] + j * 0.9, l = n.strands[k + 1];
            rctx.moveTo(cx, cy); rctx.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l);
          }
        }
        rctx.stroke();
      }
      // điểm sáng nhấp nháy
      if (!still) {
        rctx.fillStyle = '#fff';
        for (let i = 0; i < nodes.length; i += 3) {
          const n = nodes[i]; const s = Math.sin(t * 6 + n.ph * 3);
          if (s > 0.85) { rctx.globalAlpha = (s - 0.85) / 0.15; rctx.fillRect(n.x - 1, n.y - 1, 2, 2); }
        }
      }
      rctx.globalAlpha = 1;
      // quả châu ở móc treo
      for (const n of nodes) {
        if (!n.pin) continue;
        const g = rctx.createRadialGradient(n.x - 1.5, n.y - 1.5, 0.5, n.x, n.y, 5);
        g.addColorStop(0, '#fff'); g.addColorStop(0.35, COLORS[(n.c + 1) % COLORS.length]); g.addColorStop(1, 'rgba(0,0,0,0.6)');
        rctx.fillStyle = g; rctx.beginPath(); rctx.arc(n.x, n.y, 5, 0, Math.PI * 2); rctx.fill();
      }
    };
    const drawSnow = (dt: number, t: number) => {
      sctx.clearRect(0, 0, w, h);
      sctx.fillStyle = '#fff';
      for (const f of flakes) {
        if (!still) {
          f.y += f.v * dt; f.x += Math.sin(t * 0.8 + f.ph) * 12 * dt;
          if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
          if (f.x < -4) f.x = w + 4; else if (f.x > w + 4) f.x = -4;
        }
        sctx.globalAlpha = f.a;
        sctx.beginPath(); sctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); sctx.fill();
      }
      sctx.globalAlpha = 1;
    };

    let raf = 0, last = performance.now(), lastDraw = 0;
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t = now / 1000;
      // Đang kéo: 60 khung/giây; rảnh: ~30 để nhường CPU cho nhận diện tay.
      if (grab || now - lastDraw > 32) {
        const step = grab ? dt : Math.min(0.05, (now - lastDraw) / 1000);
        lastDraw = now;
        simulate(step, t);
        drawRope(t);
        if (!still) drawSnow(step, t);
      }
      // Giảm chuyển động: chỉ chạy khi dây còn dao động hoặc đang kéo.
      if (!still || grab || energy > 0.05) raf = requestAnimationFrame(frame);
    };
    const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    drawSnow(0, 0); drawRope(0);
    const onResize = () => { drawSnow(0, 0); drawRope(0); wake(); };
    addEventListener('resize', onResize);
    const onDownWake = () => { if (grab) wake(); };
    addEventListener('pointerdown', onDownWake, true);
    wake();

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize); removeEventListener('resize', onResize);
      removeEventListener('pointerdown', onDown, true); removeEventListener('pointermove', onMove, true);
      removeEventListener('pointerup', onUp, true); removeEventListener('pointercancel', onUp, true);
      removeEventListener('pointerdown', onDownWake, true);
      delete html.dataset.tinsel;
    };
  }, [on]);

  if (!on) return null;
  return (
    <>
      <canvas ref={snowRef} data-testid="snow" aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />
      <canvas ref={ropeRef} data-testid="tinsel" aria-hidden className="pointer-events-none fixed inset-0 z-[45] h-full w-full" />
    </>
  );
}

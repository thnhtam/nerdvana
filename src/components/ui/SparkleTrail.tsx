// Vệt sáng lấp lánh bay theo đuôi con trỏ (chuột và cả con trỏ ảo của cử chỉ).
// Vẽ trên một canvas phủ toàn màn hình, không bắt sự kiện chuột; chỉ chạy khi còn hạt sáng.
import { useEffect, useRef } from 'react';
import { usePrefs } from '../../lib/prefs';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; hue: number; spin: number }

export const VCURSOR_EVENT = 'nerdvana:vcursor';   // con trỏ ảo phát sự kiện này kèm toạ độ màn hình
export const VCLICK_EVENT = 'nerdvana:vclick';     // cử chỉ click không trúng nút nào: gửi toạ độ cho phòng đọc (bấm mép trang)

export default function SparkleTrail() {
  const { prefs } = usePrefs();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!prefs.sparkles || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = ref.current!; const ctx = c.getContext('2d')!;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const resize = () => { c.width = innerWidth * dpr; c.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); addEventListener('resize', resize);

    const sparks: Spark[] = [];
    let raf = 0; let last = performance.now();
    const lastPos: Record<string, { x: number; y: number }> = {};

    const emit = (src: string, x: number, y: number) => {
      const p = lastPos[src]; lastPos[src] = { x, y };
      const dist = p ? Math.hypot(x - p.x, y - p.y) : 0;
      const n = Math.min(6, 1 + Math.floor(dist / 12));          // di nhanh thì nhiều hạt hơn
      for (let i = 0; i < n; i++) {
        const t = p ? i / n : 0;
        const a = Math.random() * Math.PI * 2, sp = 10 + Math.random() * 40;
        sparks.push({
          x: (p ? p.x + (x - p.x) * t : x) + (Math.random() - 0.5) * 6, y: (p ? p.y + (y - p.y) * t : y) + (Math.random() - 0.5) * 6,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 15, life: 0, max: 500 + Math.random() * 600,
          size: 2 + Math.random() * 4, hue: 35 + Math.random() * 25 + (Math.random() < 0.25 ? 180 : 0), spin: Math.random() * Math.PI,
        });
      }
      if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    };

    const star = (x: number, y: number, r: number, rot: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rr = i % 2 ? r * 0.35 : r, a = rot + (i * Math.PI) / 4;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
    };

    const tick = (now: number) => {
      const dt = Math.min(50, now - last) / 1000; last = now;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt * 1000;
        if (s.life >= s.max) { sparks.splice(i, 1); continue; }
        s.vx *= 0.96; s.vy = s.vy * 0.96 + 30 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.spin += dt * 3;
        const k = 1 - s.life / s.max;
        const twinkle = 0.6 + 0.4 * Math.sin(s.life / 40 + s.hue);
        ctx.fillStyle = `hsla(${s.hue}, 100%, ${70 + 20 * k}%, ${k * twinkle})`;
        star(s.x, s.y, s.size * (0.4 + k), s.spin);
        ctx.fillStyle = `hsla(${s.hue}, 100%, 90%, ${0.25 * k})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.size * 2 * k, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      raf = sparks.length ? requestAnimationFrame(tick) : 0;
      if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
    };

    const onMove = (e: PointerEvent) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') emit('mouse', e.clientX, e.clientY); };
    const onV = (e: Event) => { const d = (e as CustomEvent<{ x: number; y: number }>).detail; emit('hand', d.x, d.y); };
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener(VCURSOR_EVENT, onV);
    return () => {
      removeEventListener('pointermove', onMove); removeEventListener(VCURSOR_EVENT, onV); removeEventListener('resize', resize);
      cancelAnimationFrame(raf); ctx.clearRect(0, 0, c.width, c.height);
    };
  }, [prefs.sparkles]);

  return <canvas ref={ref} data-testid="sparkles" className="pointer-events-none fixed inset-0 z-[80] h-full w-full" aria-hidden />;
}

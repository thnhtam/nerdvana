// Nối module Computer Vision + lớp nhận diện cử chỉ với "hành động đọc".
// Chỉ được dùng trong Phòng đọc; camera bật khi enabled = true và được giải phóng khi tắt hoặc rời phòng.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { GestureEngine } from '../gesture/engine';
import type { FrameState, Mode, Point } from '../gesture/types';
import { HandTracker, drawHands, type CropSetting } from '../vision/handTracker';
import { caretAt, selectBetween, snapToWord } from '../lib/textSelection';
import { edgeSpeed } from '../lib/viewTransform';
import { VCURSOR_EVENT, VCLICK_EVENT } from '../components/ui/SparkleTrail';
import { swipeLog } from '../gesture/swipeLog';
import type { SwipeView } from '../gesture/engine';
import type { CropRect } from '../vision/handTracker';
import { VGRAB_EVENT, type VGrabDetail } from '../components/ui/HolidayDecor';

export interface GestureActions {
  next(): void;
  prev(): void;
  zoomLevel(): number;
  zoomTo(scale: number, anchorScreen: Point): void;
  panBy(dx: number, dy: number): void;
  notify(msg: string): void;
  openBook(): void;               // hai tay tách ra
  closeBook(): void;              // hai tay chụm lại
  commitSelection(): void;        // kéo chữ V xong: biến vùng chọn thành highlight
}

export interface GestureStatus {
  state: 'off' | 'loading' | 'on' | 'error';
  error?: string;
  hands: number;
  mode: Mode;
  fps: number;
  debug?: FrameState;
}

interface Opts {
  enabled: boolean;
  actions: RefObject<GestureActions>;
  video: RefObject<HTMLVideoElement | null>;
  overlay: RefObject<HTMLCanvasElement | null>;
  cursor: RefObject<HTMLDivElement | null>;
  viewport: RefObject<HTMLDivElement | null>;
  smoothing: { minCutoff: number; beta: number };
  swipeSensitivity: number;
  cursorMode: 'relative' | 'absolute'; cursorSpeed: number;
  crop: CropSetting;
}

const toPx = (p: Point) => ({ x: p.x * innerWidth, y: p.y * innerHeight });
const CLICKABLE = 'button, select, input, a, label, summary, [role=button], [role=radio], [role=checkbox], [role=menuitem], [data-gesture-click]';
const MAGNET = 24;                                // con trỏ tay cách nút ≤ 24px vẫn tính là trỏ trúng (nút nhỏ như ô màu)

/** Nút/ô điều khiển dưới con trỏ tay; nếu không trúng thì "hút" về nút gần nhất trong bán kính MAGNET. */
export function targetAt(x: number, y: number): HTMLElement | null {
  const hit = document.elementFromPoint(x, y)?.closest(CLICKABLE) as HTMLElement | null;
  if (hit) return hit;
  let best: HTMLElement | null = null, bd = MAGNET;
  for (const el of document.querySelectorAll<HTMLElement>(CLICKABLE)) {
    if ((el as HTMLButtonElement).disabled || el.closest('[hidden], [aria-hidden=true]')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.width * r.height > 60000) continue;   // bỏ qua vùng lớn (cả bảng/nhãn dài)
    const dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
    const d = Math.hypot(dx, dy);
    if (d < bd && document.elementFromPoint(Math.min(Math.max(x, r.left + 1), r.right - 1), Math.min(Math.max(y, r.top + 1), r.bottom - 1))?.closest(CLICKABLE) === el) { bd = d; best = el; }
  }
  return best;
}

/** Đặt giá trị thanh trượt theo vị trí ngang của con trỏ, báo cho React như người dùng kéo thật. */
function setRange(el: HTMLInputElement, x: number) {
  const r = el.getBoundingClientRect();
  const min = +el.min || 0, max = el.max === '' ? 100 : +el.max, step = +el.step || 1;
  const u = Math.min(1, Math.max(0, (x - r.left) / r.width));
  const v = Math.round((min + u * (max - min)) / step) * step;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(+v.toFixed(4)));
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Click bằng tay: làm như một cú bấm chuột thật (pointerdown để menu đang mở biết mà đóng, rồi click). */
function gestureClick(el: HTMLElement, x: number, y: number) {
  if (!el.closest('[data-testid=camera-panel]')) {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, pointerType: 'mouse', isPrimary: true }));
  }
  if (el instanceof HTMLInputElement && el.type === 'range') { setRange(el, x); return; }
  if (el instanceof HTMLInputElement && el.type !== 'checkbox' && el.type !== 'radio') { el.focus(); return; }
  if (el instanceof HTMLTextAreaElement) { el.focus(); return; }
  if (el instanceof HTMLSelectElement) {                 // không mở được danh sách thả xuống: chuyển sang lựa chọn kế tiếp
    el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
    el.dispatchEvent(new Event('change', { bubbles: true })); return;
  }
  el.click();
}

export function useGestureControl({ enabled, actions, video, overlay, cursor, viewport, smoothing, swipeSensitivity, cursorMode, cursorSpeed, crop }: Opts): GestureStatus {
  const cropRef = useRef(crop); cropRef.current = crop;
  const [status, setStatus] = useState<GestureStatus>({ state: 'off', hands: 0, mode: 'none', fps: 0 });
  const engineRef = useRef<GestureEngine>(null as unknown as GestureEngine);
  engineRef.current ??= new GestureEngine();
  const engine = engineRef.current;

  useEffect(() => { engine.setSmoothing(smoothing.minCutoff, smoothing.beta); }, [engine, smoothing.minCutoff, smoothing.beta]);
  useEffect(() => { engine.setSwipeSensitivity(swipeSensitivity); }, [engine, swipeSensitivity]);
  useEffect(() => { engine.setCursorMode(cursorMode, cursorSpeed); }, [engine, cursorMode, cursorSpeed]);

  // Sự kiện cử chỉ -> hành động đọc
  useEffect(() => {
    let hover: Element | null = null;
    let zoom0 = 1; let anchor: Point = { x: 0.5, y: 0.5 };
    let selAnchor: ReturnType<typeof caretAt> = null;
    let tinsel = false;                               // cú kéo hiện tại đang nắm dây trang trí
    let slider: HTMLInputElement | null = null;       // cú kéo hiện tại đang kéo một thanh trượt
    let held: HTMLElement | null = null;              // khép V hơi lâu trên một nút: dang V ra lại vẫn tính là bấm
    const offs = [
      engine.on('cursor', p => {
        const s = toPx(p);
        if (cursor.current) cursor.current.style.transform = `translate(${s.x}px, ${s.y}px)`;
        if (!cursor.current?.hidden) window.dispatchEvent(new CustomEvent(VCURSOR_EVENT, { detail: s }));
        const el = slider ? slider : targetAt(s.x, s.y);
        if (el !== hover) { hover?.classList.remove('vhover'); el?.classList.add('vhover'); hover = el; }
      }),
      engine.on('click', p => {
        const s = toPx(p);
        const r = document.createElement('div');
        r.className = 'ripple pointer-events-none fixed z-[60] -ml-5 -mt-5 h-10 w-10 rounded-full border-2 border-ok';
        r.style.left = `${s.x}px`; r.style.top = `${s.y}px`;
        document.body.append(r); setTimeout(() => r.remove(), 450);
        const el = targetAt(s.x, s.y);
        if (!el) { window.dispatchEvent(new CustomEvent(VCLICK_EVENT, { detail: s })); return; }
        gestureClick(el, s.x, s.y);
      }),
      engine.on('swipeAttempt', a => swipeLog.add(a)),
      engine.on('swipe', s => {
        if (s.action === 'next') actions.current.next(); else actions.current.prev();
      }),
      engine.on('zoomStart', p => { zoom0 = actions.current.zoomLevel(); anchor = p; }),
      engine.on('zoom', z => actions.current.zoomTo(zoom0 * z.factor, anchor)),
      engine.on('handsApart', () => actions.current.openBook()),
      engine.on('handsTogether', () => actions.current.closeBook()),
      // Kéo chữ V trên chữ = chọn văn bản (bám theo từ), nhả ra = highlight.
      engine.on('dragStart', p => {
        const s = toPx(p);
        const t = targetAt(s.x, s.y);
        if (t instanceof HTMLInputElement && t.type === 'range') { slider = t; setRange(t, s.x); return; }   // khép V trên thanh trượt rồi kéo
        // Khép V trên nút (không phải trên chữ của trang) mà giữ quá lâu thành "kéo": coi như đang nhấn nút,
        // dang V ra lại mà vẫn ở trên nút thì bấm. Trước đây cú khép chậm bị hiểu thành kéo chọn chữ nên nút không ăn.
        if (t && !t.closest('[data-testid=viewport]')) { held = t; return; }
        // Khép chữ V sát dây trang trí: dây "nhận" cú kéo (preventDefault) thì không chọn chữ.
        tinsel = !window.dispatchEvent(new CustomEvent<VGrabDetail>(VGRAB_EVENT, { cancelable: true, detail: { phase: 'start', ...s } }));
        if (tinsel) { selAnchor = null; return; }
        const c = caretAt(s.x, s.y);
        selAnchor = c ? snapToWord(c, -1) : null;
        if (!selAnchor) actions.current.notify('Kéo bắt đầu trên chữ để highlight');
      }),
      engine.on('dragMove', p => {
        const s = toPx(p);
        if (held) return;
        if (slider) { setRange(slider, s.x); return; }
        if (tinsel) { window.dispatchEvent(new CustomEvent<VGrabDetail>(VGRAB_EVENT, { detail: { phase: 'move', ...s } })); return; }
        if (selAnchor) selectBetween(selAnchor, s.x, s.y);
      }),
      engine.on('dragEnd', p => {
        if (slider) { slider = null; return; }
        if (held) {
          const el = held; held = null;
          const s = toPx(p);
          if (!p.cancelled && (targetAt(s.x, s.y) === el || el.contains(targetAt(s.x, s.y)))) gestureClick(el, s.x, s.y);
          return;
        }
        if (tinsel) { window.dispatchEvent(new CustomEvent<VGrabDetail>(VGRAB_EVENT, { detail: { phase: 'end', x: 0, y: 0 } })); tinsel = false; return; }
        if (selAnchor) actions.current.commitSelection(); selAnchor = null;
      }),
    ];
    // Móc kiểm thử: phát sự kiện cử chỉ (toạ độ 0..1) như khi nhận diện từ camera.
    // Móc kiểm thử: đưa thẳng các điểm mốc bàn tay vào bộ nhận diện (đi đúng luồng thật, không cần webcam).
    (window as unknown as Record<string, unknown>).__nerdvanaFeed = (hands: Parameters<GestureEngine['update']>[0], t: number) => { engine.update(hands, t, 4 / 3); };
    (window as unknown as Record<string, unknown>).__nerdvanaEmit = (evt: string, d: unknown) => (engine as unknown as { emit(e: string, d: unknown): void }).emit(evt, d);
    return () => {
      offs.forEach(off => off()); hover?.classList.remove('vhover');
      if (tinsel) window.dispatchEvent(new CustomEvent<VGrabDetail>(VGRAB_EVENT, { detail: { phase: 'end', x: 0, y: 0 } }));
    };
  }, [engine, actions, cursor]);

  // Bật / tắt camera
  useEffect(() => {
    if (!enabled || !video.current) return;
    let lastT = 0; let lastStatus = 0;
    // Chỉ hiện một con trỏ: khi tay đang trong khung thì ẩn con trỏ chuột và dùng con trỏ tay;
    // khi người dùng di chuột/touchpad thì con trỏ chuột hiện lại, con trỏ tay tạm ẩn ~1,2 giây.
    const root = document.documentElement;
    let lastMouse = 0;
    const onMouse = (e: PointerEvent) => {
      if (!e.isTrusted || e.pointerType === 'touch') return;
      lastMouse = performance.now();
      if (root.dataset.pointer === 'hand') { delete root.dataset.pointer; if (cursor.current) cursor.current.hidden = true; }
    };
    window.addEventListener('pointermove', onMouse, true);
    window.addEventListener('pointerdown', onMouse, true);
    const tracker = new HandTracker(video.current, frame => {
      const st = engine.update(frame.hands, frame.t, frame.aspect);
      const dt = lastT ? Math.min(0.1, (frame.t - lastT) / 1000) : 0; lastT = frame.t;

      // Pan khi con trỏ chạm mép khung đọc (chỉ khi đang zoom và ở chế độ con trỏ).
      if (st.cursor && (st.mode === 'point' || st.mode === 'two') && actions.current.zoomLevel() > 1.001 && viewport.current) {
        const r = viewport.current.getBoundingClientRect(); const c = toPx(st.cursor);
        const vx = edgeSpeed(c.x - r.left, r.width), vy = edgeSpeed(c.y - r.top, r.height);
        if (vx || vy) actions.current.panBy(vx * dt, vy * dt);
      }

      if (cursor.current) {
        const el = cursor.current;
        el.dataset.mode = st.mode;
        el.dataset.state = st.press ? (st.press.dragging ? 'drag' : 'press') : st.vArmed ? 'armed' : '';
        const handActive = frame.hands.length > 0 && performance.now() - lastMouse > 1200;
        el.hidden = !handActive;
        if (handActive) root.dataset.pointer = 'hand'; else delete root.dataset.pointer;
        const badge = el.querySelector('[data-badge]') as HTMLElement | null;
        if (badge) badge.textContent = st.mode === 'L' ? `🔍 ${Math.round(actions.current.zoomLevel() * 100)}%` : '';
      }
      const ctx = overlay.current?.getContext('2d');
      if (ctx) {
        const v = video.current!;
        const w = Math.round(v.videoWidth / 2), h = Math.round(v.videoHeight / 2);
        if (ctx.canvas.width !== w || ctx.canvas.height !== h) { ctx.canvas.width = w; ctx.canvas.height = h; }
        drawHands(ctx, frame.hands, frame.crop);
        if (swipeLog.get().recording && st.swipe) drawSwipeTrail(ctx, st.swipe, frame.crop, frame.t);
      }
      if (frame.t - lastStatus > 120) {             // cập nhật giao diện ~8 lần/giây là đủ
        lastStatus = frame.t;
        setStatus({ state: 'on', hands: frame.hands.length, mode: st.mode, fps: tracker.fps, debug: st });
      }
    }, () => cropRef.current);
    setStatus(s => ({ ...s, state: 'loading', error: undefined }));
    tracker.start().then(
      () => setStatus(s => (s.state === 'loading' ? { ...s, state: 'on' } : s)),
      (e: Error) => {
        tracker.stop();
        const msg = e?.name === 'NotAllowedError' ? 'Bạn chưa cho phép dùng camera.'
          : e?.name === 'NotFoundError' ? 'Không tìm thấy webcam.'
          : e?.name === 'NotReadableError' ? 'Camera đang được ứng dụng khác dùng.'
          : 'Không bật được Computer Vision: ' + (e?.message ?? e);
        setStatus({ state: 'error', error: msg, hands: 0, mode: 'none', fps: 0 });
      },
    );
    return () => {
      tracker.stop(); engine.reset();
      window.removeEventListener('pointermove', onMouse, true);
      window.removeEventListener('pointerdown', onMouse, true);
      delete root.dataset.pointer;
      overlay.current?.getContext('2d')?.clearRect(0, 0, overlay.current.width, overlay.current.height);
      setStatus({ state: 'off', hands: 0, mode: 'none', fps: 0 });
    };
  }, [enabled, engine, actions, video, overlay, cursor, viewport]);

  return status;
}

/** Chế độ thử vuốt: vẽ đường đi của lòng bàn tay trong ~1 giây gần nhất (xanh = tay mở, đỏ = không rõ). */
function drawSwipeTrail(ctx: CanvasRenderingContext2D, sw: SwipeView, crop: CropRect, now: number) {
  const { width: w, height: h } = ctx.canvas;
  const X = (x: number) => (crop.x + x * crop.w) * w, Y = (y: number) => (crop.y + y * crop.h) * h;
  ctx.lineCap = 'round'; ctx.lineWidth = 5;
  for (let i = 1; i < sw.trail.length; i++) {
    const a = sw.trail[i - 1], b = sw.trail[i];
    ctx.globalAlpha = Math.max(0.15, 1 - (now - b.t) / 1200);
    ctx.strokeStyle = b.ok ? '#5ee08a' : '#ff6b6b';
    ctx.beginPath(); ctx.moveTo(X(a.x), Y(a.y)); ctx.lineTo(X(b.x), Y(b.y)); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

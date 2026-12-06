// Lớp "Nhận diện cử chỉ": nhận 21 điểm mốc từ MediaPipe, phát ra sự kiện.
// Không biết gì về PDF hay giao diện, nên test riêng được (tests/engine.test.ts).
//
// Luồng: điểm mốc -> đặc trưng (chuẩn hóa theo cỡ tay) -> tư thế -> tư thế ổn định -> chế độ -> sự kiện
import { OneEuroFilter } from './oneEuroFilter';
import type { Features, FrameState, GestureEvents, Landmark, Mode, Pose, Point } from './types';

export const DEFAULTS = {
  activeRegion: 0.75,     // dùng 75% giữa khung hình camera làm vùng điều khiển
  fingerExtRatio: 1.15,   // ngón "duỗi" khi (cổ tay→đầu ngón) > 1.15 × (cổ tay→khớp giữa)
  thumbExtIn: 0.55,       // ngón cái "duỗi" để VÀO chữ L
  thumbExtOut: 0.45,      // ...và chỉ coi là gập khi xuống dưới mức này (hysteresis)
  poseHoldMs: { none: 0, point: 80, two: 80, open: 150, L: 300, fist: 120, other: 120 } as Record<Pose, number>,
  modeExitMs: { L: 200 } as Partial<Record<Mode, number>>,   // đang zoom thì khó thoát nhầm hơn
  vOpen: 0.42,            // khoảng cách đầu trỏ–đầu giữa / cỡ tay: trên = dang chữ V
  vClose: 0.28,           // dưới = đã khép
  clickMaxMs: 250,
  swipeWindowMs: 180,
  swipeMinDist: 0.12,
  swipeMinSpeed: 0.7,
  swipeCooldownMs: 600,
  swipeRearmSpeed: 0.25,
  zoomExponent: 1.7,      // k trong s = s0 × (d/d0)^k
  zoomDeadzone: 0.05,     // ±5%: tay run không gây zoom
  handsTogether: 2.2,     // khoảng cách hai cổ tay (tính bằng cỡ tay) dưới mức này = hai tay gần nhau
  handsApart: 4.0,        // trên mức này = hai tay đã tách ra
  handsWindowMs: 1500,    // tách/chụm phải diễn ra trong khoảng này
  handsHoldMs: 250,       // đóng sách: giữ hai tay gần nhau một chút để xác nhận
  handsCooldownMs: 1500,
  minCutoff: 1.0,
  beta: 10,
};
export type GestureConfig = typeof DEFAULTS;

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const FINGERS = { index: [8, 6], middle: [12, 10], ring: [16, 14], pinky: [20, 18] } as const;

export function features(landmarks: Landmark[], aspect: number, cfg = DEFAULTS, thumbThreshold = cfg.thumbExtIn): Features {
  const p = landmarks.map(l => ({ x: l.x * aspect, y: l.y }));   // cùng thang đo cho x và y
  const size = dist(p[0], p[9]) || 1e-6;
  const fe = (tip: number, pip: number) => dist(p[0], p[tip]) > cfg.fingerExtRatio * dist(p[0], p[pip]);
  const thumbGap = dist(p[4], p[5]) / size;
  const palm = [0, 5, 9, 13, 17].reduce((s, i) => ({ x: s.x + landmarks[i].x / 5, y: s.y + landmarks[i].y / 5 }), { x: 0, y: 0 });
  return {
    size,
    ext: {
      thumb: thumbGap > thumbThreshold,
      index: fe(...FINGERS.index), middle: fe(...FINGERS.middle), ring: fe(...FINGERS.ring), pinky: fe(...FINGERS.pinky),
    },
    thumbGap,
    vGap: dist(p[8], p[12]) / size,
    lGap: dist(p[4], p[8]) / size,
    palm,
    pointer: landmarks[5],
  };
}

export function classifyPose(f: Features): Pose {
  const { index, middle, ring, pinky, thumb } = f.ext;
  if (index && middle && ring && pinky) return 'open';
  if (index && middle && !ring && !pinky) return 'two';
  if (index && !middle && !ring && !pinky) return thumb ? 'L' : 'point';
  if (!index && !middle && !ring && !pinky) return 'fist';
  return 'other';
}

/** Hệ số zoom từ tỉ lệ d/d0, có vùng chết để tay run không gây zoom. */
export function zoomFactor(ratio: number, dead = DEFAULTS.zoomDeadzone, k = DEFAULTS.zoomExponent) {
  const r = ratio > 1 + dead ? ratio / (1 + dead) : ratio < 1 - dead ? ratio / (1 - dead) : 1;
  return Math.pow(r, k);
}

type Listener<K extends keyof GestureEvents> = (d: GestureEvents[K]) => void;

export class GestureEngine {
  cfg: GestureConfig;
  mode: Mode = 'none';
  cursor: Point | null = null;
  press: FrameState['press'] = null;
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;
  private listeners: { [K in keyof GestureEvents]?: Listener<K>[] } = {};
  private candidate: Pose = 'none';
  private candidateSince = 0;
  private vArmed = false;
  private swipeHist: { t: number; x: number; y: number }[] = [];
  private swipeArmed = true;
  private swipeCooldownUntil = 0;
  private stillSince: number | null = null;
  private zoom: { d0: number; d: number; factor: number } | null = null;
  private lastWrist: Point | null = null;
  private twoSince: number | null = null;
  private hands2 = { lastTogether: 0, lastApart: 0, togetherSince: null as number | null, cooldownUntil: 0 };

  constructor(cfg: Partial<GestureConfig> = {}) {
    this.cfg = { ...DEFAULTS, ...cfg };
    this.fx = new OneEuroFilter(this.cfg.minCutoff, this.cfg.beta);
    this.fy = new OneEuroFilter(this.cfg.minCutoff, this.cfg.beta);
  }

  on<K extends keyof GestureEvents>(evt: K, fn: Listener<K>) {
    ((this.listeners[evt] ||= []) as Listener<K>[]).push(fn);
    return () => { this.listeners[evt] = (this.listeners[evt] as Listener<K>[]).filter(f => f !== fn) as never; };
  }
  private emit<K extends keyof GestureEvents>(evt: K, d: GestureEvents[K]) {
    (this.listeners[evt] as Listener<K>[] | undefined)?.forEach(fn => fn(d));
  }

  setSmoothing(minCutoff: number, beta: number) {
    for (const f of [this.fx, this.fy]) { f.minCutoff = minCutoff; f.beta = beta; }
  }

  reset() {
    this.endZoom(); this.releasePress(0, false);
    this.mode = 'none'; this.candidate = 'none'; this.cursor = null; this.vArmed = false;
    this.swipeHist = []; this.swipeArmed = true; this.swipeCooldownUntil = 0; this.stillSince = null;
    this.lastWrist = null; this.twoSince = null;
    this.hands2 = { lastTogether: 0, lastApart: 0, togetherSince: null, cooldownUntil: 0 };
    this.fx.reset(); this.fy.reset();
  }

  /**
   * Gọi mỗi khung hình với danh sách bàn tay (mỗi tay 21 điểm), hoặc một tay, hoặc null khi không thấy tay.
   * Hai bàn tay cùng mở -> chế độ hai tay (mở/đóng sách); còn lại dùng một "tay chính" bám theo khung trước.
   */
  update(input: Landmark[][] | Landmark[] | null, tMs: number, aspect = 4 / 3): FrameState {
    const cfg = this.cfg;
    const list: Landmark[][] = !input || input.length === 0 ? [] : Array.isArray(input[0]) ? (input as Landmark[][]) : [input as Landmark[]];

    if (list.length >= 2) {
      const fa = features(list[0], aspect, cfg), fb = features(list[1], aspect, cfg);
      if (classifyPose(fa) === 'open' && classifyPose(fb) === 'open') {
        this.twoSince ??= tMs;
        if (tMs - this.twoSince >= 150) {
          if (this.mode !== 'twohands') { this.releasePress(tMs, false); this.endZoom(); this.setMode('twohands'); }
          const d = this.updateTwoHands(list, fa, fb, aspect, tMs);
          return { mode: 'twohands', cursor: this.cursor, vArmed: false, press: null, zoomFactor: null, handsDist: d };
        }
      } else this.twoSince = null;
    } else this.twoSince = null;
    if (this.mode === 'twohands') { this.setMode('none'); this.candidate = 'none'; this.hands2.togetherSince = null; }

    const landmarks = this.pickPrimary(list);
    if (!landmarks) {
      // Tay ra khỏi khung hình: nhả mọi thao tác đang giữ, không để kẹt ở trạng thái kéo.
      if (this.mode !== 'none') { this.releasePress(tMs, false); this.endZoom(); this.setMode('none'); }
      this.candidate = 'none';
      this.fx.reset(); this.fy.reset(); this.swipeHist = [];
      return { mode: 'none', cursor: this.cursor, vArmed: false, press: null, zoomFactor: null };
    }
    const f = features(landmarks, aspect, cfg, this.mode === 'L' ? cfg.thumbExtOut : cfg.thumbExtIn);
    const raw = classifyPose(f);

    // 1) Tư thế phải giữ ổn định mới đổi chế độ; một số chế độ cần giữ lâu hơn mới thoát.
    if (raw !== this.candidate) { this.candidate = raw; this.candidateSince = tMs; }
    const heldFor = tMs - this.candidateSince;
    const need = Math.max(cfg.poseHoldMs[raw] ?? 100, cfg.modeExitMs[this.mode] ?? 0);
    if (this.mode === 'click') {
      if (raw !== 'two' && heldFor >= (cfg.poseHoldMs[raw] ?? 100)) this.releasePress(tMs, false);
    } else if (heldFor >= need && raw !== this.mode) {
      if (this.mode === 'L') this.endZoom();
      this.setMode(raw);
    }

    // 2) Con trỏ: gốc ngón trỏ (điểm 5), lật gương, vùng giữa -> toàn màn hình, làm mượt.
    const r = cfg.activeRegion, m = (1 - r) / 2;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const t = tMs / 1000;
    const cx = this.fx.filter(clamp((1 - f.pointer.x - m) / r), t);
    const cy = this.fy.filter(clamp((f.pointer.y - m) / r), t);
    const movesCursor = this.mode === 'point' || this.mode === 'two' || (this.mode === 'click' && !!this.press?.dragging);
    if (movesCursor) { this.cursor = { x: cx, y: cy }; this.emit('cursor', { ...this.cursor, mode: this.mode }); }

    // 3) Click / kéo bằng chữ V.
    if (this.mode === 'two' || this.mode === 'click') this.updateV(f, tMs); else this.vArmed = false;
    // 4) Vuốt bằng bàn tay mở.
    if (this.mode === 'open') this.updateSwipe(f, tMs); else { this.swipeHist = []; this.swipeArmed = true; }
    // 5) Zoom bằng chữ L.
    // Trong lúc chờ thoát (tư thế đã đổi nhưng chưa đủ lâu) thì giữ nguyên mức zoom.
    if (this.mode === 'L' && raw === 'L') this.updateZoom(f);

    return { mode: this.mode, pose: raw, f, cursor: this.cursor, vArmed: this.vArmed, press: this.press, zoomFactor: this.zoom?.factor ?? null };
  }

  /** Chọn tay chính: tay gần vị trí cổ tay của khung trước nhất, để con trỏ không nhảy khi thứ tự tay đổi. */
  private pickPrimary(list: Landmark[][]): Landmark[] | null {
    if (!list.length) { this.lastWrist = null; return null; }
    let best = list[0];
    if (this.lastWrist && list.length > 1) {
      const lw = this.lastWrist;
      best = list.reduce((a, b) => (dist(a[0], lw) <= dist(b[0], lw) ? a : b));
    }
    this.lastWrist = { x: best[0].x, y: best[0].y };
    return best;
  }

  private updateTwoHands(list: Landmark[][], fa: Features, fb: Features, aspect: number, tMs: number): number {
    const cfg = this.cfg, h = this.hands2;
    const a = list[0][0], b = list[1][0];
    const d = Math.hypot((a.x - b.x) * aspect, a.y - b.y) / ((fa.size + fb.size) / 2);
    if (d < cfg.handsTogether) { h.lastTogether = tMs; h.togetherSince ??= tMs; } else h.togetherSince = null;
    if (d > cfg.handsApart) h.lastApart = tMs;
    if (tMs < h.cooldownUntil) return d;
    if (d > cfg.handsApart && h.lastTogether && tMs - h.lastTogether < cfg.handsWindowMs) {
      this.emit('handsApart', { d }); h.cooldownUntil = tMs + cfg.handsCooldownMs; h.lastTogether = 0; h.lastApart = 0;
    } else if (h.togetherSince !== null && tMs - h.togetherSince >= cfg.handsHoldMs && h.lastApart && tMs - h.lastApart < cfg.handsWindowMs + cfg.handsHoldMs) {
      this.emit('handsTogether', { d }); h.cooldownUntil = tMs + cfg.handsCooldownMs; h.lastApart = 0; h.lastTogether = 0;
    }
    return d;
  }

  private setMode(mode: Mode) {
    const prev = this.mode; this.mode = mode;
    if (prev !== mode) this.emit('mode', { mode, prev });
  }

  private updateV(f: Features, tMs: number) {
    const cfg = this.cfg;
    if (!this.press) {
      if (f.vGap > cfg.vOpen) this.vArmed = true;                  // phải thấy chữ V dang ra trước
      if (this.vArmed && f.vGap < cfg.vClose && this.cursor) {      // rồi mới tính lần khép
        this.press = { t: tMs, x: this.cursor.x, y: this.cursor.y, dragging: false };   // khóa vị trí
        this.setMode('click');
        this.emit('press', { x: this.press.x, y: this.press.y });
      }
    } else {
      if (f.vGap > cfg.vOpen) { this.releasePress(tMs, true); return; }
      if (!this.press.dragging && tMs - this.press.t > cfg.clickMaxMs) {
        this.press.dragging = true;
        this.emit('dragStart', { x: this.press.x, y: this.press.y });
      }
      if (this.press.dragging && this.cursor) this.emit('dragMove', { ...this.cursor });
    }
  }

  private releasePress(tMs: number, normal: boolean) {
    if (!this.press) return;
    const p = this.press; this.press = null;
    if (p.dragging) this.emit('dragEnd', { ...(this.cursor ?? p) });
    else if (normal && tMs - p.t <= this.cfg.clickMaxMs) this.emit('click', { x: p.x, y: p.y });
    this.vArmed = normal;
    this.emit('release', {});
    if (this.mode === 'click') this.setMode('two');
  }

  private updateSwipe(f: Features, tMs: number) {
    const cfg = this.cfg;
    this.swipeHist.push({ t: tMs, x: 1 - f.palm.x, y: f.palm.y });   // lật gương
    while (this.swipeHist.length && tMs - this.swipeHist[0].t > cfg.swipeWindowMs) this.swipeHist.shift();
    if (this.swipeHist.length < 3) return;
    const a = this.swipeHist[0], b = this.swipeHist[this.swipeHist.length - 1];
    const dt = Math.max(1, b.t - a.t) / 1000;
    const dx = b.x - a.x, dy = b.y - a.y, speed = Math.hypot(dx, dy) / dt;

    if (speed < cfg.swipeRearmSpeed) {                               // đứng yên một lúc -> nạp lại
      this.stillSince ??= tMs;
      if (tMs - this.stillSince > 120) this.swipeArmed = true;
    } else this.stillSince = null;

    if (!this.swipeArmed || tMs < this.swipeCooldownUntil) return;
    if (Math.abs(dx) > cfg.swipeMinDist && Math.abs(dx) / dt > cfg.swipeMinSpeed && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      const dir = dx < 0 ? 'left' : 'right';
      this.emit('swipe', { dir, action: dir === 'left' ? 'next' : 'prev' });   // sang trái = trang sau
      this.swipeArmed = false; this.stillSince = null;
      this.swipeCooldownUntil = tMs + cfg.swipeCooldownMs;
      this.swipeHist = [];
    }
  }

  private updateZoom(f: Features) {
    if (!this.zoom) {
      // Mốc mới mỗi lần vào chữ L: động tác chụm tay để xòe lần nữa không bị tính là zoom out.
      this.zoom = { d0: f.lGap, d: f.lGap, factor: 1 };
      this.emit('zoomStart', { ...(this.cursor ?? { x: 0.5, y: 0.5 }) });
      return;
    }
    this.zoom.d += 0.4 * (f.lGap - this.zoom.d);                     // làm mượt nhẹ khoảng cách
    const factor = zoomFactor(this.zoom.d / this.zoom.d0, this.cfg.zoomDeadzone, this.cfg.zoomExponent);
    if (Math.abs(factor - this.zoom.factor) > 0.002) { this.zoom.factor = factor; this.emit('zoom', { factor }); }
  }

  private endZoom() {
    if (!this.zoom) return;
    this.zoom = null;
    this.emit('zoomEnd', {});
  }
}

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
  clickMaxMs: 300,
  // Vuốt lật trang. Mọi khoảng cách tính theo "cỡ tay" (cổ tay → gốc ngón giữa, ~9–10 cm ngoài đời),
  // nên ngồi gần hay xa camera đều như nhau. Một cú vuốt tự nhiên đi ~15–30 cm trong 0,2–0,5 giây.
  swipeStartSpeed: 2.0,   // tay đi nhanh hơn mức này (cỡ tay/giây) thì bắt đầu tính một cú vuốt
  swipeEndSpeed: 0.8,     // chậm lại dưới mức này = cú vuốt kết thúc
  swipeMinDist: 1.3,      // quãng đi tối thiểu (~12 cm)
  swipeMinPeak: 2.8,      // tốc độ đỉnh tối thiểu (~25 cm/s)
  swipeMaxMs: 900,        // vuốt lâu hơn thì coi như đang di tay bình thường
  swipeStraight: 1.1,     // ngang phải lớn hơn dọc ít nhất chừng này lần (cho phép vuốt hơi vòng cung)
  swipeOkRatio: 0.35,     // ít nhất 35% số khung hình trong cú vuốt thấy bàn tay mở (vuốt nhanh hay bị mờ)
  swipeOutward: 0.75,     // vuốt ra phía ngoài người (tay phải vuốt sang phải...) tầm với ngắn hơn: nới ngưỡng
  swipeSameDirMs: 350,    // vuốt liên tiếp cùng chiều: cách nhau tối thiểu
  swipeReturnMs: 700,     // sau khi vuốt, động tác đưa tay về (ngược chiều) trong khoảng này bị bỏ qua...
  swipeReturnStillMs: 150,// ...trừ khi tay đã dừng lại chừng này
  swipeDropMs: 250,       // mất dấu tay ngắn (do nhòe khi vuốt nhanh) vẫn giữ cú vuốt
  swipeSensitivity: 1,
  cursorMode: 'relative' as 'relative' | 'absolute',   // tương đối = như touchpad: nhấc tay ra rồi đặt lại, con trỏ đi tiếp từ chỗ cũ
  cursorSpeed: 1.3,       // hệ số di chuyển ở chế độ tương đối (1 = tay đi hết vùng điều khiển thì con trỏ đi hết màn hình)
  cursorAccel: 1.2,       // tay di nhanh thì con trỏ đi xa hơn (gia tốc như chuột), tay di chậm thì chính xác
  cursorRewindMs: 160,    // tay rời khung nhanh: trả con trỏ về vị trí trước cú rời tay    // >1 dễ nhận hơn, <1 khó hơn (chỉnh trong Cài đặt)
  zoomExponent: 1.7,      // k trong s = s0 × (d/d0)^k
  zoomDeadzone: 0.05,     // ±5%: tay run không gây zoom
  handsTogether: 2.6,     // khoảng cách hai cổ tay (tính bằng cỡ tay) dưới mức này = hai tay gần nhau
  handsApart: 4.0,        // trên mức này = hai tay đã tách ra (mở sách)
  handsCloseFrom: 3.2,    // gập sách: trước đó hai tay chỉ cần cách nhau hơn mức này...
  handsCloseWindowMs: 2500, // ...trong khoảng thời gian này
  handsCloseHoldMs: 180,  // rồi chụm lại và giữ chừng này
  handsGraceMs: 350,      // hai tay che nhau / mất dấu một tay ngắn vẫn giữ chế độ hai tay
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
    reach: [8, 12, 16, 20].reduce((s, i) => s + dist(p[0], p[i]), 0) / 4 / size,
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

/** Bàn tay mở, kể cả khi quay mu bàn tay hay nghiêng cạnh về camera (lúc đó nhận từng ngón hay sai). */
export function isOpenish(f: Features) {
  const n = +f.ext.index + +f.ext.middle + +f.ext.ring + +f.ext.pinky;
  return n >= 3 || f.reach > 1.55;
}

/** Hệ số zoom từ tỉ lệ d/d0, có vùng chết để tay run không gây zoom. */
export function zoomFactor(ratio: number, dead = DEFAULTS.zoomDeadzone, k = DEFAULTS.zoomExponent) {
  const r = ratio > 1 + dead ? ratio / (1 + dead) : ratio < 1 - dead ? ratio / (1 - dead) : 1;
  return Math.pow(r, k);
}

interface Stroke { t0: number; x0: number; y0: number; dir: number; peak: number; n: number; okN: number; x: number; y: number; t: number; fired: boolean; trace: number[][] }
export interface SwipeView { trail: { x: number; y: number; t: number; ok: boolean }[]; progress: number; fired: boolean }
function newHandsState() {
  return {
    lastTogether: 0, lastApart: 0, lastFar: 0, togetherSince: null as number | null, cooldownUntil: 0,
    lastOk: 0, lastD: Infinity, start: 0, minD: Infinity, maxD: 0, fired: false,
  };
}
function newSwipeState() {
  return {
    size: 0, samples: [] as { t: number; x: number; y: number }[], trail: [] as SwipeView['trail'],
    stroke: null as Stroke | null, last: null as { t: number; dir: number } | null,
    stillSince: null as number | null, stillAfterFire: true, lostSince: null as number | null,
  };
}

type Listener<K extends keyof GestureEvents> = (d: GestureEvents[K]) => void;

export class GestureEngine {
  cfg: GestureConfig;
  mode: Mode = 'none';
  cursor: Point | null = null;
  /** Chế độ tương đối: vị trí tay (đã làm mượt) ở khung trước; null = vừa "đặt tay xuống", khung tới chỉ neo lại. */
  private clutch: { x: number; y: number; t: number } | null = null;
  private trail: { t: number; x: number; y: number; hx: number; hy: number }[] = [];
  press: FrameState['press'] = null;
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;
  private listeners: { [K in keyof GestureEvents]?: Listener<K>[] } = {};
  private candidate: Pose = 'none';
  private candidateSince = 0;
  private vArmed = false;
  private sw = newSwipeState();
  private lastAspect = 4 / 3;
  private zoom: { d0: number; d: number; factor: number } | null = null;
  private lastWrist: Point | null = null;
  private twoSince: number | null = null;
  private hands2 = newHandsState();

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

  setCursorMode(mode: 'relative' | 'absolute', speed: number) {
    this.cfg.cursorMode = mode; this.cfg.cursorSpeed = Math.min(3, Math.max(0.5, speed)); this.clutch = null;
  }

  setSwipeSensitivity(k: number) { this.cfg.swipeSensitivity = Math.min(2, Math.max(0.5, k)); }

  setSmoothing(minCutoff: number, beta: number) {
    for (const f of [this.fx, this.fy]) { f.minCutoff = minCutoff; f.beta = beta; }
  }

  reset() {
    this.endZoom(); this.releasePress(0, false);
    this.mode = 'none'; this.candidate = 'none'; this.cursor = null; this.vArmed = false; this.clutch = null; this.trail = [];
    this.sw = newSwipeState();
    this.lastWrist = null; this.twoSince = null;
    this.hands2 = newHandsState();
    this.fx.reset(); this.fy.reset();
  }

  /**
   * Gọi mỗi khung hình với danh sách bàn tay (mỗi tay 21 điểm), hoặc một tay, hoặc null khi không thấy tay.
   * Hai bàn tay cùng mở -> chế độ hai tay (mở/đóng sách); còn lại dùng một "tay chính" bám theo khung trước.
   */
  update(input: Landmark[][] | Landmark[] | null, tMs: number, aspect = 4 / 3): FrameState {
    const cfg = this.cfg;
    const list: Landmark[][] = !input || input.length === 0 ? [] : Array.isArray(input[0]) ? (input as Landmark[][]) : [input as Landmark[]];

    // Hai bàn tay mở -> chế độ hai tay. Khi hai tay chụm sát, MediaPipe hay nhận sai tư thế hoặc chỉ còn thấy một tay
    // (hai tay che nhau): vẫn giữ chế độ hai tay một lúc, và coi như hai tay đang chụm.
    const h2 = this.hands2;
    if (list.length >= 2) {
      const fa = features(list[0], aspect, cfg), fb = features(list[1], aspect, cfg);
      if (isOpenish(fa) && isOpenish(fb)) { this.twoSince ??= tMs; h2.lastOk = tMs; }
      else if (tMs - h2.lastOk > (this.mode === 'twohands' ? cfg.handsGraceMs : 120)) this.twoSince = null;   // chịu nhận sai thoáng qua
      if (this.twoSince !== null && tMs - this.twoSince >= 150) {
        if (this.mode !== 'twohands') { this.releasePress(tMs, false); this.endZoom(); this.swipeCancel(tMs); this.setMode('twohands'); this.startHandsSession(tMs); }
        const d = this.updateTwoHands(list, fa, fb, aspect, tMs);
        return { mode: 'twohands', cursor: this.cursor, vArmed: false, press: null, zoomFactor: null, handsDist: d };
      }
    } else if (this.mode === 'twohands' && tMs - h2.lastOk < cfg.handsGraceMs && h2.lastD < cfg.handsTogether + 0.8) {
      const d = this.feedHandsDist(h2.lastD, tMs);                // hai tay che nhau: giữ khoảng cách cuối
      return { mode: 'twohands', cursor: this.cursor, vArmed: false, press: null, zoomFactor: null, handsDist: d };
    } else this.twoSince = null;
    if (this.mode === 'twohands') { this.endHandsSession(tMs); this.setMode('none'); this.candidate = 'none'; this.twoSince = null; }

    const landmarks = this.pickPrimary(list);
    if (!landmarks) {
      // Tay ra khỏi khung hình: nhả mọi thao tác đang giữ, không để kẹt ở trạng thái kéo.
      if (this.mode !== 'none') { this.releasePress(tMs, false); this.endZoom(); this.setMode('none'); }
      this.candidate = 'none';
      this.fx.reset(); this.fy.reset();
      if (this.clutch) this.rewindOnExit(tMs);
      this.clutch = null;
      this.swipeLost(tMs);
      return { mode: 'none', cursor: this.cursor, vArmed: false, press: null, zoomFactor: null, swipe: this.swipeView() };
    }
    this.lastAspect = aspect;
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
    // Chỉ di con trỏ khi tư thế hiện tại (chưa cần giữ ổn định) vẫn là tư thế con trỏ: thả lỏng / nắm tay là con trỏ đứng ngay.
    const pointing = raw === 'point' || raw === 'two' || raw === 'other' && this.mode === 'two';
    const movesCursor = (pointing && (this.mode === 'point' || this.mode === 'two')) || (this.mode === 'click' && !!this.press?.dragging);
    if (!movesCursor) this.clutch = null;
    else if (cfg.cursorMode === 'absolute' || !this.cursor) {
      this.cursor = { x: cx, y: cy }; this.clutch = { x: cx, y: cy, t: tMs };
      this.emit('cursor', { ...this.cursor, mode: this.mode });
    } else if (!this.clutch) {
      this.clutch = { x: cx, y: cy, t: tMs };                     // tay vừa đặt lại: neo, con trỏ đứng yên chỗ cũ
    } else {
      // Tương đối: con trỏ đi theo độ dịch của tay, có gia tốc; chạm mép màn hình thì dừng ở mép (như chuột).
      const dx = cx - this.clutch.x, dy = cy - this.clutch.y, dt = Math.max(0.008, (tMs - this.clutch.t) / 1000);
      const v = Math.hypot(dx, dy) / dt;                          // tốc độ tay (vùng điều khiển / giây)
      const gain = cfg.cursorSpeed * (1 + cfg.cursorAccel * Math.min(1, v / 1.5));
      this.cursor = { x: clamp(this.cursor.x + dx * gain), y: clamp(this.cursor.y + dy * gain) };
      this.clutch = { x: cx, y: cy, t: tMs };
      this.emit('cursor', { ...this.cursor, mode: this.mode });
    }
    if (movesCursor && this.cursor) {
      this.trail.push({ t: tMs, x: this.cursor.x, y: this.cursor.y, hx: f.pointer.x, hy: f.pointer.y });
      while (this.trail.length && tMs - this.trail[0].t > 400) this.trail.shift();
    }

    // 3) Click / kéo bằng chữ V.
    if (this.mode === 'two' || this.mode === 'click') this.updateV(f, tMs); else this.vArmed = false;
    // 4) Vuốt bằng bàn tay mở. Không đợi "chế độ vuốt": nhận ngay từ khung đầu tiên thấy tay mở,
    //    vì người ta thường vừa mở tay vừa vuốt.
    if (this.mode === 'click' || this.mode === 'L' || this.press) this.swipeCancel(tMs);
    else this.updateSwipe(f, tMs, aspect);
    // 5) Zoom bằng chữ L.
    // Trong lúc chờ thoát (tư thế đã đổi nhưng chưa đủ lâu) thì giữ nguyên mức zoom.
    if (this.mode === 'L' && raw === 'L') this.updateZoom(f);

    return { mode: this.mode, pose: raw, f, cursor: this.cursor, vArmed: this.vArmed, press: this.press, zoomFactor: this.zoom?.factor ?? null, swipe: this.swipeView() };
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
    const a = list[0][0], b = list[1][0];
    const d = Math.hypot((a.x - b.x) * aspect, a.y - b.y) / ((fa.size + fb.size) / 2);
    return this.feedHandsDist(d, tMs);
  }

  private feedHandsDist(d: number, tMs: number): number {
    const cfg = this.cfg, h = this.hands2;
    h.lastD = d;
    h.minD = Math.min(h.minD, d); h.maxD = Math.max(h.maxD, d);
    if (d < cfg.handsTogether) { h.lastTogether = tMs; h.togetherSince ??= tMs; } else h.togetherSince = null;
    if (d > cfg.handsApart) h.lastApart = tMs;
    if (d > cfg.handsCloseFrom) h.lastFar = tMs;
    if (tMs < h.cooldownUntil) return d;
    if (d > cfg.handsApart && h.lastTogether && tMs - h.lastTogether < cfg.handsWindowMs) {
      this.emit('handsApart', { d }); this.logHands(tMs, 'open', true, 'ok');
      h.cooldownUntil = tMs + cfg.handsCooldownMs; h.lastTogether = 0; h.lastApart = 0; h.lastFar = 0;
    } else if (h.togetherSince !== null && tMs - h.togetherSince >= cfg.handsCloseHoldMs && h.lastFar && h.togetherSince - h.lastFar < cfg.handsCloseWindowMs) {
      this.emit('handsTogether', { d }); this.logHands(tMs, 'close', true, 'ok');
      h.cooldownUntil = tMs + cfg.handsCooldownMs; h.lastApart = 0; h.lastTogether = 0; h.lastFar = 0;
    }
    return d;
  }

  private startHandsSession(tMs: number) {
    const h = this.hands2;
    Object.assign(h, { start: tMs, minD: Infinity, maxD: 0, fired: false, togetherSince: null, lastTogether: 0, lastApart: 0, lastFar: 0, lastOk: tMs });
  }

  /** Kết thúc chế độ hai tay mà chưa mở/gập được: ghi lại lý do (cho chế độ thử). */
  private endHandsSession(tMs: number) {
    const h = this.hands2, cfg = this.cfg;
    h.togetherSince = null;
    if (h.fired || h.maxD - h.minD < 0.8) return;                 // không có động tác rõ ràng
    const reason = h.minD >= cfg.handsTogether ? 'notClose' : h.maxD <= cfg.handsCloseFrom ? 'notApart' : 'notHeld';
    this.logHands(tMs, h.minD < cfg.handsTogether && h.lastD < cfg.handsTogether ? 'close' : 'open', false, reason);
  }

  private logHands(tMs: number, kind: 'open' | 'close', accepted: boolean, reason: string) {
    const h = this.hands2;
    if (accepted) h.fired = true;
    this.emit('swipeAttempt', {
      t: Math.round(tMs), kind, accepted, reason, dir: kind === 'open' ? 'right' : 'left',
      dist: +(isFinite(h.minD) ? h.minD : 0).toFixed(2), vert: +h.maxD.toFixed(2), peak: 0, ms: Math.round(tMs - h.start), okRatio: 1, frames: 0,
      handSize: 0, trace: [],
    });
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
    if (p.dragging) this.emit('dragEnd', { ...(this.cursor ?? p), cancelled: !normal });
    else if (normal && tMs - p.t <= this.cfg.clickMaxMs) this.emit('click', { x: p.x, y: p.y });
    this.vArmed = normal;
    this.emit('release', {});
    if (this.mode === 'click') this.setMode('two');
  }

  // ---------- Vuốt ----------
  // Ghi lại từng "cú vuốt": bắt đầu khi tay đi nhanh, kết thúc khi tay chậm lại / đổi chiều / mất dấu.
  // Lật trang ngay khi cú vuốt đạt đủ quãng + tốc độ (không đợi tay dừng) để phản hồi nhanh.
  private updateSwipe(f: Features, tMs: number, aspect: number) {
    const cfg = this.cfg, sw = this.sw;
    const ok = isOpenish(f);                                          // bàn tay mở (chịu được nghiêng / quay mu bàn tay)
    sw.size = sw.size ? sw.size * 0.8 + f.size * 0.2 : f.size;
    const x = (1 - f.palm.x) * aspect, y = f.palm.y;                  // lật gương; cùng thang đo x/y
    // vừa thấy lại tay sau khi mất dấu giữa cú vuốt: nối tiếp từ vị trí cuối của cú vuốt
    if (!sw.samples.length && sw.stroke) sw.samples.push({ t: sw.stroke.t, x: sw.stroke.x, y: sw.stroke.y });
    sw.samples.push({ t: tMs, x, y });
    while (sw.samples.length > 2 && tMs - sw.samples[0].t > 120) sw.samples.shift();
    sw.trail.push({ x: f.palm.x, y: f.palm.y, t: tMs, ok });
    while (sw.trail.length && tMs - sw.trail[0].t > 1200) sw.trail.shift();
    sw.lostSince = null;

    // vận tốc ngang trong ~80 ms gần nhất, theo cỡ tay / giây
    const a = sw.samples.find(s => tMs - s.t <= 80 && s.t < tMs) ?? sw.samples[0];
    const dt = (tMs - a.t) / 1000;
    const vx = dt > 0 ? (x - a.x) / dt / sw.size : 0;
    const speed = Math.abs(vx);

    if (speed < cfg.swipeEndSpeed) sw.stillSince ??= tMs; else sw.stillSince = null;
    if (sw.stillSince !== null && tMs - sw.stillSince >= cfg.swipeReturnStillMs) sw.stillAfterFire = true;

    const st = sw.stroke;
    if (!st) {
      if (speed >= cfg.swipeStartSpeed && ok) {
        sw.stroke = { t0: a.t, x0: a.x, y0: a.y, dir: vx < 0 ? -1 : 1, peak: speed, n: 1, okN: ok ? 1 : 0, x, y, t: tMs, fired: false, trace: [[a.x, a.y], [x, y]] };
      }
      return;
    }
    const reversed = Math.sign(vx) === -st.dir && speed > cfg.swipeEndSpeed;
    if (reversed || speed < cfg.swipeEndSpeed) { this.endStroke(tMs, reversed ? 'reverse' : 'stop'); if (reversed && speed >= cfg.swipeStartSpeed) this.updateSwipeRestart(vx, a, x, y, tMs, ok); return; }
    st.peak = Math.max(st.peak, speed); st.n++; if (ok) st.okN++;
    st.x = x; st.y = y; st.t = tMs;
    if (st.trace.length < 40) st.trace.push([x, y]);
    if (!st.fired) this.tryFire(tMs, false);
  }

  private updateSwipeRestart(vx: number, a: { t: number; x: number; y: number }, x: number, y: number, tMs: number, ok: boolean) {
    this.sw.stroke = { t0: a.t, x0: a.x, y0: a.y, dir: vx < 0 ? -1 : 1, peak: Math.abs(vx), n: 1, okN: ok ? 1 : 0, x, y, t: tMs, fired: false, trace: [[a.x, a.y], [x, y]] };
  }

  /** Kiểm tra cú vuốt đang diễn ra; atEnd = cú vuốt đã kết thúc (để ghi lý do nếu không đạt). */
  private tryFire(tMs: number, exitedFrame: boolean): string | null {
    const cfg = this.cfg, sw = this.sw, st = sw.stroke!;
    const k = cfg.swipeSensitivity;
    const dx = (st.x - st.x0) * st.dir / sw.size, dy = Math.abs(st.y - st.y0) / sw.size;
    const dur = st.t - st.t0;
    // Vuốt ra phía ngoài người (tay đang ở nửa phải màn hình mà vuốt sang phải, hoặc ngược lại) với không xa bằng
    // vuốt vào trong, cổ tay lại hay xoay khiến khó thấy ngón: nới ngưỡng cho chiều này.
    const half = this.lastAspect / 2;
    const outward = (st.x0 - half) * st.dir > 0.04 * this.lastAspect ? cfg.swipeOutward : 1;
    const minDist = cfg.swipeMinDist / k * (exitedFrame ? 0.6 : 1) * outward;
    let reason: string | null = null;
    if (st.okN / st.n < cfg.swipeOkRatio) reason = 'pose';
    else if (dx < minDist) reason = 'short';
    else if (st.peak < cfg.swipeMinPeak / k * outward) reason = 'slow';
    else if (dx < cfg.swipeStraight * dy) reason = 'diagonal';
    else if (dur > cfg.swipeMaxMs) reason = 'long';
    else if (sw.last) {
      const since = tMs - sw.last.t;
      if (st.dir === sw.last.dir && since < cfg.swipeSameDirMs) reason = 'cooldown';
      else if (st.dir !== sw.last.dir && since < cfg.swipeReturnMs && !sw.stillAfterFire) reason = 'return';
    }
    if (reason) return reason;
    st.fired = true;
    sw.last = { t: tMs, dir: st.dir }; sw.stillAfterFire = false;
    const dir = st.dir < 0 ? 'left' : 'right';
    this.emit('swipe', { dir, action: dir === 'left' ? 'next' : 'prev' });   // sang trái = trang sau
    this.logStroke(tMs, true, exitedFrame ? 'exit' : 'ok');
    return null;
  }

  /**
   * Tay vụt ra khỏi khung (hạ tay xuống để "nhấc" lại): mấy khung cuối con trỏ đã bị kéo theo cú hạ tay.
   * Nếu tay di nhanh về phía mép khung trong ~160ms cuối thì trả con trỏ về chỗ trước cú đó.
   */
  private rewindOnExit(tMs: number) {
    const tr = this.trail; this.trail = [];
    if (this.cfg.cursorMode !== 'relative' || tr.length < 2 || tMs - tr[tr.length - 1].t > 250) return;
    const last = tr[tr.length - 1];
    const back = tr.find(p => last.t - p.t <= this.cfg.cursorRewindMs) ?? tr[0];
    const hd = Math.hypot(last.hx - back.hx, last.hy - back.hy);
    const nearEdge = Math.min(last.hx, last.hy, 1 - last.hx, 1 - last.hy) < 0.15;
    if (hd > 0.08 && nearEdge && this.cursor) {
      this.cursor = { x: back.x, y: back.y };
      this.emit('cursor', { ...this.cursor, mode: 'none' });
    }
  }

  private endStroke(tMs: number, why: 'stop' | 'reverse' | 'lost' | 'cancel') {
    const sw = this.sw, st = sw.stroke;
    if (!st) return;
    if (!st.fired && why !== 'cancel') {
      const reason = this.tryFire(tMs, false);
      if (reason) this.logStroke(tMs, false, reason);
    }
    sw.stroke = null;
  }

  /** Mất dấu tay: thường do nhòe khi vuốt nhanh, hoặc tay vuốt ra khỏi khung hình. */
  private swipeLost(tMs: number) {
    const sw = this.sw, cfg = this.cfg;
    sw.samples = [];
    sw.lostSince ??= tMs;
    const st = sw.stroke;
    if (!st) return;
    if (!st.fired) {
      // tay vừa vuốt ra mép khung hình theo hướng đang đi: chấp nhận quãng ngắn hơn
      const edgeX = st.x / (this.lastAspect || 1);
      const towardEdge = st.dir < 0 ? edgeX < 0.15 : edgeX > 0.85;
      if (towardEdge) { if (!this.tryFire(tMs, true)) { sw.stroke = null; return; } }
    }
    if (tMs - sw.lostSince > cfg.swipeDropMs) this.endStroke(tMs, 'lost');
  }

  private swipeCancel(tMs: number) {
    if (this.sw.stroke) this.endStroke(tMs, 'cancel');
    this.sw.samples = [];
  }

  private logStroke(tMs: number, accepted: boolean, reason: string) {
    const sw = this.sw, st = sw.stroke!;
    this.emit('swipeAttempt', {
      t: Math.round(tMs), accepted, reason, dir: st.dir < 0 ? 'left' : 'right',
      dist: +(((st.x - st.x0) * st.dir) / sw.size).toFixed(2), vert: +(Math.abs(st.y - st.y0) / sw.size).toFixed(2),
      peak: +st.peak.toFixed(2), ms: Math.round(st.t - st.t0), okRatio: +(st.okN / st.n).toFixed(2), frames: st.n,
      handSize: +sw.size.toFixed(3),
      trace: st.trace.map(([x, y]) => [+((x - st.x0) / sw.size).toFixed(2), +((y - st.y0) / sw.size).toFixed(2)]),
    });
  }

  private swipeView(): SwipeView {
    const sw = this.sw, st = sw.stroke;
    const progress = st && sw.size ? Math.max(0, ((st.x - st.x0) * st.dir) / sw.size / (this.cfg.swipeMinDist / this.cfg.swipeSensitivity)) * st.dir : 0;
    return { trail: sw.trail, progress, fired: !!st?.fired };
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

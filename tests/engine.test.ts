// Chạy: node tests/gestures.test.mjs
// Tạo bàn tay giả (21 điểm mốc) cho từng tư thế, đưa qua GestureEngine và kiểm tra sự kiện.
import { test, expect, describe } from 'vitest';
import assert from 'node:assert/strict';
import { GestureEngine, features, classifyPose, zoomFactor } from '../src/gesture/engine';
import { OneEuroFilter } from '../src/gesture/oneEuroFilter';
import type { Landmark } from '../src/gesture/types';

const ASPECT = 4 / 3;
const rad = (d: number) => d * Math.PI / 180;

// Bàn tay trong hệ toạ độ "tay" (cổ tay = 0,0; y âm = hướng lên), rồi đặt vào khung hình.
function hand({ index = 'ext', middle = 'curl', ring = 'curl', pinky = 'curl', thumb = 'in',
  idxAngle = 0, midAngle = 0, cx = 0.5, cy = 0.75, scale = 0.15 }: any = {}): Landmark[] {
  const P: number[][] = new Array(21);
  P[0] = [0, 0];
  const mcp = { index: [-0.3, -1], middle: [0, -1.05], ring: [0.25, -1], pinky: [0.45, -0.9] };
  const ids = { index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };
  const state = { index, middle, ring, pinky };
  const angle = { index: idxAngle, middle: midAngle, ring: 10, pinky: 20 };
  for (const name of Object.keys(mcp)) {
    const [m, p, d, t] = ids[name]; const [mx, my] = mcp[name];
    P[m] = [mx, my];
    if (state[name] === 'ext') {
      const a = rad(angle[name]), ux = Math.sin(a), uy = -Math.cos(a);
      P[p] = [mx + ux * 0.4, my + uy * 0.4]; P[d] = [mx + ux * 0.65, my + uy * 0.65]; P[t] = [mx + ux * 0.85, my + uy * 0.85];
    } else {
      P[p] = [mx, my - 0.3]; P[d] = [mx, my - 0.15]; P[t] = [mx, my + 0.1];
    }
  }
  P[1] = [-0.35, -0.25]; P[2] = [-0.55, -0.45]; P[3] = [-0.75, -0.6];
  P[4] = thumb === 'out' ? [-1.0, -0.7] : [-0.2, -0.6];
  // Đặt vào khung hình: x chia cho aspect vì MediaPipe chuẩn hóa x theo chiều rộng.
  return P.map(([x, y]) => ({ x: cx + (x * scale) / ASPECT, y: cy + y * scale, z: 0 }));
}

const POSES: Record<string, (o?: any) => Landmark[]> = {
  point: (o = {}) => hand({ ...o }),
  L: (o = {}) => hand({ thumb: 'out', ...o }),
  vOpen: (o = {}) => hand({ middle: 'ext', idxAngle: -15, midAngle: 15, ...o }),
  vClosed: (o = {}) => hand({ middle: 'ext', idxAngle: 5, midAngle: -5, ...o }),
  open: (o = {}) => hand({ middle: 'ext', ring: 'ext', pinky: 'ext', thumb: 'out', idxAngle: -10, midAngle: 0, ...o }),
  fist: (o = {}) => hand({ index: 'curl', ...o }),
};

function rig() {
  const e = new GestureEngine();
  const log: any[] = [];
  for (const evt of ['mode', 'click', 'press', 'dragStart', 'dragEnd', 'swipe', 'zoomStart', 'zoom', 'zoomEnd'] as const) e.on(evt, (d: any) => log.push({ evt, ...d }));
  let t = 0;
  const run = (poseFn: ((o?: any) => Landmark[]) | null, ms: number, opts: (i: number, n: number) => any = () => ({})) => {
    const n = Math.round(ms / 33);
    for (let i = 0; i < n; i++) { t += 33; e.update(poseFn ? poseFn(opts(i, n)) : null, t, ASPECT); }
  };
  return { e, log, run, count: (evt: string) => log.filter(l => l.evt === evt).length };
}

const tests: Record<string, () => void> = {
  'phân loại tư thế đúng'() {
    const cls = (p: Landmark[]) => classifyPose(features(p, ASPECT));
    assert.equal(cls(POSES.point()), 'point');
    assert.equal(cls(POSES.L()), 'L');
    assert.equal(cls(POSES.vOpen()), 'two');
    assert.equal(cls(POSES.vClosed()), 'two');
    assert.equal(cls(POSES.open()), 'open');
    assert.equal(cls(POSES.fist()), 'fist');
    const vo = features(POSES.vOpen(), ASPECT).vGap, vc = features(POSES.vClosed(), ASPECT).vGap;
    assert.ok(vo > 0.42 && vc < 0.28, `vGap mở=${vo.toFixed(2)} khép=${vc.toFixed(2)}`);
  },
  'cỡ tay khác nhau (ngồi gần/xa) vẫn nhận đúng'() {
    for (const scale of [0.08, 0.25]) {
      assert.equal(classifyPose(features(POSES.vOpen({ scale }), ASPECT)), 'two');
      assert.ok(features(POSES.vClosed({ scale }), ASPECT).vGap < 0.28);
    }
  },
  'con trỏ: tay ở mép vùng hoạt động -> góc màn hình, có lật gương'() {
    const { e, run } = rig();
    // gốc ngón trỏ (điểm 5) ở x nhỏ trong ảnh camera = bên phải màn hình (vì lật gương)
    run(POSES.point, 600, () => ({ cx: 0.1, cy: 0.35 }));
    assert.equal(e.mode, 'point');
    assert.ok(e.cursor!.x > 0.95, `x=${e.cursor!.x}`);
    assert.ok(e.cursor!.y < 0.15, `y=${e.cursor!.y}`);
  },
  'V dang ra rồi khép nhanh = đúng 1 click'() {
    const { run, count } = rig();
    run(POSES.vOpen, 300); run(POSES.vClosed, 130); run(POSES.vOpen, 200);
    assert.equal(count('click'), 1); assert.equal(count('dragStart'), 0);
  },
  'khép rồi giữ = kéo, không click'() {
    const { run, count } = rig();
    run(POSES.vOpen, 300); run(POSES.vClosed, 500); run(POSES.vOpen, 200);
    assert.equal(count('click'), 0); assert.equal(count('dragStart'), 1); assert.equal(count('dragEnd'), 1);
  },
  'chưa từng dang chữ V thì khép không tính click'() {
    const { run, count } = rig();
    run(POSES.vClosed, 300); run(POSES.vOpen, 100);
    assert.equal(count('click'), 0);
  },
  'click khóa vị trí con trỏ lúc bắt đầu khép'() {
    const { e, log, run } = rig();
    run(POSES.vOpen, 400);
    const before = { ...e.cursor };
    run(POSES.vClosed, 130, i => ({ cx: 0.5 - 0.02 * i }));   // tay lệch khi khép
    run(POSES.vOpen, 100);
    const c: any = log.find(l => l.evt === 'click');
    assert.ok(Math.abs(c.x - before.x) < 0.01, `click lệch ${c.x} vs ${before.x}`);
  },
  'vuốt trái = trang sau, đưa tay về không bị tính vuốt ngược'() {
    const { log, run } = rig();
    run(POSES.open, 300, () => ({ cx: 0.3 }));
    run(POSES.open, 200, (i, n) => ({ cx: 0.3 + 0.4 * i / n }));   // ảnh camera sang phải = màn hình sang trái
    run(POSES.open, 200, (i, n) => ({ cx: 0.7 - 0.4 * i / n }));   // đưa tay về ngay
    const swipes = log.filter(l => l.evt === 'swipe');
    assert.equal(swipes.length, 1); assert.equal(swipes[0].action, 'next');
  },
  'dừng tay rồi vuốt phải = trang trước'() {
    const { log, run } = rig();
    run(POSES.open, 300, () => ({ cx: 0.3 }));
    run(POSES.open, 200, (i, n) => ({ cx: 0.3 + 0.4 * i / n }));
    run(POSES.open, 900, () => ({ cx: 0.7 }));                      // đứng yên -> nạp lại
    run(POSES.open, 200, (i, n) => ({ cx: 0.7 - 0.4 * i / n }));
    assert.deepEqual(log.filter(l => l.evt === 'swipe').map(s => s.action), ['next', 'prev']);
  },
  'đang kéo thì vuốt không thể kích hoạt; mất tay thì nhả kéo'() {
    const { e, run, count } = rig();
    run(POSES.vOpen, 300); run(POSES.vClosed, 500);
    assert.equal(e.mode, 'click');
    run(null, 100);
    assert.equal(e.mode, 'none'); assert.equal(count('dragEnd'), 1); assert.equal(e.press, null);
  },
  'chữ L cần giữ ~0.3s mới vào chế độ'() {
    const { e, run } = rig();
    run(POSES.L, 200); assert.notEqual(e.mode, 'L');
    run(POSES.L, 200); assert.equal(e.mode, 'L');
  },
  'One Euro giảm rung khi đứng yên'() {
    const f = new OneEuroFilter(1.0, 10);
    let raw = 0, out = 0, prevR = 0.5, prevO = 0.5;
    for (let i = 0; i < 120; i++) {
      const x = 0.5 + (Math.random() - 0.5) * 0.01, y = f.filter(x, i / 30);
      if (i > 10) { raw += Math.abs(x - prevR); out += Math.abs(y - prevO); }
      prevR = x; prevO = y;
    }
    assert.ok(out < raw * 0.5, `rung còn ${(out / raw * 100).toFixed(0)}%`);
  },
};

for (const [name, fn] of Object.entries(tests)) test(name, fn);

// ----- Zoom bằng chữ L -----
const lWith = (gap: number) => (o: any = {}) => {
  // giữ chữ L, đổi khoảng cách ngón cái–ngón trỏ bằng cách kéo đầu ngón cái ra xa/lại gần
  const p = hand({ thumb: 'out', ...o });
  const size = 0.15 * 1.05;
  p[4] = { x: p[8].x - (gap * size) / (4 / 3), y: p[8].y + 0.0001, z: 0 };
  return p;
};

test('vùng chết: tỉ lệ trong ±5% không zoom', () => {
  expect(zoomFactor(1.04)).toBe(1);
  expect(zoomFactor(0.96)).toBe(1);
  expect(zoomFactor(2)).toBeGreaterThan(2);       // k > 1: một lần xòe đi xa hơn
});

test('chữ L: xòe ngón ra thì zoom in, có zoomStart/zoomEnd', () => {
  const { log, run, count } = rig();
  run(POSES.point, 300);                           // có con trỏ trước
  run(lWith(0.9), 400);                            // vào L (giữ 0.3s)
  run(lWith(0.9), 100);
  run(lWith(1.8), 300, (i, n) => ({}));
  run(POSES.point, 400);                           // thoát L
  expect(count('zoomStart')).toBe(1);
  expect(count('zoomEnd')).toBe(1);
  const last = log.filter(l => l.evt === 'zoom').pop();
  expect(last.factor).toBeGreaterThan(2.5);
});

test('chữ L: chụm lại ngoài chữ L rồi xòe lần nữa không zoom ngược', () => {
  const { log, run } = rig();
  run(POSES.point, 300);
  run(lWith(0.9), 500); run(lWith(1.8), 300);      // lần 1: zoom in
  run(POSES.point, 400);                           // gập ngón cái, đưa tay về
  run(lWith(0.9), 500); run(lWith(1.8), 300);      // lần 2: lấy mốc mới
  const zooms = log.filter(l => l.evt === 'zoom').map(l => l.factor);
  expect(Math.min(...zooms)).toBeGreaterThanOrEqual(1);   // không lần nào zoom out
});

test('đang chữ L, ngón cái hơi gập trong chốc lát không thoát zoom', () => {
  const { e, run } = rig();
  run(POSES.point, 300); run(lWith(0.9), 500);
  expect(e.mode).toBe('L');
  run(POSES.point, 130);                           // < 200ms
  run(lWith(0.9), 100);
  expect(e.mode).toBe('L');
});

// ----- Hai tay -----
const twoOpen = (gap: number) => () => [POSES.open({ cx: 0.5 - gap / 2 }), POSES.open({ cx: 0.5 + gap / 2 })];

test('hai tay mở: tách ra = mở sách, chụm lại (giữ) = đóng sách, không vuốt nhầm', () => {
  const e = new GestureEngine(); const log: string[] = []; let t = 0;
  for (const ev of ['handsApart', 'handsTogether', 'swipe'] as const) e.on(ev, () => log.push(ev));
  const run = (fn: () => Landmark[][], ms: number) => { for (let i = 0; i < ms / 33; i++) { t += 33; e.update(fn(), t, ASPECT); } };
  run(twoOpen(0.15), 400);                 // hai tay gần nhau
  expect(e.mode).toBe('twohands');
  for (let g = 0.15; g <= 0.7; g += 0.05) run(twoOpen(g), 33);   // tách ra
  run(twoOpen(0.7), 300);
  expect(log).toEqual(['handsApart']);
  run(twoOpen(0.7), 1600);                 // hết cooldown
  for (let g = 0.7; g >= 0.15; g -= 0.05) run(twoOpen(g), 33);  // chụm lại
  run(twoOpen(0.15), 400);
  expect(log).toEqual(['handsApart', 'handsTogether']);
});

test('chụm lại thoáng qua (không giữ) thì không đóng sách', () => {
  const e = new GestureEngine(); let n = 0; let t = 0;
  e.on('handsTogether', () => n++);
  const run = (fn: () => Landmark[][], ms: number) => { for (let i = 0; i < ms / 33; i++) { t += 33; e.update(fn(), t, ASPECT); } };
  run(twoOpen(0.7), 400);
  run(twoOpen(0.15), 130);
  run(twoOpen(0.7), 300);
  expect(n).toBe(0);
});

test('hai tay, một tay chỉ trỏ: con trỏ vẫn bám đúng tay đang dùng', () => {
  const e = new GestureEngine(); let t = 0;
  const pointer = (cx: number) => POSES.point({ cx, cy: 0.5 });
  for (let i = 0; i < 15; i++) { t += 33; e.update([pointer(0.3)], t, ASPECT); }
  const x0 = e.cursor!.x;
  for (let i = 0; i < 15; i++) { t += 33; e.update(i % 2 ? [POSES.fist({ cx: 0.8 }), pointer(0.3)] : [pointer(0.3), POSES.fist({ cx: 0.8 })], t, ASPECT); }
  expect(Math.abs(e.cursor!.x - x0)).toBeLessThan(0.02);
  expect(e.mode).toBe('point');
});

// ----- Vuốt lật trang: các kiểu vuốt thực tế -----
function swipeRig() {
  const e = new GestureEngine(); const acts: string[] = []; const tries: any[] = []; let t = 0;
  e.on('swipe', s => acts.push(s.action)); e.on('swipeAttempt', a => tries.push(a));
  const run = (fn: ((i: number, n: number) => Landmark[] | null), ms: number, step = 33) => {
    const n = Math.round(ms / step);
    for (let i = 0; i < n; i++) { t += step; e.update(fn(i, n), t, ASPECT); }
  };
  return { e, acts, tries, run };
}
const openAt = (cx: number, o: any = {}) => POSES.open({ cx, ...o });
const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u);   // tăng tốc rồi giảm tốc như tay thật

describe('vuốt lật trang', () => {
  test('vuốt chậm tự nhiên (0,45 giây) vẫn lật', () => {
    const { acts, run } = swipeRig();
    run(() => openAt(0.35), 300);
    run((i, n) => openAt(0.35 + 0.3 * ease(i / n)), 450);
    run(() => openAt(0.65), 300);
    expect(acts).toEqual(['next']);
  });
  test('vuốt nhanh bị mất dấu tay 2 khung hình giữa chừng vẫn lật', () => {
    const { acts, run } = swipeRig();
    run(() => openAt(0.6), 300);
    run((i, n) => (i === 2 || i === 3 ? null : openAt(0.6 - 0.3 * ease(i / n))), 200);
    run(() => openAt(0.3), 300);
    expect(acts).toEqual(['prev']);
  });
  test('vuốt ra khỏi khung hình vẫn lật', () => {
    const { acts, run } = swipeRig();
    run(() => openAt(0.55), 300);
    run((i, n) => openAt(0.55 + 0.32 * (i / n)), 130);
    run(() => null, 400);
    expect(acts).toEqual(['next']);
  });
  test('ngồi xa (tay nhỏ) vuốt quãng ngắn trên ảnh vẫn lật', () => {
    const { acts, run } = swipeRig();
    run(() => openAt(0.45, { scale: 0.06 }), 300);
    run((i, n) => openAt(0.45 + 0.12 * ease(i / n), { scale: 0.06 }), 300);
    run(() => openAt(0.57, { scale: 0.06 }), 300);
    expect(acts).toEqual(['next']);
  });
  test('vuốt rồi đưa tay về, rồi vuốt tiếp: lật 2 lần cùng chiều', () => {
    const { acts, run } = swipeRig();
    run(() => openAt(0.35), 300);
    for (let k = 0; k < 2; k++) {
      run((i, n) => openAt(0.35 + 0.3 * ease(i / n)), 230);
      run((i, n) => openAt(0.65 - 0.3 * ease(i / n)), 330);   // đưa tay về ngay
    }
    expect(acts).toEqual(['next', 'next']);
  });
  test('bàn tay bị nhận nhầm tư thế vài khung khi vuốt vẫn lật', () => {
    const { acts, run } = swipeRig();
    run(() => openAt(0.35), 300);
    run((i, n) => (i % 3 === 1 ? POSES.vOpen({ cx: 0.35 + 0.3 * ease(i / n) }) : openAt(0.35 + 0.3 * ease(i / n))), 260);
    run(() => openAt(0.65), 300);
    expect(acts).toEqual(['next']);
  });
  test('tay run, di chuyển dọc, chỉ ngón trỏ đi nhanh: không lật', () => {
    const { acts, run } = swipeRig();
    run((i) => openAt(0.5 + (i % 2 ? 0.01 : -0.01)), 1000);
    run((i, n) => openAt(0.5, { cy: 0.4 + 0.4 * ease(i / n) }), 300);
    run((i, n) => POSES.point({ cx: 0.3 + 0.4 * ease(i / n) }), 250);
    expect(acts).toEqual([]);
  });
  test('vuốt quá ngắn được ghi lại kèm lý do', () => {
    const { acts, tries, run } = swipeRig();
    run(() => openAt(0.45), 300);
    run((i, n) => openAt(0.45 + 0.06 * ease(i / n)), 120);
    run(() => openAt(0.51), 300);
    expect(acts).toEqual([]);
    expect(tries.at(-1)?.reason).toBe('short');
  });
});

describe('vuốt trang trước và gập sách', () => {
  test('tay ở nửa phải màn hình vuốt ra ngoài (sang phải) quãng ngắn hơn vẫn lật về trang trước', () => {
    const { acts, run } = swipeRig();
    run(() => openAt(0.38), 300);                                    // ảnh camera cx 0.38 = nửa phải màn hình
    run((i, n) => openAt(0.38 - 0.13 * ease(i / n)), 260);
    run(() => openAt(0.25), 300);
    expect(acts).toEqual(['prev']);
  });
  test('quay mu bàn tay / nghiêng tay khi vuốt (nhận sai từng ngón) vẫn lật', () => {
    const { acts, run } = swipeRig();
    // tư thế "khác": 3 ngón duỗi nhưng ngón cái + ngón út bị nhận gập, xen lẫn khung nhòe chỉ thấy 2 ngón
    const tilted = (cx: number, i: number) => hand({ middle: 'ext', ring: i % 2 ? 'ext' : 'curl', pinky: 'curl', idxAngle: -8, cx });
    run(() => openAt(0.6), 300);
    run((i, n) => tilted(0.6 - 0.3 * ease(i / n), i), 260);
    run(() => openAt(0.3), 300);
    expect(acts).toEqual(['prev']);
  });
});

test('gập sách: hai tay đang cách xa đưa lại gần, che nhau (chỉ thấy 1 tay), giữ ngắn = gập', () => {
  const e = new GestureEngine(); const log: string[] = []; const tries: any[] = []; let t = 0;
  e.on('handsTogether', () => log.push('close')); e.on('handsApart', () => log.push('open')); e.on('swipeAttempt', a => tries.push(a));
  const run = (fn: () => Landmark[][], ms: number) => { for (let i = 0; i < ms / 33; i++) { t += 33; e.update(fn(), t, ASPECT); } };
  run(twoOpen(0.55), 500);                                           // hai tay cách nhau vừa phải (không cần dang rộng)
  for (let g = 0.55; g >= 0.3; g -= 0.05) run(twoOpen(g), 33);
  run(() => [POSES.open({ cx: 0.5 })], 260);                         // hai tay chồng lên nhau: chỉ thấy một
  expect(log).toEqual(['close']);
  expect(tries.at(-1)).toMatchObject({ kind: 'close', accepted: true });
});

test('hai tay chụm lại nhưng tư thế nhận chập chờn vẫn gập được', () => {
  const e = new GestureEngine(); let n = 0; let t = 0;
  e.on('handsTogether', () => n++);
  const flick = (g: number, i: number) => [POSES.open({ cx: 0.5 - g / 2 }), i % 3 === 0 ? POSES.vOpen({ cx: 0.5 + g / 2 }) : POSES.open({ cx: 0.5 + g / 2 })];
  let i = 0;
  const run = (g: number, ms: number) => { for (let k = 0; k < ms / 33; k++) { t += 33; e.update(flick(g, i++), t, ASPECT); } };
  run(0.6, 400); for (let g = 0.6; g >= 0.18; g -= 0.06) run(g, 33); run(0.18, 300);
  expect(n).toBe(1);
});

// ----- Con trỏ tương đối (như touchpad): nhấc tay rồi đặt lại, con trỏ đi tiếp từ chỗ cũ -----
describe('con trỏ tương đối', () => {
  const steps = (e: GestureEngine, t0: number, from: [number, number], to: [number, number], n: number, fn = POSES.point) => {
    let t = t0;
    for (let i = 0; i <= n; i++) { t += 33; const u = i / n; e.update(fn({ cx: from[0] + (to[0] - from[0]) * u, cy: from[1] + (to[1] - from[1]) * u }), t, ASPECT); }
    return t;
  };
  test('hạ tay ra khỏi khung rồi đưa lên lại: con trỏ không nhảy, đi tiếp từ chỗ cũ', () => {
    const e = new GestureEngine(); let t = 0;
    t = steps(e, t, [0.5, 0.6], [0.5, 0.6], 20);                 // giữ tay để vào chế độ trỏ
    t = steps(e, t, [0.5, 0.6], [0.5, 0.5], 30);                // đưa tay lên chậm: con trỏ đi lên
    const top = { ...e.cursor! };
    for (let i = 0; i < 10; i++) { t += 33; e.update(null, t, ASPECT); }   // hạ tay khỏi khung
    t = steps(e, t, [0.5, 0.7], [0.5, 0.7], 12);                 // đặt tay lại thấp hơn nhiều
    expect(Math.abs(e.cursor!.y - top.y)).toBeLessThan(0.02);
    t = steps(e, t, [0.5, 0.7], [0.5, 0.6], 30);                 // lần tay tiếp: con trỏ lên cao hơn nữa
    expect(e.cursor!.y).toBeLessThan(top.y - 0.15);
  });
  test('nắm tay rồi dời tay: con trỏ đứng yên (như nhấc ngón khỏi touchpad)', () => {
    const e = new GestureEngine(); let t = 0;
    t = steps(e, t, [0.5, 0.5], [0.5, 0.5], 20);
    const c0 = { ...e.cursor! };
    t = steps(e, t, [0.5, 0.5], [0.3, 0.8], 20, POSES.fist);
    t = steps(e, t, [0.3, 0.8], [0.3, 0.8], 15);
    expect(Math.hypot(e.cursor!.x - c0.x, e.cursor!.y - c0.y)).toBeLessThan(0.03);
  });
  test('chạm mép màn hình thì dừng ở mép, quay lại là đi ngay', () => {
    const e = new GestureEngine(); let t = 0;
    t = steps(e, t, [0.5, 0.5], [0.5, 0.5], 20);
    t = steps(e, t, [0.5, 0.5], [0.5, 0.1], 20);                 // đẩy lên quá mép
    expect(e.cursor!.y).toBe(0);
    t = steps(e, t, [0.5, 0.1], [0.5, 0.35], 10);
    expect(e.cursor!.y).toBeGreaterThan(0.05);
  });
  test('hạ tay nhanh ra mép dưới khung: con trỏ trả về chỗ trước cú hạ', () => {
    const e = new GestureEngine(); let t = 0;
    t = steps(e, t, [0.5, 0.5], [0.5, 0.5], 25);
    const c0 = { ...e.cursor! };
    t = steps(e, t, [0.5, 0.5], [0.5, 1.1], 4);                 // vụt xuống
    t += 33; e.update(null, t, ASPECT);
    expect(Math.abs(e.cursor!.y - c0.y)).toBeLessThan(0.05);
  });
  test('chế độ tuyệt đối vẫn như cũ', () => {
    const e = new GestureEngine(); e.setCursorMode('absolute', 1); let t = 0;
    t = steps(e, t, [0.5, 0.5], [0.5, 0.5], 20);
    for (let i = 0; i < 5; i++) { t += 33; e.update(null, t, ASPECT); }
    t = steps(e, t, [0.5, 0.75], [0.5, 0.75], 20);
    expect(e.cursor!.y).toBeGreaterThan(0.6);
  });
});

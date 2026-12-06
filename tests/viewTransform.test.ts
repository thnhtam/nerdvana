import { test, expect } from 'vitest';
import { zoomAt, clampPan, edgeSpeed } from '../src/lib/viewTransform';

test('zoom giữ điểm dưới con trỏ đứng yên', () => {
  const v = { s: 1, tx: 0, ty: 0 };
  const ax = 300, ay = 200;
  const c = { x: (ax - v.tx) / v.s, y: (ay - v.ty) / v.s };
  const v2 = zoomAt(v, 2.5, ax, ay);
  expect(v2.tx + c.x * v2.s).toBeCloseTo(ax);
  expect(v2.ty + c.y * v2.s).toBeCloseTo(ay);
  const v3 = zoomAt(v2, 1.3, ax, ay);              // zoom out cũng vậy
  expect(v3.tx + c.x * v3.s).toBeCloseTo(ax);
});

test('pan: ở 100% căn giữa; khi zoom chỉ được lệch tối đa bằng lề lúc 100%', () => {
  expect(clampPan({ s: 1, tx: 123, ty: 0 }, 800, 600, 1000, 600).tx).toBe(100);
  const p = clampPan({ s: 2, tx: 500, ty: -5000 }, 800, 600, 1000, 600);
  expect(p.tx).toBe(100);                 // lề trái tối đa 100
  expect(p.ty).toBe(600 - 1200);          // chiều dọc vừa khít nên không có lề
  expect(clampPan({ s: 2, tx: -50, ty: 0 }, 800, 600, 1000, 600).tx).toBe(-50);
});

test('tốc độ pan mép tăng khi càng sát mép', () => {
  expect(edgeSpeed(500, 1000)).toBe(0);
  expect(edgeSpeed(5, 1000)).toBeGreaterThan(edgeSpeed(80, 1000));
  expect(edgeSpeed(995, 1000)).toBeLessThan(0);
});


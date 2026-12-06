import { test, expect } from 'vitest';
import { slotsOf, nextOf, prevOf, startOf } from '../src/lib/spreads';

test('hai trang: bìa nằm nửa phải, sau đó các cặp chẵn–lẻ', () => {
  expect(slotsOf(1, 10, 'double')).toEqual([null, 1]);
  expect(slotsOf(3, 10, 'double')).toEqual([2, 3]);
  expect(slotsOf(10, 10, 'double')).toEqual([10, null]);
  expect(slotsOf(9, 9, 'double')).toEqual([8, 9]);
});

test('hai trang: lật tới/lui theo tờ', () => {
  expect(nextOf(1, 10, 'double')).toBe(2);
  expect(nextOf(2, 10, 'double')).toBe(4);
  expect(nextOf(10, 10, 'double')).toBe(10);
  expect(prevOf(4, 10, 'double')).toBe(2);
  expect(prevOf(2, 10, 'double')).toBe(1);
  expect(prevOf(1, 10, 'double')).toBe(1);
});

test('một trang: lật đúng từng trang', () => {
  expect(nextOf(3, 10, 'single')).toBe(4);
  expect(prevOf(3, 10, 'single')).toBe(2);
  expect(nextOf(10, 10, 'single')).toBe(10);
  expect(startOf(7, 10, 'single')).toBe(7);
});

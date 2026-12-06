// Tuỳ chọn giao diện vui (con trỏ emoji, vệt sáng lấp lánh): lưu trong localStorage, dùng ở mọi màn hình.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export interface Prefs { cursorEmoji: string; sparkles: boolean; holiday: boolean }
const DEFAULT: Prefs = { cursorEmoji: '', sparkles: true, holiday: true };
const KEY = 'nerdvana.prefs';

/** Emoji và điểm "mũi nhọn" (hotspot) trên ảnh 32×32 của con trỏ. */
export const CURSOR_EMOJIS: { emoji: string; label: string; hot: [number, number] }[] = [
  { emoji: '', label: 'Mặc định', hot: [0, 0] },
  { emoji: '👆', label: 'Ngón trỏ', hot: [13, 1] },
  { emoji: '✨', label: 'Lấp lánh', hot: [16, 16] },
  { emoji: '🪄', label: 'Đũa phép', hot: [3, 3] },
  { emoji: '⭐', label: 'Ngôi sao', hot: [16, 16] },
  { emoji: '🦄', label: 'Kỳ lân', hot: [6, 6] },
  { emoji: '🔥', label: 'Lửa', hot: [16, 4] },
  { emoji: '🐱', label: 'Mèo', hot: [16, 16] },
  { emoji: '🌸', label: 'Hoa', hot: [16, 16] },
  { emoji: '🚀', label: 'Tên lửa', hot: [4, 4] },
  { emoji: '🎯', label: 'Hồng tâm', hot: [16, 16] },
  { emoji: '📖', label: 'Sách', hot: [16, 16] },
];

export function cursorCss(emoji: string): string {
  const item = CURSOR_EMOJIS.find(c => c.emoji === emoji);
  if (!emoji || !item) return '';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32'><text x='50%' y='54%' dominant-baseline='middle' text-anchor='middle' font-size='26'>${emoji}</text></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") ${item.hot[0]} ${item.hot[1]}, auto`;
}

const Ctx = createContext<{ prefs: Prefs; setPrefs(p: Partial<Prefs>): void }>({ prefs: DEFAULT, setPrefs: () => {} });
export const usePrefs = () => useContext(Ctx);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, set] = useState<Prefs>(() => {
    try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULT; }
  });
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(prefs)); }, [prefs]);
  // Con trỏ emoji áp cho cả trang (ghi đè con trỏ riêng của nút, chữ...)
  useEffect(() => {
    const css = cursorCss(prefs.cursorEmoji);
    let el = document.getElementById('nerdvana-cursor') as HTMLStyleElement | null;
    if (!el) { el = document.createElement('style'); el.id = 'nerdvana-cursor'; document.head.append(el); }
    el.textContent = css ? `*, *::before, *::after { cursor: ${css} !important; }` : '';
  }, [prefs.cursorEmoji]);
  return <Ctx.Provider value={{ prefs, setPrefs: p => set(cur => ({ ...cur, ...p })) }}>{children}</Ctx.Provider>;
}

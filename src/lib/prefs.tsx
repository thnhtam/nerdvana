// Tuỳ chọn giao diện vui (con trỏ emoji, vệt sáng lấp lánh): lưu trong localStorage, dùng ở mọi màn hình.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export interface Prefs { cursorEmoji: string; sparkles: boolean; holiday: boolean }
const DEFAULT: Prefs = { cursorEmoji: '', sparkles: true, holiday: true };
const KEY = 'nerdvana.prefs';

/** Các emoji làm con trỏ. */
export const CURSOR_EMOJIS: { emoji: string; label: string }[] = [
  { emoji: '', label: 'Mặc định', },
  { emoji: '👆', label: 'Ngón trỏ', },
  { emoji: '✨', label: 'Lấp lánh', },
  { emoji: '🪄', label: 'Đũa phép', },
  { emoji: '⭐', label: 'Ngôi sao', },
  { emoji: '🦄', label: 'Kỳ lân', },
  { emoji: '🔥', label: 'Lửa', },
  { emoji: '🐱', label: 'Mèo', },
  { emoji: '🌸', label: 'Hoa', },
  { emoji: '🚀', label: 'Tên lửa', },
  { emoji: '🎯', label: 'Hồng tâm', },
  { emoji: '📖', label: 'Sách', },
];

/**
 * Con trỏ emoji: hình emoji thì mỗi máy vẽ một kiểu, khó biết đâu là "đầu nhọn". Vì vậy điểm chạm luôn là
 * mũi tên nhỏ ở góc trên-trái (toạ độ 1,1), emoji nằm lệch xuống dưới-phải như một nhãn dán.
 */
export function cursorCss(emoji: string): string {
  if (!emoji || !CURSOR_EMOJIS.some(c => c.emoji === emoji)) return '';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32'>`
    + `<text x='21' y='22' dominant-baseline='middle' text-anchor='middle' font-size='19'>${emoji}</text>`
    + `<path d='M1 1 L1 13 L4.2 9.8 L6.6 14.6 L8.6 13.6 L6.3 9 L10.6 9 Z' fill='white' stroke='black' stroke-width='1.1' stroke-linejoin='round'/>`
    + `</svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") 1 1, auto`;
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

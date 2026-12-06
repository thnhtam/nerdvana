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

/** Con trỏ emoji: điểm chạm là tâm của emoji (emoji vẽ căn giữa ảnh 32×32, điểm nóng 16,16). */
export function cursorCss(emoji: string): string {
  if (!emoji || !CURSOR_EMOJIS.some(c => c.emoji === emoji)) return '';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32'><text x='16' y='17' dominant-baseline='middle' text-anchor='middle' font-size='24'>${emoji}</text></svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") 16 16, auto`;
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

// Nhật ký các cú vuốt (chế độ thử vuốt): xem vì sao một cú vuốt không lật trang, và xuất ra tệp để gửi đi phân tích.
// Chỉ nằm trong bộ nhớ của trang, không lưu lại, không gửi đi đâu.
import { useSyncExternalStore } from 'react';
import type { SwipeAttempt } from './types';

export const SWIPE_REASON: Record<string, string> = {
  ok: 'Lật trang', exit: 'Lật trang (vuốt ra khỏi khung)',
  short: 'Quãng vuốt ngắn quá', slow: 'Vuốt chậm quá', diagonal: 'Vuốt chéo / dọc nhiều quá',
  long: 'Vuốt lâu quá (giống di tay)', pose: 'Không thấy rõ bàn tay mở', cooldown: 'Hai lần vuốt sát nhau quá',
  return: 'Bị coi là động tác đưa tay về',
  notClose: 'Hai tay chưa chụm đủ gần', notApart: 'Trước đó hai tay chưa cách xa', notHeld: 'Chụm lại chưa giữ đủ lâu',
};

interface State { recording: boolean; attempts: SwipeAttempt[]; startedAt: number }
let state: State = { recording: false, attempts: [], startedAt: 0 };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach(f => f()); };

export const swipeLog = {
  get: () => state,
  subscribe: (f: () => void) => { subs.add(f); return () => subs.delete(f); },
  setRecording: (on: boolean) => set({ recording: on, startedAt: on && !state.attempts.length ? Date.now() : state.startedAt }),
  add: (a: SwipeAttempt) => { if (state.recording) set({ attempts: [...state.attempts.slice(-299), a] }); },
  clear: () => set({ attempts: [], startedAt: Date.now() }),
  /** Tải tệp JSON: các cú vuốt + thông số lúc ghi (không có hình ảnh camera). */
  download(meta: Record<string, unknown>) {
    const data = { app: 'nerdvana', version: 2, exportedAt: new Date().toISOString(), meta, attempts: state.attempts };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `nerdvana-vuot-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

export const useSwipeLog = () => useSyncExternalStore(swipeLog.subscribe, swipeLog.get);

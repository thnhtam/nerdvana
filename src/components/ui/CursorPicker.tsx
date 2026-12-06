// Chọn con trỏ emoji và bật/tắt vệt sáng lấp lánh.
import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { CURSOR_EMOJIS, usePrefs } from '../../lib/prefs';

export default function CursorPicker() {
  const { prefs, setPrefs } = usePrefs();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button aria-label="Con trỏ và hiệu ứng" title="Con trỏ và hiệu ứng" data-testid="cursor-picker" onClick={() => setOpen(o => !o)}
        className={`grid h-9 min-w-9 place-items-center rounded-md px-2 hover:bg-white/10 ${open ? 'bg-white/10 text-accent' : ''}`}>
        {prefs.cursorEmoji ? <span className="text-lg leading-none">{prefs.cursorEmoji}</span> : <Sparkles size={18} />}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-64 rounded-xl bg-panel p-3 shadow-2xl" onMouseLeave={() => setOpen(false)}>
          <p className="mb-2 text-sm font-semibold">Con trỏ</p>
          <div className="grid grid-cols-6 gap-1">
            {CURSOR_EMOJIS.map(c => (
              <button key={c.label} title={c.label} aria-label={`Con trỏ ${c.label}`} onClick={() => setPrefs({ cursorEmoji: c.emoji })}
                className={`grid h-9 place-items-center rounded-md text-xl hover:bg-white/10 ${prefs.cursorEmoji === c.emoji ? 'bg-accent/25 ring-1 ring-accent' : ''}`}>
                {c.emoji || <span className="text-[10px] text-muted">Mặc định</span>}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" data-testid="sparkle-toggle" checked={prefs.sparkles} onChange={e => setPrefs({ sparkles: e.target.checked })} />
            Vệt sáng lấp lánh theo con trỏ
          </label>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" data-testid="holiday-toggle" checked={prefs.holiday} onChange={e => setPrefs({ holiday: e.target.checked })} />
            🎄 Dây kim tuyến và tuyết rơi
          </label>
        </div>
      )}
    </div>
  );
}

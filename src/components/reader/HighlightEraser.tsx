import { useEffect, useRef, useState } from 'react';
import { Eraser } from 'lucide-react';

interface Props {
  onPage: number; total: number;                 // số highlight ở trang đang xem / cả cuốn
  canUndo: boolean;
  onClearPage(): void; onClearAll(): void; onUndo(): void;
}

/** Nút cục tẩy trên thanh công cụ: xóa highlight của trang đang xem hoặc của cả cuốn (bấm hai lần để xác nhận). */
export default function HighlightEraser(p: Props) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) { setConfirm(false); return; }
    const close = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', close, true); addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', close, true); removeEventListener('keydown', esc); };
  }, [open]);
  useEffect(() => { if (!confirm) return; const id = setTimeout(() => setConfirm(false), 4000); return () => clearTimeout(id); }, [confirm]);

  const base = 'flex w-full items-center justify-between gap-3 rounded px-3 py-2 text-left text-sm disabled:opacity-40';
  const item = `${base} hover:bg-white/10 disabled:hover:bg-transparent`;
  return (
    <div ref={box} className="relative">
      <button aria-label="Xóa highlight" title="Xóa highlight" data-testid="hl-eraser" onClick={() => setOpen(v => !v)}
        className={`relative grid h-9 min-w-9 place-items-center rounded-md px-2 hover:bg-white/10 ${open ? 'bg-white/10 text-accent' : ''}`}>
        <Eraser size={18} />
        {p.total > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-accent px-1 text-[10px] font-bold leading-4 text-bg">{p.total}</span>}
      </button>
      {open && (
        <div className="absolute left-1/2 top-11 z-40 w-64 -translate-x-1/2 rounded-lg border border-line bg-panel p-1 shadow-xl" data-testid="hl-eraser-menu">
          <button className={item} disabled={!p.onPage} data-testid="hl-clear-page"
            onClick={() => { p.onClearPage(); setOpen(false); }}>
            <span>Xóa highlight ở trang này</span><span className="text-muted">{p.onPage}</span>
          </button>
          <button className={confirm ? `${base} bg-warn font-semibold text-bg` : item} disabled={!p.total} data-testid="hl-clear-all"
            onClick={() => { if (!confirm) { setConfirm(true); return; } p.onClearAll(); setOpen(false); }}>
            <span>{confirm ? 'Bấm lần nữa để xóa hết' : 'Xóa tất cả trong sách'}</span><span className={confirm ? '' : 'text-muted'}>{p.total}</span>
          </button>
          {p.canUndo && (
            <button className={item} data-testid="hl-undo" onClick={() => { p.onUndo(); setOpen(false); }}>
              <span>↶ Hoàn tác lần xóa vừa rồi</span>
            </button>
          )}
          <p className="px-3 pb-1 pt-2 text-xs text-muted">Muốn xóa một chỗ: bấm thẳng vào phần đã tô.</p>
        </div>
      )}
    </div>
  );
}

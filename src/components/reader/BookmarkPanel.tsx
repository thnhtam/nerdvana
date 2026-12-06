import { X, Trash2 } from 'lucide-react';
import type { Bookmark } from '../../database/db';

interface Props { bookmarks: Bookmark[]; current: number[]; onGo(p: number): void; onDelete(id: string): void; onClose(): void }

export default function BookmarkPanel({ bookmarks, current, onGo, onDelete, onClose }: Props) {
  return (
    <aside className="fixed right-3 top-16 z-30 w-64 rounded-xl bg-panel p-3 shadow-2xl" data-testid="bookmark-panel">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Bookmark</h2>
        <button aria-label="Đóng" onClick={onClose} className="rounded p-1 hover:bg-white/10"><X size={16} /></button>
      </div>
      {bookmarks.length === 0 && <p className="text-sm text-muted">Chưa có bookmark. Bấm biểu tượng dải ruy băng hoặc phím B.</p>}
      <ul className="max-h-[60vh] space-y-1 overflow-auto">
        {bookmarks.map(b => (
          <li key={b.id} className={`flex items-center rounded-md ${current.includes(b.page) ? 'bg-accent/15' : 'hover:bg-white/5'}`}>
            <button className="flex-1 px-2 py-1.5 text-left text-sm" onClick={() => onGo(b.page)}>Trang {b.page}</button>
            <button aria-label={`Xóa bookmark trang ${b.page}`} className="p-1.5 text-muted hover:text-warn" onClick={() => onDelete(b.id)}><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
    </aside>
  );
}

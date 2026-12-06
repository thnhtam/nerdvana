import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Bookmark, BookmarkCheck, List, Hand, SlidersHorizontal, CircleHelp, BookOpen, FileText, Highlighter } from 'lucide-react';
import { HIGHLIGHT_COLORS } from '../../database/db';
import CursorPicker from '../ui/CursorPicker';
import HighlightEraser from './HighlightEraser';

interface Props {
  title: string; page: number; pages: number[]; count: number; zoom: number; hasText: boolean;
  bookmarked: boolean; cvOn: boolean; cvState: string; panel: string;
  layout: 'double' | 'single'; pen: boolean; color: string;
  onLayout(l: 'double' | 'single'): void; onPen(): void; onColor(c: string): void;
  onBack(): void; onPrev(): void; onNext(): void; onGoTo(n: number): void;
  onZoomIn(): void; onZoomOut(): void; onZoomReset(): void;
  hlOnPage: number; hlTotal: number; canUndoHl: boolean; onClearPageHl(): void; onClearAllHl(): void; onUndoHl(): void;
  onBookmark(): void; onToggleCv(): void; onPanel(p: 'bookmarks' | 'settings' | 'help'): void;
}

const Btn = ({ label, onClick, active, children, testId }: { label: string; onClick(): void; active?: boolean; children: ReactNode; testId?: string }) => (
  <button aria-label={label} title={label} onClick={onClick} data-testid={testId}
    className={`grid h-9 min-w-9 place-items-center rounded-md px-2 hover:bg-white/10 ${active ? 'bg-white/10 text-accent' : ''}`}>
    {children}
  </button>
);

export default function Toolbar(p: Props) {
  const [input, setInput] = useState(String(p.page));
  useEffect(() => setInput(String(p.page)), [p.page]);
  const label = p.pages.length === 2 ? `${p.pages[0]}–${p.pages[1]}` : String(p.pages[0]);

  return (
    <header className="flex h-13 items-center gap-1 border-b border-line bg-panel px-3">
      <Btn label="Về giá sách" onClick={p.onBack}><ArrowLeft size={18} /></Btn>
      <span className="mx-2 max-w-[22vw] truncate text-sm text-muted" title={p.title}>{p.title}</span>
      {!p.hasText && <span className="rounded bg-line px-2 py-0.5 text-xs text-muted" title="PDF dạng ảnh scan">Không hỗ trợ highlight văn bản</span>}

      <div className="mx-auto flex items-center gap-1">
        <Btn label="Trang trước" onClick={p.onPrev} testId="prev"><ChevronLeft size={20} /></Btn>
        <form onSubmit={e => { e.preventDefault(); const n = parseInt(input); if (n) p.onGoTo(n); }} className="flex items-center gap-1 text-sm">
          <input aria-label="Số trang" data-testid="page-input" value={input} onChange={e => setInput(e.target.value.replace(/\D/g, ''))}
            onBlur={() => setInput(String(p.page))} className="w-12 rounded bg-bg px-1 py-1 text-center" />
          <span className="text-muted" data-testid="page-label" data-spread={label}>/ {p.count}</span>
        </form>
        <Btn label="Trang sau" onClick={p.onNext} testId="next"><ChevronRight size={20} /></Btn>
        <span className="mx-2 h-6 w-px bg-line" />
        <Btn label="Thu nhỏ (−)" onClick={p.onZoomOut}><ZoomOut size={18} /></Btn>
        <button onClick={p.onZoomReset} title="Về 100% (phím 0)" data-testid="zoom-label" className="w-14 rounded-md py-1 text-sm hover:bg-white/10">{Math.round(p.zoom * 100)}%</button>
        <Btn label="Phóng to (+)" onClick={p.onZoomIn}><ZoomIn size={18} /></Btn>
        <span className="mx-2 h-6 w-px bg-line" />
        <Btn label={p.bookmarked ? 'Bỏ bookmark (B)' : 'Bookmark trang này (B)'} onClick={p.onBookmark} active={p.bookmarked} testId="bookmark">
          {p.bookmarked ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
        </Btn>
        <Btn label="Danh sách bookmark" onClick={() => p.onPanel('bookmarks')} active={p.panel === 'bookmarks'}><List size={18} /></Btn>
        <span className="mx-2 h-6 w-px bg-line" />
        <Btn label={p.layout === 'double' ? 'Đang xem hai trang (bấm để xem một trang)' : 'Đang xem một trang (bấm để xem hai trang)'}
          testId="layout" onClick={() => p.onLayout(p.layout === 'double' ? 'single' : 'double')}>
          {p.layout === 'double' ? <BookOpen size={18} /> : <FileText size={18} />}
        </Btn>
        {p.hasText && (<>
          <Btn label={p.pen ? 'Bút highlight: bật (chọn chữ là tô màu)' : 'Bút highlight: tắt'} onClick={p.onPen} active={p.pen} testId="pen">
            <Highlighter size={18} />
          </Btn>
          <div className="flex items-center">
            {HIGHLIGHT_COLORS.map(c => (
              <button key={c} aria-label={`Màu highlight ${c}`} onClick={() => p.onColor(c)} data-testid="hl-color"
                className="grid h-9 w-7 place-items-center rounded-md hover:bg-white/10">   {/* vùng bấm rộng hơn chấm màu */}
                <span className={`h-5 w-5 rounded-full border-2 ${p.color === c ? 'border-ink' : 'border-transparent'}`} style={{ background: c }} />
              </button>
            ))}
          </div>
        </>)}
        {(p.hasText || p.hlTotal > 0) && (
          <HighlightEraser onPage={p.hlOnPage} total={p.hlTotal} canUndo={p.canUndoHl}
            onClearPage={p.onClearPageHl} onClearAll={p.onClearAllHl} onUndo={p.onUndoHl} />
        )}
      </div>

      <CursorPicker />
      <Btn label="Hướng dẫn cử chỉ" onClick={() => p.onPanel('help')} active={p.panel === 'help'}><CircleHelp size={18} /></Btn>
      <Btn label="Cài đặt cử chỉ" onClick={() => p.onPanel('settings')} active={p.panel === 'settings'}><SlidersHorizontal size={18} /></Btn>
      <button onClick={p.onToggleCv} data-testid="cv-toggle" disabled={p.cvState === 'loading'}
        className={`ml-1 flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold text-bg disabled:opacity-70 ${p.cvOn ? 'bg-ok' : 'bg-accent'}`}>
        <Hand size={16} />
        {p.cvState === 'loading' ? 'Đang tải mô hình…' : p.cvOn ? 'Tắt cử chỉ' : 'Bật cử chỉ'}
      </button>
    </header>
  );
}

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { type Book, readStatus, progress } from '../../database/db';
import { openBook } from '../../lib/nav';

const STATUS = { unread: 'Chưa đọc', reading: 'Đang đọc', done: 'Đã đọc' } as const;
const STATUS_CLS = { unread: 'bg-line text-muted', reading: 'bg-accent/20 text-accent', done: 'bg-ok/20 text-ok' } as const;

export default function BookCard({ book, onDelete }: { book: Book; onDelete: () => void }) {
  const [cover, setCover] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(book.cover);
    setCover(url);
    return () => URL.revokeObjectURL(url);
  }, [book.cover]);
  const st = readStatus(book);
  const pct = Math.round(progress(book) * 100);

  return (
    <article className="group relative" data-testid="book-card">
      <button onClick={() => openBook(book.id)} className="block w-full text-left" title={`Mở “${book.title}”`}>
        <div className="aspect-[3/4] overflow-hidden rounded-md bg-white shadow-lg shadow-black/40 transition group-hover:-translate-y-1">
          {cover && <img src={cover} alt="" className="h-full w-full object-cover object-top" />}
        </div>
        <h3 className="mt-2 line-clamp-2 text-sm font-medium">{book.title}</h3>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <span>{book.pageCount} trang</span>
          <span className={`rounded px-1.5 py-0.5 ${STATUS_CLS[st]}`}>{STATUS[st]}</span>
          {!book.hasTextLayer && <span title="PDF dạng ảnh scan: không hỗ trợ highlight văn bản">Scan</span>}
        </div>
        <div className="mt-1.5 h-1 rounded bg-line"><div className="h-1 rounded bg-accent" style={{ width: `${pct}%` }} /></div>
      </button>
      <button onClick={onDelete} aria-label={`Xóa ${book.title}`}
        className="absolute right-1.5 top-1.5 rounded-md bg-black/60 p-1.5 opacity-0 transition hover:bg-warn group-hover:opacity-100 focus:opacity-100">
        <Trash2 size={15} />
      </button>
    </article>
  );
}

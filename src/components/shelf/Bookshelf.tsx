// Giá sách: chỉ chuột và bàn phím. Không tải mô hình, không bật camera ở màn hình này.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookPlus, Search, Library } from 'lucide-react';
import { db, type Book } from '../../database/db';
import { addBookFiles, deleteBook, storageUsage, formatBytes, isPdf, isEpub, ACCEPT } from '../../services/libraryService';
import { useToast } from '../ui/Toast';
import ConfirmDialog from '../ui/ConfirmDialog';
import BookCard from './BookCard';
import CursorPicker from '../ui/CursorPicker';

type Sort = 'added' | 'opened';

export default function Bookshelf() {
  const books = useLiveQuery(() => db.books.toArray(), []);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>(() => (localStorage.getItem('nerdvana.sort') as Sort) || 'opened');
  const [busy, setBusy] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [toDelete, setToDelete] = useState<Book | null>(null);
  const [usage, setUsage] = useState<string>('');
  const [errors, setErrors] = useState<{ file: string; message: string }[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => { localStorage.setItem('nerdvana.sort', sort); }, [sort]);
  useEffect(() => {
    storageUsage().then(u => setUsage(u ? `Đã dùng ${formatBytes(u.used)} / ${formatBytes(u.quota)}` : ''));
  }, [books?.length]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (books ?? [])
      .filter(b => !q || b.title.toLowerCase().includes(q) || b.fileName.toLowerCase().includes(q))
      .sort((a, b) => sort === 'added' ? b.createdAt - a.createdAt : (b.lastOpenedAt ?? b.createdAt) - (a.lastOpenedAt ?? a.createdAt));
  }, [books, query, sort]);

  async function add(files: File[]) {
    if (busy) return;
    const ok = files.filter(f => isPdf(f) || isEpub(f));
    const bad = files.filter(f => !ok.includes(f)).map(f => ({ file: f.name, message: 'Chỉ nhận tệp PDF hoặc EPUB.' }));
    if (!ok.length) { setErrors(bad); return; }
    setBusy(ok.length); setErrors([]);
    try {
      const res = await addBookFiles(ok, (done, total) => setBusy(total - done));
      setErrors([...bad, ...res.errors]);
      if (res.added.length) toast(`Đã thêm ${res.added.length} sách.`);
    } catch (e) {
      setErrors([...bad, { file: ok.map(f => f.name).join(', '), message: `Lỗi không mong đợi: ${(e as Error)?.name ?? e}` }]);
    } finally {
      setBusy(0);                                        // không bao giờ kẹt ở trạng thái "đang nạp"
      storageUsage().then(u => setUsage(u ? `Đã dùng ${formatBytes(u.used)} / ${formatBytes(u.quota)}` : ''));
    }
  }

  async function addSample() {
    const get = async (url: string, name: string, type: string) => new File([await (await fetch(url)).blob()], name, { type });
    add([
      await get('samples/sach-mau.pdf', 'Sách mẫu Nerdvana.pdf', 'application/pdf'),
      await get('samples/sach-mau.epub', 'Sách EPUB mẫu.epub', 'application/epub+zip'),
    ]);
  }

  return (
    <div
      className={`flex h-full flex-col ${dragOver ? 'bg-accent/5' : ''}`}
      onDragOver={e => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={e => { if (e.currentTarget === e.target) setDragOver(false); }}
      onDrop={e => { e.preventDefault(); setDragOver(false); add([...e.dataTransfer.files]); }}
    >
      <header className="flex items-center gap-3 border-b border-line bg-panel px-5 py-3">
        <Library className="text-accent" size={22} />
        <h1 className="mr-4 text-lg font-semibold">Nerdvana</h1>
        <label className="flex items-center gap-2 rounded-md bg-bg px-3 py-1.5">
          <Search size={16} className="text-muted" />
          <input aria-label="Tìm theo tên" placeholder="Tìm theo tên…" value={query} onChange={e => setQuery(e.target.value)}
            className="w-56 bg-transparent outline-none placeholder:text-muted" />
        </label>
        <select aria-label="Sắp xếp" value={sort} onChange={e => setSort(e.target.value as Sort)} className="rounded-md bg-bg px-2 py-1.5">
          <option value="opened">Đọc gần nhất</option>
          <option value="added">Ngày thêm</option>
        </select>
        <div className="ml-auto flex items-center gap-2">
          <CursorPicker />
          <button onClick={addSample} className="rounded-md border border-line px-3 py-1.5 hover:bg-white/5">Thêm sách mẫu</button>
          <button onClick={() => fileRef.current?.click()} disabled={busy > 0}
            className="flex items-center gap-2 rounded-md bg-accent px-3 py-1.5 font-semibold text-bg hover:brightness-110 disabled:opacity-60">
            <BookPlus size={18} /> {busy ? `Đang nạp ${busy} tệp…` : 'Thêm PDF / EPUB'}
          </button>
          <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden data-testid="file-input"
            onChange={e => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
        </div>
      </header>

      <main className="flex-1 overflow-auto p-6">
        {errors.length > 0 && (
          <div role="alert" data-testid="upload-errors" className="mb-5 rounded-lg border border-warn/40 bg-warn/10 p-3 text-sm">
            <div className="mb-1 flex items-center justify-between">
              <b>Có {errors.length} tệp chưa nạp được</b>
              <button className="text-muted hover:text-ink" onClick={() => setErrors([])}>Đóng</button>
            </div>
            <ul className="list-inside list-disc text-muted">{errors.map((e, i) => <li key={i}><span className="text-ink">{e.file}</span>: {e.message}</li>)}</ul>
          </div>
        )}
        {books && books.length === 0 && (
          <div className="mx-auto mt-24 max-w-md rounded-2xl border-2 border-dashed border-line p-10 text-center text-muted">
            <p className="mb-2 text-lg text-ink">Giá sách đang trống</p>
            <p>Kéo thả PDF hoặc EPUB vào đây, bấm <b>Thêm PDF / EPUB</b>, hoặc thử <b>Thêm sách mẫu</b>.</p>
          </div>
        )}
        {books && books.length > 0 && shown.length === 0 && <p className="text-muted">Không có sách nào khớp “{query}”.</p>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-6">
          {shown.map(b => <BookCard key={b.id} book={b} onDelete={() => setToDelete(b)} />)}
        </div>
      </main>

      <footer className="border-t border-line px-5 py-2 text-xs text-muted">
        {books?.length ?? 0} sách · {usage} · Dữ liệu chỉ lưu trong trình duyệt này
      </footer>

      {toDelete && (
        <ConfirmDialog
          title="Xóa sách?"
          body={`“${toDelete.title}” sẽ bị xóa khỏi giá, kèm toàn bộ highlight, bookmark và tiến độ đọc. Không hoàn tác được.`}
          confirmLabel="Xóa"
          onCancel={() => setToDelete(null)}
          onConfirm={async () => { await deleteBook(toDelete.id); setToDelete(null); toast('Đã xóa sách.'); }}
        />
      )}
    </div>
  );
}

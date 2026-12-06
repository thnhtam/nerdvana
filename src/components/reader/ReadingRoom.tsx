// Phòng đọc. Chuột, bàn phím và cử chỉ cùng gọi một tầng "hành động đọc" (actions bên dưới).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings, saveSettings, DEFAULT_SETTINGS, type Book, type Settings, type Highlight } from '../../database/db';
import { openSource, type ReaderSource, type PageSize } from '../../services/readerSource';
import { getPageBitmap } from '../../services/pageCache';
import { slotsOf, startOf, nextOf, prevOf, visiblePages, type Slot } from '../../lib/spreads';
import { clampPan, zoomAt, clampZoom, type View } from '../../lib/viewTransform';
import { selectionToPageRects, snapSelectionToWords, caretAt, snapToWord, selectBetween } from '../../lib/textSelection';
import { goShelf } from '../../lib/nav';
import { useToast } from '../ui/Toast';
import { useGestureControl, type GestureActions } from '../../hooks/useGestureControl';
import type { Point } from '../../gesture/types';
import FlipBook, { type FlipAnim } from './FlipBook';
import Toolbar from './Toolbar';
import BookmarkPanel from './BookmarkPanel';
import CameraPanel from '../vision/CameraPanel';
import VirtualCursor from '../vision/VirtualCursor';

function geometry(slots: Slot[], sizes: PageSize[], vw: number, vh: number) {
  const ratio = (p: Slot, other: Slot) => { const s = sizes[(p ?? other ?? 1) - 1]; return s.w / s.h; };
  const ratios = slots.map((p, i) => ratio(p, slots[1 - i] ?? null));
  const h = Math.max(50, Math.min(vh - 48, (vw - 48) / ratios.reduce((a, b) => a + b, 0)));
  const widths = ratios.map(r => r * h);
  return { h, widths, w: widths.reduce((a, b) => a + b, 0) };
}

export default function ReadingRoom({ bookId }: { bookId: string }) {
  const toast = useToast();
  const [book, setBook] = useState<Book | null>(null);
  const [source, setSource] = useState<ReaderSource | null>(null);
  const [page, setPage] = useState(1);
  const [view, setView] = useState<View>({ s: 1, tx: 0, ty: 0 });
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const [res, setRes] = useState(1);
  const [anim, setAnim] = useState<(FlipAnim & { target: number }) | null>(null);
  const [cvOn, setCvOn] = useState(false);
  const [panel, setPanel] = useState<'none' | 'bookmarks' | 'settings' | 'help'>('none');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [pen, setPen] = useState(true);                       // chọn chữ = highlight
  const [hlMenu, setHlMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const layoutMode = settings.pageLayout;

  // ---------- Mở sách, khôi phục trạng thái ----------
  useEffect(() => {
    let alive = true; let opened: ReaderSource | null = null;
    (async () => {
      const b = await db.books.get(bookId);
      const file = b && await db.files.get(bookId);
      if (!b || !file) { toast('Không tìm thấy sách này.'); goShelf(); return; }
      try { opened = await openSource(b.format ?? 'pdf', await file.data.arrayBuffer()); }
      catch (e) { toast((e as Error).message); goShelf(); return; }
      if (!alive) { opened.close(); return; }
      await db.books.update(bookId, { lastOpenedAt: Date.now(), pageCount: opened.count });
      const st = await getSettings();
      setSettings(st);
      setBook(b); setSource(opened);
      setPage(startOf(Math.min(b.lastPage, opened.count), opened.count, st.pageLayout));
      setView({ s: clampZoom(b.zoom || 1), tx: 0, ty: 0 });
    })();
    return () => { alive = false; opened?.close(); };
  }, [bookId, toast]);

  useLayoutEffect(() => {
    const el = viewportRef.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setVp({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [source]);

  const count = source?.count ?? 0;
  const sizes = source?.sizes ?? [];
  const slots = useMemo(() => (count ? slotsOf(page, count, layoutMode) : []), [page, count, layoutMode]);
  const geo = useMemo(() => (slots.length && sizes.length && vp.w ? geometry(slots, sizes, vp.w, vp.h) : null), [slots, sizes, vp]);

  const fit = useCallback((v: View) => (geo ? clampPan(v, geo.w, geo.h, vp.w, vp.h) : v), [geo, vp]);
  const shown = fit(view);
  const viewRef = useRef(shown); viewRef.current = shown;

  // Độ nét: vẽ lại khi mức zoom đứng yên 250ms; giới hạn số điểm ảnh để không tốn bộ nhớ.
  useEffect(() => {
    if (!geo) return;
    const id = setTimeout(() => {
      const dpr = window.devicePixelRatio || 1;
      const maxRes = Math.sqrt(16e6 / (geo.widths[0] * geo.h));
      setRes(Math.min(maxRes, Math.max(1, Math.ceil(shown.s * 2) / 2) * dpr));
    }, 250);
    return () => clearTimeout(id);
  }, [shown.s, geo]);

  // Render sẵn các trang lân cận vào bộ đệm để lật trang không phải chờ.
  useEffect(() => {
    if (source?.kind !== 'pdf' || !geo || anim) return;
    const doc = source.doc;
    const id = setTimeout(() => {
      for (const p of [nextOf(page, count, layoutMode), prevOf(page, count, layoutMode)]) {
        slotsOf(p, count, layoutMode).forEach((s, i) => { if (s) getPageBitmap(doc, s, geo.widths[i] ?? geo.widths[0], res).catch(() => {}); });
      }
    }, 150);
    return () => clearTimeout(id);
  }, [source, geo, page, count, layoutMode, res, anim]);

  // ---------- Tự động lưu ----------
  useEffect(() => {
    if (!book) return;
    const id = setTimeout(() => db.books.update(book.id, { lastPage: page, zoom: Math.round(view.s * 100) / 100 }), 300);
    return () => clearTimeout(id);
  }, [book, page, view.s]);

  // ---------- Hành động đọc ----------
  const animRef = useRef(anim); animRef.current = anim;
  const goTo = useCallback(async (n: number, dir?: 'next' | 'prev') => {
    if (!count || !source || !geo || animRef.current) return;
    const target = startOf(Math.max(1, Math.min(count, n)), count, layoutMode);
    if (target === page) { toast(target === 1 ? 'Đang ở bìa sách' : 'Đã tới trang cuối', 1200); return; }
    getSelection()?.removeAllRanges(); setHlMenu(null);
    if (viewRef.current.s > 1.001) { setPage(target); return; }     // đang zoom: chuyển thẳng, không hiệu ứng
    const to = slotsOf(target, count, layoutMode);
    // Chuẩn bị sẵn ảnh các trang dùng trong hiệu ứng (thường đã có trong bộ đệm).
    if (source.kind === 'pdf') {
      await Promise.all([...slots, ...to].map((s, i) => (s ? getPageBitmap(source.doc, s, geo.widths[i % geo.widths.length], res) : null)));
    }
    setAnim({ dir: dir ?? (target > page ? 'next' : 'prev'), from: slots, to, target });
  }, [count, source, geo, page, layoutMode, slots, res, toast]);
  const onAnimDone = useCallback(() => { setPage(p => animRef.current?.target ?? p); setAnim(null); }, []);
  const next = useCallback(() => goTo(nextOf(page, count, layoutMode), 'next'), [goTo, page, count, layoutMode]);
  const prev = useCallback(() => goTo(prevOf(page, count, layoutMode), 'prev'), [goTo, page, count, layoutMode]);

  const toViewport = useCallback((p: Point) => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: p.x * innerWidth - r.left, y: p.y * innerHeight - r.top };
  }, []);
  const zoomTo = useCallback((s: number, anchor?: { x: number; y: number }) => {
    const a = anchor ?? { x: vp.w / 2, y: vp.h / 2 };
    setView(fit(zoomAt(viewRef.current, s, a.x, a.y)));
  }, [fit, vp]);
  const panBy = useCallback((dx: number, dy: number) => {
    const v = viewRef.current;
    setView(fit({ s: v.s, tx: v.tx + dx, ty: v.ty + dy }));
  }, [fit]);

  // ---------- Highlight ----------
  const highlights = useLiveQuery(() => db.highlights.where('bookId').equals(bookId).toArray(), [bookId]) ?? [];
  const commitSelection = useCallback(async () => {
    if (!book) return;
    const sel = getSelection();
    snapSelectionToWords(sel);
    const groups = selectionToPageRects(sel);
    if (!groups.length) return;
    await db.highlights.bulkAdd(groups.map(g => ({
      id: crypto.randomUUID(), bookId, page: g.page, text: g.text, rects: g.rects, color: settings.highlightColor, createdAt: Date.now(),
    } satisfies Highlight)));
    sel?.removeAllRanges();
  }, [book, bookId, settings.highlightColor]);

  function highlightAt(x: number, y: number): Highlight | null {
    const el = document.elementsFromPoint(x, y).find(e => e.hasAttribute('data-page-view'));
    if (!el) return null;
    const r = el.getBoundingClientRect(), pg = Number(el.getAttribute('data-page-view'));
    const px = (x - r.left) / r.width, py = (y - r.top) / r.height;
    return highlights.find(h => h.page === pg && h.rects.some(q => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h)) ?? null;
  }

  const actions = useRef<GestureActions>(null as unknown as GestureActions);
  actions.current = {
    next, prev, panBy, notify: m => toast(m, 1500),
    zoomLevel: () => viewRef.current.s,
    zoomTo: (s, anchorScreen) => zoomTo(s, toViewport(anchorScreen)),
    openBook: () => { if (page === 1) next(); },
    closeBook: () => { if (page !== 1) { setView({ s: 1, tx: 0, ty: 0 }); viewRef.current = { s: 1, tx: 0, ty: 0 }; goTo(1, 'prev'); } },
    commitSelection,
  };

  // Móc kiểm thử: chạy đúng đường đi của "kéo chữ V để highlight" mà không cần webcam.
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__nerdvanaTest = {
      gestureSelect(x1: number, y1: number, x2: number, y2: number) {
        const c = caretAt(x1, y1); if (!c) return false;
        const ok = selectBetween(snapToWord(c, -1), x2, y2);
        if (ok) actions.current.commitSelection();
        return ok;
      },
      openBook: () => actions.current.openBook(),
      closeBook: () => actions.current.closeBook(),
    };
  }, []);

  // Bàn phím
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, select, textarea')) return;
      const zoomed = viewRef.current.s > 1.001;
      const step = 80;
      switch (e.key) {
        case 'ArrowRight': if (zoomed) panBy(-step, 0); else next(); break;
        case 'ArrowLeft': if (zoomed) panBy(step, 0); else prev(); break;
        case 'ArrowDown': if (zoomed) panBy(0, -step); break;
        case 'ArrowUp': if (zoomed) panBy(0, step); break;
        case 'PageDown': next(); break;
        case 'PageUp': prev(); break;
        case 'Home': goTo(1, 'prev'); break;
        case '+': case '=': zoomTo(viewRef.current.s * 1.25); break;
        case '-': zoomTo(viewRef.current.s / 1.25); break;
        case '0': zoomTo(1); break;
        case 'b': case 'B': toggleBookmark(); break;
        case 'Escape': setPanel('none'); setHlMenu(null); break;
        default: return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Chuột: Ctrl + lăn = zoom quanh chuột; lăn khi đang zoom = pan.
  useEffect(() => {
    const el = viewportRef.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(viewRef.current.s * Math.exp(-e.deltaY * 0.002), { x: e.clientX - r.left, y: e.clientY - r.top }); }
      else if (viewRef.current.s > 1.001) { e.preventDefault(); panBy(-e.deltaX, -e.deltaY); }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomTo, panBy, source]);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const spaceHeld = useRef(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('input')) { spaceHeld.current = true; e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') spaceHeld.current = false; };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // ---------- Bookmark ----------
  const bookmarks = useLiveQuery(() => db.bookmarks.where('bookId').equals(bookId).sortBy('page'), [bookId]) ?? [];
  const visible = count ? visiblePages(page, count, layoutMode) : [];
  const marked = bookmarks.find(b => visible.includes(b.page));
  async function toggleBookmark() {
    if (!book) return;
    if (marked) { await db.bookmarks.delete(marked.id); toast('Đã bỏ bookmark'); }
    else { await db.bookmarks.add({ id: crypto.randomUUID(), bookId, page, createdAt: Date.now() }); toast(`Đã bookmark trang ${page}`); }
  }

  // ---------- Cài đặt + Computer Vision ----------
  // Lưu cài đặt có trễ một chút, để kéo thanh trượt/khung camera không ghi vào IndexedDB liên tục.
  const pendingSave = useRef<{ patch: Partial<Settings>; timer: number }>({ patch: {}, timer: 0 });
  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings(s => ({ ...s, ...patch }));
    const ps = pendingSave.current; ps.patch = { ...ps.patch, ...patch };
    clearTimeout(ps.timer); ps.timer = window.setTimeout(() => { saveSettings(ps.patch); ps.patch = {}; }, 300);
  }, []);
  const setLayout = (l: Settings['pageLayout']) => { updateSettings({ pageLayout: l }); setPage(p => startOf(p, count, l)); setView({ s: 1, tx: 0, ty: 0 }); };
  const smoothing = useMemo(() => ({ minCutoff: settings.minCutoff, beta: settings.beta }), [settings.minCutoff, settings.beta]);
  const crop = useMemo(() => ({ zoom: settings.cameraZoom, cx: settings.cropX, cy: settings.cropY }), [settings.cameraZoom, settings.cropX, settings.cropY]);
  const cv = useGestureControl({ enabled: cvOn, actions, video: videoRef, overlay: overlayRef, cursor: cursorRef, viewport: viewportRef, smoothing, swipeSensitivity: settings.swipeSensitivity ?? 1, crop });
  useEffect(() => {
    if (cv.state === 'error') { toast(cv.error ?? 'Lỗi camera', 4000); setCvOn(false); }
  }, [cv.state, cv.error, toast]);
  useEffect(() => {
    if (cvOn && !localStorage.getItem('nerdvana.seenHelp')) { setPanel('help'); localStorage.setItem('nerdvana.seenHelp', '1'); }
  }, [cvOn]);

  if (!book || !source) return <div className="grid h-full place-items-center text-muted">Đang mở sách…</div>;

  const zoomed = shown.s > 1.001;
  return (
    <div className="flex h-full flex-col">
      <Toolbar
        title={book.title} page={page} pages={visible} count={count} zoom={shown.s} hasText={book.hasTextLayer}
        bookmarked={!!marked} cvState={cv.state} cvOn={cvOn} panel={panel} layout={layoutMode}
        pen={pen} color={settings.highlightColor}
        onBack={goShelf} onPrev={prev} onNext={next} onGoTo={n => goTo(n)}
        onZoomIn={() => zoomTo(shown.s * 1.25)} onZoomOut={() => zoomTo(shown.s / 1.25)} onZoomReset={() => zoomTo(1)}
        onBookmark={toggleBookmark} onToggleCv={() => setCvOn(v => !v)} onLayout={setLayout}
        onPen={() => setPen(v => !v)} onColor={c => { updateSettings({ highlightColor: c }); setPen(true); }}
        onPanel={p => setPanel(cur => (cur === p ? 'none' : p))}
      />

      <div ref={viewportRef} data-testid="viewport"
        className={`relative flex-1 overflow-hidden ${zoomed ? 'cursor-grab' : ''}`}
        onPointerDown={e => {
          setHlMenu(null);
          // Kéo trên chữ = chọn chữ; kéo chỗ trống, giữ phím Space hoặc dùng nút chuột giữa = di chuyển trang.
          const onText = !!(e.target as Element).closest('.textLayer span, .epubText');
          if (zoomed && ((e.button === 0 && (!onText || spaceHeld.current)) || e.button === 1)) {
            e.preventDefault(); drag.current = { x: e.clientX, y: e.clientY, moved: false };
          }
        }}
        onPointerMove={e => {
          if (!drag.current) return;
          panBy(e.clientX - drag.current.x, e.clientY - drag.current.y);
          drag.current = { x: e.clientX, y: e.clientY, moved: true };
        }}
        onPointerUp={e => {
          const wasDrag = drag.current?.moved; drag.current = null;
          if (wasDrag) return;
          const sel = getSelection();
          if (pen && sel && !sel.isCollapsed) { commitSelection(); return; }   // thả chuột sau khi chọn chữ = highlight
          const h = highlightAt(e.clientX, e.clientY);
          if (h) setHlMenu({ id: h.id, x: e.clientX, y: e.clientY });
        }}
      >
        {geo && (
          <div className="absolute left-0 top-0 origin-top-left" data-testid="content"
            style={{ width: geo.w, height: geo.h, transform: `translate(${shown.tx}px, ${shown.ty}px) scale(${shown.s})` }}>
            <FlipBook source={source} slots={slots} widths={geo.widths} h={geo.h} res={res} hasText={book.hasTextLayer}
              highlights={highlights} anim={anim} onAnimDone={onAnimDone} />
            {!zoomed && !anim && (<>
              <button aria-label="Trang trước" data-testid="edge-prev" onClick={prev}
                className="absolute inset-y-0 left-0 z-[4] w-[4%] cursor-w-resize hover:bg-gradient-to-r hover:from-accent/15" />
              <button aria-label="Trang sau" data-testid="edge-next" onClick={next}
                className="absolute inset-y-0 right-0 z-[4] w-[4%] cursor-e-resize hover:bg-gradient-to-l hover:from-accent/15" />
            </>)}
          </div>
        )}
        {zoomed && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-muted">
            Đang zoom {Math.round(shown.s * 100)}%: kéo chuột, phím mũi tên hoặc đưa con trỏ ra mép để di chuyển · phím 0 về 100%
          </div>
        )}
      </div>

      {hlMenu && (
        <div className="fixed z-40 flex gap-1 rounded-lg bg-panel p-1 shadow-xl" style={{ left: hlMenu.x + 8, top: hlMenu.y + 8 }}>
          <button className="rounded px-2 py-1 text-sm hover:bg-warn hover:text-bg" data-testid="delete-highlight"
            onClick={() => { db.highlights.delete(hlMenu.id); setHlMenu(null); toast('Đã xóa highlight', 1200); }}>Xóa highlight</button>
        </div>
      )}

      {panel === 'bookmarks' && (
        <BookmarkPanel bookmarks={bookmarks} current={visible}
          onGo={p => goTo(p)} onDelete={id => db.bookmarks.delete(id)} onClose={() => setPanel('none')} />
      )}

      <CameraPanel
        cvOn={cvOn} status={cv} settings={settings} panel={panel}
        videoRef={videoRef} overlayRef={overlayRef}
        onSettings={updateSettings} onClosePanel={() => setPanel('none')}
      />
      <VirtualCursor ref={cursorRef} visible={cvOn && cv.state === 'on'} />
    </div>
  );
}

// Lớp đọc của một trang: canvas (PDF.js) + lớp highlight + lớp văn bản trong suốt để chọn chữ.
import { memo, useEffect, useRef } from 'react';
import { TextLayer } from 'pdfjs-dist';
import type { PDFDocumentProxy } from '../../services/pdfService';
import type { Highlight } from '../../database/db';
import PageCanvas from './PageCanvas';

interface Props {
  doc: PDFDocumentProxy; page: number; width: number; height: number; resolution: number;
  hasText: boolean; highlights: Highlight[];
}

function PageView({ doc, page, width, height, resolution, hasText, highlights }: Props) {
  const textRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = textRef.current;
    if (!el || !hasText) return;
    let layer: TextLayer | null = null; let cancelled = false;
    (async () => {
      const p = await doc.getPage(page);
      if (cancelled) return;
      const vp = p.getViewport({ scale: width / p.getViewport({ scale: 1 }).width });
      el.replaceChildren();
      el.style.setProperty('--total-scale-factor', String(vp.scale));
      layer = new TextLayer({ textContentSource: p.streamTextContent(), container: el, viewport: vp });
      try { await layer.render(); } catch { /* bị huỷ khi đổi trang */ }
      if (cancelled) return;
      const end = document.createElement('div'); end.className = 'endOfContent'; el.append(end);
    })();
    return () => { cancelled = true; layer?.cancel(); };
  }, [doc, page, width, hasText]);

  return (
    <div className="relative" style={{ width, height }} data-page-view={page}>
      <PageCanvas doc={doc} page={page} width={width} height={height} resolution={resolution} />
      <div className="pointer-events-none absolute inset-0 z-[1]">
        {highlights.flatMap(h => h.rects.map((r, i) => (
          <div key={`${h.id}-${i}`} data-highlight={h.id} className="absolute mix-blend-multiply"
            style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, background: h.color, opacity: 0.45 }} />
        )))}
      </div>
      {hasText && <div ref={textRef} className="textLayer" />}
    </div>
  );
}

export default memo(PageView);

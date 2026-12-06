// Một trang EPUB: hiện đúng một cột của chương tương ứng, thu phóng theo kích thước trang trên màn hình.
import { memo } from 'react';
import { EPUB_PAGE, EPUB_FLOW_STYLE, EPUB_STEP, type OpenEpub } from '../../services/epubService';
import type { Highlight } from '../../database/db';

interface Props {
  epub: OpenEpub; page: number; width: number; height: number;
  highlights?: Highlight[]; interactive?: boolean;
}

function EpubPage({ epub, page, width, height, highlights = [], interactive = true }: Props) {
  const info = epub.pages[page - 1];
  const scale = width / EPUB_PAGE.w;
  return (
    <div className="relative overflow-hidden bg-[#fbf8f2]" style={{ width, height }} {...(interactive ? { 'data-page-view': page } : {})}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: EPUB_PAGE.w, height: EPUB_PAGE.h, transform: `scale(${scale})`, padding: EPUB_PAGE.pad }}>
        <div className="relative overflow-hidden" style={{ width: EPUB_FLOW_STYLE.width, height: EPUB_FLOW_STYLE.height }}>
          {info && (
            <div className={`epubText ${interactive ? '' : 'pointer-events-none select-none'}`}
              style={{ ...(EPUB_FLOW_STYLE as React.CSSProperties), transform: `translateX(${-info.col * EPUB_STEP}px)` }}
              dangerouslySetInnerHTML={{ __html: epub.chapters[info.chapter] }} />
          )}
        </div>
      </div>
      {interactive && (
        <div className="pointer-events-none absolute inset-0 z-[1]">
          {highlights.flatMap(h => h.rects.map((r, i) => (
            <div key={`${h.id}-${i}`} data-highlight={h.id} className="absolute mix-blend-multiply"
              style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, background: h.color, opacity: 0.45 }} />
          )))}
        </div>
      )}
      <div className="pointer-events-none absolute bottom-2 w-full text-center text-[11px] text-[#9a9187]" style={{ fontSize: Math.max(8, 11 * scale) }}>{page}</div>
    </div>
  );
}

export default memo(EpubPage);

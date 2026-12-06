import { memo, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from '../../services/pdfService';
import { getPageBitmap } from '../../services/pageCache';

interface Props { doc: PDFDocumentProxy; page: number; width: number; height: number; resolution: number; className?: string }

// Một trang PDF vẽ trên canvas, lấy từ bộ đệm render.
// resolution = số điểm ảnh canvas trên mỗi điểm CSS (tăng khi zoom, chỉ vẽ lại khi mức zoom đã ổn định).
function PageCanvas({ doc, page, width, height, resolution, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    getPageBitmap(doc, page, width, resolution).then(src => {
      const c = ref.current;
      if (cancelled || !c) return;
      c.width = src.width; c.height = src.height;
      c.getContext('2d')!.drawImage(src, 0, 0);
    }, () => {});
    return () => { cancelled = true; };
  }, [doc, page, width, resolution]);

  return <canvas ref={ref} data-page={page} className={`block bg-white ${className}`} style={{ width, height }} />;
}

export default memo(PageCanvas);

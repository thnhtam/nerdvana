// Hiển thị cặp trang và hiệu ứng lật.
// Hai lớp (như tài liệu đề xuất):
//  - Lớp đọc (khi đứng yên): canvas + lớp highlight + lớp văn bản (PageView).
//  - Lớp hoạt ảnh (chỉ trong lúc lật): một tờ giấy 3D với hai mặt là ảnh trang đã render sẵn trong bộ đệm.
// Nội dung trang không bị biến dạng: hết hiệu ứng là trả về lớp đọc.
import { useLayoutEffect, useRef } from 'react';
import type { ReaderSource } from '../../services/readerSource';
import EpubPage from './EpubPage';
import type { Highlight } from '../../database/db';
import type { Slot } from '../../lib/spreads';
import PageCanvas from './PageCanvas';
import PageView from './PageView';

export interface FlipAnim { dir: 'next' | 'prev'; from: Slot[]; to: Slot[] }

interface Props {
  source: ReaderSource; slots: Slot[]; widths: number[]; h: number; res: number;
  hasText: boolean; highlights: Highlight[]; anim: FlipAnim | null; onAnimDone(): void;
}

const FLIP_MS = 520;   // đủ thấy tờ giấy lật mà không bắt chờ khi lật liên tục

export default function FlipBook({ source, slots, widths, h, res, hasText, highlights, anim, onAnimDone }: Props) {
  const leafRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef(onAnimDone); doneRef.current = onAnimDone;

  useLayoutEffect(() => {
    if (!anim || !leafRef.current) return;
    const single = anim.from.length === 1;
    const [a, b] = anim.dir === 'next' ? [0, -180] : single ? [-180, 0] : [0, 180];
    const ease = 'cubic-bezier(.45,.05,.35,1)';
    const leaf = leafRef.current.animate(
      [{ transform: `rotateY(${a}deg)` }, { transform: `rotateY(${b}deg)` }],
      { duration: FLIP_MS, easing: ease, fill: 'forwards' });
    leaf.onfinish = () => doneRef.current();
    return () => leaf.cancel();
  }, [anim]);

  const blank = (w: number, key: string) => <div key={key} style={{ width: w, height: h }} />;
  // Ảnh tĩnh của một trang (dùng trong hiệu ứng lật)
  const still = (p: number, w: number, key?: string) => source.kind === 'pdf'
    ? <PageCanvas key={key} doc={source.doc} page={p} width={w} height={h} resolution={res} />
    : <EpubPage key={key} epub={source.epub} page={p} width={w} height={h} interactive={false} />;
  const canvas = (p: Slot, w: number, key: string) => (p === null ? blank(w, key) : still(p, w, key));
  const face = (p: Slot, w: number, back: boolean) => (
    <div className={`flip-face ${back ? 'back' : ''} ${p === null ? '' : 'bg-white'}`}>
      {p !== null && still(p, w)}
      <div className={`pointer-events-none absolute inset-0 ${back ? 'bg-gradient-to-l' : 'bg-gradient-to-r'} from-black/20 via-transparent to-transparent`} />
    </div>
  );

  // ---------- Lớp hoạt ảnh ----------
  if (anim) {
    const { from, to, dir } = anim;
    if (from.length === 1) {
      // Một trang: tờ giấy quay quanh mép trái, bên dưới là trang đích (lật tới) hoặc trang hiện tại (lật lui).
      const under = dir === 'next' ? to[0] : from[0];
      const leafPage = dir === 'next' ? from[0] : to[0];
      return (
        <div className="flip-stage relative" style={{ width: widths[0], height: h }} data-flipping={dir}>
          {canvas(under, widths[0], 'under')}
          <div ref={leafRef} className="flip-leaf absolute inset-0 origin-left">
            {face(leafPage, widths[0], false)}
            <div className="flip-face back bg-[#f4efe6]" />
          </div>
        </div>
      );
    }
    // Hai trang: tờ bên phải lật sang trái (tới) hoặc tờ bên trái lật sang phải (lui), quanh gáy sách.
    const [wl, wr] = widths;
    const underL = dir === 'next' ? from[0] : to[0];
    const underR = dir === 'next' ? to[1] : from[1];
    const front = dir === 'next' ? from[1] : from[0];
    const back = dir === 'next' ? to[0] : to[1];
    return (
      <div className="flip-stage relative flex" style={{ width: wl + wr, height: h }} data-flipping={dir}>
        {canvas(underL, wl, 'ul')}
        {canvas(underR, wr, 'ur')}
        <div ref={leafRef} className={`flip-leaf absolute top-0 ${dir === 'next' ? 'origin-left' : 'origin-right'}`}
          style={{ left: dir === 'next' ? wl : 0, width: dir === 'next' ? wr : wl, height: h }}>
          {face(front, dir === 'next' ? wr : wl, false)}
          {face(back, dir === 'next' ? wr : wl, true)}
        </div>
      </div>
    );
  }

  // ---------- Lớp đọc ----------
  return (
    <div className="relative flex" style={{ height: h }}>
      {slots.map((p, i) => p === null ? blank(widths[i], `b${i}`) : (
        <div key={p} className="relative shadow-2xl shadow-black/50">
          {source.kind === 'pdf'
            ? <PageView doc={source.doc} page={p} width={widths[i]} height={h} resolution={res} hasText={hasText}
                highlights={highlights.filter(x => x.page === p)} />
            : <EpubPage epub={source.epub} page={p} width={widths[i]} height={h} highlights={highlights.filter(x => x.page === p)} />}
          {slots.length === 2 && slots[0] !== null && slots[1] !== null && (
            <div className={`pointer-events-none absolute inset-y-0 z-[3] w-6 ${i === 0 ? 'right-0 bg-gradient-to-l' : 'left-0 bg-gradient-to-r'} from-black/15 to-transparent`} />
          )}
        </div>
      ))}
    </div>
  );
}

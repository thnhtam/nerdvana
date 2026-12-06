import { useRef, useState, type RefObject } from 'react';
import { X, ZoomIn, ZoomOut, Crosshair, GripHorizontal } from 'lucide-react';
import { MODE_LABEL } from '../../gesture/types';
import SwipeTrainer from './SwipeTrainer';
import type { GestureStatus } from '../../hooks/useGestureControl';
import type { Corner, Settings } from '../../database/db';

interface Props {
  cvOn: boolean; status: GestureStatus; settings: Settings; panel: string;
  videoRef: RefObject<HTMLVideoElement | null>; overlayRef: RefObject<HTMLCanvasElement | null>;
  onSettings(p: Partial<Settings>): void; onClosePanel(): void;
}

const Chip = ({ ok, children }: { ok?: boolean; children: React.ReactNode }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs ${ok === undefined ? 'bg-line' : ok ? 'bg-ok/25 text-ok' : 'bg-warn/25 text-warn'}`}>{children}</span>
);

const GESTURES: [string, string][] = [
  ['☝️ Chỉ ngón trỏ', 'Di chuyển con trỏ (theo gốc ngón trỏ). Như touchpad: nắm tay hoặc hạ tay khỏi khung rồi đặt lại để đưa con trỏ đi tiếp. Đưa con trỏ ra mép khung đọc khi đang zoom để cuộn.'],
  ['✌️ Dang chữ V rồi khép nhanh', 'Click: bấm nút, hoặc mép trang để lật.'],
  ['🤏 Chữ L (ngón cái + ngón trỏ), giữ 0,3 giây', 'Xòe hai ngón ra để phóng to, chụm lại để thu nhỏ, quanh vị trí con trỏ. Muốn phóng to tiếp: gập ngón cái, đưa tay về, rồi làm chữ L lần nữa.'],
  ['🖐️ Bàn tay mở, vuốt ngang', 'Sang trái = trang sau, sang phải = trang trước. Vuốt dứt khoát khoảng một gang tay; đưa tay về thoải mái, không bị lật ngược. Vuốt mãi không ăn? Mở ⚙ Cài đặt → Chế độ thử để xem lý do. Đang zoom vẫn lật được.'],
  ['✌️ Khép chữ V, giữ rồi kéo trên chữ', 'Chọn văn bản, bám theo từng từ. Mở hai ngón ra là tô highlight bằng màu đang chọn.'],
  ['🙌 Hai bàn tay mở: tách ra / chụm lại', 'Tách ra khi đang ở bìa = mở sách. Đưa hai tay lại sát nhau (chạm hoặc chồng lên nhau cũng được) và giữ khoảng 0,2 giây = gập sách về bìa.'],
];

const PREVIEW_W = { S: 240, M: 340, L: 480 } as const;

// Vị trí khung camera theo góc. Góc trên nằm dưới thanh công cụ.
const CORNER_POS: Record<Corner, string> = {
  br: 'bottom-3 right-3', bl: 'bottom-3 left-3', tr: 'top-16 right-3', tl: 'top-16 left-3',
};
const CORNER_LABEL: Record<Corner, string> = { tl: 'trên trái', tr: 'trên phải', bl: 'dưới trái', br: 'dưới phải' };

export default function CameraPanel({ cvOn, status, settings, panel, videoRef, overlayRef, onSettings, onClosePanel }: Props) {
  const showCam = cvOn && settings.showCamera;
  const dragging = useRef(false);
  const setZoom = (z: number) => onSettings({ cameraZoom: Math.round(Math.min(4, Math.max(1, z)) * 10) / 10 });
  // Khung xem được lật gương, nên toạ độ x trên màn hình ngược với toạ độ trong ảnh camera.
  const moveCrop = (e: React.PointerEvent) => {
    const r = (e.currentTarget as Element).getBoundingClientRect();
    onSettings({ cropX: 1 - (e.clientX - r.left) / r.width, cropY: (e.clientY - r.top) / r.height });
  };
  const d = status.debug;
  const corner: Corner = settings.cameraCorner ?? 'br';
  // Kéo thanh tiêu đề để dời khung; thả ra thì khung tự bám vào góc gần nhất.
  const [shift, setShift] = useState<{ x: number; y: number } | null>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const onGripDown = (e: React.PointerEvent) => {
    grab.current = { x: e.clientX, y: e.clientY }; (e.currentTarget as Element).setPointerCapture(e.pointerId); setShift({ x: 0, y: 0 });
  };
  const onGripMove = (e: React.PointerEvent) => {
    if (grab.current) setShift({ x: e.clientX - grab.current.x, y: e.clientY - grab.current.y });
  };
  const onGripUp = (e: React.PointerEvent) => {
    if (!grab.current) return;
    grab.current = null; setShift(null);
    const box = (e.currentTarget as Element).closest('aside')!.getBoundingClientRect();
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const next = `${cy < innerHeight / 2 ? 't' : 'b'}${cx < innerWidth / 2 ? 'l' : 'r'}` as Corner;
    if (next !== corner) onSettings({ cameraCorner: next });
  };
  // Bảng cài đặt / hướng dẫn mở ở bên phải; nếu khung camera đang ở trên phải thì đưa bảng sang trái.
  const sidePanel = showCam && corner.endsWith('r') ? 'left-3' : 'right-3';   // bảng mở phía không có camera, để vẫn xem được vệt tay
  // Thanh trạng thái nằm ở góc dưới không có camera.
  const statusPos = corner === 'bl' ? 'right-3' : 'left-3';
  return (
    <>
      {/* Video luôn được gắn vào trang để camera có chỗ phát; khi ẩn thì chỉ làm trong suốt. */}
      <aside className={`fixed ${CORNER_POS[corner]} z-30 rounded-xl bg-panel p-2 shadow-2xl ${showCam ? '' : 'pointer-events-none -z-10 opacity-0'}`}
        style={{ width: PREVIEW_W[settings.previewSize], transform: shift ? `translate(${shift.x}px, ${shift.y}px)` : undefined }}
        data-testid="camera-panel" data-corner={corner}>
        <div className="mb-1.5 flex items-center gap-1 text-xs text-muted">
          <div className="flex flex-1 cursor-grab touch-none select-none items-center gap-1.5 rounded px-1 py-0.5 hover:bg-white/10 active:cursor-grabbing"
            title="Kéo để dời khung camera sang góc khác" data-testid="camera-grip"
            onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}>
            <GripHorizontal size={14} /> Camera
          </div>
          <div className="grid grid-cols-2 gap-0.5" role="group" aria-label="Chọn góc đặt khung camera">
            {(['tl', 'tr', 'bl', 'br'] as const).map(c => (
              <button key={c} aria-label={`Đặt khung camera góc ${CORNER_LABEL[c]}`} title={`Góc ${CORNER_LABEL[c]}`}
                onClick={() => onSettings({ cameraCorner: c })}
                className={`h-2.5 w-3.5 rounded-sm ${corner === c ? 'bg-accent' : 'bg-white/20 hover:bg-white/40'}`} />
            ))}
          </div>
        </div>
        <div className="relative aspect-video cursor-move touch-none overflow-hidden rounded-md bg-black"
          title="Kéo để dời vùng nhận diện, lăn chuột để thu phóng"
          onPointerDown={e => { dragging.current = true; (e.currentTarget as Element).setPointerCapture(e.pointerId); moveCrop(e); }}
          onPointerMove={e => { if (dragging.current) moveCrop(e); }}
          onPointerUp={() => { dragging.current = false; }}
          onWheel={e => setZoom(settings.cameraZoom * Math.exp(-e.deltaY * 0.002))}>
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full -scale-x-100 object-contain opacity-70" />
          <canvas ref={overlayRef} className="absolute inset-0 h-full w-full -scale-x-100 object-contain" />
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <button aria-label="Thu nhỏ khung camera" className="rounded p-1 hover:bg-white/10" onClick={() => setZoom(settings.cameraZoom / 1.25)}><ZoomOut size={15} /></button>
          <input aria-label="Zoom camera" data-testid="camera-zoom" type="range" min={1} max={4} step={0.1} value={settings.cameraZoom}
            onChange={e => setZoom(+e.target.value)} className="min-w-0 flex-1" />
          <button aria-label="Phóng to khung camera" className="rounded p-1 hover:bg-white/10" onClick={() => setZoom(settings.cameraZoom * 1.25)}><ZoomIn size={15} /></button>
          <span className="w-9 text-right">{settings.cameraZoom.toFixed(1)}×</span>
          <button aria-label="Đưa vùng nhận diện về giữa" className="rounded p-1 hover:bg-white/10" onClick={() => onSettings({ cropX: 0.5, cropY: 0.5 })}><Crosshair size={15} /></button>
          <span className="mx-1 h-4 w-px bg-line" />
          {(['S', 'M', 'L'] as const).map(sz => (
            <button key={sz} aria-label={`Khung xem cỡ ${sz}`} onClick={() => onSettings({ previewSize: sz })}
              className={`rounded px-1.5 py-0.5 ${settings.previewSize === sz ? 'bg-white/15 text-ink' : 'hover:bg-white/10'}`}>{sz}</button>
          ))}
        </div>
      </aside>

      {cvOn && (
        <div className={`fixed bottom-3 ${statusPos} z-30 flex gap-1.5 rounded-full bg-panel/90 px-2 py-1.5 shadow-lg`} data-testid="cv-status">
          <Chip ok={status.state === 'on'}>Camera: {status.state === 'on' ? 'bật' : status.state === 'loading' ? 'đang mở' : 'tắt'}</Chip>
          <Chip ok={status.hands > 0}>{status.hands > 0 ? 'Thấy tay' : 'Không thấy tay'}</Chip>
          <Chip>{MODE_LABEL[status.mode]}</Chip>
        </div>
      )}

      {panel === 'settings' && (
        <aside className={`fixed ${sidePanel} top-16 z-40 max-h-[calc(100vh-5rem)] w-80 overflow-auto rounded-xl bg-panel p-4 shadow-2xl`} data-testid="settings-panel">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Cài đặt cử chỉ</h2>
            <button aria-label="Đóng" onClick={onClosePanel} className="rounded p-1 hover:bg-white/10"><X size={16} /></button>
          </div>
          <div className="mb-3 text-sm">
            <div className="mb-1 text-muted">Cách con trỏ đi theo tay</div>
            <div className="grid grid-cols-2 gap-1 rounded-md bg-bg p-1" role="radiogroup">
              {([['relative', 'Tương đối'], ['absolute', 'Tuyệt đối']] as const).map(([m, label]) => (
                <button key={m} role="radio" aria-checked={(settings.cursorMode ?? 'relative') === m} data-testid={`cursor-mode-${m}`}
                  onClick={() => onSettings({ cursorMode: m })}
                  className={`rounded px-2 py-1 ${(settings.cursorMode ?? 'relative') === m ? 'bg-accent font-semibold text-bg' : 'hover:bg-white/10'}`}>{label}</button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">
              {(settings.cursorMode ?? 'relative') === 'relative'
                ? 'Như touchpad: muốn đưa con trỏ đi xa, nắm tay lại (hoặc hạ tay khỏi khung) rồi đặt tay về chỗ cũ, con trỏ đi tiếp từ chỗ nó đang đứng.'
                : 'Vị trí tay trong khung camera ứng đúng với vị trí trên màn hình. Tay vào lại khung thì con trỏ nhảy tới chỗ tay.'}
            </p>
          </div>
          {(settings.cursorMode ?? 'relative') === 'relative' && (
            <label className="mb-3 block text-sm text-muted">
              Tốc độ con trỏ: {(settings.cursorSpeed ?? 1.3).toFixed(1)}× <span className="text-xs">(di tay nhanh thì con trỏ đi xa hơn)</span>
              <input type="range" min={0.6} max={3} step={0.1} value={settings.cursorSpeed ?? 1.3} className="w-full" data-testid="cursor-speed"
                onChange={e => onSettings({ cursorSpeed: +e.target.value })} />
            </label>
          )}
          <label className="mb-3 block text-sm text-muted">
            Độ mượt con trỏ: {settings.minCutoff.toFixed(1)} <span className="text-xs">(nhỏ = mượt hơn nhưng trễ hơn)</span>
            <input type="range" min={0.1} max={5} step={0.1} value={settings.minCutoff} className="w-full"
              onChange={e => onSettings({ minCutoff: +e.target.value })} />
          </label>
          <label className="mb-3 block text-sm text-muted">
            Độ bám khi di nhanh: {settings.beta} <span className="text-xs">(lớn = bám nhanh hơn)</span>
            <input type="range" min={0} max={40} step={1} value={settings.beta} className="w-full"
              onChange={e => onSettings({ beta: +e.target.value })} />
          </label>
          <label className="mb-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={settings.showCamera} onChange={e => onSettings({ showCamera: e.target.checked })} />
            Hiện khung camera
          </label>
          <p className="mb-3 text-xs text-muted">Khi tay đang trong khung camera, con trỏ chuột tạm ẩn để chỉ còn con trỏ tay. Di chuột là con trỏ chuột hiện lại ngay.</p>
          <SwipeTrainer settings={settings} status={status} cvOn={cvOn} onSettings={onSettings} />
          {cvOn && d?.f && (
            <pre className="whitespace-pre-wrap rounded-md bg-bg p-2 font-sans text-xs text-muted">
              {`FPS ${status.fps.toFixed(0)} · tư thế ${d.pose} · chế độ ${d.mode}
Ngón: cái ${d.f.ext.thumb ? '●' : '○'} trỏ ${d.f.ext.index ? '●' : '○'} giữa ${d.f.ext.middle ? '●' : '○'} áp út ${d.f.ext.ring ? '●' : '○'} út ${d.f.ext.pinky ? '●' : '○'}
vGap ${d.f.vGap.toFixed(2)} (khép < 0.28, dang > 0.42) · lGap ${d.f.lGap.toFixed(2)} · thumbGap ${d.f.thumbGap.toFixed(2)}`}
            </pre>
          )}
        </aside>
      )}

      {panel === 'help' && (
        <aside className={`fixed ${sidePanel} top-16 z-40 w-96 rounded-xl bg-panel p-4 shadow-2xl`} data-testid="help-panel">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Cử chỉ tay</h2>
            <button aria-label="Đóng" onClick={onClosePanel} className="rounded p-1 hover:bg-white/10"><X size={16} /></button>
          </div>
          <ul className="space-y-3 text-sm">
            {GESTURES.map(([g, desc]) => <li key={g}><b>{g}</b><p className="text-muted">{desc}</p></li>)}
          </ul>
          <p className="mt-3 text-xs text-muted">Ngồi xa? Tăng zoom ở khung camera rồi kéo khung vàng tới chỗ tay bạn: tay trông to hơn nên nhận diện được ở xa hơn. Ngồi chỗ đủ sáng. Video chỉ xử lý trên máy bạn, không gửi đi đâu. Chuột và bàn phím luôn dùng được.</p>
        </aside>
      )}
    </>
  );
}

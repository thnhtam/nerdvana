import { useRef, type RefObject } from 'react';
import { X, ZoomIn, ZoomOut, Crosshair } from 'lucide-react';
import { MODE_LABEL } from '../../gesture/types';
import type { GestureStatus } from '../../hooks/useGestureControl';
import type { Settings } from '../../database/db';

interface Props {
  cvOn: boolean; status: GestureStatus; settings: Settings; panel: string;
  videoRef: RefObject<HTMLVideoElement | null>; overlayRef: RefObject<HTMLCanvasElement | null>;
  onSettings(p: Partial<Settings>): void; onClosePanel(): void;
}

const Chip = ({ ok, children }: { ok?: boolean; children: React.ReactNode }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs ${ok === undefined ? 'bg-line' : ok ? 'bg-ok/25 text-ok' : 'bg-warn/25 text-warn'}`}>{children}</span>
);

const GESTURES: [string, string][] = [
  ['☝️ Chỉ ngón trỏ', 'Di chuyển con trỏ (theo gốc ngón trỏ). Đưa con trỏ ra mép khung đọc khi đang zoom để cuộn.'],
  ['✌️ Dang chữ V rồi khép nhanh', 'Click: bấm nút, hoặc mép trang để lật.'],
  ['🤏 Chữ L (ngón cái + ngón trỏ), giữ 0,3 giây', 'Xòe hai ngón ra để phóng to, chụm lại để thu nhỏ, quanh vị trí con trỏ. Muốn phóng to tiếp: gập ngón cái, đưa tay về, rồi làm chữ L lần nữa.'],
  ['🖐️ Bàn tay mở, vuốt ngang', 'Sang trái = trang sau, sang phải = trang trước. Dừng tay một chút giữa hai lần vuốt. Tắt khi đang zoom.'],
  ['✌️ Khép chữ V, giữ rồi kéo trên chữ', 'Chọn văn bản, bám theo từng từ. Mở hai ngón ra là tô highlight bằng màu đang chọn.'],
  ['🙌 Hai bàn tay mở: tách ra / chụm lại', 'Tách ra khi đang ở bìa = mở sách. Chụm lại và giữ một chút = gập sách về bìa.'],
];

const PREVIEW_W = { S: 240, M: 340, L: 480 } as const;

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
  return (
    <>
      {/* Video luôn được gắn vào trang để camera có chỗ phát; khi ẩn thì chỉ làm trong suốt. */}
      <aside className={`fixed bottom-3 right-3 z-30 rounded-xl bg-panel p-2 shadow-2xl ${showCam ? '' : 'pointer-events-none -z-10 opacity-0'}`}
        style={{ width: PREVIEW_W[settings.previewSize] }} data-testid="camera-panel">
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
        <div className="fixed bottom-3 left-3 z-30 flex gap-1.5 rounded-full bg-panel/90 px-2 py-1.5 shadow-lg" data-testid="cv-status">
          <Chip ok={status.state === 'on'}>Camera: {status.state === 'on' ? 'bật' : status.state === 'loading' ? 'đang mở' : 'tắt'}</Chip>
          <Chip ok={status.hands > 0}>{status.hands > 0 ? 'Thấy tay' : 'Không thấy tay'}</Chip>
          <Chip>{MODE_LABEL[status.mode]}</Chip>
        </div>
      )}

      {panel === 'settings' && (
        <aside className="fixed right-3 top-16 z-30 w-80 rounded-xl bg-panel p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Cài đặt cử chỉ</h2>
            <button aria-label="Đóng" onClick={onClosePanel} className="rounded p-1 hover:bg-white/10"><X size={16} /></button>
          </div>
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
        <aside className="fixed right-3 top-16 z-30 w-96 rounded-xl bg-panel p-4 shadow-2xl" data-testid="help-panel">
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

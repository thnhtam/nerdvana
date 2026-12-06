// Phần "Vuốt lật trang" trong bảng Cài đặt: độ nhạy + chế độ thử vuốt (ghi lại từng cú vuốt và lý do).
import { Download, Trash2 } from 'lucide-react';
import { SWIPE_REASON, swipeLog, useSwipeLog } from '../../gesture/swipeLog';
import type { GestureStatus } from '../../hooks/useGestureControl';
import type { Settings } from '../../database/db';

interface Props { settings: Settings; status: GestureStatus; cvOn: boolean; onSettings(p: Partial<Settings>): void }

export default function SwipeTrainer({ settings, status, cvOn, onSettings }: Props) {
  const log = useSwipeLog();
  const k = settings.swipeSensitivity ?? 1;
  const ok = log.attempts.filter(a => a.accepted).length;
  const progress = status.debug?.swipe?.progress ?? 0;
  return (
    <section className="mt-1 border-t border-line pt-3" data-testid="swipe-trainer">
      <h3 className="mb-2 text-sm font-semibold">Vuốt lật trang</h3>
      <label className="mb-2 block text-sm text-muted">
        Độ nhạy: {k.toFixed(1)} <span className="text-xs">(lớn = dễ lật hơn, nhưng dễ lật nhầm hơn)</span>
        <input type="range" min={0.6} max={1.8} step={0.1} value={k} className="w-full" data-testid="swipe-sensitivity"
          onChange={e => onSettings({ swipeSensitivity: +e.target.value })} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" data-testid="swipe-record" checked={log.recording} onChange={e => swipeLog.setRecording(e.target.checked)} />
        Chế độ thử (ghi lại từng lần vuốt, mở / gập sách)
      </label>
      {log.recording && (
        <div className="mt-2 space-y-2 text-xs">
          {!cvOn && <p className="text-warn">Bật cử chỉ để bắt đầu thử.</p>}
          {/* thanh tiến độ của cú vuốt đang diễn ra: chạm vạch là lật trang */}
          <div className="relative h-3 rounded-full bg-bg" title="Cú vuốt đang diễn ra">
            <div className="absolute inset-y-0 left-1/2 w-px bg-line" />
            <div className={`absolute inset-y-0 rounded-full ${status.debug?.swipe?.fired ? 'bg-ok' : 'bg-accent'}`}
              style={progress >= 0 ? { left: '50%', width: `${Math.min(50, progress * 50)}%` } : { right: '50%', width: `${Math.min(50, -progress * 50)}%` }} />
            <div className="absolute inset-y-[-2px] left-0 w-0.5 bg-ok" /><div className="absolute inset-y-[-2px] right-0 w-0.5 bg-ok" />
          </div>
          <p className="text-muted">Lòng bàn tay vẽ thành vệt trên khung camera: xanh = thấy bàn tay mở, đỏ = không rõ.</p>
          <p data-testid="swipe-stats">Đã vuốt <b>{log.attempts.length}</b> lần · lật được <b className="text-ok">{ok}</b> · bị bỏ qua <b className="text-warn">{log.attempts.length - ok}</b></p>
          <ul className="max-h-40 space-y-0.5 overflow-auto" data-testid="swipe-list">
            {log.attempts.slice(-12).reverse().map((a, i) => (
              <li key={a.t + '-' + i} className={a.accepted ? 'text-ok' : 'text-warn'}>
                {a.accepted ? '✓' : '✗'} {a.kind === 'close' ? '🙌 Gập sách' : a.kind === 'open' ? '🙌 Mở sách' : a.dir === 'left' ? '← trái' : 'phải →'}
                {a.accepted && a.kind ? '' : ` · ${SWIPE_REASON[a.reason] ?? a.reason}`}
                <span className="text-muted">{a.kind ? ` · gần nhất ${a.dist} · xa nhất ${a.vert} tay` : ` · ${a.dist} tay · ${a.ms} ms`}</span>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button className="flex items-center gap-1 rounded-md bg-accent px-2 py-1 font-semibold text-bg disabled:opacity-40" data-testid="swipe-download"
              disabled={!log.attempts.length}
              onClick={() => swipeLog.download({ fps: Math.round(status.fps), sensitivity: k, cameraZoom: settings.cameraZoom, smoothing: [settings.minCutoff, settings.beta], screen: [innerWidth, innerHeight] })}>
              <Download size={14} /> Tải tệp ghi lại
            </button>
            <button className="flex items-center gap-1 rounded-md px-2 py-1 hover:bg-white/10" onClick={() => swipeLog.clear()}><Trash2 size={14} /> Xóa</button>
          </div>
        </div>
      )}
    </section>
  );
}

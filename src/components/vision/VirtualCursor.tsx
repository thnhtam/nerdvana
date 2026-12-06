import { forwardRef } from 'react';
import { usePrefs } from '../../lib/prefs';

// Con trỏ ảo đổi hình theo chế độ (đặt qua data-mode / data-state, không re-render React mỗi khung hình):
// chấm = con trỏ, viền xanh = chữ V đã dang sẵn sàng, chấm nhỏ = đang khép (click), kính lúp = zoom, mờ = vuốt.
const VirtualCursor = forwardRef<HTMLDivElement, { visible: boolean }>(({ visible }, ref) => {
  const { prefs } = usePrefs();
  return (
  <div ref={ref} hidden data-testid="vcursor"
    className={`pointer-events-none fixed left-0 top-0 z-50 ${visible ? '' : '!hidden'} group`}>
    <div className="-ml-3 -mt-3 h-6 w-6 rounded-full border-[3px] border-accent bg-accent/20 transition-all duration-100
      group-data-[state=armed]:border-ok
      group-data-[state=press]:ml-[-6px] group-data-[state=press]:mt-[-6px] group-data-[state=press]:h-3 group-data-[state=press]:w-3 group-data-[state=press]:border-ok group-data-[state=press]:bg-ok
      group-data-[state=drag]:ml-[-6px] group-data-[state=drag]:mt-[-6px] group-data-[state=drag]:h-3 group-data-[state=drag]:w-3 group-data-[state=drag]:bg-accent
      group-data-[mode=open]:opacity-40 group-data-[mode=fist]:opacity-30 group-data-[mode=other]:opacity-30
      group-data-[mode=L]:border-ok" />
    {/* emoji căn giữa đúng điểm chạm; chấm tâm nhỏ đè lên = chỗ sẽ bấm */}
    {prefs.cursorEmoji && <span className="pointer-events-none absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 text-2xl leading-none drop-shadow">{prefs.cursorEmoji}</span>}
    <div className="absolute -ml-[3px] -mt-[3px] h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.8)]" />
    <span data-badge className="absolute left-5 top-4 whitespace-nowrap rounded bg-black/70 px-1.5 text-xs empty:hidden" />
  </div>
  );
});
export default VirtualCursor;

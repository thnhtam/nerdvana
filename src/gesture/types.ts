export interface Landmark { x: number; y: number; z: number }

export type Pose = 'none' | 'point' | 'two' | 'open' | 'L' | 'fist' | 'other';
export type Mode = Pose | 'click' | 'twohands';

export interface Point { x: number; y: number }   // toạ độ màn hình chuẩn hóa [0,1]

export interface GestureEvents {
  mode: { mode: Mode; prev: Mode };
  cursor: Point & { mode: Mode };
  press: Point;
  click: Point;
  dragStart: Point;
  dragMove: Point;
  dragEnd: Point & { cancelled?: boolean };   // cancelled: tay mất dấu / đổi tư thế, không phải dang V ra lại
  release: Record<string, never>;
  swipe: { dir: 'left' | 'right'; action: 'next' | 'prev' };
  swipeAttempt: SwipeAttempt;        // mỗi cú vuốt (được nhận hay bị bỏ qua), để xem lý do và ghi log
  zoomStart: Point;                   // tâm zoom = vị trí con trỏ lúc vào chữ L
  zoom: { factor: number };           // hệ số so với mức zoom lúc vào chữ L
  zoomEnd: Record<string, never>;
  handsApart: { d: number };       // hai bàn tay mở tách ra (mở sách)
  handsTogether: { d: number };    // hai bàn tay mở đưa lại gần (đóng sách)
}

/** Một cú vuốt. Đơn vị khoảng cách: cỡ tay; tốc độ: cỡ tay/giây. */
export interface SwipeAttempt {
  t: number; accepted: boolean;
  kind?: 'swipe' | 'open' | 'close';   // không có = vuốt; open/close = mở/gập sách bằng hai tay (dist = gần nhất, vert = xa nhất)
  reason: string;            // ok | exit | short | slow | diagonal | long | pose | cooldown | return
  dir: 'left' | 'right'; dist: number; vert: number; peak: number; ms: number; okRatio: number; frames: number;
  handSize: number; trace: number[][];
}

export interface Features {
  size: number;
  ext: { thumb: boolean; index: boolean; middle: boolean; ring: boolean; pinky: boolean };
  thumbGap: number;   // đầu ngón cái → gốc ngón trỏ / cỡ tay
  vGap: number;       // đầu ngón trỏ → đầu ngón giữa / cỡ tay
  lGap: number;       // đầu ngón cái → đầu ngón trỏ / cỡ tay (dùng cho zoom)
  reach: number;      // trung bình cổ tay → đầu 4 ngón / cỡ tay (bàn tay mở ~1,9, nắm ~1)
  palm: Point;
  pointer: Landmark;
}

export interface FrameState {
  mode: Mode;
  pose?: Pose;
  f?: Features;
  cursor: Point | null;
  vArmed: boolean;
  press: { t: number; x: number; y: number; dragging: boolean } | null;
  zoomFactor: number | null;
  handsDist?: number;   // khoảng cách hai cổ tay / cỡ tay, khi đang dùng hai tay
  swipe?: { trail: { x: number; y: number; t: number; ok: boolean }[]; progress: number; fired: boolean };
}

export const MODE_LABEL: Record<Mode, string> = {
  none: 'Không có tay', point: 'Con trỏ', two: 'Con trỏ (chữ V)', click: 'Click / Kéo',
  open: 'Vuốt', L: 'Zoom (chữ L)', fist: 'Nắm tay', other: 'Không rõ', twohands: 'Hai tay (mở/đóng sách)',
};

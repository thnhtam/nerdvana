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
  dragEnd: Point;
  release: Record<string, never>;
  swipe: { dir: 'left' | 'right'; action: 'next' | 'prev' };
  zoomStart: Point;                   // tâm zoom = vị trí con trỏ lúc vào chữ L
  zoom: { factor: number };           // hệ số so với mức zoom lúc vào chữ L
  zoomEnd: Record<string, never>;
  handsApart: { d: number };       // hai bàn tay mở tách ra (mở sách)
  handsTogether: { d: number };    // hai bàn tay mở đưa lại gần (đóng sách)
}

export interface Features {
  size: number;
  ext: { thumb: boolean; index: boolean; middle: boolean; ring: boolean; pinky: boolean };
  thumbGap: number;   // đầu ngón cái → gốc ngón trỏ / cỡ tay
  vGap: number;       // đầu ngón trỏ → đầu ngón giữa / cỡ tay
  lGap: number;       // đầu ngón cái → đầu ngón trỏ / cỡ tay (dùng cho zoom)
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
}

export const MODE_LABEL: Record<Mode, string> = {
  none: 'Không có tay', point: 'Con trỏ', two: 'Con trỏ (chữ V)', click: 'Click / Kéo',
  open: 'Vuốt', L: 'Zoom (chữ L)', fist: 'Nắm tay', other: 'Không rõ', twohands: 'Hai tay (mở/đóng sách)',
};

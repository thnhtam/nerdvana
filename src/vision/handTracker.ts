// Module Computer Vision: camera + MediaPipe Hand Landmarker.
// Chỉ nhận diện và gọi onFrame; không biết gì về PDF.
// Thư viện và mô hình chỉ được tải khi người dùng bật Computer Vision lần đầu (dynamic import).
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from '../gesture/types';

export interface HandFrame {
  hands: Landmark[][];        // toạ độ chuẩn hóa theo VÙNG CẮT (crop), không phải cả khung camera
  handedness: string[];
  t: number;
  aspect: number;             // tỉ lệ rộng/cao của vùng cắt
  crop: CropRect;             // vùng cắt, chuẩn hóa theo cả khung camera
}

/** Vùng cắt của khung camera (zoom số): center = tâm (0–1), zoom = 1 là cả khung. */
export interface CropSetting { zoom: number; cx: number; cy: number }
export interface CropRect { x: number; y: number; w: number; h: number }

export function cropRect({ zoom, cx, cy }: CropSetting): CropRect {
  const z = Math.max(1, zoom), w = 1 / z, h = 1 / z;
  return { x: Math.min(1 - w, Math.max(0, cx - w / 2)), y: Math.min(1 - h, Math.max(0, cy - h / 2)), w, h };
}

let landmarkerPromise: Promise<HandLandmarker> | null = null;

function loadLandmarker(): Promise<HandLandmarker> {
  landmarkerPromise ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const base = new URL('mediapipe/', document.baseURI).href;
    const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');
    const make = (delegate: 'GPU' | 'CPU') => HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate },
      runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { return await make('GPU'); } catch (e) { console.warn('GPU không dùng được, chuyển sang CPU', e); return make('CPU'); }
  })();
  landmarkerPromise.catch(() => { landmarkerPromise = null; });
  return landmarkerPromise;
}

export class HandTracker {
  private stream: MediaStream | null = null;
  private running = false;
  private lastVideoTime = -1;
  private frames = 0;
  private fpsT = 0;
  fps = 0;

  private work = document.createElement('canvas');   // khung đã cắt, đưa vào MediaPipe

  constructor(private video: HTMLVideoElement, private onFrame: (f: HandFrame) => void, private getCrop: () => CropSetting) {}

  async start() {
    // Độ phân giải cao hơn để khi zoom số vào vùng có tay, ảnh vẫn đủ chi tiết cho nhận diện ở xa.
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
    this.video.srcObject = this.stream;
    await this.video.play();
    const landmarker = await loadLandmarker();
    if (!this.stream) return;            // đã bị tắt trong lúc tải mô hình
    this.running = true;
    this.fpsT = performance.now();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);       // rAF tự dừng khi tab bị ẩn
      if (this.video.currentTime === this.lastVideoTime || this.video.readyState < 2) return;
      this.lastVideoTime = this.video.currentTime;
      const now = performance.now();
      const vw = this.video.videoWidth, vh = this.video.videoHeight;
      const crop = cropRect(this.getCrop());
      const sw = crop.w * vw, sh = crop.h * vh;
      // Vùng cắt được thu về tối đa 640 điểm ảnh chiều rộng: tay ở xa trông "to" hơn với mô hình.
      const scale = Math.min(1, 640 / sw);
      const W = Math.round(sw * scale), H = Math.round(sh * scale);
      if (this.work.width !== W || this.work.height !== H) { this.work.width = W; this.work.height = H; }
      this.work.getContext('2d')!.drawImage(this.video, crop.x * vw, crop.y * vh, sw, sh, 0, 0, W, H);
      const res = landmarker.detectForVideo(this.work, now);
      this.frames++;
      if (now - this.fpsT > 1000) { this.fps = (this.frames * 1000) / (now - this.fpsT); this.frames = 0; this.fpsT = now; }
      this.onFrame({
        hands: res.landmarks as Landmark[][],
        handedness: res.handedness.map(h => h[0]?.categoryName ?? ''),
        t: now,
        aspect: W / H,
        crop,
      });
    };
    loop();
  }

  stop() {
    this.running = false;
    this.stream?.getTracks().forEach(t => t.stop());   // giải phóng camera thật sự
    this.stream = null;
    this.video.srcObject = null;
  }
}

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

/** Vẽ khung xương bàn tay và khung vùng cắt lên lớp phủ của khung xem camera (toạ độ cả khung). */
export function drawHands(ctx: CanvasRenderingContext2D, hands: Landmark[][], crop: CropRect) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  const X = (x: number) => (crop.x + x * crop.w) * w, Y = (y: number) => (crop.y + y * crop.h) * h;
  if (crop.w < 0.999) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(crop.x * w, crop.y * h, crop.w * w, crop.h * h); ctx.fill('evenodd');
    ctx.strokeStyle = '#e8a33d'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
    ctx.strokeRect(crop.x * w, crop.y * h, crop.w * w, crop.h * h); ctx.setLineDash([]);
  }
  hands.forEach((lm, i) => {
    ctx.strokeStyle = i === 0 ? '#e8a33d' : '#6cc2c2'; ctx.lineWidth = 3;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath(); ctx.moveTo(X(lm[a].x), Y(lm[a].y)); ctx.lineTo(X(lm[b].x), Y(lm[b].y)); ctx.stroke();
    }
    lm.forEach((p, j) => {
      ctx.fillStyle = j === 5 ? '#6cc28a' : '#fff';
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), j === 5 ? 7 : 4, 0, Math.PI * 2); ctx.fill();
    });
  });
}

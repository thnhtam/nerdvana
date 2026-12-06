// One Euro Filter: giảm rung khi đứng yên, vẫn bám nhanh khi di chuyển.
// minCutoff nhỏ = mượt hơn nhưng trễ hơn; beta lớn = bám nhanh hơn khi tay di chuyển nhanh.
export class OneEuroFilter {
  private x: number | null = null;
  private dx = 0;
  private t: number | null = null;

  constructor(public minCutoff = 1.0, public beta = 10, public dCutoff = 1.0) {}

  reset() { this.x = null; this.dx = 0; this.t = null; }

  private static alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x: number, tSec: number): number {
    if (this.x === null || this.t === null) { this.x = x; this.t = tSec; return x; }
    const dt = Math.max(1e-3, tSec - this.t);
    this.t = tSec;
    const dxRaw = (x - this.x) / dt;
    this.dx += OneEuroFilter.alpha(this.dCutoff, dt) * (dxRaw - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuroFilter.alpha(cutoff, dt) * (x - this.x);
    return this.x;
  }
}

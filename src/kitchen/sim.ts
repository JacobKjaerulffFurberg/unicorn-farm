/**
 * Spreading, for real: the topping is a height map on the slice. The finger ploughs through it,
 * carries what it scrapes off, leaves an even layer behind and pushes the rest ahead. Nothing is
 * made or lost on the way. Colours travel with the paste, so two spreads marble into each other.
 * Units: the slice is W × D around (0, 0).
 */
export const W = 1.5;
export const D = 1.62;
const CORNER = 0.2;
const R = 0.19; // finger
const LAYER = 0.036; // what the finger leaves behind

/** How far inside the slice a point is (negative: outside). */
export function inside(x: number, z: number, margin = 0.035): number {
  const qx = Math.abs(x) - (W / 2 - margin - CORNER), qz = Math.abs(z) - (D / 2 - margin - CORNER);
  return CORNER - (Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0));
}

export type RGB = [number, number, number];

export class SpreadSim {
  readonly cell = 0.0105;
  readonly nx = Math.round(W / this.cell) + 1;
  readonly nz = Math.round(D / this.cell) + 1;
  readonly h = new Float32Array(this.nx * this.nz);
  readonly color = new Float32Array(this.nx * this.nz * 3);
  /** The part that changed since `clean()`: [i0, k0, i1, k1]. */
  dirty: [number, number, number, number] | null = null;
  carried = 0;
  private readonly tint: RGB = [0, 0, 0];
  private readonly mask = new Float32Array(this.nx * this.nz);
  private readonly cells: number;
  private phase = 0;

  constructor() {
    let n = 0;
    for (let k = 0; k < this.nz; k++) for (let i = 0; i < this.nx; i++) {
      const m = Math.min(1, Math.max(0, inside(this.x(i), this.z(k)) / 0.03));
      this.mask[k * this.nx + i] = m;
      if (m > 0.5) n++;
    }
    this.cells = n;
  }

  x(i: number): number {
    return i * this.cell - W / 2;
  }
  z(k: number): number {
    return k * this.cell - D / 2;
  }
  height(x: number, z: number): number {
    const i = Math.round((x + W / 2) / this.cell), k = Math.round((z + D / 2) / this.cell);
    return i < 0 || k < 0 || i >= this.nx || k >= this.nz ? 0 : this.h[k * this.nx + i]!;
  }
  /** All the paste there is, on the bread and on the finger. */
  volume(): number {
    let v = 0;
    for (const h of this.h) v += h;
    return v * this.cell * this.cell + this.carried;
  }
  /** Share of the slice that is covered, 0–1. */
  coverage(): number {
    let n = 0;
    for (let i = 0; i < this.h.length; i++) if (this.mask[i]! > 0.5 && this.h[i]! > 0.01) n++;
    return n / this.cells;
  }
  clear(): void {
    this.h.fill(0);
    this.color.fill(0);
    this.carried = 0;
    this.dirty = [0, 0, this.nx - 1, this.nz - 1];
  }
  clean(): void {
    this.dirty = null;
  }

  private each(x: number, z: number, r: number, f: (c: number, dx: number, dz: number) => void): void {
    const i0 = Math.max(0, Math.floor((x - r + W / 2) / this.cell)), i1 = Math.min(this.nx - 1, Math.ceil((x + r + W / 2) / this.cell));
    const k0 = Math.max(0, Math.floor((z - r + D / 2) / this.cell)), k1 = Math.min(this.nz - 1, Math.ceil((z + r + D / 2) / this.cell));
    const d = this.dirty;
    this.dirty = d ? [Math.min(d[0], i0), Math.min(d[1], k0), Math.max(d[2], i1), Math.max(d[3], k1)] : [i0, k0, i1, k1];
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const c = k * this.nx + i;
      if (this.mask[c]! > 0) f(c, this.x(i) - x, this.z(k) - z);
    }
  }
  private add(c: number, amount: number, r: number, g: number, b: number): void {
    const h = this.h[c]!, sum = h + amount;
    if (sum <= 0) return;
    const f = amount / sum;
    this.color[c * 3] = this.color[c * 3]! * (1 - f) + r * f;
    this.color[c * 3 + 1] = this.color[c * 3 + 1]! * (1 - f) + g * f;
    this.color[c * 3 + 2] = this.color[c * 3 + 2]! * (1 - f) + b * f;
    this.h[c] = sum;
  }

  /** A swirled spoonful. */
  dollop(x: number, z: number, [r, g, b]: RGB, size = 0.33): void {
    const turn = Math.random() * 6;
    this.each(x, z, size, (c, dx, dz) => {
      const d = Math.hypot(dx, dz) / size;
      if (d >= 1) return;
      const swirl = 1 + 0.17 * Math.sin(Math.atan2(dz, dx) + d * 13 + turn) * Math.min(1, d * 3);
      this.add(c, 0.235 * (1 - d * d) ** 0.95 * swirl * this.mask[c]!, r, g, b);
    });
    for (let i = 0; i < 3; i++) this.settle(x, z, size * 1.15);
  }

  /** The finger moves from one place to another. */
  stroke(x0: number, z0: number, x1: number, z1: number): void {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-5) return;
    const steps = Math.ceil(len / 0.022);
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    for (let s = 1; s <= steps; s++) this.press(x0 + ((x1 - x0) * s) / steps, z0 + ((z1 - z0) * s) / steps, ux, uz);
  }

  private press(x: number, z: number, ux: number, uz: number): void {
    const area = this.cell * this.cell;
    const t = this.tint;
    this.phase += 0.12;
    const leave = (dx: number, dz: number): number => {
      const across = (dx * -uz + dz * ux) / R;
      return LAYER * (1 + 0.5 * Math.sin(across * 10 + 0.6 * Math.sin(this.phase * 0.4)) * (1 - across * across));
    };
    // Scrape off everything above the layer…
    this.each(x, z, R, (c, dx, dz) => {
      const q = 1 - (dx * dx + dz * dz) / (R * R);
      if (q <= 0) return;
      const over = this.h[c]! - leave(dx, dz);
      if (over <= 0) return;
      const take = over * Math.min(1, q * 1.5) * 0.6;
      const v = take * area, f = v / (this.carried + v);
      for (let n = 0; n < 3; n++) t[n] = t[n]! * (1 - f) + this.color[c * 3 + n]! * f;
      this.carried += v;
      this.h[c]! -= take;
    });
    // …fill the bare spots under the finger…
    if (this.carried > 0) {
      let want = 0;
      const need = (c: number, dx: number, dz: number): number => {
        const q = 1 - (dx * dx + dz * dz) / (R * R);
        return q <= 0 ? 0 : Math.max(0, leave(dx, dz) * this.mask[c]! - this.h[c]!) * Math.min(1, q * 2) * 0.55;
      };
      this.each(x, z, R, (c, dx, dz) => (want += need(c, dx, dz)));
      const f = Math.min(1, (this.carried * 0.5) / (want * area || 1));
      this.each(x, z, R, (c, dx, dz) => {
        const n = need(c, dx, dz) * f;
        if (n > 0) {
          this.add(c, n, t[0], t[1], t[2]);
          this.carried -= n * area;
        }
      });
    }
    // …and push what's too much ahead and to the sides.
    this.drop(x + ux * R * 0.85, z + uz * R * 0.85, R * 0.95, Math.max(0, this.carried - 0.0035) * 0.4);
    this.settle(x, z, R * 1.7);
  }

  private drop(x: number, z: number, r: number, volume: number): void {
    if (volume <= 0) return;
    const w = (c: number, dx: number, dz: number): number => Math.max(0, 1 - (dx * dx + dz * dz) / (r * r)) ** 2 * this.mask[c]!;
    let sum = 0;
    this.each(x, z, r, (c, dx, dz) => (sum += w(c, dx, dz)));
    if (sum < 4) return; // over the edge: keep it on the finger
    const f = volume / (sum * this.cell * this.cell);
    const [a, b, d] = this.tint;
    this.each(x, z, r, (c, dx, dz) => this.add(c, w(c, dx, dz) * f, a, b, d));
    this.carried -= volume;
  }

  /** Steep edges slump a little; soft paste has no cliffs. */
  private settle(x: number, z: number, r: number): void {
    const { h, nx } = this;
    this.each(x, z, r, (c, dx, dz) => {
      if (dx * dx + dz * dz > r * r) return;
      for (const n of [c + 1, c + nx]) {
        if (n >= h.length || !(this.mask[n]! > 0)) continue;
        const diff = h[c]! - h[n]!;
        const steep = Math.abs(diff) - this.cell * 0.9;
        if (steep <= 0) continue;
        const move = Math.min(steep * 0.3, Math.max(h[c]!, h[n]!) * 0.4);
        const from = diff > 0 ? c : n, to = diff > 0 ? n : c;
        this.add(to, move, this.color[from * 3]!, this.color[from * 3 + 1]!, this.color[from * 3 + 2]!);
        h[from]! -= move;
      }
    });
  }

  /** The finger lifts: what's on it stays where it was. */
  lift(x: number, z: number): void {
    this.drop(x, z, R * 1.35, this.carried);
  }
}

/**
 * Mane, forelock and tail: thick sculpted locks. Each lock is a chain of points that is pulled
 * towards its resting place on the horse, but lags, swings and lifts with the movement.
 */
import * as THREE from 'three';
import { BONES, pushOut, type BoneName, type V3 } from './body';
import type { Breed } from './breeds';
import { decorMesh, MAX_DECOR, type DecorId, type Pinned } from './decor';
import { coatMaterial, clock } from './materials';

const POINTS = 6;
const RINGS = 17;
const SIDES = 10;

interface Lock {
  bone: BoneName;
  rest: THREE.Vector3[];
  /** Tail only: the middle of the tail, which a braid follows, and which strand this is. */
  center?: THREE.Vector3[];
  strand?: number;
  /** Which way is "away from the horse", per lock. */
  out: THREE.Vector3;
  width: number;
  thick: number;
  color: number;
  /** 0 floppy … 1 stiff. */
  stiff: number;
}

/** Repeatable randomness, so everyone has the same good hair day. */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function lerpPath(path: V3[], t: number): V3 {
  const x = Math.min(0.9999, Math.max(0, t)) * (path.length - 1);
  const i = Math.floor(x), f = x - i;
  const a = path[i]!, b = path[i + 1]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

function layout(seed: number): Lock[] {
  const r = rng(seed);
  const locks: Lock[] = [];
  const crest: V3[] = [[0, 2.05, 0.6], [0, 1.95, 0.45], [0, 1.68, 0.42], [0, 1.44, 0.32], [0, 1.25, 0.18]];
  // Down both sides of the neck, in two layers of big loose waves.
  for (const side of [1, -1]) {
    const rows = 9;
    for (let i = 0; i < rows; i++) {
      const t = (i + 0.25) / rows;
      const root = lerpPath(crest, t);
      const len = (0.8 - 0.22 * t) * (0.88 + 0.24 * r());
      const phase = 0.4 + r() * 0.9;
      const layer = i % 2;
      const rest: THREE.Vector3[] = [];
      for (let p = 0; p < POINTS; p++) {
        const s = p / (POINTS - 1);
        const v = new THREE.Vector3(
          root[0] + side * (0.02 + 0.3 * Math.sin(Math.min(1, s * 1.7) * 1.57) + 0.07 * Math.sin(s * 4.6 + phase) * s),
          root[1] + 0.09 * Math.sin(Math.min(1, s * 2) * 3.14) - len * s ** 1.2,
          root[2] - 0.02 + 0.15 * Math.sin(s * 5.2 + phase) * s ** 0.8 - 0.16 * s,
        );
        rest.push(p === 0 ? v : pushOut(v, 0.045 + 0.07 * layer + 0.02 * s));
      }
      locks.push({ bone: t < 0.32 ? 'head' : 'neck', rest, out: new THREE.Vector3(side, 0.35, -0.2).normalize(), width: 0.105 + 0.03 * r(), thick: 0.082, color: i + (side > 0 ? 0 : 3), stiff: 0.8 });
    }
  }
  // A crest on top, so the two sides meet in volume and not in a parting.
  for (let i = 0; i < 6; i++) {
    const root = lerpPath(crest, (i + 0.1) / 6);
    const next = lerpPath(crest, (i + 0.1) / 6 + 0.3);
    const rest = Array.from({ length: POINTS }, (_, p) => {
      const s = p / (POINTS - 1);
      const v = new THREE.Vector3((i % 2 ? 1 : -1) * 0.07 * s, root[1] + (next[1] - root[1]) * s + 0.09 * Math.sin(s * 3), root[2] + (next[2] - root[2]) * s - 0.13 * Math.sin(s * 2.6));
      return p === 0 ? v : pushOut(v, 0.03);
    });
    locks.push({ bone: i < 2 ? 'head' : 'neck', rest, out: new THREE.Vector3(0, 0.5, -0.85).normalize(), width: 0.105, thick: 0.09, color: i, stiff: 0.9 });
  }
  // Forelock: swept over the forehead beside the horn, clear of the eyes.
  const fringe: [number, number, number, number][] = [[0.02, 0.2, 0.3, 0.12], [-0.02, -0.17, 0.25, 0.11], [0.03, 0.09, 0.2, 0.1], [0, -0.06, 0.16, 0.1]];
  fringe.forEach(([x0, x1, len, w], i) => {
    const rest = Array.from({ length: POINTS }, (_, p) => {
      const s = p / (POINTS - 1);
      const v = new THREE.Vector3(x0 + (x1 - x0) * s ** 0.8 + 0.02 * Math.sin(s * 6), 2.08 + 0.05 * Math.sin(s * 3.1) - len * s ** 1.6, 0.6 + 0.36 * Math.sin(s * 1.5));
      return p === 0 ? v : pushOut(v, 0.03);
    });
    locks.push({ bone: 'head', rest, out: new THREE.Vector3(0, 0.6, 0.8).normalize(), width: w * 0.8, thick: 0.065, color: i * 2, stiff: 1.8 });
  });
  // Tail: up in a proud arch, then a long fall with a curl at the end.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const sx = Math.cos(a), sz = Math.sin(a);
    const len = 0.95 + 0.22 * r();
    const phase = r() * 2;
    const rest = Array.from({ length: POINTS }, (_, p) => {
      const s = p / (POINTS - 1);
      const spread = 0.03 + 0.17 * Math.sin(Math.min(1, s * 1.2) * 2.5);
      return new THREE.Vector3(
        sx * spread + 0.07 * Math.sin(s * 5.5 + phase) * s,
        1.1 + 0.2 * Math.sin(Math.min(1, s * 2.4) * 2.3) - len * Math.max(0, s - 0.12) ** 1.15 + sz * spread * 0.35,
        -0.64 - 0.4 * Math.sin(Math.min(1, s * 1.5) * 1.57) - sz * spread * 0.7 - 0.2 * Math.sin(s * 5.2) * s - (s > 0.8 ? (s - 0.8) * 0.5 : 0),
      );
    });
    const center = Array.from({ length: POINTS }, (_, p) => {
      const s = p / (POINTS - 1);
      return new THREE.Vector3(0, 1.1 + 0.2 * Math.sin(Math.min(1, s * 2.4) * 2.3) - 1.02 * Math.max(0, s - 0.12) ** 1.15, -0.64 - 0.4 * Math.sin(Math.min(1, s * 1.5) * 1.57) - 0.05 * Math.sin(s * 5.2) * s);
    });
    locks.push({ bone: 'body', center, strand: i, rest, out: new THREE.Vector3(sx, 0.2, -sz - 0.3).normalize(), width: 0.115, thick: 0.1, color: i, stiff: 0.42 });
  }
  return locks;
}

export class Hair {
  readonly mesh: THREE.Mesh;
  private readonly locks: Lock[];
  private readonly pts: Float32Array;
  private readonly vel: Float32Array;
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private started = false;
  /** Per lock: 0 silky … 1 a bird's nest. */
  readonly tangle: Float32Array;
  private readonly shown: Float32Array;
  private readonly knots: Float32Array;
  private readonly colors: Float32Array;
  private readonly outs: THREE.Vector3[];
  private readonly pins: { id: DecorId | 'leaf'; lock: number; point: number; mesh: THREE.Mesh; age: number }[] = [];
  /** How far the tail is braided, 0–1. */
  braid = 0;
  private braided = 0;
  /** Where we look from. */
  readonly eye = new THREE.Vector3(0, 1, 10);
  private readonly tie = decorMesh('bow');
  /** A leaf came loose. */
  onLeaf?: (at: THREE.Vector3) => void;
  /** A lock turned silky. */
  onSilky?: (at: THREE.Vector3) => void;
  private readonly was = new THREE.Vector3();

  constructor(breed: Breed, private readonly scene: THREE.Object3D, seed = 77) {
    this.locks = layout(seed);
    const L = this.locks.length;
    this.tangle = new Float32Array(L);
    this.shown = new Float32Array(L);
    this.outs = this.locks.map(() => new THREE.Vector3(0, 0, 1));
    const kr = rng(seed + 5);
    this.knots = Float32Array.from({ length: L * POINTS * 3 }, (_, i) => (kr() - 0.5) * (Math.floor(i / 3) % 2 ? 1 : -1) + (kr() - 0.5) * 0.8);
    this.pts = new Float32Array(L * POINTS * 3);
    this.vel = new Float32Array(L * POINTS * 3);
    const vertsPer = RINGS * SIDES;
    const colors = new Float32Array(L * vertsPer * 3);
    const index: number[] = [];
    const palette = breed.mane.map((c) => new THREE.Color(c));
    const tips = new THREE.Color(breed.tips);
    const c = new THREE.Color();
    this.locks.forEach((lock, l) => {
      const base = palette[lock.color % palette.length]!, next = palette[(lock.color + 1) % palette.length]!;
      for (let i = 0; i < RINGS; i++) {
        const s = i / (RINGS - 1);
        for (let j = 0; j < SIDES; j++) {
          // Darker in the grooves, a second colour running along one edge, lighter tips.
          const a = (j / SIDES) * Math.PI * 2;
          c.copy(base).lerp(next, 0.3 * Math.max(0, Math.cos(a)) + 0.35 * s).lerp(tips, 0.55 * s ** 2.2).multiplyScalar(0.92 + 0.1 * Math.cos(a * 3) + 0.05 * s);
          c.toArray(colors, (l * vertsPer + i * SIDES + j) * 3);
          if (i < RINGS - 1) {
            const p = l * vertsPer + i * SIDES + j, q = l * vertsPer + i * SIDES + ((j + 1) % SIDES);
            index.push(p, p + SIDES, q, q, p + SIDES, q + SIDES);
          }
        }
      }
    });
    this.colors = colors.slice();
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(L * vertsPer * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(L * vertsPer * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setIndex(index);
    const glow = breed.hairGlow ?? 0;
    const material = coatMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.8, rim: breed.rim, rimStrength: 0.35 + glow, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; // its vertices live in world space
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.tie.visible = false;
    scene.add(this.tie);
  }

  /** Put every lock at rest where the horse is now. */
  reset(): void {
    this.started = false;
  }

  /** Braided this far at a point down the tail (the end stays a loose tuft). */
  private woven(s: number): number {
    const x = Math.min(1, Math.max(0, (this.braided * 1.35 - s) / 0.35));
    return x * x * (3 - 2 * x) * (s > 0.82 ? 1 - ((s - 0.82) / 0.18) * 0.7 : 1);
  }
  /** One strand over the other. */
  weave(share: number, side: number): void {
    this.braid = Math.min(1, this.braid + share);
    this.locks.forEach((lock, l) => {
      if (!lock.center) return;
      this.tangle[l] = Math.max(0, this.tangle[l]! - share * 1.5);
      for (let p = 2; p < POINTS; p++) this.vel[(l * POINTS + p) * 3] = this.vel[(l * POINTS + p) * 3]! + side * 0.9;
    });
    if (this.braid >= 1) for (const p of this.pins.filter((q) => q.id === 'leaf' && this.locks[q.lock]!.center)) this.unpin(p);
  }
  get mess(): number {
    return this.tangle.reduce((a, b) => a + b, 0) / this.tangle.length;
  }
  /** Wind, landings and hedges. Leaves get caught in the worst of it. */
  tousle(amount: number): void {
    for (let l = 0; l < this.tangle.length; l++) {
      if (this.braid >= 1 && this.locks[l]!.center) continue; // that's what braids are for
      this.tangle[l] = Math.min(1, this.tangle[l]! + amount * (0.6 + 0.8 * Math.random()));
      if (this.tangle[l]! > 0.4 && Math.random() < 0.3 * amount && this.pins.filter((p) => p.id === 'leaf').length < 7) this.stick('leaf', l, 2 + Math.floor(Math.random() * 3));
    }
  }
  silky(): void {
    this.tangle.fill(0);
    for (const p of this.pins.filter((q) => q.id === 'leaf')) this.unpin(p);
  }
  private stick(id: DecorId | 'leaf', lock: number, point: number): void {
    const mesh = decorMesh(id);
    this.scene.add(mesh);
    this.pins.push({ id, lock, point, mesh, age: 0 });
  }
  private unpin(p: (typeof this.pins)[number]): void {
    p.mesh.removeFromParent();
    this.pins.splice(this.pins.indexOf(p), 1);
  }
  get decor(): Pinned[] {
    return this.pins.filter((p) => p.id !== 'leaf').map((p) => [p.id as DecorId, p.lock, p.point]);
  }
  wear(list: Pinned[]): void {
    for (const [id, lock, point] of list) if (lock < this.locks.length && point > 0 && point < POINTS) this.stick(id, lock, point);
  }
  /** Which bit of hair is under this ray, on the side we see? */
  under(ray: THREE.Ray, r: number): { lock: number; point: number; at: THREE.Vector3 } | null {
    const v = new THREE.Vector3();
    let best: { lock: number; point: number; at: THREE.Vector3 } | null = null, score = 1e9;
    for (let l = 0; l < this.locks.length; l++) for (let p = 1; p < POINTS - 1; p++) {
      v.fromArray(this.pts, (l * POINTS + p) * 3);
      const d = ray.distanceToPoint(v);
      if (d > r) continue;
      const depth = v.distanceTo(ray.origin) + d * 1.6 - 0.12 * this.outs[l]!.dot(ray.direction) * -1;
      if (depth < score) {
        score = depth;
        best = { lock: l, point: p, at: v.clone() };
      }
    }
    return best;
  }
  /** Pin something on; false when there's no hair there or no room for more. */
  pin(id: DecorId, ray: THREE.Ray): boolean {
    const spot = this.under(ray, 0.2);
    if (!spot || this.decor.length >= MAX_DECOR) return false;
    // One thing per spot: the new one takes over.
    for (const p of this.pins.filter((q) => q.id !== 'leaf' && q.lock === spot.lock && q.point === spot.point)) this.unpin(p);
    this.stick(id, spot.lock, spot.point);
    return true;
  }
  /** Take off what's under the ray. */
  pluck(ray: THREE.Ray): DecorId | null {
    const p = this.pins.filter((q) => q.id !== 'leaf' && ray.distanceToPoint(q.mesh.position) < 0.17).sort((a, b) => a.mesh.position.distanceTo(ray.origin) - b.mesh.position.distanceTo(ray.origin))[0];
    if (!p) return null;
    this.unpin(p);
    return p.id as DecorId;
  }
  /** One bit of a brush stroke: `drag` is how far the brush moved, in the world. */
  brush(ray: THREE.Ray, drag: THREE.Vector3, r = 0.24): boolean {
    const front = this.under(ray, r);
    if (!front) return false;
    const far = front.at.distanceTo(ray.origin) + 0.34, len = drag.length();
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let l = 0; l < this.locks.length; l++) {
      let most = 0;
      for (let p = 1; p < POINTS; p++) {
        const k = (l * POINTS + p) * 3;
        v.fromArray(this.pts, k);
        const d = ray.distanceToPoint(v) / r;
        if (d > 1 || v.distanceTo(ray.origin) > far) continue;
        // Along the hair works best, but nobody is told off for brushing sideways.
        const along = len > 1e-5 ? Math.max(0, w.fromArray(this.pts, k - 3).sub(v).normalize().dot(drag) / -len) : 0;
        most = Math.max(most, (1 - d * d) * (0.55 + 0.75 * along));
        const pull = (1 - d) * 14;
        this.vel[k] = this.vel[k]! + drag.x * pull;
        this.vel[k + 1] = this.vel[k + 1]! + drag.y * pull;
        this.vel[k + 2] = this.vel[k + 2]! + drag.z * pull;
      }
      const was = this.tangle[l]!;
      if (!most || was <= 0) continue;
      const now = Math.max(0, was - most * len * 0.9);
      this.tangle[l] = now < 0.06 ? 0 : now;
      if (now < 0.06) this.onSilky?.(v.fromArray(this.pts, (l * POINTS + 3) * 3).clone());
      if (now < 0.35) for (const q of this.pins.filter((x) => x.id === 'leaf' && x.lock === l)) {
        this.onLeaf?.(q.mesh.position.clone());
        this.unpin(q);
      }
    }
    return true;
  }
  /** How tangled the hair is that can be seen from here. */
  messFrom(eye: THREE.Vector3): number {
    let sum = 0, n = 0;
    const v = new THREE.Vector3();
    for (let l = 0; l < this.locks.length; l++) {
      v.fromArray(this.pts, (l * POINTS + 2) * 3);
      if (this.outs[l]!.dot(v.sub(eye).negate().normalize()) < 0.25) continue;
      sum += this.tangle[l]!;
      n++;
    }
    return n ? sum / n : 0;
  }
  /** Tangled hair is dull, brushed hair shines. */
  private recolor(l: number): void {
    const t = (this.shown[l] = this.tangle[l]!);
    const a = this.mesh.geometry.getAttribute('color') as THREE.BufferAttribute, n = RINGS * SIDES * 3;
    for (let i = l * n; i < (l + 1) * n; i += 3) {
      const r = this.colors[i]!, g = this.colors[i + 1]!, b = this.colors[i + 2]!, m = (r + g + b) / 3;
      const mix = 0.3 * t, dim = 1 - 0.2 * t;
      a.array[i] = (r + (m * 1.05 - r) * mix) * dim;
      a.array[i + 1] = (g + (m - g) * mix) * dim;
      a.array[i + 2] = (b + (m * 0.92 - b) * mix) * dim;
    }
    a.needsUpdate = true;
  }

  update(dt: number, bones: Record<BoneName, THREE.Bone>, scale: number): void {
    const { pts, vel } = this;
    this.braided = this.started ? this.braided + (this.braid - this.braided) * (1 - Math.exp(-dt * 5)) : this.braid;
    const across = new THREE.Vector3().setFromMatrixColumn(bones.body.matrixWorld, 0).normalize();
    const h = Math.min(dt, 1 / 30);
    const t = clock.value;
    const target = new THREE.Vector3(), out = new THREE.Vector3(), inv = new THREE.Vector3();
    // Most of the ride is shared: only the last bit of travel makes the hair stream behind.
    const here = new THREE.Vector3().setFromMatrixPosition(bones.body.matrixWorld);
    const ride = here.clone().sub(this.was).multiplyScalar(0.72);
    this.was.copy(here);
    const P = this.position.array as Float32Array, N = this.normal.array as Float32Array;
    let w = 0;
    for (let l = 0; l < this.locks.length; l++) {
      const lock = this.locks[l]!;
      const m = bones[lock.bone].matrixWorld;
      inv.set(...(BONES[lock.bone].at as V3));
      const o = l * POINTS * 3;
      const mess = this.tangle[l]! * (lock.stiff > 1.2 ? 0.45 : 1);
      if (Math.abs(this.tangle[l]! - this.shown[l]!) > 0.04 || (!this.tangle[l] && this.shown[l])) this.recolor(l);
      for (let p = 0; p < POINTS; p++) {
        const s = p / (POINTS - 1);
        const k = o + p * 3;
        target.copy(lock.rest[p]!);
        const plait = lock.center && this.braided > 0.01 ? this.woven(s) : 0;
        if (plait) target.lerp(lock.center![p]!, plait);
        if (mess > 0 && p > 0) {
          // Knots: kinked every which way, and standing out from the horse.
          const a = mess * (0.12 + 0.16 * s);
          target.x += this.knots[k]! * a + lock.out.x * mess * 0.07;
          target.y += this.knots[k + 1]! * a + mess * 0.05 * s;
          target.z += this.knots[k + 2]! * a + lock.out.z * mess * 0.07;
        }
        target.sub(inv).applyMatrix4(m);
        if (p === 0 || !this.started) {
          target.toArray(pts, k);
          vel[k] = vel[k + 1] = vel[k + 2] = 0;
          continue;
        }
        pts[k] = pts[k]! + ride.x;
        pts[k + 1] = pts[k + 1]! + ride.y;
        pts[k + 2] = pts[k + 2]! + ride.z;
        // Spring to the resting place, weaker towards the tip, with a breath of wind.
        const pull = (260 * lock.stiff + 50) * (1 - 0.72 * s) + 14 + 420 * (1 - s) ** 3;
        const damp = Math.exp(-h * (7 + 6 * lock.stiff));
        const wind = s * s * 1.7;
        const wx = Math.sin(t * 1.7 + target.x * 1.3 + l * 0.35) * wind, wz = Math.cos(t * 1.3 + target.z * 1.1 + l * 0.5) * wind;
        vel[k] = (vel[k]! + ((target.x - pts[k]!) * pull + wx) * h) * damp;
        vel[k + 1] = (vel[k + 1]! + (target.y - pts[k + 1]!) * pull * h) * damp;
        vel[k + 2] = (vel[k + 2]! + ((target.z - pts[k + 2]!) * pull + wz) * h) * damp;
        pts[k] = pts[k]! + vel[k]! * h;
        pts[k + 1] = Math.max(0.03, pts[k + 1]! + vel[k + 1]! * h);
        pts[k + 2] = pts[k + 2]! + vel[k + 2]! * h;
        // Hair doesn't stretch.
        let len = lock.rest[p]!.distanceTo(lock.rest[p - 1]!);
        if (plait) len += (lock.center![p]!.distanceTo(lock.center![p - 1]!) - len) * plait;
        len *= scale;
        const dx = pts[k]! - pts[k - 3]!, dy = pts[k + 1]! - pts[k - 2]!, dz = pts[k + 2]! - pts[k - 1]!;
        const f = len / (Math.hypot(dx, dy, dz) || 1);
        pts[k] = pts[k - 3]! + dx * f;
        pts[k + 1] = pts[k - 2]! + dy * f;
        pts[k + 2] = pts[k - 1]! + dz * f;
      }
      out.copy(lock.out).transformDirection(m);
      this.outs[l]!.copy(out);
      // Skin: a fat, flattened, slightly ridged tube through the points.
      for (let i = 0; i < RINGS; i++) {
        const s = i / (RINGS - 1);
        const x = s * (POINTS - 1), a = Math.min(POINTS - 2, Math.floor(x)), f = x - a;
        const i0 = o + Math.max(0, a - 1) * 3, i1 = o + a * 3, i2 = o + (a + 1) * 3, i3 = o + Math.min(POINTS - 1, a + 2) * 3;
        const f2 = f * f, f3 = f2 * f;
        const b0 = -0.5 * f3 + f2 - 0.5 * f, b1 = 1.5 * f3 - 2.5 * f2 + 1, b2 = -1.5 * f3 + 2 * f2 + 0.5 * f, b3 = 0.5 * f3 - 0.5 * f2;
        const d0 = -1.5 * f2 + 2 * f - 0.5, d1 = 4.5 * f2 - 5 * f, d2 = -4.5 * f2 + 4 * f + 0.5, d3 = 1.5 * f2 - f;
        let cx = pts[i0]! * b0 + pts[i1]! * b1 + pts[i2]! * b2 + pts[i3]! * b3;
        let cy = pts[i0 + 1]! * b0 + pts[i1 + 1]! * b1 + pts[i2 + 1]! * b2 + pts[i3 + 1]! * b3;
        let cz = pts[i0 + 2]! * b0 + pts[i1 + 2]! * b1 + pts[i2 + 2]! * b2 + pts[i3 + 2]! * b3;
        let tx = pts[i0]! * d0 + pts[i1]! * d1 + pts[i2]! * d2 + pts[i3]! * d3;
        let ty = pts[i0 + 1]! * d0 + pts[i1 + 1]! * d1 + pts[i2 + 1]! * d2 + pts[i3 + 1]! * d3;
        let tz = pts[i0 + 2]! * d0 + pts[i1 + 2]! * d1 + pts[i2 + 2]! * d2 + pts[i3 + 2]! * d3;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        // In a braid three strands swing over and under each other; the rest hides inside them.
        let fat = 1;
        const plait = lock.center && this.braided > 0.01 ? this.woven(s) * Math.min(1, s * 7) * Math.min(1, Math.max(0, (0.86 - s) / 0.12)) : 0;
        if (plait) {
          const th = 6.283 * (2.3 * s + lock.strand! / 3), dth = 6.283 * 2.3;
          const A = 0.078 * plait * scale, B = 0.052 * plait * scale;
          const bx = ty * across.z - tz * across.y, by = tz * across.x - tx * across.z, bz = tx * across.y - ty * across.x;
          const o1 = A * Math.sin(th), o2 = B * Math.sin(2 * th);
          cx += across.x * o1 + bx * o2; cy += across.y * o1 + by * o2; cz += across.z * o1 + bz * o2;
          const e1 = (A * Math.cos(th) * dth) / (tl * (POINTS - 1)), e2 = (2 * B * Math.cos(2 * th) * dth) / (tl * (POINTS - 1));
          tx += across.x * e1 + bx * e2; ty += across.y * e1 + by * e2; tz += across.z * e1 + bz * e2;
          const nl = Math.hypot(tx, ty, tz);
          tx /= nl; ty /= nl; tz /= nl;
          fat = 1 - plait * (lock.strand! < 3 ? 0.34 : 0.72);
        }
        // Across = tangent × out; up = across × tangent.
        let ax = ty * out.z - tz * out.y, ay = tz * out.x - tx * out.z, az = tx * out.y - ty * out.x;
        const al = Math.hypot(ax, ay, az) || 1;
        ax /= al; ay /= al; az /= al;
        const ux = ay * tz - az * ty, uy = az * tx - ax * tz, uz = ax * ty - ay * tx;
        const shape = (0.45 + 0.55 * Math.sin(Math.min(1, s * 2.1) * 1.57)) * Math.sqrt(Math.max(0, 1 - s ** 2.6)) * scale;
        const frizz = 1 + mess * 0.3 * Math.sin(s * 21 + l * 2.1);
        const W = lock.width * shape * frizz * fat + 0.0005, T = lock.thick * shape * fat + 0.0005;
        for (let j = 0; j < SIDES; j++) {
          const an = (j / SIDES) * Math.PI * 2;
          const ridge = 1 + 0.07 * Math.cos(an * 3);
          const ca = Math.cos(an), sa = Math.sin(an);
          const u = ca * W * ridge, v = sa * T * ridge;
          P[w] = cx + ax * u + ux * v;
          P[w + 1] = cy + ay * u + uy * v;
          P[w + 2] = cz + az * u + uz * v;
          const nu = ca / W, nv = sa / T, nl = Math.hypot(nu, nv) || 1;
          N[w] = (ax * nu + ux * nv) / nl;
          N[w + 1] = (ay * nu + uy * nv) / nl;
          N[w + 2] = (az * nu + uz * nv) / nl;
          w += 3;
        }
      }
    }
    this.started = true;
    (this.mesh.material as THREE.MeshStandardMaterial).roughness = 0.3 + 0.35 * this.mess;
    const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4();
    this.tie.visible = this.braided > 0.93;
    if (this.tie.visible) {
      const k = (this.locks.findIndex((q) => q.center) * POINTS + 4) * 3;
      y.fromArray(pts, k - 3).sub(x.fromArray(pts, k)).normalize();
      // The bow sits on the outside, turned towards whoever looks from the side.
      z.copy(this.eye).sub(x).projectOnPlane(y).normalize();
      x.crossVectors(y, z);
      this.tie.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
      this.tie.position.fromArray(pts, k).addScaledVector(z, 0.075 * scale);
      this.tie.scale.setScalar(scale * 1.25 * Math.min(1, (this.braided - 0.93) * 16));
    }
    for (const p of this.pins) {
      const k = (p.lock * POINTS + p.point) * 3, lock = this.locks[p.lock]!;
      p.age += dt;
      z.copy(this.outs[p.lock]!);
      // On the forelock things face sideways and forward, not up at the sky.
      if (lock.stiff > 1.2) z.set(lock.rest[POINTS - 1]!.x > 0 ? 0.85 : -0.85, 0.3, 0.5).normalize().transformDirection(bones[lock.bone].matrixWorld);
      y.fromArray(pts, k - 3).sub(x.fromArray(pts, k)).normalize();
      x.crossVectors(y, z).normalize();
      z.crossVectors(x, y).normalize();
      p.mesh.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
      p.mesh.position.fromArray(pts, k).addScaledVector(z, lock.thick * scale * 0.98);
      // Pops on with a little overshoot.
      const e = Math.min(1, p.age * 3.2);
      p.mesh.scale.setScalar(scale * 1.15 * (1 - (1 - e) ** 3 * Math.cos(e * 5)));
    }
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
  }

  dispose(): void {
    this.tie.removeFromParent();
    for (const p of this.pins.splice(0)) p.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}

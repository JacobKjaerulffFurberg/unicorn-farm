/**
 * Mane, forelock and tail. Each is one sculpted surface made of lanes, a lane per lock: neighbours
 * share the edge between them, so locks lie in grooves side by side and can never cut through each
 * other, and they only come apart towards the tips. The mane runs unbroken over the crest from one
 * side to the other. Every lane follows a chain of points that is pulled towards its resting place
 * on the horse, but lags, swings and hangs.
 */
import * as THREE from 'three';
import { BONES, pushOut, type BoneName, type V3 } from './body';
import type { Breed } from './breeds';
import { decorMesh, MAX_DECOR, type DecorId, type Pinned } from './decor';
import { coatMaterial, clock } from './materials';

const POINTS = 6;
const RINGS = 32;
const SIDES = 12;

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
  /** How much it hangs straight down whichever way the horse leans: 0 not at all … 1. */
  hang?: number;
  /** The lanes on either side in the same sheet. */
  prev: number;
  next: number;
  /** The same lane on the other side of the neck: the two run into each other over the crest. */
  partner: number;
  /** Which way round the lane faces: 1 or -1. */
  face: number;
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

/** What hair lies on instead of passing through, in resting coordinates. */
const SOLID: { bone: BoneName; a: V3; b: V3; ra: number; rb: number; wing?: boolean }[] = [
  { bone: 'body', a: [0, 0.93, -0.36], b: [0, 0.95, 0.28], ra: 0.335, rb: 0.34 },
  { bone: 'neck', a: [0, 1.06, 0.38], b: [0, 1.56, 0.66], ra: 0.265, rb: 0.185 },
  { bone: 'head', a: [0, 1.79, 0.7], b: [0, 1.65, 0.95], ra: 0.3, rb: 0.2 },
  { bone: 'body', a: [0.27, 1.03, 0.08], b: [0.29, 0.95, -0.5], ra: 0.15, rb: 0.1, wing: true },
  { bone: 'body', a: [-0.27, 1.03, 0.08], b: [-0.29, 0.95, -0.5], ra: 0.15, rb: 0.1, wing: true },
];

// Round the outside of a lock, worked out once: rounder than an ellipse, so the grooves are crisp and the backs full.
const COS = Float64Array.from({ length: SIDES }, (_, j) => Math.cos((j / SIDES) * Math.PI * 2));
const SIN = Float64Array.from({ length: SIDES }, (_, j) => Math.sin((j / SIDES) * Math.PI * 2));
const FULL = SIN.map((v) => Math.sign(v) * Math.abs(v) ** 0.8 * (v < 0 ? 0.55 : 1));
const len = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);
const TWISTS = 2.1;

/** Spread points evenly along a path, so every part of a lock swings alike. */
function even(path: THREE.Vector3[]): THREE.Vector3[] {
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
  return curve.getSpacedPoints(POINTS - 1);
}

const MANE = 6, FRINGE = 4, TAIL = 8;

function layout(seed: number, winged: boolean): Lock[] {
  const r = rng(seed);
  const locks: Lock[] = [];
  const mix = THREE.MathUtils.lerp;
  const none = { prev: -1, next: -1, partner: -1, face: 1 };
  // ---- the mane: down both sides of the neck, longest at the withers.
  const crest = new THREE.CatmullRomCurve3([[2.06, 0.5], [1.85, 0.39], [1.6, 0.42], [1.4, 0.29], [1.23, 0.13]].map(([y, z]) => pushOut(new THREE.Vector3(0, y!, z!), 0.05)));
  const uneven = Array.from({ length: MANE }, () => r() - 0.5);
  for (const side of [1, -1]) for (let i = 0; i < MANE; i++) {
    const u = (i + 0.5) / MANE, wild = uneven[i]!;
    const root = crest.getPointAt(0.05 + (winged ? 0.78 : 0.92) * u);
    // On a horse with wings it falls in front of them.
    const tip = winged ? new THREE.Vector3(0.36, mix(1.08, 0.92, u), mix(0.66, 0.27, u)) : new THREE.Vector3(0.38, mix(1.06, 0.72, u), mix(0.66, -0.02, u));
    tip.y += wild * 0.12;
    const path = [root];
    const N = 12;
    for (let k = 1; k <= N; k++) {
      const s = k / N, out = Math.sin(Math.min(1, s * mix(2.2, 1.45, u)) * Math.PI * 0.5);
      const wave = 0.085 * Math.sin(s * 6.6 + u * 0.9) * s ** 0.8;
      const v = new THREE.Vector3(side * mix(0, tip.x, out), mix(root.y, tip.y, s ** 1.35) + mix(0.035, -0.02, u) * Math.sin(Math.min(1, s * 3) * Math.PI), mix(root.z, tip.z, Math.max(0, s - 0.08) / 0.92) + wave + (winged ? 0.03 : 0.07) * Math.max(0, s - 0.72) / 0.28);
      path.push(pushOut(v, 0.05 + 0.03 * s + 0.02 * Math.sin(s * 6.6 + u)));
    }
    const at = locks.length;
    locks.push({ ...none, prev: i ? at - 1 : -1, next: i < MANE - 1 ? at + 1 : -1, partner: side > 0 ? at + MANE : at - MANE, face: -side, bone: u < 0.25 ? 'head' : 'neck', rest: even(path), out: new THREE.Vector3(side, 0.35, -0.2).normalize(), hang: 0.9, width: 0.09, thick: 0.088, color: i, stiff: 0.8 });
  }
  // ---- the forelock: swept to one side over the forehead, clear of the eyes.
  for (let i = 0; i < FRINGE; i++) {
    const u = (i + 0.5) / FRINGE - 0.5;
    const from = new THREE.Vector3(u * 0.13, 1.99, 0.6), to = new THREE.Vector3(u * 0.36 + 0.035, 1.925 - 0.05 * Math.cos(u * 5) + 0.02 * (r() - 0.5), 0.985 - 0.5 * u * u);
    const path = Array.from({ length: 9 }, (_, k) => {
      const s = k / 8;
      const v = from.clone().lerp(to, s);
      v.y += 0.1 * Math.sin(s * Math.PI) * (1 - 0.4 * s);
      v.x += 0.03 * Math.sin(s * 4.5) * s;
      return k ? pushOut(v, 0.03) : v;
    });
    const at = locks.length;
    locks.push({ ...none, prev: i ? at - 1 : -1, next: i < FRINGE - 1 ? at + 1 : -1, face: 1, bone: 'head', rest: even(path), out: new THREE.Vector3(0, 0.6, 0.8).normalize(), width: 0.06, thick: 0.055, color: i + 1, stiff: 1.8 });
  }
  // ---- the tail: up in a proud arch, then one long full fall with a flick at the end.
  const middle = (s: number): THREE.Vector3 => new THREE.Vector3(0, 1.1 + 0.2 * Math.sin(Math.min(1, s * 2.4) * 2.3) - 1.02 * Math.max(0, s - 0.12) ** 1.15, -0.62 - 0.42 * Math.sin(Math.min(1, s * 1.5) * 1.57) - 0.12 * Math.sin(s * 5.6) * s);
  const spine = new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, k) => middle(k / 13)));
  const center = even(spine.points);
  const x = new THREE.Vector3(1, 0, 0), t = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < TAIL; i++) {
    const long = 0.9 + 0.1 * Math.cos(i * 2.4) + 0.05 * (r() - 0.5);
    const path = Array.from({ length: 13 }, (_, k) => {
      const s = (k / 12) * Math.min(1, long), q = k / 12;
      const a = ((i + 0.5) / TAIL) * Math.PI * 2 + 0.7 * q;
      spine.getPointAt(s, b);
      spine.getTangentAt(s, t);
      const n = new THREE.Vector3().crossVectors(t, x).normalize();
      const R = 0.035 + 0.165 * Math.sin(Math.min(1, q * 1.25) * 2.35) ** 1.1;
      return b.clone().addScaledVector(x, Math.cos(a) * R * 1.12).addScaledVector(n, Math.sin(a) * R);
    });
    const at = locks.length, first = at - i, a = ((i + 0.5) / TAIL) * Math.PI * 2 + 0.35;
    locks.push({ ...none, prev: first + ((i + TAIL - 1) % TAIL), next: first + ((i + 1) % TAIL), face: -1, bone: 'body', center, strand: i, rest: even(path), out: new THREE.Vector3(Math.cos(a), 0.1, -Math.sin(a)).normalize(), hang: 0.45, width: 0.1, thick: 0.078, color: i, stiff: 0.42 });
  }
  return locks;
}

export class Hair {
  readonly mesh: THREE.Mesh;
  private readonly locks: Lock[];
  private readonly pts: Float32Array;
  private readonly vel: Float32Array;
  /** Where each ring of each lane has its centre, and which way it runs there. */
  private readonly mid: Float32Array;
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
    this.locks = layout(seed, !!breed.wings);
    const L = this.locks.length;
    this.tangle = new Float32Array(L);
    this.shown = new Float32Array(L);
    this.outs = this.locks.map(() => new THREE.Vector3(0, 0, 1));
    const kr = rng(seed + 5);
    this.knots = Float32Array.from({ length: L * POINTS * 3 }, (_, i) => (kr() - 0.5) * (Math.floor(i / 3) % 2 ? 1 : -1) + (kr() - 0.5) * 0.8);
    this.pts = new Float32Array(L * POINTS * 3);
    this.mid = new Float32Array(L * RINGS * 6);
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
          // Deep in the grooves, brighter along the back of each lock, light at the tips.
          const a = (j / SIDES) * Math.PI * 2, groove = Math.abs(Math.cos(a)) ** 5;
          c.copy(base).lerp(next, 0.16 * Math.max(0, Math.cos(a)) + 0.2 * s ** 2).lerp(tips, 0.6 * s ** 2.6).multiplyScalar(1.03 - 0.3 * groove * (1 - 0.6 * s) + 0.035 * Math.cos(a * 6));
          c.toArray(colors, (l * vertsPer + i * SIDES + j) * 3);
          if (i < RINGS - 1) {
            const p = l * vertsPer + i * SIDES + j, q = l * vertsPer + i * SIDES + ((j + 1) % SIDES);
            if (lock.face < 0) index.push(p, q, p + SIDES, q, q + SIDES, p + SIDES);
            else index.push(p, p + SIDES, q, q, p + SIDES, q + SIDES);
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
    const material = coatMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.8, rim: breed.rim, rimStrength: 0.35 + glow});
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
  /** Smooth out what can be seen from here: the last few strands lie where no brush reaches. */
  silkySide(eye: THREE.Vector3): void {
    const v = new THREE.Vector3();
    this.locks.forEach((_, l) => {
      v.fromArray(this.pts, (l * POINTS + 2) * 3);
      if (!this.tangle[l] || this.outs[l]!.dot(v.sub(eye).negate().normalize()) < 0.25) return;
      this.tangle[l] = 0;
      for (const p of this.pins.filter((q) => q.id === 'leaf' && q.lock === l)) this.unpin(p);
    });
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

  update(dt: number, bones: Record<BoneName, THREE.Bone>, scale: number, folded = false): void {
    const { pts, vel } = this;
    this.braided = this.started ? this.braided + (this.braid - this.braided) * (1 - Math.exp(-dt * 5)) : this.braid;
    const across = new THREE.Vector3().setFromMatrixColumn(bones.body.matrixWorld, 0).normalize();
    const h = Math.min(dt, 1 / 30);
    const t = clock.value;
    const target = new THREE.Vector3(), inv = new THREE.Vector3();
    // Most of the ride is shared: only the last bit of travel makes the hair stream behind.
    const here = new THREE.Vector3().setFromMatrixPosition(bones.body.matrixWorld);
    const ride = here.clone().sub(this.was).multiplyScalar(0.72);
    this.was.copy(here);
    const P = this.position.array as Float32Array, N = this.normal.array as Float32Array;
    const solid = SOLID.filter((c) => !c.wing || folded).map((c) => {
      const at = BONES[c.bone].at, put = (v: V3): THREE.Vector3 => new THREE.Vector3(v[0] - at[0], v[1] - at[1], v[2] - at[2]).applyMatrix4(bones[c.bone].matrixWorld);
      const a = put(c.a), d = put(c.b).sub(a);
      return { a, d, l2: d.lengthSq(), ra: c.ra * scale, rb: c.rb * scale };
    });
    const right = new THREE.Vector3(), ahead = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), low = new THREE.Vector3();
    for (let l = 0; l < this.locks.length; l++) {
      const lock = this.locks[l]!;
      const m = bones[lock.bone].matrixWorld;
      inv.set(...(BONES[lock.bone].at as V3));
      const o = l * POINTS * 3;
      const mess = this.tangle[l]! * (lock.stiff > 1.2 ? 0.45 : 1);
      if (Math.abs(this.tangle[l]! - this.shown[l]!) > 0.04 || (!this.tangle[l] && this.shown[l])) this.recolor(l);
      // The same way the horse faces, but always upright: this is how loose hair falls.
      const hang = lock.hang ?? 0;
      right.setFromMatrixColumn(m, 0).setY(0).normalize();
      ahead.crossVectors(right, up);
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
        low.copy(target).sub(lock.rest[0]!).multiplyScalar(scale);
        target.sub(inv).applyMatrix4(m);
        if (p === 0) from.copy(target);
        else if (hang) target.lerp(low.set(from.x + right.x * low.x + ahead.x * low.z, from.y + low.y, from.z + right.z * low.x + ahead.z * low.z), hang * Math.min(1, s * 2));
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
        // Hair lies on the horse, not in it.
        const gap = 0.036 * scale;
        for (const c of solid) {
          const px = pts[k]! - c.a.x, py = pts[k + 1]! - c.a.y, pz = pts[k + 2]! - c.a.z;
          const u = Math.min(1, Math.max(0, (px * c.d.x + py * c.d.y + pz * c.d.z) / c.l2));
          const nx = px - c.d.x * u, ny = py - c.d.y * u, nz = pz - c.d.z * u;
          const dist = Math.hypot(nx, ny, nz) || 1e-4, deep = c.ra + (c.rb - c.ra) * u + gap - dist;
          if (deep <= 0) continue;
          const g = deep / dist, into = Math.min(0, (vel[k]! * nx + vel[k + 1]! * ny + vel[k + 2]! * nz) / (dist * dist));
          pts[k] = pts[k]! + nx * g;
          pts[k + 1] = pts[k + 1]! + ny * g;
          pts[k + 2] = pts[k + 2]! + nz * g;
          vel[k] = vel[k]! - nx * into;
          vel[k + 1] = vel[k + 1]! - ny * into;
          vel[k + 2] = vel[k + 2]! - nz * into;
        }
      }
    }
    // ---- the surface. First where the middle of every lane runs …
    const C = this.mid;
    for (let l = 0; l < this.locks.length; l++) {
      const lock = this.locks[l]!, o = l * POINTS * 3;
      for (let i = 0; i < RINGS; i++) {
        const s = i / (RINGS - 1);
        const x = s * (POINTS - 1), a = Math.min(POINTS - 2, Math.floor(x)), f = x - a;
        // Over the crest a lane carries on into its partner.
        const i0 = a ? o + (a - 1) * 3 : lock.partner >= 0 ? (lock.partner * POINTS + 1) * 3 : o, i1 = o + a * 3, i2 = i1 + 3, i3 = o + Math.min(POINTS - 1, a + 2) * 3;
        const f2 = f * f, f3 = f2 * f;
        const b0 = -0.5 * f3 + f2 - 0.5 * f, b1 = 1.5 * f3 - 2.5 * f2 + 1, b2 = -1.5 * f3 + 2 * f2 + 0.5 * f, b3 = 0.5 * f3 - 0.5 * f2;
        const d0 = -1.5 * f2 + 2 * f - 0.5, d1 = 4.5 * f2 - 5 * f, d2 = -4.5 * f2 + 4 * f + 0.5, d3 = 1.5 * f2 - f;
        const q = (l * RINGS + i) * 6;
        for (let e = 0; e < 3; e++) {
          C[q + e] = pts[i0 + e]! * b0 + pts[i1 + e]! * b1 + pts[i2 + e]! * b2 + pts[i3 + e]! * b3;
          C[q + 3 + e] = pts[i0 + e]! * d0 + pts[i1 + e]! * d1 + pts[i2 + e]! * d2 + pts[i3 + e]! * d3;
        }
      }
    }
    // … then each lane, as wide as the room up to its neighbours.
    let w = 0;
    for (let l = 0; l < this.locks.length; l++) {
      const lock = this.locks[l]!;
      const mess = this.tangle[l]! * (lock.stiff > 1.2 ? 0.45 : 1);
      const before = lock.prev >= 0 ? (lock.prev * RINGS - l * RINGS) * 6 : 0, after = lock.next >= 0 ? (lock.next * RINGS - l * RINGS) * 6 : 0;
      for (let i = 0; i < RINGS; i++) {
        const s = i / (RINGS - 1), q = (l * RINGS + i) * 6;
        let cx = C[q]!, cy = C[q + 1]!, cz = C[q + 2]!, tx = C[q + 3]!, ty = C[q + 4]!, tz = C[q + 5]!;
        // Half of what lies between the two edges; a lane at the end of its sheet mirrors its inner edge.
        const A = after || -before, B = before || -after, sa = after ? 0.25 : -0.25, sb = before ? 0.25 : -0.25;
        const qa = q + (after || before), qb = q + (before || after);
        let ax = (C[qa]! - cx) * sa - (C[qb]! - cx) * sb, ay = (C[qa + 1]! - cy) * sa - (C[qb + 1]! - cy) * sb, az = (C[qa + 2]! - cz) * sa - (C[qb + 2]! - cz) * sb;
        if (A && B && after && before) {
          cx += (C[qa]! + C[qb]! - 2 * cx) * 0.25; cy += (C[qa + 1]! + C[qb + 1]! - 2 * cy) * 0.25; cz += (C[qa + 2]! + C[qb + 2]! - 2 * cz) * 0.25;
        }
        const tl = len(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        // Across the lane, square to where it runs.
        const lean = ax * tx + ay * ty + az * tz;
        let sx = ax - tx * lean, sy = ay - ty * lean, sz = az - tz * lean;
        let half = len(ax, ay, az) || 1e-4, fat = 1;
        // In a braid three strands swing over and under each other; the rest hides inside them.
        const plait = lock.center && this.braided > 0.01 ? this.woven(s) * Math.min(1, s * 7) * Math.min(1, Math.max(0, (0.86 - s) / 0.12)) : 0;
        if (plait) {
          const th = 6.283 * (TWISTS * s + lock.strand! / 3), dth = 6.283 * TWISTS;
          const A1 = 0.07 * plait * scale, B1 = 0.04 * plait * scale;
          const bx = ty * across.z - tz * across.y, by = tz * across.x - tx * across.z, bz = tx * across.y - ty * across.x;
          const o1 = A1 * Math.sin(th), o2 = B1 * Math.sin(2 * th);
          cx += across.x * o1 + bx * o2; cy += across.y * o1 + by * o2; cz += across.z * o1 + bz * o2;
          const e1 = (A1 * Math.cos(th) * dth) / (tl * (POINTS - 1)), e2 = (2 * B1 * Math.cos(2 * th) * dth) / (tl * (POINTS - 1));
          tx += across.x * e1 + bx * e2; ty += across.y * e1 + by * e2; tz += across.z * e1 + bz * e2;
          const nl = len(tx, ty, tz);
          tx /= nl; ty /= nl; tz /= nl;
          // A strand is its own round rope, whatever its neighbours do.
          const wx = across.x - tx * (across.x * tx + across.y * ty + across.z * tz), wy = across.y - ty * (across.x * tx + across.y * ty + across.z * tz), wz = across.z - tz * (across.x * tx + across.y * ty + across.z * tz);
          const wl = (lock.strand! < 3 ? 0.066 : 0.02) * scale / (len(wx, wy, wz) || 1), flip = sx * wx + sy * wy + sz * wz < 0 ? -1 : 1;
          ax += (wx * wl * flip - ax) * plait; ay += (wy * wl * flip - ay) * plait; az += (wz * wl * flip - az) * plait;
          sx = ax; sy = ay; sz = az;
          half = len(ax, ay, az) || 1e-4;
          fat = 1 + plait * (lock.strand! < 3 ? -0.18 : -0.75);
        }
        const sl = len(sx, sy, sz) || 1e-6;
        sx /= sl; sy /= sl; sz /= sl;
        // Outwards: square to both.
        const nx = (sy * tz - sz * ty) * lock.face, ny = (sz * tx - sx * tz) * lock.face, nz = (sx * ty - sy * tx) * lock.face;
        // Together at the root, then coming to a point.
        const loose = Math.max(0, (s - 0.6) / 0.4);
        const point = Math.sqrt(Math.max(0, 1 - loose ** 2.1));
        const start = lock.partner >= 0 ? 1 : Math.sqrt(Math.min(1, s * 5 + 0.02));
        const frizz = 1 - mess * (0.22 + 0.2 * Math.sin(s * 21 + l * 2.1));
        const W = point * start * frizz + 0.004, T = lock.thick * scale * fat * point * start * Math.min(1, half / (0.03 * scale)) + 0.0006;
        const hw = half * W;
        if (i === RINGS >> 1) this.outs[l]!.set(nx, ny, nz);
        for (let j = 0; j < SIDES; j++) {
          const ca = COS[j]!, sa1 = SIN[j]!;
          const v = FULL[j]! * T;
          P[w] = cx + ax * ca * W + nx * v;
          P[w + 1] = cy + ay * ca * W + ny * v;
          P[w + 2] = cz + az * ca * W + nz * v;
          const nu = ca / hw, nv = sa1 / T, nl = Math.sqrt(nu * nu + nv * nv) || 1;
          N[w] = (sx * nu + nx * nv) / nl;
          N[w + 1] = (sy * nu + ny * nv) / nl;
          N[w + 2] = (sz * nu + nz * nv) / nl;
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

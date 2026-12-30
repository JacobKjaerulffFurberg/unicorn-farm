/**
 * Mane, forelock and tail. A few guide chains are pulled towards their resting place on the horse,
 * but lag, swing, hang and lie on the body; the locks you see are combed along them (see groom.ts)
 * and bent and shaded on the graphics card (see strands.ts).
 */
import * as THREE from 'three';
import { BONES, type BoneName, type V3 } from './body';
import type { Breed } from './breeds';
import { decorMesh, MAX_DECOR, type DecorId, type Pinned } from './decor';
import { groom, type Groom, type Guide } from './groom';
import { clock } from './materials';
import { hairMaterials, POINTS, TEXELS, TIE, type HairUniforms } from './strands';

/** What hair lies on instead of passing through, in resting coordinates. */
const SOLID: { bone: BoneName; a: V3; b: V3; ra: number; rb: number; wing?: boolean }[] = [
  { bone: 'body', a: [0, 0.93, -0.36], b: [0, 0.95, 0.28], ra: 0.335, rb: 0.34 },
  { bone: 'neck', a: [0, 1.06, 0.38], b: [0, 1.56, 0.66], ra: 0.265, rb: 0.185 },
  { bone: 'head', a: [0, 1.79, 0.7], b: [0, 1.65, 0.95], ra: 0.3, rb: 0.2 },
  { bone: 'body', a: [0.27, 1.03, 0.08], b: [0.29, 0.95, -0.5], ra: 0.15, rb: 0.1, wing: true },
  { bone: 'body', a: [-0.27, 1.03, 0.08], b: [-0.29, 0.95, -0.5], ra: 0.15, rb: 0.1, wing: true },
];

export class Hair {
  readonly mesh: THREE.Mesh;
  private readonly groom: Groom;
  private readonly locks: Guide[];
  private readonly pts: Float32Array;
  private readonly vel: Float32Array;
  /** Per guide what a chain in the texture holds: points (and how tangled), then which way is out. */
  private readonly lanes: Float32Array;
  /** Which way round each sheet of guides faces: 1 or -1. */
  private readonly face: number[];
  private readonly texture: THREE.DataTexture;
  private readonly uniforms: HairUniforms;
  private readonly materials: ReturnType<typeof hairMaterials>;
  private started = false;
  /** Per lock: 0 silky … 1 a bird's nest. */
  readonly tangle: Float32Array;
  private readonly knots: Float32Array;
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
    this.groom = groom(seed, !!breed.wings, !!breed.horn);
    this.locks = this.groom.guides;
    const L = this.locks.length, rows = this.groom.chains.length;
    this.tangle = new Float32Array(L);
    this.outs = this.locks.map((g) => g.out.clone());
    let kr = seed + 5;
    this.knots = Float32Array.from({ length: L * POINTS * 3 }, () => ((kr = (kr * 16807) % 2147483647) / 2147483647) * 2 - 1);
    this.pts = new Float32Array(L * POINTS * 3);
    this.vel = new Float32Array(L * POINTS * 3);
    this.lanes = new Float32Array(L * TEXELS * 4);
    this.face = this.locks.map((g, l) => {
      const at = (i: number): THREE.Vector3 => this.locks[i < 0 ? l : i]!.rest[3]!;
      return at(g.next).clone().sub(at(g.prev)).cross(g.rest[4]!.clone().sub(g.rest[2]!)).dot(g.away[3]!) < 0 ? -1 : 1;
    });
    this.texture = new THREE.DataTexture(new Float32Array(rows * TEXELS * 4), TEXELS, rows, THREE.RGBAFormat, THREE.FloatType);
    this.uniforms = { uGuide: { value: this.texture }, uAcross: { value: new THREE.Vector3(1, 0, 0) }, uScale: { value: 1 }, uBraid: { value: 0 }, uCenter: { value: this.groom.center } };
    this.materials = hairMaterials(breed, this.uniforms);
    this.mesh = new THREE.Mesh(this.groom.geometry, this.materials.look);
    this.mesh.customDepthMaterial = this.materials.shadow;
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
    const x = Math.min(1, Math.max(0, (this.braided * 1.3 - s) / 0.3));
    return x * x * (3 - 2 * x) * (s > TIE ? 1 - ((s - TIE) / (1 - TIE)) * 0.6 : 1);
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
  brush(ray: THREE.Ray, drag: THREE.Vector3, r = 0.3): boolean {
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
      const now = Math.max(0, was - most * len * 1.3);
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
  update(dt: number, bones: Record<BoneName, THREE.Bone>, scale: number, folded = false): void {
    const { pts, vel } = this;
    this.braided = this.started ? this.braided + (this.braid - this.braided) * (1 - Math.exp(-dt * 5)) : this.braid;
    this.uniforms.uAcross.value.setFromMatrixColumn(bones.body.matrixWorld, 0).normalize();
    this.uniforms.uBraid.value = this.braided;
    this.uniforms.uScale.value = scale;
    const h = Math.min(dt, 1 / 30);
    const t = clock.value;
    const target = new THREE.Vector3(), m = new THREE.Matrix4();
    // Most of the ride is shared: only the last bit of travel makes the hair stream behind.
    const here = new THREE.Vector3().setFromMatrixPosition(bones.body.matrixWorld);
    const ride = here.clone().sub(this.was).multiplyScalar(0.72);
    this.was.copy(here);
    const solid = SOLID.filter((c) => !c.wing || folded).map((c) => {
      const at = BONES[c.bone].at, put = (v: V3): THREE.Vector3 => new THREE.Vector3(v[0] - at[0], v[1] - at[1], v[2] - at[2]).applyMatrix4(bones[c.bone].matrixWorld);
      const a = put(c.a), d = put(c.b).sub(a);
      return { a, d, l2: d.lengthSq(), ra: c.ra * scale, rb: c.rb * scale };
    });
    const right = new THREE.Vector3(), ahead = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), low = new THREE.Vector3();
    for (let l = 0; l < this.locks.length; l++) {
      const lock = this.locks[l]!;
      // Rest coordinates to world, mixed from its bones the way the skin is.
      m.elements.fill(0);
      for (const [bone, w] of lock.grip) {
        const e = bones[bone].matrixWorld.elements, [ax, ay, az] = BONES[bone].at as V3;
        for (let c = 0; c < 12; c++) m.elements[c] = m.elements[c]! + e[c]! * w;
        for (let c = 0; c < 3; c++) m.elements[12 + c] = m.elements[12 + c]! + (e[12 + c]! - e[c]! * ax - e[4 + c]! * ay - e[8 + c]! * az) * w;
      }
      m.elements[15] = 1;
      const o = l * POINTS * 3;
      const mess = this.tangle[l]! * (lock.stiff > 1.2 ? 0.45 : 1);
      // The same way the horse faces, but always upright: this is how loose hair falls.
      const hang = lock.hang;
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
          const a = mess * (0.03 + 0.06 * s);
          target.x += this.knots[k]! * a + lock.out.x * mess * 0.07;
          target.y += this.knots[k + 1]! * a + mess * 0.05 * s;
          target.z += this.knots[k + 2]! * a + lock.out.z * mess * 0.07;
        }
        low.copy(target).sub(lock.rest[0]!).multiplyScalar(scale);
        target.applyMatrix4(m);
        if (p === 0) from.copy(target);
        else if (hang) {
          // It turns towards straight down about the horse's own sideways axis, as long as it was:
          // cutting the corner would leave slack to kink.
          const f = hang * Math.min(1, s * 1.5), long = Math.sqrt(low.y * low.y + low.z * low.z);
          target.sub(from);
          const wide = target.dot(right), x = wide + (low.x - wide) * f;
          target.addScaledVector(right, -wide).lerp(low.set(ahead.x * low.z, low.y, ahead.z * low.z), f).setLength(long).addScaledVector(right, x).add(from);
        }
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
    this.started = true;
    this.comb(bones);
    const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), basis = new THREE.Matrix4();
    this.tie.visible = this.braided > 0.93;
    if (this.tie.visible) {
      const k = (this.locks.findIndex((q) => q.center) * POINTS + 4) * 3, at = from.fromArray(pts, k);
      y.fromArray(pts, k - 3).sub(at);
      at.addScaledVector(y, 4 - TIE * (POINTS - 1));
      y.normalize();
      x.copy(at);
      // The bow sits on the outside, turned towards whoever looks from the side.
      z.copy(this.eye).sub(x).projectOnPlane(y).normalize();
      x.crossVectors(y, z);
      this.tie.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
      this.tie.position.copy(at).addScaledVector(z, 0.075 * scale);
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
      const plait = lock.center && this.braided > 0.01 ? this.woven(p.point / (POINTS - 1)) : 0;
      p.mesh.position.fromArray(pts, k).addScaledVector(z, (lock.lift + (0.11 - lock.lift) * plait) * scale);
      // Pops on with a little overshoot.
      const e = Math.min(1, p.age * 3.2);
      p.mesh.scale.setScalar(scale * 1.15 * (1 - (1 - e) ** 3 * Math.cos(e * 5)));
    }
  }
  /** Hand every chain to the graphics card: a blend of the guides next to it. */
  private comb(bones: Record<BoneName, THREE.Bone>): void {
    const { pts, lanes, locks } = this, L = locks.length, W = TEXELS * 4;
    for (let l = 0; l < L; l++) {
      const g = locks[l]!, o = l * POINTS * 3, q = l * W, mess = this.tangle[l]! * (g.stiff > 1.2 ? 0.55 : 1);
      const next = (g.next < 0 ? l : g.next) * POINTS * 3, prev = (g.prev < 0 ? l : g.prev) * POINTS * 3;
      const e = bones[g.bone].matrixWorld.elements, end = o + (POINTS - 1) * 3;
      for (let p = 0; p < POINTS; p++) {
        const k = o + p * 3, i = q + (p + 2) * 4;
        lanes[i] = pts[k]!; lanes[i + 1] = pts[k + 1]!; lanes[i + 2] = pts[k + 2]!; lanes[i + 3] = mess;
        // Out is square to the sheet of guides, with a hint of where it was at rest.
        const a = p ? k - 3 : g.partner >= 0 ? (g.partner * POINTS + 1) * 3 : k, b = Math.min(end, k + 3);
        const tx = pts[b]! - pts[a]!, ty = pts[b + 1]! - pts[a + 1]!, tz = pts[b + 2]! - pts[a + 2]!;
        const c = p * 3, sx = pts[next + c]! - pts[prev + c]!, sy = pts[next + c + 1]! - pts[prev + c + 1]!, sz = pts[next + c + 2]! - pts[prev + c + 2]!;
        let nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx;
        const f = this.face[l]! / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 0.004), w = g.away[p]!;
        nx = nx * f + 0.6 * (e[0]! * w.x + e[4]! * w.y + e[8]! * w.z);
        ny = ny * f + 0.6 * (e[1]! * w.x + e[5]! * w.y + e[9]! * w.z);
        nz = nz * f + 0.6 * (e[2]! * w.x + e[6]! * w.y + e[10]! * w.z);
        const m = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), j = q + (POINTS + 4 + p) * 4;
        lanes[j] = nx * m; lanes[j + 1] = ny * m; lanes[j + 2] = nz * m;
        if (p === 3) this.outs[l]!.set(nx * m, ny * m, nz * m);
      }
      lanes[q + 3] = lanes[q + 7] = lanes[q + (POINTS + 2) * 4 + 3] = mess;
    }
    // Before the root and past the tip: over the crest a guide carries on into its partner.
    for (let l = 0; l < L; l++) {
      const g = locks[l]!, q = l * W, o = l * POINTS * 3, end = o + (POINTS - 1) * 3, to = g.partner * POINTS * 3, n = q + (POINTS + 3) * 4;
      for (let c = 0; c < 3; c++) {
        const root = pts[o + c]!, step = root - pts[o + 3 + c]!;
        lanes[q + c] = to >= 0 ? pts[to + 6 + c]! : root + 2 * step;
        lanes[q + 4 + c] = to >= 0 ? pts[to + 3 + c]! : root + step;
        lanes[q + (POINTS + 2) * 4 + c] = 2 * pts[end + c]! - pts[end - 3 + c]!;
        lanes[n + c] = to >= 0 ? lanes[g.partner * W + (POINTS + 5) * 4 + c]! : lanes[n + 4 + c]!;
      }
    }
    const out = this.texture.image.data as Float32Array;
    this.groom.chains.forEach(({ guides, weights }, c) => {
      const o = c * W, a = guides[0] * W, b = guides[1] * W, d = guides[2] * W, e = guides[3] * W, [wa, wb, wd, we] = weights;
      for (let i = 0; i < W; i++) out[o + i] = lanes[a + i]! * wa + lanes[b + i]! * wb + lanes[d + i]! * wd + lanes[e + i]! * we;
    });
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.tie.removeFromParent();
    for (const p of this.pins.splice(0)) p.mesh.removeFromParent();
    this.groom.geometry.dispose();
    this.texture.dispose();
    this.materials.dispose();
  }
}

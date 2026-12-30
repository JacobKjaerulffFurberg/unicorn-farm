/**
 * Falling toppings: small rigid discs that drop, tumble, bounce, slide off each other and come to
 * rest on the paste (or next to the bread, if you miss). Contacts are taken at points around the rim.
 */
import * as THREE from 'three';

export interface Ground {
  /** Height of the slice (with paste) here, or null outside it. */
  slice(x: number, z: number): number | null;
  /** The board around it. */
  board: number;
}

const GRAVITY = 7.5;
const STEP = 1 / 120;

export class Body {
  readonly p = new THREE.Vector3();
  readonly q = new THREE.Quaternion();
  readonly v = new THREE.Vector3();
  readonly w = new THREE.Vector3();
  asleep = false;
  age = 0;
  private calm = 0;
  private nudges = 0;
  readonly rim: THREE.Vector3[];
  constructor(readonly r: number, readonly h: number) {
    this.rim = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos((i / 8) * 6.2832) * r, 0, Math.sin((i / 8) * 6.2832) * r));
    this.rim.push(new THREE.Vector3());
  }
  wake(): void {
    this.asleep = false;
    this.calm = 0;
    this.age = Math.min(this.age, 2);
  }
  /** Hit by another one. A pile must not keep itself awake, so this only works a few times. */
  nudge(): boolean {
    if (this.nudges++ > 5) return false;
    this.wake();
    return true;
  }
  /** Still for long enough? */
  rest(touching: boolean, dt: number): void {
    this.calm = touching && this.v.lengthSq() < 0.012 && this.w.lengthSq() < 0.5 ? this.calm + dt : 0;
    if (this.calm > 0.22 || (touching && this.age > 5)) {
      this.asleep = true;
      this.v.set(0, 0, 0);
      this.w.set(0, 0, 0);
    }
  }
}

export class Topple {
  readonly bodies: Body[] = [];
  onHit?: (speed: number) => void;
  private left = 0;
  constructor(private readonly ground: Ground) {}

  update(dt: number): void {
    this.left = Math.min(0.06, this.left + dt);
    while (this.left >= STEP) {
      this.left -= STEP;
      for (const b of this.bodies) if (!b.asleep) this.step(b);
    }
  }

  private readonly up = new THREE.Vector3();
  private step(b: Body): void {
    b.age += STEP;
    b.v.y -= GRAVITY * STEP;
    b.p.addScaledVector(b.v, STEP);
    const spin = b.w.length();
    if (spin > 1e-6) b.q.premultiply(new THREE.Quaternion().setFromAxisAngle(b.w.clone().divideScalar(spin), spin * STEP)).normalize();

    const inertia = 0.32 * b.r * b.r + 0.0004;
    let deepest = 0, touching = false;
    const arm = new THREE.Vector3(), pt = new THREE.Vector3(), vel = new THREE.Vector3(), n = new THREE.Vector3(), j = new THREE.Vector3(), t = new THREE.Vector3();
    for (const local of b.rim) {
      arm.copy(local).applyQuaternion(b.q);
      pt.copy(b.p).add(arm);
      const slice = this.ground.slice(pt.x, pt.z);
      let floor = this.ground.board;
      n.set(0, 1, 0);
      if (slice !== null) {
        if (pt.y > slice - 0.075) floor = slice;
        else {
          // Slid down beside the bread: the crust pushes it away.
          b.v.x += Math.sign(b.p.x) * 0.02 * Math.abs(b.p.x);
          b.v.z += Math.sign(b.p.z) * 0.02 * Math.abs(b.p.z);
        }
      }
      // Something already lying here?
      let owner: Body | null = null;
      for (const o of this.bodies) {
        // Only the lower of two carries the other, or they would climb each other.
        if (o === b || o.p.y > b.p.y) continue;
        const dx = pt.x - o.p.x, dz = pt.z - o.p.z;
        if (dx * dx + dz * dz > o.r * o.r) continue;
        this.up.set(0, 1, 0).applyQuaternion(o.q);
        if (this.up.y < 0) this.up.negate();
        if (this.up.y < 0.6) continue;
        const mid = o.p.y - (this.up.x * dx + this.up.z * dz) / this.up.y;
        if (mid + o.h > floor && pt.y > mid - 0.004) {
          floor = mid + o.h;
          owner = o;
          n.copy(this.up);
        }
      }
      const depth = floor + b.h - pt.y;
      if (depth <= 0) continue;
      touching = true;
      deepest = Math.max(deepest, depth);
      vel.crossVectors(b.w, arm).add(b.v);
      const vn = vel.dot(n);
      if (vn >= 0) continue;
      const inv = (dir: THREE.Vector3): number => 1 + t.crossVectors(arm, dir).lengthSq() / inertia;
      const bounce = vn < -0.45 ? 0.34 : 0;
      const jn = (-(1 + bounce) * vn) / inv(n);
      j.copy(n).multiplyScalar(jn);
      const slide = vel.addScaledVector(n, -vn);
      const speed = slide.length();
      if (speed > 1e-5) {
        slide.divideScalar(speed);
        j.addScaledVector(slide, -Math.min(speed / inv(slide), jn * (owner ? 0.35 : 0.75)));
      }
      b.v.add(j);
      b.w.addScaledVector(t.crossVectors(arm, j), 1 / inertia);
      if (vn < -0.7) this.onHit?.(-vn);
      if (owner && jn > 0.2 && owner.nudge()) {
        owner.v.addScaledVector(j, -0.3).setY(Math.min(0.2, owner.v.y));
        owner.w.addScaledVector(t.set(j.z, 0, -j.x), -1.2);
      }
    }
    if (deepest > 0.0015) b.p.y += (deepest - 0.0015) * 0.35;
    if (touching && b.age > 0.5) {
      // Nothing stays balanced on its edge: it tips over onto whichever face is nearer.
      this.up.set(0, 1, 0).applyQuaternion(b.q);
      const side = this.up.y < 0 ? -1 : 1, lean = 1 - Math.abs(this.up.y);
      if (lean > 0.06) {
        b.w.x -= this.up.z * side * 60 * STEP;
        b.w.z += this.up.x * side * 60 * STEP;
      }
    }
    // Paste is sticky; air is not.
    b.v.multiplyScalar(Math.exp(-STEP * (touching ? 3.2 : 0.2)));
    b.w.multiplyScalar(Math.exp(-STEP * (touching ? 5 : 0.4)));
    if (b.w.lengthSq() > 900) b.w.setLength(30);
    b.rest(touching, STEP);
  }

  /** The finger ploughs past: whatever is in the way moves along. */
  push(x: number, z: number, vx: number, vz: number, r: number): void {
    for (const b of this.bodies) {
      const d = Math.hypot(b.p.x - x, b.p.z - z);
      if (d > r + b.r * 0.6) continue;
      b.wake();
      const k = 0.55 * (1 - d / (r + b.r));
      b.v.x += (vx - b.v.x) * k;
      b.v.z += (vz - b.v.z) * k;
      b.w.x += vz * k * 1.5;
      b.w.z -= vx * k * 1.5;
    }
  }
}

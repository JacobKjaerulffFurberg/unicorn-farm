import * as THREE from 'three';
import { BONE_NAMES, BONES, buildBody, normalAt, sdf, type BoneName, type V3 } from './body';
import type { Breed } from './breeds';
import { buildFace, type Face } from './details';
import { Hair } from './hair';
import { coatMaterial } from './materials';
import { Mouth } from './mouth';
import { Wings } from './wings';

let shared: THREE.BufferGeometry | null = null;
const sharedBody = (): THREE.BufferGeometry => (shared ??= buildBody());

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (from: number, to: number, rate: number, dt: number): number => to + (from - to) * Math.exp(-rate * dt);
const turn = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

function paint(body: THREE.BufferGeometry, b: Breed): THREE.BufferAttribute {
  const p = body.getAttribute('position'), n = body.getAttribute('normal');
  const col = new Float32Array(p.count * 3);
  const [coat, belly, muzzle, socks, blush] = [b.coat, b.belly, b.muzzle, b.socks, b.blush].map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color];
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
    c.copy(coat);
    c.lerp(belly, 0.85 * smooth(0.25, -0.75, n.getY(i)) * smooth(0.45, 0.7, y) * smooth(0.95, 0.7, Math.abs(z)));
    c.lerp(belly, 0.5 * smooth(0.25, 0.75, n.getZ(i)) * smooth(0.7, 0.85, y) * smooth(1.5, 1.2, y)); // chest
    c.lerp(socks, smooth(0.56, 0.24, y));
    c.lerp(muzzle, 0.9 * smooth(0.33, 0.13, Math.hypot(x, y - 1.56, z - 1.18)));
    c.lerp(blush, 0.55 * smooth(0.11, 0.02, Math.hypot(x - 0.25, y - 1.64, z - 0.9)));
    c.lerp(blush, 0.75 * smooth(0.115, 0.06, Math.hypot((x - 0.185) / 0.8, (y - 2.125) / 1.8, z - 0.71)));
    // A little darkness where legs meet belly, where light has trouble reaching.
    const crease = smooth(0.16, 0.02, x) * smooth(0.5, 0.65, y) * smooth(0.9, 0.7, y);
    c.multiplyScalar(1 - 0.22 * crease).toArray(col, i * 3);
  }
  return new THREE.BufferAttribute(col, 3);
}

const LEGS = ['fl', 'fr', 'bl', 'br'] as const;
/** Trot: diagonal legs move together. */
const PHASE = { fl: 0, br: 0.12, fr: Math.PI, bl: Math.PI + 0.12 };

export type Activity = 'idle' | 'graze' | 'walk' | 'jump' | 'eat' | 'petted' | 'wash' | 'shake' | 'sleep' | 'teeth';
/** Hooves in the order everything about them is stored. */
export const HOOVES = ['flH', 'frH', 'blH', 'brH'] as const;

interface Jump {
  t: number;
  windup: number;
  air: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  height: number;
  spin: boolean;
  took: boolean;
  landed: boolean;
  onTakeoff?: () => void;
  onLand?: () => void;
}

export class Horse {
  readonly root = new THREE.Group();
  readonly hair: Hair;
  readonly bones = {} as Record<BoneName, THREE.Bone>;
  readonly body: THREE.SkinnedMesh;
  private readonly mud: THREE.BufferAttribute;
  private readonly polish: { over: THREE.Color[]; under: THREE.Color[]; fill: { value: number[] } };
  private readonly stepping = [false, false, false, false];
  /** A painted hoof came down. */
  onStep?: (hoof: number, at: THREE.Vector3) => void;
  /** 0 awake … 1 eyes shut. */
  sleepy = 0;
  /** 0 dry … 1 dripping. */
  wet = 0;
  activity: Activity = 'idle';
  /** Where it wants to look (world), or null for straight ahead. */
  lookAt: THREE.Vector3 | null = null;
  happy = 0; // seconds of squinting with joy left
  /** How high up the food stands: 0 a slice on the table, 1 an ice cream. */
  treat = 0;
  onBite?: () => void;

  private readonly pivot = new THREE.Group();
  private readonly face: Face;
  private mouthful: Mouth | null = null;
  private readonly wings: Wings | null;
  private readonly rot: Record<string, number> = {};
  private goal: { to: THREE.Vector3; run: boolean; done?: () => void } | null = null;
  private jumping: Jump | null = null;
  private speed = 0;
  private gait = Math.random() * 6;
  private t = Math.random() * 50;
  private blink = 2 + Math.random() * 3;
  private ear = 1;
  private wingOpen = 0;
  private squash = 0;
  private squashV = 0;
  private biteWas = 0;
  private shaking: { t: number; done: () => void } | null = null;

  constructor(readonly breed: Breed, scene: THREE.Object3D) {
    const base = sharedBody();
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(name, base.getAttribute(name));
    g.setIndex(base.index);
    g.setAttribute('color', paint(base, breed));
    this.mud = new THREE.BufferAttribute(new Float32Array(base.getAttribute('position').count), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('mud', this.mud);
    const four = (c: string): THREE.Color[] => [0, 1, 2, 3].map(() => new THREE.Color(c));
    this.polish = { over: four(breed.hoof), under: four(breed.hoof), fill: { value: [0, 0, 0, 0] } };
    this.body = new THREE.SkinnedMesh(g, coatMaterial({ vertexColors: true, mud: true, paint: this.polish, rim: breed.rim, rimStrength: 0.32, hoof: breed.hoof, ...(breed.stars ? { stars: breed.stars } : {}) }));
    this.body.castShadow = this.body.receiveShadow = true;
    this.body.frustumCulled = false;

    for (const name of BONE_NAMES) {
      const bone = new THREE.Bone();
      const { at, parent } = BONES[name];
      const from: V3 = parent ? [...BONES[parent].at] : [0, 0, 0];
      bone.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      this.bones[name] = bone;
      if (parent) this.bones[parent].add(bone);
    }
    this.pivot.add(this.bones.body, this.body);
    this.root.add(this.pivot);
    this.root.updateMatrixWorld(true);
    this.body.bind(new THREE.Skeleton(BONE_NAMES.map((n) => this.bones[n])));

    this.face = buildFace(breed, this.attach('head'));
    this.wings = breed.wings ? new Wings(breed.wings, breed.rim) : null;
    if (this.wings) this.attach('body').add(this.wings.group);

    this.root.scale.setScalar(breed.size);
    this.hair = new Hair(breed, scene);
    scene.add(this.root, this.hair.mesh);
  }

  /** Something that moves with a bone, placed in resting-pose coordinates. */
  attach(bone: BoneName): THREE.Group {
    const holder = new THREE.Group();
    const at = BONES[bone].at;
    holder.position.set(-at[0], -at[1], -at[2]);
    this.bones[bone].add(holder);
    return holder;
  }
  /** Teeth and all; made when somebody first wants to see them. */
  get mouth(): Mouth {
    if (!this.mouthful) {
      this.mouthful = new Mouth(this.breed);
      this.attach('head').add(this.mouthful.group);
    }
    return this.mouthful;
  }
  showWings(yes: boolean): void {
    if (this.wings) this.wings.group.visible = yes;
  }
  hoofAt(i: number): THREE.Vector3 {
    return this.point(HOOVES[i]!, [i % 2 ? -0.187 : 0.187, 0.08, i < 2 ? 0.37 : -0.36]);
  }
  /** Brush some polish on; a new colour goes on top of the old. Returns how covered the hoof is. */
  paintHoof(i: number, color: string, amount: number): number {
    const { over, under, fill } = this.polish;
    const c = new THREE.Color(color);
    if (!over[i]!.equals(c)) {
      if (fill.value[i]! > 0.5) under[i]!.copy(over[i]!);
      over[i]!.copy(c);
      fill.value[i] = 0;
    }
    return (fill.value[i] = Math.min(1, fill.value[i]! + amount));
  }
  /** The colour of a painted hoof, or null. */
  polished(i: number): THREE.Color | null {
    return this.polish.fill.value[i]! > 0.6 ? this.polish.over[i]! : null;
  }
  get position(): THREE.Vector3 {
    return this.root.position;
  }
  get heading(): number {
    return this.root.rotation.y;
  }
  get busy(): boolean {
    return this.jumping !== null || this.activity === 'eat' || this.activity === 'wash' || this.activity === 'shake' || this.activity === 'sleep' || this.activity === 'teeth';
  }
  get airborne(): boolean {
    return !!this.jumping && this.jumping.took && !this.jumping.landed;
  }
  /** A point on the horse in world space, given in resting-pose coordinates of a bone. */
  point(bone: BoneName, at: V3, out = new THREE.Vector3()): THREE.Vector3 {
    const b = BONES[bone].at;
    return out.set(at[0] - b[0], at[1] - b[1], at[2] - b[2]).applyMatrix4(this.bones[bone].matrixWorld);
  }

  place(x: number, z: number, heading: number): void {
    // Whatever it was in the middle of, it's here now.
    if (this.jumping) this.activity = 'idle';
    this.jumping = null;
    this.speed = 0;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = heading;
    this.hair.reset();
  }
  stop(): void {
    this.goal = null;
    if (!this.jumping) this.activity = 'idle';
  }
  goTo(to: THREE.Vector3, run = false, done?: () => void): void {
    this.goal = { to: to.clone().setY(0), run, ...(done ? { done } : {}) };
    if (!this.jumping) this.activity = 'walk';
  }
  /** Jump to a spot. The arc is a parabola, so a rainbow can be drawn along it ahead of time. */
  jump(to: THREE.Vector3, height: number, o: { spin?: boolean; onTakeoff?: () => void; onLand?: () => void } = {}): boolean {
    if (this.jumping) return false;
    this.goal = null;
    const air = 0.46 + 0.42 * Math.sqrt(height) + (this.wings ? 0.25 : 0);
    this.jumping = { t: 0, windup: height > 1 ? 0.5 : 0.24, air, from: this.position.clone(), to: to.clone().setY(0), height, spin: !!o.spin, took: false, landed: false, ...(o.onTakeoff ? { onTakeoff: o.onTakeoff } : {}), ...(o.onLand ? { onLand: o.onLand } : {}) };
    this.activity = 'jump';
    return true;
  }

  /** Splash mud on: mostly legs and belly, a few blobs higher up. */
  splash(amount: number): void {
    const pos = this.body.geometry.getAttribute('position');
    const c = new THREE.Vector3(), p = new THREE.Vector3();
    for (let n = Math.max(1, Math.round(amount * 62)); n > 0; n--) {
      const top = Math.random() < 0.36 ? 1.8 : 1;
      do c.fromBufferAttribute(pos, Math.floor(Math.random() * pos.count));
      while (c.y > top || (c.z > 0.85 && c.y > 1.68)); // never in the eyes
      const r = 0.08 + Math.random() * 0.17;
      for (let i = 0; i < pos.count; i++) {
        const d = p.fromBufferAttribute(pos, i).distanceTo(c) / r;
        if (d < 1) this.mud.setX(i, Math.min(1, this.mud.getX(i) + 1.25 * (1 - d * d)));
      }
    }
    this.mud.needsUpdate = true;
  }
  /** How dirty, 0–1 (1: about as bad as it gets). `from`: only the side seen from there. */
  dirt(from?: THREE.Vector3): number {
    const nor = this.body.geometry.getAttribute('normal');
    const dir = from ? this.body.worldToLocal(from.clone()).setY(0).normalize() : null;
    let sum = 0, n = 0;
    for (let i = 0; i < nor.count; i += 2) {
      if (dir && nor.getX(i) * dir.x + nor.getZ(i) * dir.z < 0.3) continue;
      n++;
      if (this.mud.getX(i) > 0.4) sum++;
    }
    return Math.min(1, (sum / (n || 1)) * 2.2);
  }
  scrubAll(): void {
    (this.mud.array as Float32Array).fill(0);
    this.mud.needsUpdate = true;
  }
  /** The specks no hose can reach, on the side seen from here. */
  scrubSide(from: THREE.Vector3): void {
    const nor = this.body.geometry.getAttribute('normal');
    const dir = this.body.worldToLocal(from.clone()).setY(0).normalize();
    for (let i = 0; i < nor.count; i++) if (nor.getX(i) * dir.x + nor.getZ(i) * dir.z > 0.1) this.mud.setX(i, 0);
    this.mud.needsUpdate = true;
  }
  /** Water along a ray: rinses where it hits. The horse stands still, so its resting shape will do. */
  rinse(ray: THREE.Ray, dt: number): { at: THREE.Vector3; normal: THREE.Vector3; mud: number; from: THREE.Vector3 | null } | null {
    const inv = this.body.matrixWorld.clone().invert();
    const r = ray.clone().applyMatrix4(inv);
    const p = r.origin.clone();
    let hit = false;
    for (let i = 0, far = 0; i < 90 && far < 40; i++) {
      const d = sdf(p.x, p.y, p.z);
      if (d < 0.004) { hit = true; break; }
      far += d * 0.85;
      p.addScaledVector(r.direction, d * 0.85);
    }
    if (!hit) return null;
    const pos = this.body.geometry.getAttribute('position');
    const q = new THREE.Vector3();
    // Only mud you can see counts: there are always traces too thin to show.
    let gone = 0;
    const from = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const was = this.mud.getX(i);
      if (was <= 0) continue;
      const d = q.fromBufferAttribute(pos, i).distanceTo(p) / 0.3;
      // Water also runs down from where it lands.
      const run = Math.hypot((q.x - p.x) / 0.16, (q.z - p.z) / 0.16) < 1 && q.y < p.y ? 1.6 : 0;
      const wash = Math.max(d < 1 ? 7 * (1 - d * d) : 0, run) * dt;
      if (wash <= 0) continue;
      const now = Math.max(0, was - wash);
      if (was > 0.45 && d < 1) {
        gone += was - now;
        if (Math.random() * gone < was - now) from.copy(q);
      }
      this.mud.setX(i, now);
    }
    this.mud.needsUpdate = true;
    this.wet = Math.min(1, this.wet + dt * 0.9);
    const n = normalAt(p.x, p.y, p.z, new THREE.Vector3()).transformDirection(this.body.matrixWorld);
    return { at: p.applyMatrix4(this.body.matrixWorld), normal: n, mud: gone, from: gone > 0 ? from.applyMatrix4(this.body.matrixWorld) : null };
  }
  /** Like a wet dog. */
  shake(done: () => void): void {
    this.activity = 'shake';
    this.shaking = { t: 0, done };
  }

  update(dt: number): void {
    this.t += dt;
    const a: Record<string, number> = {}; // target angles this frame
    const pos = this.position;
    let bodyY = 0, pitch = 0, roll = 0, rate = 12, wantOpen = 0, flap = 0;
    a.neck = 0.02 + 0.025 * Math.sin(this.t * 1.4);
    a.head = 0.02 * Math.sin(this.t * 1.4 + 0.8);
    a.neckY = a.headY = 0;
    a.earLz = a.earRz = 0;

    // ---- moving about
    if (this.goal && !this.jumping) {
      const dx = this.goal.to.x - pos.x, dz = this.goal.to.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const off = turn(this.heading, Math.atan2(dx, dz));
      this.root.rotation.y += off * Math.min(1, dt * (this.goal.run ? 7 : 3.6));
      const top = (this.goal.run ? 3 : 1.15) * Math.max(0.12, Math.cos(off)) * Math.min(1, 0.25 + dist / 0.7);
      this.speed = damp(this.speed, top, 5, dt);
      if (dist < 0.12) {
        const done = this.goal.done;
        this.goal = null;
        this.activity = 'idle';
        done?.();
      }
    } else this.speed = damp(this.speed, 0, 9, dt);
    if (!this.jumping) {
      pos.x += Math.sin(this.heading) * this.speed * dt;
      pos.z += Math.cos(this.heading) * this.speed * dt;
      pos.y = 0;
    }

    // ---- legs
    const go = Math.min(1, this.speed / 0.9);
    this.gait += dt * (3.2 + this.speed * 3.1) * go;
    const stride = 0.28 + 0.16 * this.speed;
    for (const leg of LEGS) {
      const ph = this.gait * 1.4 + PHASE[leg];
      const lift = Math.max(0, Math.cos(ph)) * go;
      a[`${leg}U`] = -Math.sin(ph) * stride * go - lift * (leg[0] === 'f' ? 0.45 : 0.25);
      a[`${leg}L`] = lift * (0.95 + 0.15 * this.speed);
      a[`${leg}H`] = lift * 0.5;
    }
    bodyY += Math.abs(Math.sin(this.gait * 1.4)) * 0.045 * go * (1 + 0.4 * this.speed);
    a.neck += 0.05 * Math.sin(this.gait * 2.8) * go;

    // ---- what it's doing
    if (this.activity === 'graze') {
      a.neck = 1.28 + 0.03 * Math.sin(this.t * 2);
      a.head = 0.35 + 0.07 * Math.sin(this.t * 7);
      a.flU = -0.24; a.frU = 0.16;
      rate = 4;
    } else if (this.activity === 'eat') {
      // Bend to the bread, bite, come up a little and chew.
      const cyc = (this.t * 0.62) % 1;
      const down = smooth(0, 0.2, cyc) * (1 - smooth(0.36, 0.52, cyc));
      a.neck = 0.42 + (0.66 - 0.5 * this.treat) * down;
      a.head = 0.02 + (0.2 + 0.1 * this.treat) * down + (1 - down) * 0.055 * Math.sin(this.t * 17);
      a.earLz = 0.25; a.earRz = -0.25;
      if (cyc > 0.3 && this.biteWas <= 0.3) this.onBite?.();
      this.biteWas = cyc;
      rate = 14;
    } else if (this.activity === 'sleep') {
      // Down in the grass with the legs tucked in, nose sinking as it dozes off.
      bodyY = -0.53;
      for (const leg of LEGS) { a[`${leg}U`] = leg[0] === 'f' ? -1.35 : -1.15; a[`${leg}L`] = leg[0] === 'f' ? 2.55 : 2.2; a[`${leg}H`] = 0.3; }
      const nod = this.sleepy < 1 ? 0.05 * Math.sin(this.t * 1.1) * this.sleepy : 0.025 * Math.sin(this.t * 1.25);
      a.neck = 0.12 + 0.72 * this.sleepy + nod;
      a.head = 0.02 - 0.1 * this.sleepy;
      a.earLz = 0.45 * this.sleepy; a.earRz = -0.45 * this.sleepy;
      rate = 3.5;
    } else if (this.activity === 'teeth') {
      // Chin up and hold still; a little sway because it tickles.
      a.neck = -0.04 + 0.012 * Math.sin(this.t * 1.7);
      a.head = -0.16 + 0.014 * Math.sin(this.t * 1.3);
      a.headY = 0.02 * Math.sin(this.t * 0.9);
      a.earLz = 0.12; a.earRz = -0.12;
    } else if (this.activity === 'wash') {
      a.neck = a.head = 0;
      this.happy = Math.max(this.happy, this.wet > 0.25 && Math.sin(this.t * 0.9) > 0.1 ? 0.2 : 0);
    } else if (this.activity === 'shake' && this.shaking) {
      const s = (this.shaking.t += dt);
      const e = smooth(0, 0.2, s) * smooth(1.25, 0.8, s);
      roll = 0.13 * e * Math.sin(s * 34);
      a.headZ = 0.42 * e * Math.sin(s * 34 + 1);
      a.neck = 0.35 * e;
      a.earLz = 0.6 * e * Math.sin(s * 34); a.earRz = a.earLz;
      this.happy = 0.3;
      rate = 40;
      if (s > 1.3) {
        const { done } = this.shaking;
        this.shaking = null;
        this.activity = 'idle';
        done();
      }
    } else if (this.activity === 'petted') {
      a.neck = 0.2; a.head = 0.1;
      a.headZ = 0.2 * Math.sin(this.t * 2.2);
      a.earLz = 0.4; a.earRz = -0.4;
      this.happy = Math.max(this.happy, 0.3);
      rate = 6;
    } else if (this.lookAt && this.activity !== 'jump') {
      const yaw = Math.max(-1.25, Math.min(1.25, turn(this.heading, Math.atan2(this.lookAt.x - pos.x, this.lookAt.z - pos.z))));
      a.neckY = yaw * 0.55; a.headY = yaw * 0.45;
      a.neck -= 0.05;
      rate = 5;
    }

    // ---- jumping
    const j = this.jumping;
    if (j) {
      j.t += dt;
      const dir = Math.atan2(j.to.x - j.from.x, j.to.z - j.from.z);
      if (j.t < j.windup) {
        this.root.rotation.y += turn(this.heading, dir) * Math.min(1, dt * 12);
        const c = smooth(0, j.windup, j.t) * (j.height > 1 ? 1 : 0.55);
        bodyY = -0.17 * c;
        pitch = -0.12 * c;
        for (const leg of LEGS) { a[`${leg}U`] = -0.62 * c; a[`${leg}L`] = 1.2 * c; a[`${leg}H`] = -0.55 * c; }
        a.neck = 0.42 * c;
        a.earLz = 0.5 * c; a.earRz = -0.5 * c;
        wantOpen = c;
        flap = 0.7 * c;
        rate = 20;
      } else if (j.t < j.windup + j.air) {
        if (!j.took) {
          j.took = true;
          this.root.rotation.y = dir;
          this.squashV = 3.2;
          j.onTakeoff?.();
        }
        const u = (j.t - j.windup) / j.air;
        pos.lerpVectors(j.from, j.to, u);
        pos.y = 4 * j.height * u * (1 - u);
        const flat = Math.hypot(j.to.x - j.from.x, j.to.z - j.from.z);
        const slope = Math.atan2(4 * j.height * (1 - 2 * u), Math.max(0.8, flat));
        pitch = -slope * 0.72;
        if (j.spin) pitch -= Math.PI * 2 * smooth(0.16, 0.84, u);
        const rise = smooth(0.75, 0.15, u), fall = smooth(0.45, 0.95, u);
        const split = 0.14;
        a.flU = -1.25 * rise - 0.85 * fall + split; a.frU = -1.05 * rise - 0.65 * fall - split;
        a.flL = 1.65 * rise + 0.15 * fall; a.frL = 1.35 * rise + 0.3 * fall;
        a.flH = 0.7 * rise; a.frH = 0.7 * rise;
        a.blU = 0.95 * rise - 0.5 * fall; a.brU = 0.75 * rise - 0.75 * fall;
        a.blL = 0.3 * rise + 0.95 * fall; a.brL = 0.45 * rise + 1.1 * fall;
        a.blH = 0.6 * rise; a.brH = 0.6 * rise;
        a.neck = -0.12 * rise + 0.12 * fall; a.head = -0.12 * rise;
        a.earLz = 0.35; a.earRz = -0.35;
        wantOpen = 1;
        flap = 0.25 + 0.75 * Math.sin(u * Math.PI * 2 * Math.max(1, Math.round(j.air / 0.5)) + 1.2);
        rate = 16;
        this.happy = Math.max(this.happy, j.height > 1 ? 0.5 : 0);
      } else {
        if (!j.landed) {
          j.landed = true;
          pos.copy(j.to);
          this.squashV = -4.2;
          this.speed = 0.6;
          j.onLand?.();
        }
        const u = (j.t - j.windup - j.air) / 0.34;
        const c = Math.sin(Math.min(1, u) * Math.PI) * (j.height > 1 ? 1 : 0.5);
        bodyY = -0.13 * c;
        for (const leg of LEGS) { a[`${leg}U`] = -0.52 * c; a[`${leg}L`] = 1.0 * c; a[`${leg}H`] = -0.45 * c; }
        a.neck = 0.25 * c;
        wantOpen = 1 - u;
        rate = 22;
        if (u >= 1) {
          this.jumping = null;
          this.activity = 'idle';
        }
      }
    }

    // ---- small signs of life
    if (this.activity !== 'wash') this.wet = Math.max(0, this.wet - dt * (this.activity === 'shake' ? 0.5 : 0.06));
    (this.body.material as THREE.MeshStandardMaterial).roughness = 0.62 - 0.36 * this.wet;
    this.ear -= dt;
    if (this.ear < 0) this.ear = 1.5 + Math.random() * 4;
    if (this.ear < 0.25) a.earLz! += 0.4 * Math.sin(this.ear * 50);
    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.8 + Math.random() * 4;
    this.happy = Math.max(0, this.happy - dt);
    const joy = this.happy > 0;
    const lid = this.blink < 0.13 ? 0 : 1 - this.sleepy, shut = !joy && lid < 0.22;
    this.face.open.forEach((o) => { o.visible = !joy && !shut; o.scale.y = Math.max(0.2, lid); });
    this.face.shut.forEach((o) => (o.visible = shut));
    this.face.happy.forEach((o) => (o.visible = joy));

    // ---- ease everything towards its target and set the bones
    const r = (key: string): number => (this.rot[key] = damp(this.rot[key] ?? 0, a[key] ?? 0, rate, dt));
    for (const name of BONE_NAMES) if (/^[fb][lr][ULH]$/.test(name)) this.bones[name].rotation.x = r(name);
    this.bones.neck.rotation.set(r('neck'), r('neckY'), 0, 'YXZ');
    this.bones.head.rotation.set(r('head'), r('headY'), r('headZ'), 'YXZ');
    this.bones.earL.rotation.z = -r('earLz');
    this.bones.earR.rotation.z = -r('earRz');
    this.squashV += (-this.squash * 190 - this.squashV * 13) * dt;
    this.squash += this.squashV * dt;
    const breathe = this.activity === 'sleep' ? 0.016 * Math.sin(this.t * 1.25) : 0.006 * Math.sin(this.t * 1.9);
    const sq = 1 + Math.max(-0.2, Math.min(0.2, this.squash));
    this.pivot.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    this.bones.body.scale.set(1 + breathe, 1 + breathe, 1);
    this.bones.body.position.y = 0.92 + r2(this.rot, 'bodyY', bodyY, 20, dt);
    // Pitch turns the horse around its own middle.
    const mid = 0.95;
    const pi = j?.spin && this.airborne ? (this.rot.pitch = pitch) : r2(this.rot, 'pitch', Math.atan2(Math.sin(pitch), Math.cos(pitch)), 14, dt);
    if (j?.landed && Math.abs(pi) > Math.PI) this.rot.pitch = 0;
    this.pivot.rotation.set(pi, 0, roll);
    this.pivot.position.set(0, mid - Math.cos(pi) * mid, -Math.sin(pi) * mid);
    if (this.wings) {
      this.wingOpen = damp(this.wingOpen, wantOpen, 10, dt);
      this.wings.pose(this.wingOpen, r2(this.rot, 'flap', flap, 18, dt), dt);
    }
    this.root.updateMatrixWorld(true);
    if (this.mouthful) {
      this.mouthful.update(dt);
      this.face.smile!.visible = !this.mouthful.group.visible;
    }
    this.hair.update(dt, this.bones, this.breed.size, !!this.wings && this.wings.group.visible && this.wingOpen < 0.35);
    if (this.onStep) for (let i = 0; i < 4; i++) {
      const at = this.hoofAt(i), up = at.y > 0.135 * this.breed.size;
      if (this.stepping[i] && !up && this.activity !== 'sleep' && this.polished(i)) this.onStep(i, at);
      this.stepping[i] = up;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.hair.mesh.removeFromParent();
    this.hair.dispose();
  }
}

function r2(store: Record<string, number>, key: string, to: number, rate: number, dt: number): number {
  return (store[key] = damp(store[key] ?? 0, to, rate, dt));
}

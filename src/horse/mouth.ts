/**
 * A big grin with teeth to brush. Lips, gums and teeth lie on the muzzle and open out of the smile
 * line. Every tooth is a small rounded shell; plaque sits per corner and goes where the brush goes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { normalAt, onSurface } from './body';
import type { Breed } from './breeds';

const FROM: [number, number, number] = [0, 1.6, 1.1];
/** The smile line, as painted on every horse. */
const smileAt = (x: number): number => -0.62 + 0.42 * x * x + 0.05 * Math.cos(x * 6);
const WIDE = 0.9;
/** The upper and lower edge of the open mouth. They meet in the corners. */
const edge = (x: number, up: boolean): number => {
  const k = Math.sqrt(Math.max(0, 1 - (x / WIDE) ** 4));
  return smileAt(x) + (up ? 0.26 : -0.62 + 0.1 * x * x) * k;
};
const at = (x: number, y: number, off: number): THREE.Vector3 => {
  const p = onSurface(FROM, [x, y, 1]);
  return p.addScaledVector(normalAt(p.x, p.y, p.z, new THREE.Vector3()), off);
};
const TEETH = 7;
const BITS = 13;

export class Mouth {
  readonly group = new THREE.Group();
  /** 0 the usual smile … 1 all teeth on show. */
  grin = 0;
  private readonly open = { value: 0 };
  private readonly shine = { value: 0 };
  private readonly teeth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly grime: THREE.BufferAttribute;
  private readonly bits: { mesh: THREE.Mesh; at: THREE.Vector3; on: boolean }[] = [];
  private readonly foam: THREE.InstancedMesh;
  private readonly bubbles: { p: THREE.Vector3; n: THREE.Vector3; size: number; to: number; wob: number }[] = [];
  private nextBubble = 0;
  /** A leftover from lunch came loose (world position). */
  onBit?: (at: THREE.Vector3) => void;

  constructor(breed: Breed) {
    const lip = new THREE.Color(breed.muzzle).multiplyScalar(0.8).lerp(new THREE.Color('#e0607f'), 0.28);
    const opens = <M extends THREE.MeshStandardMaterial>(m: M, extra?: (s: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) => void): M => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uOpen = this.open;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 shut; uniform float uOpen;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = mix(shut, transformed, uOpen);');
        extra?.(s);
      };
      m.customProgramCacheKey = () => `mouth${extra ? 1 : 0}`;
      return m;
    };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
      const o = new THREE.Mesh(g, m);
      o.receiveShadow = true;
      o.frustumCulled = false;
      this.group.add(o);
      return o;
    };
    // ---- the dark inside, with gums along both edges.
    {
      const NX = 34, NY = 14, pos: number[] = [], shut: number[] = [], col: number[] = [], index: number[] = [];
      const deep = new THREE.Color('#5a1230'), gum = new THREE.Color('#f07f95'), c = new THREE.Color();
      for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
        const x = (i / NX * 2 - 1) * WIDE, v = j / NY, hi = edge(x, true), lo = edge(x, false);
        pos.push(...at(x, lo + (hi - lo) * v, 0.003).toArray());
        shut.push(...at(x, smileAt(x), -0.01).toArray());
        c.copy(deep).lerp(gum, THREE.MathUtils.smoothstep(Math.abs(v - 0.52), 0.2, 0.34)).toArray(col, col.length);
        if (i < NX && j < NY) {
          const a = i * (NY + 1) + j, b = a + NY + 1;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('shut', new THREE.Float32BufferAttribute(shut, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      mesh(g, opens(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide })));
    }
    // ---- the lips: one soft roll all the way round.
    {
      const N = 72, R = 10, pos: number[] = [], shut: number[] = [], index: number[] = [];
      const ring = Array.from({ length: N }, (_, i) => {
        const a = (i / N) * Math.PI * 2, x = Math.cos(a) * WIDE, up = Math.sin(a) >= 0;
        // Around the corners the outline follows the angle, so the points stay evenly spread.
        const y = smileAt(x) + (up ? 0.26 : -(-0.62 + 0.1 * x * x)) * Math.sin(a) * (1 + 0.16 * Math.sin(2 * a) ** 2);
        return { p: at(x, y, 0.002), s: at(x, smileAt(x), -0.012), n: new THREE.Vector3() };
      });
      const t = new THREE.Vector3(), b = new THREE.Vector3();
      ring.forEach((q, i) => {
        normalAt(q.p.x, q.p.y, q.p.z, q.n);
        t.copy(ring[(i + 1) % N]!.p).sub(ring[(i + N - 1) % N]!.p).normalize();
        b.crossVectors(q.n, t).normalize();
        const fat = 0.0125 + 0.0045 * Math.abs(Math.sin((i / N) * Math.PI * 2));
        for (let j = 0; j < R; j++) {
          const f = (j / R) * Math.PI * 2;
          const v = b.clone().multiplyScalar(Math.cos(f) * fat).addScaledVector(q.n, Math.sin(f) * fat * 0.9);
          pos.push(...q.p.clone().add(v).toArray());
          shut.push(...q.s.clone().addScaledVector(v, 0.35).toArray());
          const a0 = i * R + j, a1 = i * R + ((j + 1) % R), b0 = ((i + 1) % N) * R + j, b1 = ((i + 1) % N) * R + ((j + 1) % R);
          index.push(a0, b0, a1, a1, b0, b1);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('shut', new THREE.Float32BufferAttribute(shut, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      mesh(g, opens(new THREE.MeshStandardMaterial({ color: lip, roughness: 0.42, envMapIntensity: 0.7, side: THREE.DoubleSide })));
    }
    // ---- teeth
    const parts: THREE.BufferGeometry[] = [];
    for (const up of [true, false]) {
      // Wide in front, narrower towards the corners.
      const sizes = Array.from({ length: TEETH }, (_, i) => 1 - 0.13 * Math.abs(i - (TEETH - 1) / 2));
      const all = sizes.reduce((a, b) => a + b), span = up ? 0.78 : 0.72;
      let x0 = -span;
      for (const size of sizes) {
        const x1 = x0 + (size / all) * 2 * span, N = 9;
        const pos: number[] = [], shut: number[] = [], index: number[] = [];
        for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
          const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1;
          // A rounded square: full in the middle, tucked in at the edge.
          const m = Math.max(Math.abs(u), Math.abs(v)), l = Math.hypot(u, v), k = l > 0 ? THREE.MathUtils.lerp(1, m / l, 0.42 * m ** 2) : 1;
          const x = (x0 + x1) / 2 + u * k * ((x1 - x0) / 2) * 0.965;
          const hi = edge(x, true), lo = edge(x, false), bite = lo + (hi - lo) * 0.505;
          const top = up ? hi - 0.03 : bite - 0.012, low = up ? bite + 0.012 : lo + 0.035;
          const y = (top + low) / 2 + v * k * ((top - low) / 2);
          const r = Math.max(Math.abs(u), Math.abs(v)) ** 5;
          pos.push(...at(x, y, 0.004 + 0.0165 * Math.sqrt(Math.max(0, 1 - r))).toArray());
          shut.push(...at(x, smileAt(x), -0.02).toArray());
          if (i < N && j < N) {
            const a = i * (N + 1) + j, b = a + N + 1;
            index.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('shut', new THREE.Float32BufferAttribute(shut, 3));
        g.setIndex(index);
        g.computeVertexNormals();
        parts.push(g);
        x0 = x1;
      }
    }
    const g = mergeGeometries(parts);
    this.grime = new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('grime', this.grime);
    const enamel = opens(new THREE.MeshPhysicalMaterial({ color: '#fffdf6', roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.08, envMapIntensity: 0.8, emissive: '#fff6ea', emissiveIntensity: 0.12, side: THREE.DoubleSide }), (s) => {
      s.uniforms.uShine = this.shine;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float grime; varying float vGrime; varying vec3 vTooth;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrime = grime; vTooth = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vGrime; varying vec3 vTooth; uniform float uShine;
          float th(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
          float tn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }
          float dirty;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float n1 = tn(vTooth * 55.0) * 0.65 + tn(vTooth * 140.0) * 0.35;
          dirty = smoothstep(0.42, 0.56, vGrime + (n1 - 0.5) * 0.7) * step(0.02, vGrime);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.52, 0.36, 0.07), vec3(0.8, 0.66, 0.2), n1), dirty * 0.9);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0, 0.95, 0.76), vGrime * 0.5);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, dirty);')
        // A glint that runs across clean teeth.
        .replace('#include <opaque_fragment>', `outgoingLight += vec3(0.9) * smoothstep(0.035, 0.0, abs(vTooth.x + vTooth.y * 0.5 - 0.72 - mix(-0.3, 0.4, uShine))) * step(0.001, uShine) * step(uShine, 0.999);
          #include <opaque_fragment>`);
    });
    this.teeth = mesh(g, enamel) as typeof this.teeth;

    // ---- what is left of lunch
    const looks: [THREE.BufferGeometry, string][] = [
      [new THREE.SphereGeometry(0.011, 10, 7).scale(1.3, 0.8, 0.5), '#4fa53a'],
      [new THREE.SphereGeometry(0.009, 9, 7).scale(1, 1, 0.6), '#d43f78'],
      [new THREE.CapsuleGeometry(0.0042, 0.013, 3, 7), '#3fa9f5'],
      [new THREE.CapsuleGeometry(0.0042, 0.013, 3, 7), '#ffc01f'],
      [new THREE.DodecahedronGeometry(0.0095, 0).scale(1, 0.8, 0.6), '#5a3423'],
    ];
    const p = g.getAttribute('position'), nn = g.getAttribute('normal');
    for (let i = 0; i < BITS; i++) {
      const [geo, color] = looks[i % looks.length]!, o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
      const k = Math.floor(((i * 0.618 + 0.13) % 1) * p.count), pt = new THREE.Vector3().fromBufferAttribute(p, k), n = new THREE.Vector3().fromBufferAttribute(nn, k);
      if (n.z < 0) n.negate();
      o.position.copy(pt).addScaledVector(n, 0.003);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      o.rotateZ(i * 2.1);
      o.visible = false;
      this.group.add(o);
      this.bits.push({ mesh: o, at: pt, on: false });
    }
    // ---- foam
    this.foam = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1, emissive: '#dff3ff', emissiveIntensity: 0.25, envMapIntensity: 1 }), 260);
    this.foam.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 260; i++) {
      this.foam.setMatrixAt(i, zero);
      this.bubbles.push({ p: new THREE.Vector3(), n: new THREE.Vector3(), size: 0, to: 0, wob: Math.random() * 6 });
    }
    this.group.add(this.foam);
    this.group.visible = false;
  }

  /** How dirty, 0–1. */
  spoil(amount: number): void {
    const p = this.teeth.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const w = 0.5 + 0.5 * Math.sin(p.getX(i) * 61 + 1.7) * Math.sin(p.getY(i) * 83);
      this.grime.setX(i, Math.min(1, amount * (0.62 + 0.55 * w)));
    }
    this.grime.needsUpdate = true;
    this.bits.forEach((b, i) => (b.on = i < Math.round(BITS * amount)));
    this.shine.value = 0;
  }
  /** What can still be seen, 0–1. */
  get dirt(): number {
    let sum = 0;
    for (let i = 0; i < this.grime.count; i++) if (this.grime.getX(i) > 0.3) sum++;
    return sum / this.grime.count + this.bits.filter((b) => b.on).length * 0.012;
  }
  /** Where a ray (world) meets the teeth, or null. */
  under(ray: THREE.Ray, reach: number): { at: THREE.Vector3; local: THREE.Vector3; normal: THREE.Vector3 } | null {
    const r = ray.clone().applyMatrix4(this.group.matrixWorld.clone().invert());
    const p = this.teeth.geometry.getAttribute('position'), n = this.teeth.geometry.getAttribute('normal'), v = new THREE.Vector3();
    let best = -1, near = reach * reach;
    for (let i = 0; i < p.count; i++) {
      const d = r.distanceSqToPoint(v.fromBufferAttribute(p, i));
      if (d < near) {
        near = d;
        best = i;
      }
    }
    if (best < 0) return null;
    const local = new THREE.Vector3().fromBufferAttribute(p, best), normal = new THREE.Vector3().fromBufferAttribute(n, best);
    if (normal.z < 0) normal.negate();
    return { local, normal, at: local.clone().applyMatrix4(this.group.matrixWorld) };
  }
  /** Brush around a point; `rub` is how far the brush moved (m). Returns how much came off. */
  brush(local: THREE.Vector3, rub: number): number {
    const p = this.teeth.geometry.getAttribute('position'), v = new THREE.Vector3();
    let off = 0;
    for (let i = 0; i < p.count; i++) {
      const was = this.grime.getX(i);
      if (was <= 0) continue;
      const d = v.fromBufferAttribute(p, i).distanceTo(local) / 0.062;
      if (d > 1) continue;
      const now = Math.max(0, was - rub * 3 * (1 - d * d));
      off += was - now;
      this.grime.setX(i, now);
    }
    if (off) this.grime.needsUpdate = true;
    for (const b of this.bits) if (b.on && b.at.distanceTo(local) < 0.045 && Math.random() < rub * 7) {
      b.on = false;
      this.onBit?.(b.mesh.getWorldPosition(new THREE.Vector3()));
    }
    return off;
  }
  /** The last specks between the teeth. */
  finish(): void {
    (this.grime.array as Float32Array).fill(0);
    this.grime.needsUpdate = true;
    for (const b of this.bits) b.on = false;
  }
  lather(local: THREE.Vector3, normal: THREE.Vector3): void {
    const b = this.bubbles[this.nextBubble++ % this.bubbles.length]!;
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.05;
    b.p.copy(local).add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.8, 0));
    b.n.copy(normal);
    b.to = 0.004 + Math.random() ** 2 * 0.015;
    b.size = 0;
  }
  /** Rinsed: the foam goes, and a glint runs over the teeth. */
  rinse(): void {
    for (const b of this.bubbles) b.to = 0;
  }
  glint(): void {
    this.shine.value = 0.001;
  }
  /** Where the bubbles are, for the splash (world). */
  foamAt(): THREE.Vector3 {
    const b = this.bubbles[Math.floor(Math.random() * this.bubbles.length)]!;
    return (b.size > 0.001 ? b.p.clone() : new THREE.Vector3(0, 1.52, 1.28)).applyMatrix4(this.group.matrixWorld);
  }

  private readonly m = new THREE.Matrix4();
  update(dt: number): void {
    this.open.value += (this.grin - this.open.value) * (1 - Math.exp(-dt * 9));
    const o = this.open.value;
    this.group.visible = o > 0.02;
    if (!this.group.visible) return;
    if (this.shine.value > 0) this.shine.value = Math.min(1, this.shine.value + dt / 0.9);
    for (const b of this.bits) b.mesh.visible = b.on && o > 0.9;
    this.bubbles.forEach((b, i) => {
      if (!b.size && !b.to) return;
      b.size += (b.to - b.size) * (1 - Math.exp(-dt * (b.to ? 9 : 12)));
      if (b.size < 0.0003 && !b.to) b.size = 0;
      b.wob += dt * 3;
      const s = b.size * (1 + 0.08 * Math.sin(b.wob));
      this.foam.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(b.p.x + b.n.x * s * 0.6, b.p.y + b.n.y * s * 0.6 - 0.002 * Math.sin(b.wob * 0.4), b.p.z + b.n.z * s * 0.6));
    });
    this.foam.instanceMatrix.needsUpdate = true;
  }
}

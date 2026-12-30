/**
 * A big open smile with teeth to brush. Everything lies on the muzzle and opens out of the smile
 * line. The mouth itself is a window: its tongue and its depth are traced per pixel behind it, so
 * they shift as the head turns. Every tooth is a soft pillow; what sticks to it sits per corner and
 * goes where the brush goes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { normalAt, onSurface, sdf } from './body';
import type { Breed } from './breeds';
import { coatMaterial } from './materials';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const FROM: [number, number, number] = [0, 1.6, 1.1];
/** The smile line, as painted on every horse. */
const smileAt = (x: number): number => -0.62 + 0.42 * x * x + 0.05 * Math.cos(x * 6);
/** Half as wide as the open mouth, and how far it opens at the middle. */
const WIDE = 0.8, DEEP = 0.7;
/** The open mouth: a gently curved upper edge with the corners up, a round bowl below. */
const upper = (x: number): number => -0.29 + 0.17 * (x / WIDE) ** 2;
const lower = (x: number): number => upper(x) - DEEP * Math.max(0, 1 - Math.abs(x / WIDE) ** 2.3) ** 0.62;
/** A point on the muzzle, `off` above it. */
const at = (x: number, y: number, off: number): THREE.Vector3 => {
  const p = onSurface(FROM, [x, y, 1]);
  return p.addScaledVector(normalAt(p.x, p.y, p.z, new THREE.Vector3()), off);
};

interface Tooth {
  /** Middle and half width. */
  x: number;
  w: number;
  long: number;
  /** How far the pillow stands out (m). */
  fat: number;
  tilt: number;
}
/** A neat row that follows the smile. They stay lower than the lips, so none ever sticks out. */
const TEETH: Tooth[] = [
  { x: -0.119, w: 0.119, long: 0.345, fat: 0.0095, tilt: 0.012 },
  { x: 0.119, w: 0.119, long: 0.345, fat: 0.0095, tilt: -0.012 },
  { x: -0.337, w: 0.101, long: 0.315, fat: 0.009, tilt: -0.01 },
  { x: 0.337, w: 0.101, long: 0.315, fat: 0.009, tilt: 0.01 },
  { x: -0.519, w: 0.083, long: 0.27, fat: 0.008, tilt: -0.02 },
  { x: 0.519, w: 0.083, long: 0.27, fat: 0.008, tilt: 0.02 },
  { x: -0.661, w: 0.061, long: 0.2, fat: 0.0065, tilt: -0.02 },
  { x: 0.661, w: 0.061, long: 0.2, fat: 0.0065, tilt: 0.02 },
];
/** How far the gum reaches over the teeth: high in the middle of a tooth, a little point between two. */
const gumAt = (x: number): number => {
  let near = 0;
  for (const t of TEETH) near = Math.max(near, 1 - ((x - t.x) / t.w) ** 2);
  return lerp(0.1, 0.045, near) * (1 - 0.65 * smoothstep(Math.abs(x), 0.65, 0.76));
};
const FOAM = 260;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** A sheet of points: `f` gives the place when open and any extra values. */
class Sheet {
  readonly pos: number[] = [];
  readonly shut: number[] = [];
  readonly index: number[] = [];
  readonly extra: Record<string, number[]> = {};
  point(open: THREE.Vector3, shut: THREE.Vector3): void {
    this.pos.push(open.x, open.y, open.z);
    this.shut.push(shut.x, shut.y, shut.z);
  }
  value(name: string, ...v: number[]): void {
    (this.extra[name] ??= []).push(...v);
  }
  /** `a` rows of `b` points; `loop`: the last row joins the first. */
  weave(a: number, b: number, loop = false, flip = false): void {
    for (let i = 0; i < (loop ? a : a - 1); i++) for (let j = 0; j < b - 1; j++) {
      const p = i * b + j, q = ((i + 1) % a) * b + j;
      if (flip) this.index.push(p, p + 1, q, p + 1, q + 1, q);
      else this.index.push(p, q, p + 1, p + 1, q, q + 1);
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('shut', new THREE.Float32BufferAttribute(this.shut, 3));
    for (const [name, v] of Object.entries(this.extra)) g.setAttribute(name, new THREE.Float32BufferAttribute(v, v.length / (this.pos.length / 3)));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

const NOISE = `
  float th(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float tn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }
  // Tilts a normal by the slope of a height (m) across the screen.
  vec3 bumped(vec3 n, vec3 view, float h) {
    vec3 sx = dFdx(view), sy = dFdy(view), r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }`;

/** A flat heart, a leaf, a star … with a soft edge. */
const cutout = (points: [number, number][], thick: number): THREE.BufferGeometry => {
  const s = new THREE.Shape();
  s.setFromPoints(new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'catmullrom', 0.4).getPoints(18).map((p) => new THREE.Vector2(p.x, p.y)));
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: thick * 0.6, bevelThickness: thick * 0.6, bevelSegments: 2 });
};

export class Mouth {
  readonly group = new THREE.Group();
  /** 0 the usual smile … 1 all teeth on show. */
  grin = 0;
  private readonly open = { value: 0 };
  private readonly shine = { value: 0 };
  private readonly teeth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly grime: THREE.BufferAttribute;
  private readonly bits: { mesh: THREE.Mesh; at: THREE.Vector3; on: boolean; grip: number }[] = [];
  private readonly foam: THREE.InstancedMesh;
  private readonly bubbles: { p: THREE.Vector3; n: THREE.Vector3; size: number; to: number; wob: number }[] = [];
  private nextBubble = 0;
  private readonly twinkles: { mesh: THREE.Mesh; size: number; from: number }[] = [];
  /** A leftover from lunch came loose (world position). */
  onBit?: (at: THREE.Vector3) => void;

  constructor(breed: Breed) {
    /** Lets a material open out of the smile line. */
    const opens = <M extends THREE.MeshStandardMaterial>(m: M, name: string, extra?: (s: Shader) => void): M => {
      const base = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (s, r) => {
        base.call(m, s, r);
        s.uniforms.uOpen = this.open;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 shut; uniform float uOpen;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            // Over the round muzzle, not straight through it.
            transformed = mix(shut, transformed, uOpen) + normalize(position - vec3(0.0, 1.6, 1.1)) * 0.07 * uOpen * (1.0 - uOpen);`);
        extra?.(s);
      };
      m.customProgramCacheKey = () => `mouth-${name}|${key}`;
      return m;
    };
    const mesh = <M extends THREE.Material>(g: THREE.BufferGeometry, m: M): THREE.Mesh<THREE.BufferGeometry, M> => {
      const o = new THREE.Mesh(g, m);
      o.receiveShadow = true;
      o.frustumCulled = false;
      this.group.add(o);
      return o;
    };

    // ---- the window into the mouth
    {
      const NX = 40, NY = 14, s = new Sheet();
      for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
        // Closer together towards the corners, where the outline turns.
        const x = Math.sin((i / NX - 0.5) * Math.PI) * WIDE, v = j / NY, hi = upper(x), lo = lower(x), y = lerp(lo, hi, v);
        s.point(at(x, y, 0.0025), at(x, smileAt(x), 0.001));
        // Gum behind the teeth, so that nothing between them is black.
        s.value('gum', Math.max(1 - smoothstep(hi - y, 0.12, 0.34), 0.7 - 0.7 * smoothstep(y - lo, 0, 0.12)));
      }
      s.weave(NX + 1, NY + 1);
      const c = at(0, -1.0, -0.052);
      mesh(s.geometry(), opens(new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.25 }), 'in', (sh) => {
        sh.uniforms.uTongue = { value: c };
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float gum; varying float vGum; varying vec3 vAt; varying vec3 vEye;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGum = gum; vAt = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform vec3 uTongue; varying float vGum; varying vec3 vAt; varying vec3 vEye;
            // Where a ray enters a round shape (r: its radii), or -1.
            float hit(vec3 o, vec3 d, vec3 r) { o /= r; d /= r; float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.0, h = b * b - a * c; return h < 0.0 ? -1.0 : max(0.0, (-b - sqrt(h)) / a); }
            vec3 glow;`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec3 dir = normalize(vAt - vEye);
            // The throat: rosy near the lips, berry further in.
            vec3 q = vAt + dir * 0.075 - vec3(0.0, 1.515, 1.16);
            float deep = 1.0 - smoothstep(0.25, 1.15, length(q / vec3(0.125, 0.07, 0.16)));
            vec3 inside = mix(vec3(0.50, 0.085, 0.16), vec3(0.17, 0.018, 0.075), deep);
            vec3 r = vec3(0.074, 0.046, 0.07), o = vAt - uTongue;
            float t = hit(o, dir, r);
            glow = vec3(0.0);
            if (t >= 0.0) {
              vec3 p = o + dir * t, n = normalize(p / (r * r));
              float groove = exp(-pow(p.x / 0.009, 2.0)) * smoothstep(-0.2, 0.7, n.y);
              float lit = 0.5 + 0.5 * dot(n, normalize(vec3(0.15, 0.75, 0.6)));
              vec3 tongue = mix(vec3(0.62, 0.10, 0.19), vec3(1.0, 0.36, 0.44), lit * lit) * (1.0 - 0.28 * groove);
              float side = smoothstep(0.0, 0.35, -dot(n, dir));
              inside = mix(inside, tongue, side);
              glow = vec3(1.0, 0.86, 0.88) * pow(max(0.0, dot(n, normalize(vec3(0.1, 0.8, 0.75) - dir))), 60.0) * 0.35 * side;
            }
            diffuseColor.rgb = mix(inside, vec3(0.80, 0.24, 0.32), vGum);`)
          .replace('#include <opaque_fragment>', 'outgoingLight = outgoingLight * 0.8 + diffuseColor.rgb * 0.16 + glow;\n#include <opaque_fragment>');
      }));
    }

    // ---- the lips: a plump roll that starts as muzzle and ends as mouth
    {
      const outline: THREE.Vector2[] = [];
      for (let i = 0; i <= 300; i++) {
        const x = Math.cos((i / 300) * Math.PI) * WIDE;
        outline.push(new THREE.Vector2(x, upper(x)));
      }
      for (let i = 1; i < 300; i++) {
        const x = -Math.cos((i / 300) * Math.PI) * WIDE;
        outline.push(new THREE.Vector2(x, lower(x)));
      }
      const N = 104, long = [0];
      for (let i = 1; i <= outline.length; i++) long.push(long[i - 1]! + outline[i % outline.length]!.distanceTo(outline[i - 1]!));
      const ring: THREE.Vector3[] = [], dir: THREE.Vector2[] = [];
      for (let i = 0, k = 0; i < N; i++) {
        const l = (i / N) * long[outline.length]!;
        while (long[k + 1]! < l) k++;
        const q = outline[k]!.clone().lerp(outline[(k + 1) % outline.length]!, (l - long[k]!) / (long[k + 1]! - long[k]!));
        dir.push(q);
        ring.push(at(q.x, q.y, 0));
      }
      // Across the lip, from the cheek inwards: how far out (m), how high (m), how pink, how wet.
      const across: [number, number, number, number][] = [
        [1, -0.0012, 0, 0], [0.86, 0.0009, 0, 0], [0.7, 0.0052, 0.04, 0], [0.53, 0.0112, 0.14, 0.05], [0.36, 0.0162, 0.32, 0.2], [0.19, 0.0186, 0.52, 0.45],
        [0.03, 0.0182, 0.7, 0.7], [-0.09, 0.0148, 0.84, 0.9], [-0.16, 0.0095, 0.95, 1], [-0.16, 0.0035, 1, 1], [-0.1, -0.002, 1, 1],
      ];
      const s = new Sheet(), coat = new THREE.Color(breed.coat), muzzle = new THREE.Color(breed.muzzle), blush = new THREE.Color(breed.blush);
      const pink = muzzle.clone().lerp(new THREE.Color('#f0527c'), 0.5).multiplyScalar(0.92), c = new THREE.Color();
      const n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), rims: THREE.Vector3[] = [];
      ring.forEach((p, i) => {
        normalAt(p.x, p.y, p.z, n);
        t.copy(ring[(i + 1) % N]!).sub(ring[(i + N - 1) % N]!).normalize();
        b.crossVectors(t, n).normalize();
        if (b.dot(p.clone().sub(at(0, -0.7, 0))) < 0) b.negate();
        const low = smoothstep(-dir[i]!.y, 0.45, 1.0), corner = smoothstep(Math.abs(dir[i]!.x), 0.62, 0.8);
        const broad = 0.031 + 0.009 * low, high = 0.98 + 0.18 * low - 0.2 * corner;
        across.forEach(([out, up, red, wet], j) => {
          const q = p.clone().addScaledVector(b, out * broad), m = new THREE.Vector3();
          for (let k = 0; k < 2; k++) q.addScaledVector(normalAt(q.x, q.y, q.z, m), -sdf(q.x, q.y, q.z));
          normalAt(q.x, q.y, q.z, m);
          if (j < 2) rims.push(m.clone());
          // The same colours as the coat around it (see `paint` in horse.ts).
          c.copy(coat).lerp(muzzle, 0.9 * (1 - smoothstep(Math.hypot(q.x, q.y - 1.56, q.z - 1.18), 0.13, 0.33)));
          c.lerp(blush, 0.55 * (1 - smoothstep(Math.hypot(Math.abs(q.x) - 0.25, q.y - 1.64, q.z - 0.9), 0.02, 0.11)));
          c.lerp(pink, red);
          s.value('color', c.r, c.g, c.b);
          s.value('wet', wet);
          s.point(q.addScaledVector(m, up * high), at(dir[i]!.x, smileAt(dir[i]!.x), 0.001 + up * 0.3));
        });
      });
      s.weave(N, across.length, true);
      const g = s.geometry(), nn = g.getAttribute('normal');
      // The outer edge is lit like the cheek it lies on: no seam.
      for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) {
        const r = rims[i * 2 + j]!, k = i * across.length + j;
        if (j) r.lerp(n.fromBufferAttribute(nn, k).multiplyScalar(n.dot(r) < 0 ? -1 : 1), 0.4).normalize();
        nn.setXYZ(k, r.x, r.y, r.z);
      }
      mesh(g, opens(coatMaterial({ vertexColors: true, rim: breed.rim, rimStrength: 0.32, ...(breed.stars ? { stars: breed.stars } : {}) }), 'lip', (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float wet; varying float vWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = wet;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWet;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, vWet);');
      }));
      // A dimple beside each corner.
      const mark = new THREE.MeshStandardMaterial({ color: muzzle.clone().lerp(coat, 0.35).multiplyScalar(0.76), roughness: 0.9 });
      const dimples = [-1, 1].map((side) => {
        const R = 7, L = 12, d = new Sheet();
        for (let i = 0; i <= L; i++) for (let j = 0; j <= R; j++) {
          const v = i / L * 2 - 1, w = (j / R) * 2 - 1, thin = Math.sqrt(1 - v * v);
          const x = side * (1.075 - 0.075 * v * v + w * 0.024 * thin), y = -0.08 + v * 0.11;
          d.point(at(x, y, -0.0008 + 0.0024 * (1 - w * w) * thin), at(side * 0.9, smileAt(0.9), -0.01));
        }
        d.weave(L + 1, R + 1, false, side < 0);
        return d.geometry();
      });
      mark.side = THREE.DoubleSide;
      mesh(mergeGeometries(dimples), opens(mark, 'dimple'));
    }

    // ---- gums, scalloped over the teeth
    {
      const NX = 72, NY = 8, s = new Sheet(), wide = 0.755;
      for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
        const x = (i / NX * 2 - 1) * wide, v = Math.sin((j / NY) * Math.PI / 2), long = gumAt(x);
        const end = smoothstep(Math.abs(x), 0.6, wide), thick = 0.0085 * (1 - 0.9 * end) * (0.62 + 0.38 * smoothstep(v, 0, 0.45)), tuck = 0.03 * (1 - end);
        s.point(at(x, upper(x) + tuck - v * (long + tuck), 0.002 + thick * Math.sqrt(Math.max(0, 1 - v ** 3))), at(x, smileAt(x), -0.006));
      }
      s.weave(NX + 1, NY + 1, false, true);
      mesh(s.geometry(), opens(new THREE.MeshPhysicalMaterial({ color: '#f58ba0', roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 0.6, emissive: '#e0506e', emissiveIntensity: 0.1, side: THREE.DoubleSide }), 'gum'));
    }

    // ---- teeth
    const parts = TEETH.map((tooth, k) => {
      const N = 14, s = new Sheet();
      for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
        // Closer together towards the edge, where the pillow curves most.
        const u = Math.sin((i / N - 0.5) * Math.PI) * 0.55 + (i / N * 2 - 1) * 0.45, v = Math.sin((j / N - 0.5) * Math.PI) * 0.55 + (j / N * 2 - 1) * 0.45;
        // Rounder where it bites than at the gum.
        const bite = (1 - v) / 2, soft = lerp(0.4, 0.86, bite);
        const a = u * lerp(1, Math.sqrt(1 - v * v / 2), soft), b = v * lerp(1, Math.sqrt(1 - u * u / 2), soft);
        const x = tooth.x + a * tooth.w * (1.0 - 0.07 * (1 - bite)) - b * tooth.tilt * tooth.long * 0.5;
        const y = upper(tooth.x) + ((x - tooth.x) * (upper(tooth.x + 0.05) - upper(tooth.x - 0.05))) / 0.2 - 0.01 - (0.5 - b / 2) * tooth.long;
        const m = Math.max(Math.abs(u), Math.abs(v)), round = Math.sqrt(Math.max(0, 1 - m ** 2.6));
        s.point(at(x, y, 0.002 + tooth.fat * round * (1 - 0.14 * u * u - 0.1 * v * v)), at(x, smileAt(x), -0.006));
        s.value('cell', u, bite, k);
      }
      s.weave(N + 1, N + 1);
      return s.geometry();
    });
    const g = mergeGeometries(parts);
    this.grime = new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('grime', this.grime);
    this.teeth = mesh(g, opens(new THREE.MeshPhysicalMaterial({ color: '#fffefb', roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 0.75, side: THREE.DoubleSide }), 'tooth', (s) => {
      s.uniforms.uShine = this.shine;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float grime; attribute vec3 cell; varying float vGrime; varying vec3 vTooth; varying vec3 vCell;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrime = grime; vTooth = position; vCell = cell;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vGrime; varying vec3 vTooth; varying vec3 vCell; uniform float uShine;
          ${NOISE}
          float dirty; float jam;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Enamel: warm at the gum, pearly in the middle, a cool see-through tip.
          float root = smoothstep(0.42, 0.06, vCell.y), tip = smoothstep(0.72, 1.0, vCell.y), brim = smoothstep(0.7, 1.0, abs(vCell.x));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.80, 0.74), root * 0.75);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.90, 0.95, 1.0), tip);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.93, 0.80, 0.80), brim * brim);
          // Lunch: thick glossy smears, chocolate here, berry cream there, over a creamy film.
          vec3 sp = vTooth * vec3(1.0, 1.25, 1.0) + vCell.z * 3.7;
          float n1 = tn(sp * 42.0) * 0.72 + tn(sp * 105.0) * 0.28;
          float level = vGrime + (n1 - 0.5) * 1.25 - 0.06;
          jam = smoothstep(0.62, 0.95, level) * step(0.02, vGrime);
          dirty = smoothstep(0.62, 0.68, level) * step(0.02, vGrime);
          float kind = tn(sp * 19.0 + 5.0);
          vec3 smear = mix(vec3(0.30, 0.115, 0.048), vec3(0.93, 0.20, 0.42), smoothstep(0.4, 0.43, kind));
          smear = mix(smear, vec3(0.42, 0.24, 0.80), smoothstep(0.6, 0.63, kind));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0, 0.90, 0.60), smoothstep(0.0, 0.6, vGrime) * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, smear, dirty);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.34, dirty);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vGrime > 0.02) normal = bumped(normal, -vViewPosition, jam * 0.0035);')
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal = normal;')
        // Light that wanders inside the enamel, and a glint that runs across clean teeth.
        .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * mix(0.24, 0.07, dirty);
          vec2 hl = (vec2(vCell.x, vCell.y) - vec2(-0.42, 0.4)) / vec2(0.2, 0.17);
          float pane = 1.0 - smoothstep(0.55, 1.05, pow(pow(abs(hl.x), 3.0) + pow(abs(hl.y), 3.0), 1.0 / 3.0));
          float dot2 = 1.0 - smoothstep(0.6, 1.1, length((vec2(vCell.x, vCell.y) - vec2(-0.42, 0.66)) / vec2(0.13, 0.05)));
          outgoingLight += vec3(1.0) * (pane + dot2 * 0.7) * (1.0 - vGrime) * 0.34;
          float run = vTooth.x + vTooth.y * 0.5 - 0.72 - mix(-0.3, 0.4, uShine);
          outgoingLight += (vec3(0.9) * smoothstep(0.03, 0.0, abs(run)) + vec3(0.5) * smoothstep(0.008, 0.0, abs(run + 0.045))) * step(0.001, uShine) * step(uShine, 0.999);
          #include <opaque_fragment>`);
    }));

    // ---- what is left of lunch
    {
      const petal = (n: number, big: number, small: number): [number, number][] => Array.from({ length: n * 2 }, (_, i) => [Math.sin((i / n) * Math.PI) * (i % 2 ? small : big), Math.cos((i / n) * Math.PI) * (i % 2 ? small : big)]);
      const sprinkle = new THREE.CapsuleGeometry(0.0042, 0.013, 4, 8), star = cutout(petal(5, 0.0105, 0.0055), 0.0028);
      const crumb = new THREE.IcosahedronGeometry(0.0095, 1).scale(1.1, 0.85, 0.7);
      {
        const p = crumb.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const k = 1 + 0.16 * Math.sin(p.getX(i) * 900 + 1) * Math.sin(p.getY(i) * 1100) + 0.1 * Math.sin(p.getZ(i) * 1500);
          p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
        }
        const round = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) crumb.getAttribute('normal').setXYZ(i, ...round.fromBufferAttribute(p, i).normalize().toArray());
      }
      const leaf = cutout([[0, -0.019], [0.0085, -0.009], [0.0095, 0.003], [0, 0.021], [-0.0095, 0.003], [-0.0085, -0.009]], 0.0016);
      const heart = cutout([[0, -0.011], [0.0095, -0.001], [0.0095, 0.007], [0.0045, 0.0095], [0, 0.005], [-0.0045, 0.0095], [-0.0095, 0.007], [-0.0095, -0.001]], 0.003);
      const pea = new THREE.SphereGeometry(0.0105, 12, 9).scale(1, 1, 0.75);
      // Which tooth, where on it, and which way round.
      const lunch: [THREE.BufferGeometry, string, number, number, number, number][] = [
        [leaf, '#58b947', 1, 0.3, -0.45, 0.8], [sprinkle, '#3fb4f7', 0, -0.4, 0.15, 0.5], [heart, '#ff5d8f', 3, 0.05, -0.05, -0.2],
        [crumb, '#e0a35c', 2, 0.15, 0.4, 0], [sprinkle, '#ffc928', 2, 0.1, -0.45, 1.9], [star, '#ffd23e', 0, 0.35, -0.5, 0.2],
        [sprinkle, '#ff7fb2', 1, -0.4, 0.3, 2.4], [pea, '#8ccf4d', 4, 0, -0.2, 0], [crumb, '#d1904f', 0, 0.5, 0.4, 1],
        [sprinkle, '#8f6bf2', 5, 0, 0.1, 0.9], [sprinkle, '#4fd0a5', 1, 0.6, 0.35, 2.2], [sprinkle, '#ff8a4a', 0, -0.35, -0.62, 0.4],
      ];
      const p = g.getAttribute('position'), nn = g.getAttribute('normal'), cell = g.getAttribute('cell'), looks = new Map<string, THREE.MeshStandardMaterial>();
      for (const [geo, color, tooth, u, v, turn] of lunch) {
        let k = 0, best = 9;
        for (let i = 0; i < p.count; i++) if (cell.getZ(i) === tooth) {
          const d = Math.hypot(cell.getX(i) - u, cell.getY(i) - (0.5 - v / 2));
          if (d < best) [best, k] = [d, i];
        }
        const pt = new THREE.Vector3().fromBufferAttribute(p, k), n = new THREE.Vector3().fromBufferAttribute(nn, k);
        if (n.z < 0) n.negate();
        if (!looks.has(color)) looks.set(color, new THREE.MeshStandardMaterial({ color, roughness: geo === crumb ? 0.85 : 0.32, emissive: color, emissiveIntensity: 0.1 }));
        const o = new THREE.Mesh(geo, looks.get(color));
        o.position.copy(pt).addScaledVector(n, 0.0005);
        o.scale.set(0.8, 0.8, 0.6);
        o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        o.rotateZ(turn);
        o.visible = false;
        this.group.add(o);
        this.bits.push({ mesh: o, at: pt, on: false, grip: 0 });
      }
    }

    // ---- foam: small clouds that melt into one another
    {
      // Flat, always facing us, lit as if round: soft edges, and light enough for hundreds.
      const puff = new THREE.PlaneGeometry(2.3, 2.3);
      const cream = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, envMapIntensity: 0.5 });
      cream.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vPuff; varying vec3 vSeed;')
          .replace('#include <project_vertex>', `vPuff = position.xy; vSeed = instanceMatrix[3].xyz;
            float big = length((modelViewMatrix * vec4(instanceMatrix[0].xyz, 0.0)).xyz);
            vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
            mvPosition.xyz += vec3(position.xy * big, big * 0.95);
            gl_Position = projectionMatrix * mvPosition;`);
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec2 vPuff; varying vec3 vSeed;${NOISE}`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec3 grain = vec3(vPuff * 3.2, 0.0) + vSeed * 911.0;
            float fluff = tn(grain), far = length(vPuff) + (fluff - 0.5) * 0.17;
            if (far > 1.0) discard;
            diffuseColor.rgb = mix(vec3(0.80, 0.90, 1.0), vec3(1.0), smoothstep(-1.1, -0.1, vPuff.y - 0.25 * far));`)
          .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vec3(vPuff + (vec2(fluff, tn(grain + 9.0)) - 0.5) * 0.45, sqrt(max(0.02, 1.0 - min(1.0, dot(vPuff, vPuff)))) + 0.7)), nonPerturbedNormal = normal;`)
          .replace('#include <opaque_fragment>', 'outgoingLight = outgoingLight * 0.5 + diffuseColor.rgb * 0.5;\n#include <opaque_fragment>');
      };
      cream.customProgramCacheKey = () => 'mouth-foam';
      this.foam = new THREE.InstancedMesh(puff, cream, FOAM);
      this.foam.frustumCulled = false;
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < FOAM; i++) {
        this.foam.setMatrixAt(i, zero);
        this.bubbles.push({ p: new THREE.Vector3(), n: new THREE.Vector3(), size: 0, to: 0, wob: Math.random() * 6 });
      }
      this.group.add(this.foam);
    }

    // ---- the sparkle on clean teeth
    {
      const s = new THREE.Shape();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2, b = a + Math.PI / 2;
        if (!i) s.moveTo(Math.cos(a), Math.sin(a));
        s.quadraticCurveTo(0.06 * (Math.cos(a) + Math.cos(b)), 0.06 * (Math.sin(a) + Math.sin(b)), Math.cos(b), Math.sin(b));
      }
      const flat = new THREE.ShapeGeometry(s, 8), white = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, side: THREE.DoubleSide });
      for (const [x, y, size, from] of [[-0.22, -0.5, 0.034, 0.1], [0.46, -0.42, 0.028, 0.42], [0.1, -0.56, 0.024, 0.62], [-0.52, -0.42, 0.022, 0.85]] as const) {
        const o = new THREE.Mesh(flat, white);
        o.position.copy(at(x, y, 0.03));
        o.visible = false;
        this.group.add(o);
        this.twinkles.push({ mesh: o, size, from });
      }
    }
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
    this.bits.forEach((b, i) => {
      b.on = i < Math.round(this.bits.length * amount);
      b.grip = 0.08 + 0.16 * ((i * 0.618) % 1);
    });
    this.shine.value = 0;
  }
  /** What can still be seen, 0–1. */
  get dirt(): number {
    let sum = 0, stuck = 0;
    for (let i = 0; i < this.grime.count; i++) if (this.grime.getX(i) > 0.3) sum++;
    for (const b of this.bits) if (b.on) stuck++;
    return sum / this.grime.count + stuck * 0.012;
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
      const now = Math.max(0, was - rub * 2.1 * (1 - d * d));
      off += was - now;
      this.grime.setX(i, now);
    }
    if (off) this.grime.needsUpdate = true;
    for (const b of this.bits) {
      if (!b.on || b.at.distanceTo(local) > 0.05 || (b.grip -= rub) > 0) continue;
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
    const p = this.teeth.geometry.getAttribute('position'), n = this.teeth.geometry.getAttribute('normal'), cell = this.teeth.geometry.getAttribute('cell');
    b.p.copy(local);
    b.n.copy(normal);
    // Somewhere on the teeth close by, so that it never hangs in the air; not under the lip.
    for (let i = 0; i < 40; i++) {
      const k = Math.floor(Math.random() * p.count);
      if (cell.getY(k) < 0.26 || Math.hypot(p.getX(k) - local.x, p.getY(k) - local.y, p.getZ(k) - local.z) > 0.05) continue;
      b.p.fromBufferAttribute(p, k);
      b.n.fromBufferAttribute(n, k);
      if (b.n.z < 0) b.n.negate();
      break;
    }
    b.to = 0.004 + Math.random() ** 1.5 * 0.0065;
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
    if (this.shine.value > 0) this.shine.value = Math.min(4, this.shine.value + dt / 0.9);
    for (const t of this.twinkles) {
      const k = clamp((this.shine.value - t.from) / 0.85, 0, 1), s = this.shine.value > 0 ? Math.sin(k * Math.PI) ** 1.5 : 0;
      t.mesh.visible = s > 0.01 && o > 0.9;
      if (t.mesh.visible) t.mesh.scale.setScalar(s * t.size);
      t.mesh.rotation.z = (k - 0.5) * 0.7;
    }
    for (const b of this.bits) b.mesh.visible = b.on && o > 0.9;
    let moved = false;
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i]!;
      if (!b.size && !b.to) continue;
      moved = true;
      b.size += (b.to - b.size) * (1 - Math.exp(-dt * (b.to ? 9 : 12)));
      if (b.size < 0.0003 && !b.to) b.size = 0;
      b.wob += dt * 3;
      const s = b.size * (1 + 0.06 * Math.sin(b.wob));
      this.foam.setMatrixAt(i, this.m.makeScale(s, s, s).setPosition(b.p.x + b.n.x * s * 0.35, b.p.y + b.n.y * s * 0.35 - 0.0015 * Math.sin(b.wob * 0.4), b.p.z + b.n.z * s * 0.35));
    }
    if (moved) this.foam.instanceMatrix.needsUpdate = true;
  }
}

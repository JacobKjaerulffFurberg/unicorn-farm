/**
 * A softice: a waffle cone and one long star-shaped rope of ice cream wound up into a swirl. The
 * whole rope exists from the start; pouring only decides how much of it there is to see, so it can
 * grow smoothly, stop anywhere, and be eaten again from the top. The top is always drawn in to a
 * point, so a small one and a tower both look finished. Sauce is a thick skin of its own. Toppings fall and stick where the surface really is.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mix, painted, snackGeometry } from './snacks';

export type FlavourId = 'vanilla' | 'strawberry' | 'chocolate' | 'rainbow';
export type TreatId = 'sauce' | 'sprinkles' | 'stars' | 'raspberry' | 'fluff' | 'wafer';
export const FLAVOURS: { id: FlavourId; name: string; color: string }[] = [
  { id: 'vanilla', name: 'Vanilla', color: '#fff0c9' },
  { id: 'strawberry', name: 'Strawberry', color: '#ff9dbb' },
  { id: 'chocolate', name: 'Chocolate', color: '#9a6242' },
  { id: 'rainbow', name: 'Unicorn', color: '#b9a2f5' },
];
const FUN = ['#ff4f8b', '#ffc01f', '#3fa9f5', '#3fc98a', '#9466ea', '#ff8a3d', '#ffffff'];

/** Everything along the rope is counted in turns. An ordinary softice has 4.3 of them. */
const PER = 56, TURNS = 13, RINGS = PER * TURNS, LOBES = 7, SIDES = LOBES * 6, USUAL = 4.3, FIRST = 0.56;
/** How much can be poured, when 1 is an ordinary one. */
export const GIANT = TURNS / USUAL;
export const CONE = 0.95;
/** The rim of the cone above the foot of the stand. */
export const FOOT = 0.09;
const RIM = CONE + FOOT;
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

interface Spot { p: THREE.Vector3; n: THREE.Vector3; along: number; buried: number; ring: number }
interface Rope { geometry: THREE.BufferGeometry; shade: Float32Array; mid: THREE.Vector3[]; rad: number[]; spots: Spot[] }
/** How a piece of rope lies when `pour` turns are out: drawn in near the top, spread by the weight below. The shader does the same. */
function lie(along: number, pour: number, tip: number): { draw: number; thick: number; lift: number; wide: number } {
  const d = Math.max(0, pour - along), k = Math.min(1, d / Math.min(3.4, Math.max(0.5, pour * 0.8)));
  return {
    draw: 1 - tip + tip * k ** 0.85,
    thick: 0.7 + 0.3 * (1 - tip + tip * k),
    lift: 0.07 * tip * (1 - Math.min(1, d / 0.6)) ** 2,
    wide: 1 + 0.42 * Math.min(1, pour / TURNS) * (1 - (0.45 * along) / TURNS),
  };
}
const LIE = `
  float ld = max(0.0, uPour - along), lk = clamp(ld / clamp(uPour * 0.8, 0.5, 3.4), 0.0, 1.0);
  float draw = mix(1.0, pow(lk, 0.85), uTip), thick = 0.7 + 0.3 * mix(1.0, lk, uTip);
  float end = 1.0 - min(1.0, ld / 0.6), lift = 0.07 * uTip * end * end;
  float wide = 1.0 + 0.42 * min(1.0, uPour / ${TURNS.toFixed(1)}) * (1.0 - 0.45 * along / ${TURNS.toFixed(1)});`;
let rope: Rope | null = null;
function makeRope(): Rope {
  if (rope) return rope;
  const mid: THREE.Vector3[] = [], rad: number[] = [];
  // Once round flat on the rim before it climbs, so the cone is covered on every side.
  const climb = (a: number): number => 0.12 + 1.16 * THREE.MathUtils.smoothstep(a, 1.3, 2);
  // It starts in the middle of the cone, fills it, and only then goes round and up.
  let y = -0.09;
  for (let i = 0; i <= RINGS; i++) {
    const n = i / PER, start = Math.min(1, n / FIRST), ease = start * start * (3 - 2 * start);
    const r = 0.3 * (1 - (0.25 * n) / TURNS) * ease, thick = (0.198 - (0.05 * n) / TURNS) * (0.3 + 0.7 * Math.sqrt(start)), a = n * Math.PI * 2;
    if (i) y += n < FIRST ? 0.165 / (FIRST * PER) : (thick * climb(n)) / PER;
    mid.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    rad.push(thick);
  }
  const pos: number[] = [], center: number[] = [], along: number[] = [], shade: number[] = [], index: number[] = [];
  const t = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= RINGS; i++) {
    const s = i / PER, a = s * Math.PI * 2;
    t.copy(mid[Math.min(RINGS, i + 1)]!).sub(mid[Math.max(0, i - 1)]!).normalize();
    out.set(Math.cos(a), 0, Math.sin(a)).addScaledVector(t, -t.dot(out)).normalize();
    up.crossVectors(out, t).normalize();
    if (up.y < 0) up.negate();
    for (let j = 0; j < SIDES; j++) {
      const f = (j / SIDES) * Math.PI * 2, wave = 1 - 2 * Math.abs(Math.sin((LOBES / 2) * (f + s * 0.74))) ** 1.4;
      const r = rad[i]! * (0.97 + 0.15 * wave);
      v.copy(mid[i]!).addScaledVector(out, Math.cos(f) * r).addScaledVector(up, Math.sin(f) * r);
      pos.push(v.x, v.y, v.z);
      center.push(...mid[i]!.toArray());
      along.push(s);
      // Shadowed where one winding rests on the next, and down in the grooves.
      shade.push(0.9 + 0.1 * wave);
      if (i < RINGS) {
        const p = i * SIDES + j, q = i * SIDES + ((j + 1) % SIDES);
        index.push(p, p + SIDES, q, q, p + SIDES, q + SIDES);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('center', new THREE.Float32BufferAttribute(center, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  // Which way did the triangles turn out? The first ring's outermost point must face outwards.
  const n = g.getAttribute('normal');
  if (n.getX(40 * SIDES) * Math.cos((40 / PER) * 6.2832) + n.getZ(40 * SIDES) * Math.sin((40 / PER) * 6.2832) < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
    g.setIndex(index);
    g.computeVertexNormals();
  }
  // How much of the sky each point sees past the other windings: soft shadows that never flicker.
  {
    const p = g.getAttribute('position'), m = g.getAttribute('normal');
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SIDES; j++) {
      const k = i * SIDES + j, x = p.getX(k), y0 = p.getY(k), z = p.getZ(k), nx = m.getX(k), ny = m.getY(k), nz = m.getZ(k);
      let hid = 0;
      for (let q = Math.max(0, i - 170); q <= Math.min(RINGS, i + 170); q += 3) {
        if (Math.abs(q - i) < 17) continue;
        const o = mid[q]!, dx = o.x - x, dy = o.y - y0, dz = o.z - z, d2 = dx * dx + dy * dy + dz * dz;
        const face = (dx * nx + dy * ny + dz * nz) / Math.sqrt(d2);
        if (face > 0) hid += (face * rad[q]! ** 2) / d2;
      }
      shade[k]! *= 1 - 0.62 * (1 - Math.exp(-hid * 0.2));
    }
  }
  // Every place a topping can stick, and when the next winding covers it.
  const spots: Spot[] = [];
  const m = g.getAttribute('normal');
  for (let i = 3; i < RINGS - 6; i++) for (let j = i % 2; j < SIDES; j += 2) {
    const k = i * SIDES + j;
    const p = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), k), nn = new THREE.Vector3().fromBufferAttribute(m, k);
    if (nn.y < -0.25 || p.y < 0.05) continue;
    v.copy(p).addScaledVector(nn, 0.02);
    let buried = 99;
    for (let q = Math.max(0, i - 130); q <= Math.min(RINGS, i + 130); q++) if (Math.abs(q - i) > 17 && v.distanceToSquared(mid[q]!) < (rad[q]! * 1.02) ** 2) { buried = q / PER; break; }
    if (buried > i / PER) spots.push({ p, n: nn, along: i / PER, buried, ring: i });
  }
  rope = { geometry: g, shade: new Float32Array(shade), mid, rad, spots };
  return rope;
}

/** What a rolled wafer looks like: a flat sheet with a square grid pressed into it, wound to a cone. */
interface Waffle { map: THREE.Texture; bump: THREE.Texture }
const waffles = new Map<string, Waffle>();
/** `slant`: from and to, measured from the cone's point; `open`: how wide the sheet is when unrolled. */
export function waffle(key: string, slant: [number, number], open: number, pitch: number): Waffle {
  const had = waffles.get(key);
  if (had) return had;
  const W = 1024, H = key === 'cone' ? 512 : 128;
  const sheet = (put: (d: Uint8ClampedArray, i: number, ridge: number, toast: number, pore: number) => void, srgb: boolean): THREE.Texture => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!, img = g.createImageData(W, H);
    let k = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
      const r = slant[1] + (slant[0] - slant[1]) * (y / H), a = (x / W) * open + 0.4;
      const px = (r * Math.cos(a)) / pitch, py = (r * Math.sin(a)) / pitch;
      const line = (v: number): number => Math.max(0, 1 - Math.abs(((v % 1) + 1) % 1 - 0.5) / 0.2);
      const e = Math.max(line(px), line(py)), ridge = e * e * (3 - 2 * e);
      const toast = 0.5 + 0.22 * Math.sin(px * 0.9 + 1.7 * Math.sin(py * 0.7)) + 0.2 * Math.sin(py * 1.3 + 2 * Math.sin(px * 0.5 + 1));
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      put(img.data, k, ridge, toast, h - Math.floor(h));
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const made: Waffle = {
    // Pale and crisp on the ridges, caramel down in the squares, browner in patches.
    map: sheet((d, i, ridge, toast, pore) => {
      const k = 0.35 + 0.65 * ridge - 0.3 * toast + (pore > 0.94 ? -0.18 : (pore - 0.5) * 0.07);
      d[i] = 188 + 62 * k;
      d[i + 1] = 116 + 84 * k;
      d[i + 2] = 48 + 78 * k;
      d[i + 3] = 255;
    }, true),
    bump: sheet((d, i, ridge, _toast, pore) => {
      d[i] = d[i + 1] = d[i + 2] = 40 + 190 * ridge + (pore > 0.95 ? -30 : pore * 12);
      d[i + 3] = 255;
    }, false),
  };
  waffles.set(key, made);
  return made;
}

export function fluffGeometry(): THREE.BufferGeometry {
  // Flødebolle: a thin chocolate dome on a wafer, with a pinch of coconut.
  const choc = mix('#3d1c10', '#7a4327'), wafer = mix('#c98a45', '#eebd78');
  const dome = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return new THREE.Vector2(Math.max(0.0001, 0.125 * Math.sqrt(1 - t ** 3.1)), 0.2 * t);
  });
  const parts = [
    painted(new THREE.LatheGeometry(dome, 30), (x, y, z, c) => choc(c, 0.35 + y * 1.6 + 0.12 * Math.sin(Math.atan2(z, x) * 5 + y * 30))),
    painted(new THREE.CylinderGeometry(0.131, 0.131, 0.022, 30).translate(0, -0.004, 0), (x, _y, z, c) => wafer(c, 0.5 + 0.4 * Math.sin(x * 190) * Math.sin(z * 190))),
  ];
  for (let i = 0; i < 26; i++) {
    const t = rand(0.72, 0.99), r = 0.125 * Math.sqrt(1 - t ** 3.1), a = rand(0, 6.28);
    parts.push(painted(new THREE.BoxGeometry(0.02, 0.005, 0.006).rotateY(rand(0, 3)).translate(Math.cos(a) * r, 0.2 * t + 0.003, Math.sin(a) * r), (_x, _y, _z, c) => void c.set('#fffaf0')));
  }
  return mergeGeometries(parts);
}
export function waferGeometry(): THREE.BufferGeometry {
  // A rolled wafer with a chocolate stripe winding up it.
  const light = mix('#d99a50', '#f6cd8c');
  return painted(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 28, 60, true).translate(0, 0.2, 0), (x, y, z, c) => {
    const turn = (Math.atan2(z, x) / 6.2832 + y * 6 + 20) % 1;
    if (turn < 0.34) c.set('#5e2f1a');
    else light(c, turn);
  });
}
export function starGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.2832 + 0.314, r = i % 2 ? 0.021 : 0.041;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }).rotateX(-Math.PI / 2);
}

const MAX = { sprinkles: 900, stars: 150, balls: 200 };
const LIMIT = { raspberry: 20, fluff: 5, wafer: 5 };
/** Over how many turns the end is drawn to a point. */
const POINT = 0.34;
const DRIPS = 14, COLS = 160, ROWS = 170;
/** Thickness of the sauce, and how far in from its edge it is full. */
const SAUCE = 0.024, SWELL = 0.05;

interface Bit { along: number; to: THREE.Vector3; from: THREE.Vector3; q: THREE.Quaternion; size: number; t: number; mesh?: THREE.Mesh; many?: THREE.InstancedMesh; i: number; loud: boolean }

export class Softice {
  readonly group = new THREE.Group();
  /** How much of the rope is out, 0–1. */
  poured = 0;
  pouring = false;
  readonly used = new Set<TreatId>();
  onLand?: (heavy: boolean) => void;
  private readonly ice: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly plug: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly top = new THREE.Group();
  private readonly cone = new THREE.Group();
  private readonly many: Record<keyof typeof MAX, THREE.InstancedMesh>;
  private readonly bits: Bit[] = [];
  /** Every drip: where it runs (angle), how wide it is, how far down it is, how round its drop is. */
  private readonly drips = Array.from({ length: DRIPS }, () => new THREE.Vector4());
  private readonly want = new Float32Array(DRIPS);
  private readonly far = new Float32Array(DRIPS);
  private cover = 0;
  private wantCover = 0;
  private skin: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial> | null = null;
  private shell: { reach: Float32Array; top: number; H: number } | null = null;
  private sway = 0;
  private swayV = 0;
  private readonly cut = { value: 99 };
  private readonly u = { uPour: { value: 0 }, uTaper: { value: 0.08 }, uTip: { value: 0.3 } };
  private readonly us = { uTop: { value: 1 }, uCover: { value: 0 }, uDrip: { value: this.drips } };
  private left = 1;
  private goal: number | null = null;

  constructor() {
    const { geometry } = makeRope();
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'center', 'along']) g.setAttribute(k, geometry.getAttribute(k));
    g.setIndex(geometry.getIndex());
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.46, envMapIntensity: 0.8, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color('#fff4ec'), side: THREE.DoubleSide });
    const grow = (s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }): void => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 center; attribute float along; uniform float uPour, uTaper, uTip; varying vec3 vIce;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float gk = clamp((uPour - along) / uTaper, 0.0, 1.0); ${LIE}
          transformed = center * vec3(draw, 1.0, draw) + vec3(0.0, lift, 0.0) + (position - center) * thick * sqrt(gk * (2.0 - gk));
          transformed.xz *= wide;
          vIce = transformed;`);
    };
    m.onBeforeCompile = (s) => {
      grow(s);
      this.eaten(s, RIM, 'diffuseColor.rgb');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vIce;
          float ih(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
          float inoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(ih(i), ih(i + vec3(1,0,0)), f.x), mix(ih(i + vec3(0,1,0)), ih(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(ih(i + vec3(0,0,1)), ih(i + vec3(1,0,1)), f.x), mix(ih(i + vec3(0,1,1)), ih(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // Tiny air bubbles and specks of vanilla.
          float grain = inoise(vIce * 130.0);
          diffuseColor.rgb *= 0.955 + 0.07 * grain;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.38, 0.3), 0.6 * smoothstep(0.86, 0.93, inoise(vIce * 62.0 + 9.0)));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            float h = grain * 0.0016;
            vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
            vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
            float det = dot(dx, r1);
            normal = normalize(abs(det) * normal - sign(det) * (clamp(dFdx(h), -0.0035, 0.0035) * r1 + clamp(dFdy(h), -0.0035, 0.0035) * r2));
          }`)
        // Cream lets light in: the edges glow instead of going dark.
        .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * (0.05 + 0.2 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0));
          #include <opaque_fragment>`);
    };
    this.ice = new THREE.Mesh(g, m);
    this.ice.castShadow = this.ice.receiveShadow = true;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (s) => {
      grow(s);
      this.eaten(s, RIM);
    };
    this.ice.customDepthMaterial = depth;
    this.ice.frustumCulled = false;
    this.top.position.y = RIM;
    // What went down into the cone, so nobody looks into an empty one.
    this.plug = new THREE.Mesh(once('plug', () => new THREE.LatheGeometry([[0, -CONE + 0.05], [0.05, -CONE + 0.07], [0.345, -0.05], [0.385, 0.024], [0.414, 0.012], [0.432, -0.016], [0.452, 0.0], [0.456, 0.04], [0.43, 0.085], [0.37, 0.11], [0.2, 0.1], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 40)), new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.6, side: THREE.DoubleSide }));
    this.plug.material.onBeforeCompile = (s) => this.eaten(s, RIM, 'diffuseColor.rgb');
    this.plug.receiveShadow = true;
    this.plug.visible = false;
    this.top.add(this.ice);
    this.cone.add(this.plug);
    this.group.add(this.top, this.cone);

    // Drips: some long, some short, never evenly spread.
    for (let i = 0; i < DRIPS; i++) {
      this.drips[i]!.set(((i + rand(-0.28, 0.28)) / DRIPS) * Math.PI * 2, rand(0.03, 0.05), 0, 0);
      this.far[i] = i % 3 === 0 ? rand(0.72, 1) : i % 3 === 1 ? rand(0.3, 0.5) : rand(0.5, 0.75);
    }

    // The cone, with its folded collar, in a little stand.
    const slope = Math.hypot(CONE, 0.325), sheet = waffle('cone', [0.14, slope + 0.14], 2.05, 0.082), band = waffle('collar', [1.1, 1.26], 2.2, 0.075);
    const skin = new THREE.MeshStandardMaterial({ map: sheet.map, bumpMap: sheet.bump, bumpScale: 7, roughness: 0.68, envMapIntensity: 0.55, side: THREE.DoubleSide });
    const collar = new THREE.MeshStandardMaterial({ map: band.map, bumpMap: band.bump, bumpScale: 5, roughness: 0.68, envMapIntensity: 0.55, side: THREE.DoubleSide });
    for (const w of [skin, collar]) {
      w.onBeforeCompile = (s) => this.eaten(s, 0, 'diffuseColor.rgb');
      w.customProgramCacheKey = () => 'wafer';
    }
    const add = (into: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = y;
      mesh.castShadow = mesh.receiveShadow = true;
      into.add(mesh);
      return mesh;
    };
    // One wall, lathed: point, flank, a collar folded out over it, a rounded lip.
    const wall = (pts: number[][]): THREE.LatheGeometry => {
      const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 72);
      const p = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute, lo = Math.min(...pts.map((q) => q[1]!)), hi = Math.max(...pts.map((q) => q[1]!));
      for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - lo) / (hi - lo));
      return g;
    };
    add(this.cone, wall([[0.004, FOOT], [0.03, FOOT + 0.012], [0.046, FOOT + 0.04], [0.372, RIM]]), skin, 0);
    add(this.cone, wall([[0.349, RIM - 0.142], [0.362, RIM - 0.15], [0.372, RIM - 0.143], [0.402, RIM - 0.004], [0.404, RIM + 0.012], [0.396, RIM + 0.02], [0.384, RIM + 0.012], [0.37, RIM - 0.05]]), collar, 0);
    const gold = new THREE.MeshStandardMaterial({ color: '#ffcf8a', metalness: 0.85, roughness: 0.28, envMapIntensity: 1.2 });
    add(this.group, new THREE.TorusGeometry(0.232, 0.02, 10, 40).rotateX(Math.PI / 2), gold, FOOT + 0.5);
    add(this.group, new THREE.CylinderGeometry(0.3, 0.33, 0.045, 40), gold, 0.0225);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.2832 + 0.5;
      add(this.group, new THREE.CylinderGeometry(0.014, 0.014, 0.57, 8), gold, 0.31).position.set(Math.cos(a) * 0.245, 0.31, Math.sin(a) * 0.245);
    }

    const plain = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ roughness: 0.35, envMapIntensity: 0.7, ...o });
    const lots = (geo: THREE.BufferGeometry, n: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geo, plain({}), n);
      mesh.count = 0;
      mesh.frustumCulled = false; // too small for shadows of their own
      mesh.setColorAt(0, new THREE.Color('#fff'));
      this.top.add(mesh);
      return mesh;
    };
    this.many = {
      sprinkles: lots(new THREE.CapsuleGeometry(0.0085, 0.036, 2, 6).rotateZ(Math.PI / 2), MAX.sprinkles),
      stars: lots(starGeometry(), MAX.stars),
      balls: lots(new THREE.SphereGeometry(0.023, 10, 7), MAX.balls),
    };
  }

  /** Everything edible shares one bite line: toothy, and lower on the side the horse eats from. */
  private eaten(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, lift: number, color?: string): void {
    s.uniforms.uCut = this.cut;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWhole;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWhole = transformed + vec3(0.0, ${lift.toFixed(3)}, 0.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWhole; uniform float uCut;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float bites = uCut + 0.42 * vWhole.x - 0.045 * abs(sin(vWhole.z * 13.0 + 0.6)) - 0.02 * sin(vWhole.x * 21.0) - vWhole.y;
        if (bites < 0.0) discard;`);
    if (!color) return;
    // Bitten open, it is ice cream all the way through.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `if (!gl_FrontFacing && uCut < 50.0) outgoingLight = ${color} * mix(0.92, 0.6, smoothstep(0.0, 0.3, bites));
        #include <opaque_fragment>`);
  }

  private get turns(): number {
    return this.poured * USUAL;
  }
  /** Where the rope touches down now: angle, distance from the middle, and height of its top. */
  landing(): { angle: number; r: number; y: number } {
    const { mid, rad } = makeRope(), n = this.turns, i = Math.min(RINGS, Math.round(n * PER)), p = mid[i]!, l = lie(n, n, this.u.uTip.value);
    return { angle: n * Math.PI * 2, r: Math.hypot(p.x, p.z) * l.draw * l.wide, y: p.y + rad[i]! * 0.4 };
  }
  pour(dt: number, flavour: FlavourId): void {
    const from = this.poured, { shade } = makeRope();
    // It comes faster once it is clear that this will be a big one.
    this.poured = Math.min(GIANT, from + (dt / 5.4) * (1 + 1.1 * THREE.MathUtils.smoothstep(from, 0.9, 1.7)));
    const col = this.ice.geometry.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color(), a = new THREE.Color(FLAVOURS.find((f) => f.id === flavour)!.color), was = new THREE.Color();
    if (this.turns < FIRST) {
      this.plug.material.color.copy(a).multiplyScalar(0.86);
      this.plug.visible = true;
    }
    const first = Math.round(from * USUAL * PER), last = Math.min(RINGS, Math.ceil(this.turns * PER) + 1);
    this.ice.geometry.setDrawRange(0, last * SIDES * 6);
    for (let i = first; i <= last; i++) for (let j = 0; j < SIDES; j++) {
      const k = i * SIDES + j;
      if (flavour === 'rainbow') {
        // Two pastel ribbons side by side, changing colour all the way up.
        const hue = (i / PER) * 0.6 + (Math.cos((j / SIDES) * 6.2832 + i * 0.016) > 0 ? 0 : 0.42);
        c.setHSL(((hue % 1) + 1) % 1, 0.92, 0.79);
      } else c.copy(a);
      if (i && from > 0) {
        // One flavour runs into the next.
        was.fromBufferAttribute(col, k - SIDES).multiplyScalar(1 / shade[k - SIDES]!);
        c.lerp(was, flavour === 'rainbow' ? 0.35 : 0.72);
      }
      col.setXYZ(k, c.r * shade[k]!, c.g * shade[k]!, c.b * shade[k]!);
    }
    col.addUpdateRange(first * SIDES * 3, (last - first + 1) * SIDES * 3);
    col.needsUpdate = true;
  }
  get height(): number {
    return makeRope().mid[Math.min(RINGS, Math.round(this.turns * PER))]!.y + 0.07;
  }

  /**
   * The surface the sauce runs on, seen from the axis: for every direction and height, how far out
   * the ice cream reaches. Small grooves are filled, as thick sauce does.
   */
  private coat(): void {
    const { mid, rad } = makeRope(), n = this.turns, top = this.height + 0.064, low = -0.02, H = (top - low) / (ROWS - 1);
    const reach = new Float32Array(COLS * ROWS), soft = new Float32Array(COLS * ROWS);
    const section: [number, number][] = [];
    for (let c = 0; c < COLS; c++) for (let turn = c / COLS; turn < n; turn += 1) {
      const i = Math.min(RINGS, turn * PER), a = Math.floor(i), b = Math.min(RINGS, a + 1), t = i - a, l = lie(turn, n, 1);
      const R = THREE.MathUtils.lerp(Math.hypot(mid[a]!.x, mid[a]!.z), Math.hypot(mid[b]!.x, mid[b]!.z), t) * l.draw, y = THREE.MathUtils.lerp(mid[a]!.y, mid[b]!.y, t) + l.lift;
      const g = Math.min(1, (n - turn) / POINT), th = THREE.MathUtils.lerp(rad[a]!, rad[b]!, t) * l.thick * Math.sqrt(g * (2 - g));
      section.length = 0;
      for (let j = 0; j <= SIDES; j++) {
        const f = (j / SIDES) * Math.PI * 2, wave = 1 - 2 * Math.abs(Math.sin((LOBES / 2) * (f + turn * 0.74))) ** 1.4, r = th * (0.97 + 0.15 * wave);
        section.push([(R + Math.cos(f) * r) * l.wide, y + Math.sin(f) * r]);
      }
      for (let j = 0; j < SIDES; j++) {
        const [r0, y0] = section[j]!, [r1, y1] = section[j + 1]!;
        const k0 = Math.ceil((top - Math.max(y0, y1)) / H), k1 = Math.floor((top - Math.min(y0, y1)) / H);
        for (let k = Math.max(0, k0); k <= Math.min(ROWS - 1, k1); k++) {
          const at = c * ROWS + k, r = r0 + (r1 - r0) * ((top - k * H - y0) / (y1 - y0 || 1));
          if (r > reach[at]!) reach[at] = r;
        }
      }
    }
    // Fill the grooves: blur, but never dip below the ice.
    const span = Math.max(1, Math.round(0.03 / H));
    for (let pass = 0; pass < 3; pass++) {
      for (let c = 0; c < COLS; c++) for (let k = 0; k < ROWS; k++) {
        let sum = 0, w = 0;
        for (let o = -span; o <= span; o++) {
          const q = k + o;
          if (q < 0 || q >= ROWS) continue;
          sum += reach[c * ROWS + q]!;
          w++;
        }
        const side = (reach[((c + 1) % COLS) * ROWS + k]! + reach[((c + COLS - 1) % COLS) * ROWS + k]!) / 2;
        soft[c * ROWS + k] = Math.max(reach[c * ROWS + k]! - 0.004, 0.7 * (sum / w) + 0.3 * side);
      }
      reach.set(soft);
    }
    // It keeps the pointed top: closed around the tip, never flatter than the ice cream itself.
    const near = Math.min(ROWS, Math.ceil(0.26 / H));
    for (let k = 0; k < near; k++) for (let c = 0; c < COLS; c++) reach[c * ROWS + k] = Math.max(reach[c * ROWS + k]!, Math.min(0.075, 0.62 * (k * H) ** 0.8));
    for (let pass = 0; pass < 10; pass++) {
      for (let k = 1; k < near; k++) for (let c = 0; c < COLS; c++) {
        const mean = (reach[((c + 2) % COLS) * ROWS + k]! + reach[((c + COLS - 2) % COLS) * ROWS + k]!) / 2;
        soft[c * ROWS + k] = Math.max(reach[c * ROWS + k]!, mean);
      }
      for (let k = 1; k < near; k++) for (let c = 0; c < COLS; c++) reach[c * ROWS + k] = soft[c * ROWS + k]!;
    }
    this.shell = { reach, top, H };
    const pos = new Float32Array((COLS + 1) * ROWS * 3), turnOf = new Float32Array((COLS + 1) * ROWS), index: number[] = [];
    for (let c = 0; c <= COLS; c++) for (let k = 0; k < ROWS; k++) {
      const a = (c / COLS) * Math.PI * 2, r = reach[(c % COLS) * ROWS + k]!, v = c * ROWS + k;
      pos.set([Math.cos(a) * r, top - k * H, Math.sin(a) * r], v * 3);
      turnOf[v] = a;
      if (c < COLS && k < ROWS - 1) index.push(v, v + ROWS, v + 1, v + 1, v + ROWS, v + ROWS + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('turn', new THREE.BufferAttribute(turnOf, 1));
    g.setIndex(index);
    g.computeVertexNormals();
    // The seam belongs to both ends.
    const nor = g.getAttribute('normal') as THREE.BufferAttribute, x = new THREE.Vector3(), z = new THREE.Vector3();
    for (let k = 0; k < ROWS; k++) {
      x.fromBufferAttribute(nor, k).add(z.fromBufferAttribute(nor, COLS * ROWS + k)).normalize();
      nor.setXYZ(k, x.x, x.y, x.z);
      nor.setXYZ(COLS * ROWS + k, x.x, x.y, x.z);
    }
    const m = new THREE.MeshPhysicalMaterial({ color: '#3a160a', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.us);
      const field = `
        uniform float uTop, uCover; uniform vec4 uDrip[${DRIPS}];
        float both(float a, float b) { float h = max(0.045 - abs(a - b), 0.0) / 0.045; return max(a, b) + h * h * 0.045 * 0.25; }
        // x: how far inside the sauce (negative outside), y: how much of a drop hangs here.
        vec2 sauce(float a, float y, float r) {
          float d = y - (uTop - uCover), drop = 0.0;
          for (int i = 0; i < ${DRIPS}; i++) {
            vec4 q = uDrip[i];
            float x = abs(mod(a - q.x + 3.14159, 6.28318) - 3.14159) * max(r, 0.06), up = y - (uTop - q.z);
            float w = q.y * mix(1.0, 0.72, smoothstep(0.0, 0.16, up));
            d = both(d, up > 0.0 ? w - x : q.y - length(vec2(x, up)));
            drop = max(drop, q.w * smoothstep(1.3, 0.0, length(vec2(x, up - 0.008)) / q.y));
          }
          return vec2(d, drop);
        }
        float deep(float a, float y, float r) {
          vec2 q = sauce(a, y, r);
          float k = clamp(q.x / ${SWELL.toFixed(3)}, 0.0, 1.0);
          return q.x < 0.0 ? max(-0.02, q.x) : ${SAUCE.toFixed(3)} * (sqrt(k * (2.0 - k)) + 0.75 * q.y);
        }`;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float turn; varying vec4 vRun; varying vec3 vUp, vSide; ${field}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vRun = vec4(turn, position.y, length(position.xz), 0.0);
          transformed += objectNormal * deep(vRun.x, vRun.y, vRun.z);
          vSide = normalMatrix * vec3(-sin(turn), 0.0, cos(turn));
          vUp = normalMatrix * vec3(0.0, 1.0, 0.0);`);
      this.eaten(s, RIM, 'diffuseColor.rgb');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec4 vRun; varying vec3 vUp, vSide; ${field}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float at = deep(vRun.x, vRun.y, vRun.z);
          if (at < -0.012) discard;
          // Thin at the edge, where the light comes through.
          diffuseColor.rgb = mix(vec3(0.26, 0.085, 0.03), diffuseColor.rgb, smoothstep(0.0, 0.017, at));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            float e = 0.004, gx = (deep(vRun.x + e / max(vRun.z, 0.06), vRun.y, vRun.z) - at) / e, gy = (deep(vRun.x, vRun.y + e, vRun.z) - at) / e;
            normal = normalize(normal - 0.85 * (clamp(gx, -1.6, 1.6) * normalize(vSide) + clamp(gy, -1.6, 1.6) * normalize(vUp)));
          }`)
        .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;');
    };
    this.skin = new THREE.Mesh(g, m);
    this.skin.receiveShadow = true;
    this.skin.frustumCulled = false;
    this.top.add(this.skin);
  }
  /** Sauce runs down the side that faces `angle` (in the cone's own space). */
  drizzle(dt: number, angle: number): void {
    this.used.add('sauce');
    if (!this.skin) {
      this.coat();
      // A bigger one gets fatter drips.
      for (const d of this.drips) d.y *= 1 + 0.28 * Math.max(0, this.poured - 1);
    }
    this.us.uTop.value = this.height + 0.064;
    const deep = this.height - 0.01, fast = 0.5 + 0.55 * deep;
    this.wantCover = Math.min(0.2 + 0.05 * deep, this.wantCover + dt * 0.4);
    this.drips.forEach((d, i) => {
      const near = Math.max(0, Math.cos(d.x - angle)) ** 1.2;
      this.want[i] = Math.min(this.far[i]! * deep, this.want[i]! + dt * (0.12 + near) * fast * this.far[i]!);
    });
  }
  /** Moves a spot out onto the sauce, if there is any. */
  private ontoSauce(p: THREE.Vector3, n: THREE.Vector3): void {
    if (!this.shell) return;
    const { reach, top, H } = this.shell, a = Math.atan2(p.z, p.x), r = Math.max(0.06, Math.hypot(p.x, p.z));
    let d = p.y - (top - this.cover);
    for (const q of this.drips) {
      const x = Math.abs(((((a - q.x + Math.PI) % 6.28318) + 6.28318) % 6.28318) - Math.PI) * r, up = p.y - (top - q.z);
      d = Math.max(d, up > 0 ? q.y - x : q.y - Math.hypot(x, up));
    }
    if (d <= 0) return;
    const c = Math.round((((a / 6.28318) % 1) + 1) * COLS) % COLS, k = THREE.MathUtils.clamp(Math.round((top - p.y) / H), 0, ROWS - 1);
    const out = reach[c * ROWS + k]!, t = Math.min(1, d / SWELL);
    p.x = Math.cos(a) * out;
    p.z = Math.sin(a) * out;
    p.addScaledVector(n, SAUCE * Math.sqrt(t * (2 - t)));
  }

  /** A free place on the surface, on the side that faces `angle`. */
  private spot(angle: number, wide = -0.1, upright = -0.2): Spot | null {
    const { spots, mid } = makeRope(), n = this.turns;
    // Only the part that is out; the list runs from the bottom up.
    let lo = 0, hi = spots.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (spots[m]!.along < n - 0.12) lo = m + 1;
      else hi = m;
    }
    for (let i = 0; i < 90 && lo; i++) {
      const s = spots[Math.floor(Math.random() * lo)]!;
      if (s.buried < n - 0.08 || s.n.y < upright || Math.cos(Math.atan2(s.p.z, s.p.x) - angle) < wide) continue;
      const l = lie(s.along, n, 1), c = mid[s.ring]!;
      // The rope narrows to a point at its end, and what lands there has to know.
      const g = Math.min(1, (n - s.along) / POINT);
      l.thick *= Math.sqrt(g * (2 - g));
      const p = new THREE.Vector3((c.x * l.draw + (s.p.x - c.x) * l.thick) * l.wide, c.y + l.lift + (s.p.y - c.y) * l.thick, (c.z * l.draw + (s.p.z - c.z) * l.thick) * l.wide);
      this.ontoSauce(p, s.n);
      return { ...s, p };
    }
    return null;
  }
  /** Let some fall. `angle` is the side the player sees. False when there's no room for more. */
  add(id: Exclude<TreatId, 'sauce'>, angle: number, amount = 1): boolean {
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const from = (to: THREE.Vector3, n: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(to.x + n.x * 0.12 + rand(-0.05, 0.05), Math.max(this.height + 0.55, to.y + 0.9) + rand(0, 0.35), to.z + n.z * 0.12 + rand(-0.05, 0.05));
    if (id === 'sprinkles' || id === 'stars') {
      let any = false;
      for (let k = 0; k < amount; k++) {
        const kind = id === 'sprinkles' ? 'sprinkles' : Math.random() < 0.45 ? 'stars' : 'balls';
        const many = this.many[kind], s = this.spot(angle);
        if (!s || many.count >= MAX[kind]) continue;
        any = true;
        q.setFromUnitVectors(up, s.n).multiply(new THREE.Quaternion().setFromAxisAngle(up, rand(0, 6.28)));
        const i = many.count++;
        many.setColorAt(i, new THREE.Color(FUN[Math.floor(Math.random() * (kind === 'sprinkles' ? 7 : 6))]!));
        many.instanceColor!.needsUpdate = true;
        const to = s.p.clone().addScaledVector(s.n, kind === 'balls' ? 0.012 : 0.006);
        this.bits.push({ along: s.along, to, from: from(to, s.n), q: q.clone(), size: 1, t: -rand(0, 0.16), many, i, loud: k % 5 === 0 });
      }
      if (any) this.used.add(id);
      return any;
    }
    const mine = this.bits.filter((b) => b.mesh?.name === id);
    if (mine.length >= LIMIT[id]) return false;
    let best: Spot | null = null, room = -1;
    if (id === 'fluff' && !mine.length) best = { p: new THREE.Vector3(0.0, this.height - 0.1, 0), n: up.clone(), along: this.turns, buried: 99, ring: 0 };
    // As far as possible from what is already there.
    else for (let k = 0; k < 26; k++) {
      const s = this.spot(angle, 0.2, id === 'wafer' ? 0.1 : id === 'fluff' ? 0.35 : 0.12);
      if (!s) continue;
      const free = Math.min(1, ...this.bits.filter((b) => b.mesh).map((b) => b.to.distanceTo(s.p))) + (id === 'wafer' ? 0.7 * s.p.y : id === 'fluff' ? 0.3 * s.n.y : 0);
      if (free > room) { room = free; best = s; }
    }
    if (!best) return false;
    const look = once(id, id === 'raspberry' ? () => snackGeometry('raspberry').clone().scale(1.5, 1.5, 1.5) : id === 'fluff' ? fluffGeometry : waferGeometry);
    const mesh = new THREE.Mesh(look, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: id === 'wafer' ? 0.7 : 0.26, envMapIntensity: 0.8, side: id === 'wafer' ? THREE.DoubleSide : THREE.FrontSide }));
    mesh.name = id;
    mesh.castShadow = mesh.receiveShadow = true;
    this.top.add(mesh);
    const lean = best.n.clone().multiplyScalar(id === 'wafer' ? 0.55 : id === 'fluff' ? 0.6 : 1).add(new THREE.Vector3(0, id === 'wafer' ? 0.9 : 0.5, 0)).normalize();
    q.setFromUnitVectors(up, lean).multiply(new THREE.Quaternion().setFromAxisAngle(up, rand(0, 6.28)));
    const to = best.p.clone().addScaledVector(best.n, id === 'raspberry' ? 0.035 : id === 'fluff' ? -0.012 : 0);
    this.bits.push({ along: best.along, to, from: from(to, best.n), q, size: id === 'fluff' && mine.length ? 0.72 : 1, t: 0, mesh, i: 0, loud: true });
    this.used.add(id);
    return true;
  }
  get topped(): boolean {
    return this.used.size > 0;
  }

  private readonly m4 = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly big = new THREE.Vector3();
  update(dt: number): void {
    if (this.goal !== null) this.cut.value += (this.goal - this.cut.value) * (1 - Math.exp(-dt * 16));
    const fill = Math.min(1, this.turns / FIRST);
    this.plug.position.y = RIM - 0.3 * (1 - fill);
    this.plug.scale.set(0.5 + 0.5 * fill, 1, 0.5 + 0.5 * fill);
    this.u.uPour.value = this.turns;
    // Round while it comes out of the machine, drawn to a point when it stops.
    const k = 1 - Math.exp(-dt * 7);
    this.u.uTaper.value += ((this.pouring ? 0.08 : POINT) - this.u.uTaper.value) * k;
    this.u.uTip.value += ((this.pouring ? 0.3 : 1) - this.u.uTip.value) * k;
    // Sauce keeps creeping for a while after it was poured.
    const creep = 1 - Math.exp(-dt * 2.4);
    this.us.uCover.value = this.cover += (this.wantCover - this.cover) * creep;
    this.drips.forEach((d, i) => {
      const go = (this.want[i]! - d.z) * creep;
      d.z += go;
      d.w += ((d.z > this.cover + 0.05 ? 1 : 0) - d.w) * creep;
    });
    // The taller, the more it wobbles.
    const soft = Math.min(1, Math.max(0, this.height - 0.6) / 1.6);
    this.swayV += (-this.sway * 70 - this.swayV * 3.2) * dt;
    this.sway += this.swayV * dt;
    this.top.rotation.z = this.sway * soft;
    this.top.rotation.x = this.sway * soft * 0.6;
    for (const b of this.bits) {
      const gone = this.goal !== null && b.to.y + RIM > this.cut.value + 0.42 * b.to.x - 0.03;
      if (b.t >= 1 && !(gone && b.size > 0)) continue;
      const before = b.t;
      if (gone) b.size = 0;
      b.t = Math.min(1, b.t + dt / 0.42);
      const t = Math.max(0, b.t);
      this.at.lerpVectors(b.from, b.to, t).setY(b.from.y + (b.to.y - b.from.y) * t * t);
      this.turn.setFromAxisAngle(this.big.set(0.6, 0.3, 0.74), (1 - t) * 7).premultiply(b.q);
      const size = b.size * (b.t < 0 ? 0.0001 : 1);
      if (b.mesh) {
        b.mesh.position.copy(this.at);
        b.mesh.quaternion.copy(b.mesh.name === 'raspberry' ? this.turn : b.q);
        b.mesh.scale.setScalar(Math.max(0.0001, size));
        b.mesh.visible = size > 0;
      } else {
        b.many!.setMatrixAt(b.i, this.m4.compose(this.at, this.turn, this.big.setScalar(Math.max(0.0001, size))));
        b.many!.instanceMatrix.needsUpdate = true;
      }
      if (before < 1 && b.t >= 1 && b.loud) {
        this.onLand?.(!!b.mesh);
        if (b.mesh) this.nudge(0.35 * (b.to.x > 0 ? -1 : 1));
      }
    }
  }

  nudge(v: number): void {
    this.swayV = THREE.MathUtils.clamp(this.swayV + v, -0.7, 0.7);
  }

  /** One mouthful from the top; the cone goes last. Returns how much is left, 1–0. */
  bite(total: number): number {
    if (this.left === 1) this.cut.value = this.whole = this.height + RIM + 0.2;
    this.nudge(0.4);
    this.left = Math.max(0, this.left - 1 / total);
    this.goal = this.whole * this.left - 0.12;
    return this.left < 0.01 ? 0 : this.left;
  }
  private whole = 1;

  dispose(): void {
    this.group.removeFromParent();
    this.skin?.geometry.dispose();
    this.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose();
    });
  }
}

const made = new Map<string, THREE.BufferGeometry>();
function once(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  if (!made.has(key)) made.set(key, make());
  return made.get(key)!;
}

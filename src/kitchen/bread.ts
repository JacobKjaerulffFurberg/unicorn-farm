/** The slice itself: rye bread, the paste on it, the toppings, and bite marks once a horse gets it. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { D, inside, SpreadSim, W, type RGB } from './sim';
import { spreadById, type SpreadId } from './spreads';
import { SNACK_LOOK, SNACKS, snackGeometry, type SnackId } from './snacks';
import { Body, Topple } from './topple';

export const TOP = 0.15;
export type ToppingId = 'cucumber' | 'radish' | 'cress' | 'flower' | 'stars' | SnackId;

const MAX_BITES = 10;
/** Radius and half the thickness each topping has when it falls. */
const SIZE: Record<ToppingId, [number, number]> = { cucumber: [0.17, 0.012], radish: [0.115, 0.012], cress: [0.05, 0.007], flower: [0.085, 0.007], stars: [0.046, 0.009], raspberry: [0.056, 0.046], blueberry: [0.044, 0.04], strawberry: [0.095, 0.013], banana: [0.092, 0.015], chocolate: [0.13, 0.016] };
/** These come by the pinch. */
export const HANDFUL: Partial<Record<ToppingId, number>> = { stars: 6, cress: 8 };
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
function texture(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let ryeMaps: { map: THREE.Texture; bump: THREE.Texture } | null = null;
/**
 * A cut slice of rugbrød: dark, moist crumb with small torn holes, and kernels the knife went
 * straight through. They lie level with the crumb, pale inside a thin dark hull, half buried.
 */
function rye(): { map: THREE.Texture; bump: THREE.Texture } {
  if (ryeMaps) return ryeMaps;
  const S = 1024;
  const [c, g] = canvas(S, S), [b, k] = canvas(S, S);
  g.fillStyle = '#50352a';
  g.fillRect(0, 0, S, S);
  k.fillStyle = '#909090';
  k.fillRect(0, 0, S, S);
  /** Draw at (x, y), and again across the edge where the picture repeats. */
  const tiled = (x: number, y: number, r: number, paint: (x: number, y: number) => void): void => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) paint(x + dx, y + dy);
  };
  /** An uneven round shape, never a perfect oval. */
  const lump = (rx: number, ry: number, turn: number, rough: number): Path2D => {
    const path = new Path2D(), n = 14, r = Array.from({ length: n }, () => 1 + rand(-rough, rough));
    const at = (i: number): [number, number] => {
      const t = (i / n) * Math.PI * 2, q = r[i % n]!, x = Math.cos(t) * rx * q, y = Math.sin(t) * ry * q;
      return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
    };
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(i), [u, v] = at((i + 1) % n);
      if (!i) path.moveTo((x + u) / 2, (y + v) / 2);
      else path.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2);
    }
    return path;
  };
  const put = (ctx: CanvasRenderingContext2D, path: Path2D, x: number, y: number, r: number, fill: string, line = '', width = 0): void =>
    tiled(x, y, r, (tx, ty) => {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.fillStyle = fill;
      if (fill) ctx.fill(path);
      if (line) {
        ctx.strokeStyle = line;
        ctx.lineWidth = width;
        ctx.stroke(path);
      }
      ctx.restore();
    });
  const crumb = (n: number, r0: number, r1: number, alpha: number): void => {
    for (let i = 0; i < n; i++) {
      const x = rand(0, S), y = rand(0, S), r = rand(r0, r1), dark = Math.random() < 0.5;
      const path = lump(r, r * rand(0.5, 1), rand(0, 6), 0.3);
      g.globalAlpha = k.globalAlpha = rand(alpha * 0.4, alpha);
      put(g, path, x, y, r * 1.5, dark ? '#33201a' : ['#7a563f', '#6c4a39', '#866149'][i % 3]!);
      put(k, path, x, y, r * 1.5, dark ? '#484848' : '#c4c4c4');
    }
    g.globalAlpha = k.globalAlpha = 1;
  };
  crumb(260, 30, 80, 0.13); // damper and drier patches
  crumb(5200, 3, 11, 0.34);

  const hole = (n: number, r0: number, r1: number): void => {
    for (let i = 0; i < n; i++) {
      const x = rand(0, S), y = rand(0, S), r = rand(r0, r1), path = lump(r, r * rand(0.45, 0.9), rand(0, 6), 0.35);
      put(g, path, x, y, r * 1.6, '#24140f', '#3a241b', 2);
      put(k, path, x, y, r * 1.6, '#181818', '#606060', 3);
    }
  };
  /** Cut kernels: hull, starchy inside, sometimes a crease; then crumb creeping in over the edge. */
  const kernel = (n: number, l0: number, l1: number, w0: number, w1: number, inside: string[], hull: string, crease: boolean): void => {
    for (let i = 0; i < n; i++) {
      const x = rand(0, S), y = rand(0, S), l = rand(l0, l1), w = Math.min(l, rand(w0, w1)), turn = rand(0, 6.28);
      const path = lump(l, w, turn, 0.09), core = lump(l * 0.62, w * 0.5, turn, 0.18), col = inside[i % inside.length]!;
      put(g, path, x, y, l * 1.5, col, hull, rand(2, 3.4));
      put(k, path, x, y, l * 1.5, '#9c9c9c', '#626262', 2.5);
      g.globalAlpha = 0.22;
      put(g, core, x, y, l, '#e9d8bb');
      if (crease) {
        g.globalAlpha = 0.55;
        const line = new Path2D();
        line.moveTo(-Math.cos(turn) * l * 0.6, -Math.sin(turn) * l * 0.6);
        line.quadraticCurveTo(-Math.sin(turn) * 2, Math.cos(turn) * 2, Math.cos(turn) * l * 0.55, Math.sin(turn) * l * 0.55);
        put(g, line, x, y, l, '', hull, 1.4);
      }
      // Bread on top of the seed's edge is what puts the seed in the bread.
      for (let j = Math.floor(rand(5, 11)); j > 0; j--) {
        const t = rand(0, 6.28), q = rand(0.82, 1.12), r = rand(2, w * 0.42);
        const ex = Math.cos(t) * l * q, ey = Math.sin(t) * w * q, bit = lump(r * 1.3, r, rand(0, 6), 0.35);
        g.globalAlpha = k.globalAlpha = rand(0.7, 1);
        const px = (x + ex * Math.cos(turn) - ey * Math.sin(turn) + S) % S, py = (y + ex * Math.sin(turn) + ey * Math.cos(turn) + S) % S;
        put(g, bit, px, py, r * 2, ['#50352a', '#462d23', '#5e4032'][j % 3]!);
        put(k, bit, px, py, r * 2, '#a2a2a2');
      }
      g.globalAlpha = k.globalAlpha = 1;
    }
  };
  hole(300, 2, 6);
  hole(34, 7, 12);
  kernel(230, 9, 17, 6, 10, ['#a98a68', '#b89a76', '#967553'], '#3c241a', true); // cracked rye
  kernel(64, 15, 24, 7, 11, ['#a99a80', '#9c8d74', '#b0a186'], '#5a4a3c', false); // sunflower
  kernel(9, 20, 26, 9, 12, ['#8b8a5c', '#7d7f50'], '#464a2c', false); // pumpkin
  kernel(190, 5, 9, 2, 3.4, ['#6d3f26', '#5a301d', '#7d4d2e'], '#2a160f', false); // flax
  crumb(1500, 2, 5, 0.42);
  hole(150, 1.5, 3.5);
  ryeMaps = { map: texture(c), bump: texture(b, false) };
  return ryeMaps;
}

/** Bites are balls cut out of everything on the slice; `uBites` is in the slice's own space. */
interface Bites {
  uBites: { value: THREE.Vector4[] };
  uInverse: { value: THREE.Matrix4 };
}
function bitten<M extends THREE.Material>(m: M, u: Bites, extra?: { common: string; map: string; normal: string }, solid = false): M {
  m.onBeforeCompile = (s) => {
    s.uniforms.uBites = u.uBites;
    s.uniforms.uInverse = u.uInverse;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSlice; uniform mat4 uInverse;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSlice = (uInverse * modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSlice; uniform vec4 uBites[${MAX_BITES}];\n${extra?.common ?? ''}`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        for (int i = 0; i < ${MAX_BITES}; i++) {
          vec3 q = vSlice - uBites[i].xyz; q.y = 0.0;
          float a = atan(q.z, q.x);
          if (length(q) < uBites[i].w * (1.0 + 0.045 * sin(a * 11.0 + float(i)))) discard;
        }`,
      )
      .replace('#include <map_fragment>', `#include <map_fragment>\n${extra?.map ?? ''}`)
      .replace('#include <opaque_fragment>', `${solid ? 'if (!gl_FrontFacing) { float cr = fract(sin(dot(floor(vSlice.xz * 60.0) + floor(vSlice.y * 60.0), vec2(12.98, 78.23))) * 43758.5); outgoingLight = mix(vec3(0.085, 0.04, 0.026), vec3(0.2, 0.11, 0.07), cr * 0.6 + vSlice.y * 2.0); }' : ''}\n#include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${extra?.normal ?? ''}`);
  };
  m.customProgramCacheKey = () => (extra ? 'paste' : solid ? 'crumb' : 'bitten');
  return m;
}

const FREE: Bites = { uBites: { value: Array.from({ length: MAX_BITES }, () => new THREE.Vector4(99, 0, 99, 0)) }, uInverse: { value: new THREE.Matrix4() } };

const NOISE = `
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float nse(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x), mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x), f.y); }`;

export class Bread {
  readonly group = new THREE.Group();
  readonly sim = new SpreadSim();
  readonly toppings: { mesh: THREE.Object3D; body: Body; batch: number }[] = [];
  readonly physics = new Topple({ slice: (x, z) => (inside(x, z, 0) > 0 ? TOP + Math.max(0, this.sim.height(x, z) - 0.004) : null), board: 0 });
  private batch = 0;
  readonly used: Partial<Record<SpreadId, number>> = {};
  private readonly paste: THREE.BufferGeometry;
  private readonly bites: Bites = { uBites: { value: Array.from({ length: MAX_BITES }, () => new THREE.Vector4(99, 0, 99, 0)) }, uInverse: { value: new THREE.Matrix4() } };
  private bitten = 0;

  constructor() {
    const { map, bump } = rye();
    const bevel = 0.03;
    const w = W / 2 - bevel, d = D / 2 - bevel, r = 0.17;
    const shape = new THREE.Shape();
    shape.moveTo(-w + r, -d);
    shape.lineTo(w - r, -d).quadraticCurveTo(w, -d, w, -d + r).lineTo(w, d - r).quadraticCurveTo(w, d, w - r, d);
    shape.quadraticCurveTo(0, d + 0.045, -w + r, d).quadraticCurveTo(-w, d, -w, d - r).lineTo(-w, -d + r).quadraticCurveTo(-w, -d, -w + r, -d);
    const g = new THREE.ExtrudeGeometry(shape, { depth: TOP - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 10 });
    g.translate(0, 0, bevel);
    g.rotateX(-Math.PI / 2);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.7 + 0.5 + p.getY(i) * 0.8, p.getZ(i) / 1.7 + 0.5 + p.getY(i) * 0.5);
    const crumb = bitten(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.6, roughness: 0.8, envMapIntensity: 0.4, side: THREE.DoubleSide }), this.bites, undefined, true);
    const crust = bitten(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2, color: '#94705c', roughness: 0.7, envMapIntensity: 0.5, side: THREE.DoubleSide }), this.bites, undefined, true);
    const slice = new THREE.Mesh(g, [crumb, crust]);
    slice.castShadow = slice.receiveShadow = true;
    this.group.add(slice);

    const { nx, nz } = this.sim;
    this.paste = new THREE.BufferGeometry();
    const n = nx * nz;
    this.paste.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.paste.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.paste.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let k = 0; k < nz - 1; k++) for (let i = 0; i < nx - 1; i++) {
      const a = k * nx + i;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
    this.paste.setIndex(index);
    const material = bitten(
      new THREE.MeshPhysicalMaterial({ vertexColors: true, transparent: true, roughness: 0.46, envMapIntensity: 0.65, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
      this.bites,
      {
        common: NOISE,
        // Ground chickpeas, oil and a dusting of spice.
        map: `float gr = nse(vSlice.xz * 95.0) * 0.6 + nse(vSlice.xz * 210.0) * 0.4;
          diffuseColor.rgb *= 0.9 + 0.2 * gr;
          float sp = smoothstep(0.83, 0.9, nse(vSlice.xz * 58.0 + 11.0)) * step(0.45, nse(vSlice.xz * 7.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.42, 0.25), sp * 0.6);`,
        normal: `vec2 gq = vSlice.xz * 95.0;
          vec3 gn = vec3(nse(gq + vec2(0.6,0.0)) - nse(gq - vec2(0.6,0.0)), 0.0, nse(gq + vec2(0.0,0.6)) - nse(gq - vec2(0.0,0.6)));
          normal = normalize(normal - (viewMatrix * vec4(gn, 0.0)).xyz * 0.22);`,
      },
    );
    const paste = new THREE.Mesh(this.paste, material);
    paste.position.y = TOP;
    paste.receiveShadow = true;
    paste.frustumCulled = false;
    paste.renderOrder = 1;
    this.group.add(paste);
    this.sim.clear();
    this.refresh();
  }

  dollop(id: SpreadId, x: number, z: number): void {
    const c = new THREE.Color(spreadById(id).color);
    this.sim.dollop(x, z, [c.r, c.g, c.b] as RGB);
    this.used[id] = (this.used[id] ?? 0) + 1;
    this.refresh();
  }

  /** Copy what changed in the simulation into the mesh. */
  refresh(): void {
    const { sim } = this;
    if (!sim.dirty) return;
    const { nx, nz, h, cell } = sim;
    const [i0, k0, i1, k1] = sim.dirty;
    const pos = this.paste.getAttribute('position') as THREE.BufferAttribute, nor = this.paste.getAttribute('normal') as THREE.BufferAttribute, col = this.paste.getAttribute('color') as THREE.BufferAttribute;
    for (let k = Math.max(0, k0 - 1); k <= Math.min(nz - 1, k1 + 1); k++) for (let i = Math.max(0, i0 - 1); i <= Math.min(nx - 1, i1 + 1); i++) {
      const c = k * nx + i, v = h[c]!;
      const l = i > 0 ? h[c - 1]! : 0, r = i < nx - 1 ? h[c + 1]! : 0, u = k > 0 ? h[c - nx]! : 0, d = k < nz - 1 ? h[c + nx]! : 0;
      pos.setXYZ(c, sim.x(i), v > 0.0005 ? v : -0.012, sim.z(k));
      const ax = (l - r) / (2 * cell), az = (u - d) / (2 * cell), len = Math.hypot(ax, 1, az);
      nor.setXYZ(c, ax / len, 1 / len, az / len);
      // Bare cells borrow a neighbour's colour, so the edge doesn't go black.
      let s = c;
      if (v <= 0.0005) s = l > 0.0005 ? c - 1 : r > 0.0005 ? c + 1 : u > 0.0005 ? c - nx : d > 0.0005 ? c + nx : c;
      col.setXYZW(c, sim.color[s * 3]!, sim.color[s * 3 + 1]!, sim.color[s * 3 + 2]!, Math.min(1, Math.max(0, (v - 0.001) / 0.017)));
    }
    pos.needsUpdate = nor.needsUpdate = col.needsUpdate = true;
    sim.clean();
  }

  /** Let one go above the bread (stars and cress come by the handful). */
  drop(id: ToppingId, x: number, z: number, height = 0.62): void {
    const n = HANDFUL[id] ?? 1, wide = id === 'cress' ? 0.13 : 0.1;
    this.batch++;
    for (let i = 0; i < n; i++) {
      const mesh = makeTopping(id, this.bites);
      const [r, h] = SIZE[id];
      const b = new Body(r, h);
      b.p.set(x + (n > 1 ? rand(-wide, wide) : 0), TOP + height + i * 0.05, z + (n > 1 ? rand(-wide, wide) : 0));
      b.q.setFromEuler(new THREE.Euler(rand(-0.35, 0.35), rand(0, 6.28), rand(-0.35, 0.35)));
      const lively = id === 'cress' ? 5 : id === 'stars' ? 9 : 3.4;
      b.w.set(rand(-lively, lively), rand(-3, 3), rand(-lively, lively));
      b.v.set(rand(-0.12, 0.12), -0.6, rand(-0.12, 0.12));
      this.physics.bodies.push(b);
      this.toppings.push({ mesh, body: b, batch: this.batch });
      this.group.add(mesh);
      this.settle(mesh, b);
    }
  }
  /** How many helpings made it onto the bread. */
  get helpings(): number {
    return new Set(this.toppings.filter((t) => inside(t.body.p.x, t.body.p.z, 0) > 0).map((t) => t.batch)).size;
  }
  private settle(mesh: THREE.Object3D, b: Body): void {
    mesh.position.copy(b.p);
    mesh.quaternion.copy(b.q);
  }
  /** Ready to be served: what missed the bread stays on the board. */
  tidy(): void {
    for (let i = this.toppings.length - 1; i >= 0; i--) {
      const t = this.toppings[i]!;
      if (inside(t.body.p.x, t.body.p.z, 0) > 0) continue;
      t.mesh.removeFromParent();
      this.toppings.splice(i, 1);
      this.physics.bodies.splice(this.physics.bodies.indexOf(t.body), 1);
    }
  }

  clear(): void {
    this.sim.clear();
    this.refresh();
    for (const t of this.toppings.splice(0)) t.mesh.removeFromParent();
    this.physics.bodies.length = 0;
    for (const k of Object.keys(this.used)) delete this.used[k as SpreadId];
  }

  update(dt: number): void {
    this.physics.update(dt);
    for (const t of this.toppings) if (!t.body.asleep) this.settle(t.mesh, t.body);
    this.group.updateWorldMatrix(true, false);
    this.bites.uInverse.value.copy(this.group.matrixWorld).invert();
  }

  /** One mouthful, starting at the edge nearest the horse (−x). Returns how much is left, 1–0. */
  bite(total: number): number {
    if (this.bitten < MAX_BITES) {
      const row = Math.floor(this.bitten / 2), up = this.bitten % 2 ? 1 : -1;
      this.bites.uBites.value[this.bitten]!.set(-W / 2 + 0.12 + row * 0.38, 0, up * 0.42 + rand(-0.05, 0.05), 0.5);
      this.bitten++;
    }
    return Math.max(0, 1 - this.bitten / total);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.paste.dispose();
  }
}

const made = new Map<string, THREE.BufferGeometry | THREE.Texture>();
function once<T extends THREE.BufferGeometry | THREE.Texture>(key: string, make: () => T): T {
  if (!made.has(key)) made.set(key, make());
  return made.get(key) as T;
}

function sliceTexture(kind: 'cucumber' | 'radish'): THREE.Texture {
  return once(`tex-${kind}`, () => {
    const [c, g] = canvas(256, 256);
    const r = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    if (kind === 'cucumber') {
      r.addColorStop(0, '#e3f1b4'); r.addColorStop(0.55, '#d5eba4'); r.addColorStop(0.62, '#e9f6c6'); r.addColorStop(0.86, '#c0e08a'); r.addColorStop(0.92, '#3f8a3a'); r.addColorStop(1, '#2c6d2e');
    } else {
      r.addColorStop(0, '#fffdfb'); r.addColorStop(0.84, '#fff4f4'); r.addColorStop(0.9, '#f0508a'); r.addColorStop(1, '#d42a68');
    }
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < (kind === 'cucumber' ? 21 : 26); i++) {
      const a = (i / (kind === 'cucumber' ? 21 : 26)) * Math.PI * 2 + (kind === 'cucumber' ? 0.12 * Math.sin(i * 2.1) : 0);
      g.save();
      g.translate(128, 128);
      g.rotate(a);
      if (kind === 'cucumber') {
        g.fillStyle = '#f7fbdc'; g.strokeStyle = '#a9cf76'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(50, 0, 17, 5.5, 0, 0, 7); g.fill(); g.stroke();
      } else {
        g.strokeStyle = 'rgba(240,180,200,.45)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(22, 0); g.lineTo(98, 0); g.stroke();
      }
      g.restore();
    }
    return texture(c);
  });
}

function sprig(kind: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tint = (g: THREE.BufferGeometry, from: string, to: string, along: (x: number) => number): void => {
    const p = g.getAttribute('position'), col = new Float32Array(p.count * 3), a = new THREE.Color(from), b = new THREE.Color(to), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, THREE.MathUtils.clamp(along(p.getX(i)), 0, 1)).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  };
  const bend = [0.022, -0.018, 0.03, -0.028][kind]!, x0 = -0.075, x1 = 0.018;
  const path = new THREE.CatmullRomCurve3([new THREE.Vector3(x0, 0, bend), new THREE.Vector3((x0 + x1) / 2, 0.004, -bend * 0.35), new THREE.Vector3(x1, 0.007, 0)]);
  tint(new THREE.TubeGeometry(path, 10, 0.0042, 6), '#f0f6d8', '#a8d47c', (x) => (x - x0) / (x1 - x0));
  const leaves = kind === 1 ? [0.75, -0.75] : [1.05, -1.05, 0];
  leaves.forEach((turn, i) => {
    // Round at the tip, narrow at the stem, cupped, with a crease down the middle.
    const g = new THREE.SphereGeometry(1, 14, 8), p = g.getAttribute('position'), size = i === 2 ? 1.1 : 1;
    for (let k = 0; k < p.count; k++) {
      const t = p.getX(k) * 0.5 + 0.5, z = p.getZ(k) * (0.35 + 0.8 * t);
      p.setXYZ(k, t * 0.05 * size, p.getY(k) * 0.0035 + 0.012 * z * z + 0.006 * t, z * 0.0185 * size);
    }
    g.computeVertexNormals();
    g.rotateY(turn).translate(x1 - 0.002, 0.006, 0);
    tint(g, '#8ccb52', ['#3f9130', '#4fa53a', '#5eb041'][i]!, (x) => (x - x1) / 0.035);
  });
  return mergeGeometries(parts);
}

export function makeTopping(id: ToppingId, bites: Bites = FREE): THREE.Object3D {
  const mat = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => bitten(new THREE.MeshStandardMaterial({ roughness: 0.4, envMapIntensity: 0.6, ...o }), bites);
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[]): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  if ((SNACKS as string[]).includes(id)) {
    const snack = id as SnackId;
    add(snackGeometry(snack), mat({ vertexColors: true, ...SNACK_LOOK[snack] }));
  } else if (id === 'cucumber' || id === 'radish') {
    const r = id === 'cucumber' ? 0.17 : 0.115;
    const face = mat({ map: sliceTexture(id), roughness: 0.62, envMapIntensity: 0.35 });
    const rim = mat({ color: id === 'cucumber' ? '#357a34' : '#e03a78' });
    add(once(id, () => new THREE.CylinderGeometry(r, r * 0.985, 0.024, 36)), [rim, face, face]);
  } else if (id === 'cress') {
    // One sprig: a thin bent stem with a pair or a trio of round little leaves.
    const kind = Math.floor(Math.random() * 4);
    const m = mat({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    add(once(`sprig${kind}`, () => sprig(kind)), m).scale.setScalar(rand(0.85, 1.2));
  } else if (id === 'flower') {
    const petal = once('petal', () => {
      const p = new THREE.SphereGeometry(1, 14, 8);
      const a = p.getAttribute('position');
      for (let i = 0; i < a.count; i++) {
        const z = a.getZ(i) * 0.5 + 0.5;
        a.setXYZ(i, a.getX(i) * 0.052 * (0.45 + 0.75 * z), a.getY(i) * 0.005 + 0.03 * z * z, z * 0.092);
      }
      p.computeVertexNormals();
      return p;
    });
    const looks = [['#7a4fd0', '#f7d64a'], ['#f08ab8', '#fff0b8'], ['#ffc53a', '#c4581e'], ['#5f7df0', '#fff2c0']][Math.floor(Math.random() * 4)]!;
    const m = [mat({ color: looks[0]!, roughness: 0.6 }), mat({ color: new THREE.Color(looks[0]!).lerp(new THREE.Color('#fff'), 0.4), roughness: 0.6 })];
    for (let i = 0; i < 5; i++) add(petal, m[i < 3 ? 0 : 1]!).rotation.y = (i / 5) * 6.283;
    add(once('heart', () => new THREE.SphereGeometry(0.019, 12, 8).translate(0, 0.014, 0)), mat({ color: looks[1]! }));
  } else {
    const star = once('star', () => {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.2832 + 0.314, r = i % 2 ? 0.026 : 0.05;
        if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      s.closePath();
      return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }).rotateX(-Math.PI / 2);
    });
    const colors = ['#ff4f8b', '#ffc01f', '#3fa9f5', '#3fc98a', '#9466ea', '#ff8a3d'];
    add(star, mat({ color: colors[Math.floor(Math.random() * 6)]!, roughness: 0.3 })).position.y = -0.006;
  }
  return g;
}

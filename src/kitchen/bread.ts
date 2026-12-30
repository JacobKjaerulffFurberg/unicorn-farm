/** The slice itself: rye bread, the paste on it, the toppings, and bite marks once a horse gets it. */
import * as THREE from 'three';
import { D, inside, SpreadSim, W, type RGB } from './sim';
import { spreadById, type SpreadId } from './spreads';
import { Body, Topple } from './topple';

export const TOP = 0.15;
export type ToppingId = 'cucumber' | 'radish' | 'cress' | 'flower' | 'stars';

const MAX_BITES = 10;
/** Radius and half the thickness each topping has when it falls. */
const SIZE: Record<ToppingId, [number, number]> = { cucumber: [0.17, 0.012], radish: [0.115, 0.012], cress: [0.075, 0.006], flower: [0.085, 0.007], stars: [0.046, 0.009] };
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
/** Dark crumb, air holes, cracked rye, sunflower and flax seeds. */
function rye(): { map: THREE.Texture; bump: THREE.Texture } {
  if (ryeMaps) return ryeMaps;
  const S = 1024;
  const [c, g] = canvas(S, S), [b, k] = canvas(S, S);
  g.fillStyle = '#6b4228';
  g.fillRect(0, 0, S, S);
  k.fillStyle = '#808080';
  k.fillRect(0, 0, S, S);
  const blob = (ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, a, 0, 7);
    ctx.fill();
  };
  for (let i = 0; i < 9000; i++) {
    const x = rand(0, S), y = rand(0, S), r = rand(2, 9);
    const dark = Math.random() < 0.55;
    g.globalAlpha = k.globalAlpha = rand(0.08, 0.3);
    blob(g, x, y, r, r * rand(0.5, 1), rand(0, 3), dark ? '#3d2212' : '#94623b');
    blob(k, x, y, r, r * rand(0.5, 1), rand(0, 3), dark ? '#404040' : '#b0b0b0');
  }
  g.globalAlpha = k.globalAlpha = 1;
  for (let i = 0; i < 420; i++) {
    const x = rand(0, S), y = rand(0, S), r = rand(2, 7), a = rand(0, 3);
    blob(g, x, y, r * 1.5, r, a, '#2c170c');
    blob(k, x, y, r * 1.5, r, a, '#1c1c1c');
  }
  const seed = (n: number, l: number, w: number, colors: string[]): void => {
    for (let i = 0; i < n; i++) {
      const x = rand(0, S), y = rand(0, S), a = rand(0, 7), s = rand(0.75, 1.15);
      const col = colors[Math.floor(Math.random() * colors.length)]!;
      blob(g, x + 2, y + 4, l * s + 3, w * s + 3, a, 'rgba(30,14,6,.55)');
      blob(g, x, y, l * s, w * s, a, col);
      g.globalAlpha = 0.45;
      blob(g, x - 1, y - w * 0.3, l * s * 0.6, w * s * 0.35, a, '#fff3d4');
      g.globalAlpha = 1;
      blob(k, x, y, l * s, w * s, a, '#d8d8d8');
      blob(k, x, y, l * s * 0.6, w * s * 0.5, a, '#ffffff');
    }
  };
  seed(230, 17, 8, ['#b98753', '#a87445', '#c99c66']);
  seed(80, 23, 11, ['#d9c39a', '#cbb487', '#e4d3b0']);
  seed(170, 9, 5, ['#4a230f', '#7a3f1a']);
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
      .replace('#include <opaque_fragment>', `${solid ? 'if (!gl_FrontFacing) { float cr = fract(sin(dot(floor(vSlice.xz * 60.0) + floor(vSlice.y * 60.0), vec2(12.98, 78.23))) * 43758.5); outgoingLight = mix(vec3(0.17, 0.075, 0.03), vec3(0.33, 0.17, 0.075), cr * 0.6 + vSlice.y * 2.0); }' : ''}\n#include <opaque_fragment>`)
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
    const crumb = bitten(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, roughness: 0.86, envMapIntensity: 0.4, side: THREE.DoubleSide }), this.bites, undefined, true);
    const crust = bitten(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2, color: '#a07a62', roughness: 0.7, envMapIntensity: 0.5, side: THREE.DoubleSide }), this.bites, undefined, true);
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

  /** Let one go above the bread (stars come by the handful). */
  drop(id: ToppingId, x: number, z: number, height = 0.62): void {
    const n = id === 'stars' ? 6 : 1;
    this.batch++;
    for (let i = 0; i < n; i++) {
      const mesh = makeTopping(id, this.bites);
      const [r, h] = SIZE[id];
      const b = new Body(r, h);
      b.p.set(x + (n > 1 ? rand(-0.1, 0.1) : 0), TOP + height + i * 0.05, z + (n > 1 ? rand(-0.1, 0.1) : 0));
      b.q.setFromEuler(new THREE.Euler(rand(-0.35, 0.35), rand(0, 6.28), rand(-0.35, 0.35)));
      const lively = id === 'cress' ? 1.2 : id === 'stars' ? 9 : 3.4;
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

export function makeTopping(id: ToppingId, bites: Bites = FREE): THREE.Object3D {
  const mat = (o: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => bitten(new THREE.MeshStandardMaterial({ roughness: 0.4, envMapIntensity: 0.6, ...o }), bites);
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[]): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  if (id === 'cucumber' || id === 'radish') {
    const r = id === 'cucumber' ? 0.17 : 0.115;
    const face = mat({ map: sliceTexture(id), roughness: 0.62, envMapIntensity: 0.35 });
    const rim = mat({ color: id === 'cucumber' ? '#357a34' : '#e03a78' });
    add(once(id, () => new THREE.CylinderGeometry(r, r * 0.985, 0.024, 36)), [rim, face, face]);
  } else if (id === 'cress') {
    const leaf = once('leaf', () => new THREE.SphereGeometry(1, 10, 6).scale(0.024, 0.006, 0.036).translate(0, 0, 0.03));
    const stem = once('stem', () => new THREE.CylinderGeometry(0.0045, 0.0055, 1, 5).translate(0, 0.5, 0));
    const green = [mat({ color: '#4fa336', roughness: 0.55 }), mat({ color: '#79c24a', roughness: 0.55 })];
    const pale = mat({ color: '#d9efb0' });
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Group();
      const len = rand(0.09, 0.17);
      const st = new THREE.Mesh(stem, pale);
      st.scale.y = len;
      s.add(st);
      for (let l = 0; l < 3; l++) {
        const lf = new THREE.Mesh(leaf, green[(i + l) % 2]!);
        lf.position.y = len;
        lf.rotation.set(-0.35, (l / 3) * 6.28 + i, 0, 'YXZ');
        lf.castShadow = true;
        s.add(lf);
      }
      s.position.set(rand(-0.055, 0.055), -0.005, rand(-0.055, 0.055));
      s.rotation.set(rand(-0.75, 0.75), 0, rand(-0.75, 0.75));
      g.add(s);
    }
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

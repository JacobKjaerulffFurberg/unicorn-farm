/**
 * A softice: a waffle cone and one long star-shaped rope of ice cream wound up into a swirl. The
 * whole rope exists from the start; pouring only decides how much of it there is to see, so it can
 * grow smoothly, stop anywhere, and be eaten again from the top. Sauce runs down in drips, one
 * length per direction. Toppings fall and stick where the surface really is.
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

const RINGS = 230, LOBES = 7, SIDES = LOBES * 6, TURNS = 4.3;
export const CONE = 0.95;
/** The rim of the cone above the foot of the stand. */
export const FOOT = 0.09;
const RIM = CONE + FOOT;
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

interface Spot { p: THREE.Vector3; n: THREE.Vector3; along: number; buried: number }
interface Rope { geometry: THREE.BufferGeometry; shade: Float32Array; mid: THREE.Vector3[]; rad: number[]; spots: Spot[] }
let rope: Rope | null = null;
function makeRope(): Rope {
  if (rope) return rope;
  const mid: THREE.Vector3[] = [], rad: number[] = [];
  // It starts in the middle of the cone, fills it, and only then goes round and up.
  let y = -0.06;
  for (let i = 0; i <= RINGS; i++) {
    const s = i / RINGS, tip = Math.max(0, (s - 0.86) / 0.14), start = Math.min(1, s / 0.13), ease = start * start * (3 - 2 * start);
    const r = 0.25 * (1 - s) ** 0.8 * ease, thick = (0.2 - 0.07 * s) * (0.3 + 0.7 * Math.sqrt(start)), a = s * TURNS * Math.PI * 2;
    if (i) y += s < 0.13 ? 0.215 / (0.13 * RINGS) : (TURNS / RINGS) * thick * (1.12 + 0.9 * tip);
    // It ends in a point that curls over a little, as when the cone is pulled away.
    mid.push(new THREE.Vector3(Math.cos(a) * r + 0.05 * tip ** 3, y, Math.sin(a) * r));
    rad.push(thick * Math.max(0.03, (1 - tip ** 1.5) ** 0.9));
  }
  const pos: number[] = [], center: number[] = [], along: number[] = [], shade: number[] = [], index: number[] = [];
  const t = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= RINGS; i++) {
    const s = i / RINGS, a = s * TURNS * Math.PI * 2;
    t.copy(mid[Math.min(RINGS, i + 1)]!).sub(mid[Math.max(0, i - 1)]!).normalize();
    out.set(Math.cos(a), 0, Math.sin(a)).addScaledVector(t, -t.dot(out)).normalize();
    up.crossVectors(out, t).normalize();
    if (up.y < 0) up.negate();
    for (let j = 0; j < SIDES; j++) {
      const f = (j / SIDES) * Math.PI * 2, wave = 1 - 2 * Math.abs(Math.sin((LOBES / 2) * (f + s * 3.2))) ** 1.4;
      const r = rad[i]! * (0.98 + 0.12 * wave);
      v.copy(mid[i]!).addScaledVector(out, Math.cos(f) * r).addScaledVector(up, Math.sin(f) * r);
      pos.push(v.x, v.y, v.z);
      center.push(...mid[i]!.toArray());
      along.push(s);
      // Shadowed where one winding rests on the next, and down in the grooves.
      shade.push((1 - 0.4 * Math.abs(Math.sin(f)) ** 4) * (0.86 + 0.14 * wave));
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
  if (n.getX(40 * SIDES) * Math.cos((40 / RINGS) * TURNS * 6.2832) + n.getZ(40 * SIDES) * Math.sin((40 / RINGS) * TURNS * 6.2832) < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
    g.setIndex(index);
    g.computeVertexNormals();
  }
  // Every place a topping can stick, and when the next winding covers it.
  const spots: Spot[] = [];
  const m = g.getAttribute('normal');
  for (let i = 3; i < RINGS - 6; i++) for (let j = i % 2; j < SIDES; j += 2) {
    const k = i * SIDES + j;
    const p = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), k), nn = new THREE.Vector3().fromBufferAttribute(m, k);
    if (nn.y < -0.25 || p.y < 0.05) continue;
    v.copy(p).addScaledVector(nn, 0.02);
    let buried = 9;
    for (let q = 0; q <= RINGS; q++) if (Math.abs(q - i) > 16 && v.distanceToSquared(mid[q]!) < (rad[q]! * 1.02) ** 2) { buried = q / RINGS; break; }
    if (buried > i / RINGS) spots.push({ p, n: nn, along: i / RINGS, buried });
  }
  rope = { geometry: g, shade: new Float32Array(shade), mid, rad, spots };
  return rope;
}

let waffle: THREE.Texture | null = null;
function waffleTexture(): THREE.Texture {
  if (waffle) return waffle;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e0a052';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '150,85,30' : '255,215,140'},${rand(0.03, 0.14)})`;
    g.beginPath();
    g.arc(rand(0, 256), rand(0, 256), rand(3, 20), 0, 7);
    g.fill();
  }
  for (const [w, col, off] of [[17, '#b06f2c', 0], [9, '#f6c67c', -4]] as const) {
    g.lineWidth = w;
    g.strokeStyle = col;
    for (let k = -256; k <= 512; k += 64) for (const d of [1, -1]) {
      g.beginPath();
      g.moveTo(k + off, -8);
      g.lineTo(k + off + d * 272, 264);
      g.stroke();
    }
  }
  waffle = new THREE.CanvasTexture(c);
  waffle.colorSpace = THREE.SRGBColorSpace;
  waffle.wrapS = waffle.wrapT = THREE.RepeatWrapping;
  waffle.anisotropy = 8;
  return waffle;
}

function fluffGeometry(): THREE.BufferGeometry {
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
function waferGeometry(): THREE.BufferGeometry {
  // A rolled wafer with a chocolate stripe winding up it.
  const light = mix('#d99a50', '#f6cd8c');
  return painted(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 28, 60, true).translate(0, 0.2, 0), (x, y, z, c) => {
    const turn = (Math.atan2(z, x) / 6.2832 + y * 6 + 20) % 1;
    if (turn < 0.34) c.set('#5e2f1a');
    else light(c, turn);
  });
}
function starGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.2832 + 0.314, r = i % 2 ? 0.021 : 0.041;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }).rotateX(-Math.PI / 2);
}

const MAX = { sprinkles: 460, stars: 70, balls: 90 };
const LIMIT = { raspberry: 9, fluff: 3, wafer: 3 };
const BINS = 128, REACH = 1.4;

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
  private readonly flow = new Uint8Array(BINS);
  private readonly run = new Float32Array(BINS);
  private readonly want = new Float32Array(BINS);
  private readonly rivulet = new Float32Array(BINS);
  private readonly flowMap = new THREE.DataTexture(this.flow, BINS, 1, THREE.RedFormat);
  private readonly u = { uPour: { value: 0 }, uTaper: { value: 0.02 }, uTop: { value: 1 }, uFlow: { value: this.flowMap }, uSauce: { value: new THREE.Color('#4a1f10') } };
  private left = 1;
  private goal: number | null = null;

  constructor() {
    const { geometry } = makeRope();
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'center', 'along']) g.setAttribute(k, geometry.getAttribute(k));
    g.setIndex(geometry.getIndex());
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, envMapIntensity: 0.75 });
    const grow = (s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string }): void => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 center; attribute float along; uniform float uPour, uTaper; varying vec3 vIce;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float gk = clamp((uPour - along) / uTaper, 0.0, 1.0);
          transformed = mix(center, transformed, sqrt(gk * (2.0 - gk)));
          vIce = transformed;`);
    };
    m.onBeforeCompile = (s) => {
      grow(s);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vIce; uniform sampler2D uFlow; uniform float uTop; uniform vec3 uSauce;
          float sauceDepth() {
            float l = texture2D(uFlow, vec2(atan(vIce.z, vIce.x) / 6.28318 + 0.5, 0.5)).r * ${REACH.toFixed(2)};
            return l < 0.012 ? -1.0 : vIce.y - (uTop - l);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float sd = sauceDepth(), sc = smoothstep(0.0, 0.007, sd);
          diffuseColor.rgb = mix(diffuseColor.rgb, uSauce, sc);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.17, sc);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { // The sauce lies on top: it has a rounded edge.
            float h = sqrt(clamp(sd / 0.035, 0.0, 1.0)) * 0.016;
            vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
            vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
            float det = dot(dx, r1);
            normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
          }`);
    };
    this.flowMap.wrapS = THREE.RepeatWrapping;
    this.flowMap.minFilter = this.flowMap.magFilter = THREE.LinearFilter;
    this.ice = new THREE.Mesh(g, m);
    this.ice.castShadow = this.ice.receiveShadow = true;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = grow;
    this.ice.customDepthMaterial = depth;
    this.ice.frustumCulled = false;
    this.top.position.y = RIM;
    // What went down into the cone, so nobody looks into an empty one.
    this.plug = new THREE.Mesh(once('plug', () => new THREE.SphereGeometry(0.36, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 1)), new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.6 }));
    this.plug.position.y = -0.035;
    this.plug.receiveShadow = true;
    this.plug.visible = false;
    this.top.add(this.ice, this.plug);
    this.group.add(this.top, this.cone);

    // Drips: a few fast streams with slow ones between them.
    const phase = rand(0, 6), phase2 = rand(0, 6);
    for (let i = 0; i < BINS; i++) {
      const a = (i / BINS) * Math.PI * 2, w = 0.5 + 0.5 * Math.sin(a * 9 + phase + 1.3 * Math.sin(a * 2 + phase2));
      this.rivulet[i] = 0.3 + 0.42 * w ** 2 + 0.28 * w ** 2 * (0.5 + 0.5 * Math.sin(a * 5 + phase2));
    }

    // The cone, with its folded collar, in a little stand.
    const map = waffleTexture().clone();
    map.repeat.set(5, 3.2);
    const skin = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 3, roughness: 0.75, envMapIntensity: 0.5, side: THREE.DoubleSide });
    const collarMap = waffleTexture().clone();
    collarMap.repeat.set(9, 0.8);
    const collar = new THREE.MeshStandardMaterial({ map: collarMap, bumpMap: collarMap, bumpScale: 2, roughness: 0.75, envMapIntensity: 0.5, side: THREE.DoubleSide, color: '#ffe7c4' });
    const add = (into: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = y;
      mesh.castShadow = mesh.receiveShadow = true;
      into.add(mesh);
      return mesh;
    };
    add(this.cone, new THREE.CylinderGeometry(0.37, 0.045, CONE, 48, 1, true), skin, FOOT + CONE / 2);
    add(this.cone, new THREE.CylinderGeometry(0.395, 0.358, 0.15, 48, 1, true), collar, RIM - 0.055);
    add(this.cone, new THREE.TorusGeometry(0.394, 0.012, 8, 48).rotateX(Math.PI / 2), collar, RIM + 0.018);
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

  /** Where the rope touches down now: angle, distance from the middle, and height of its top. */
  landing(): { angle: number; r: number; y: number } {
    const { mid, rad } = makeRope(), i = Math.min(RINGS, Math.round(this.poured * RINGS)), p = mid[i]!;
    return { angle: this.poured * TURNS * Math.PI * 2, r: Math.hypot(p.x, p.z), y: p.y + rad[i]! * 0.4 };
  }
  pour(dt: number, flavour: FlavourId): void {
    const from = this.poured, { shade } = makeRope();
    this.poured = Math.min(1, from + dt / 5.4);
    const col = this.ice.geometry.getAttribute('color') as THREE.BufferAttribute;
    const c = new THREE.Color(), a = new THREE.Color(FLAVOURS.find((f) => f.id === flavour)!.color), was = new THREE.Color();
    if (this.poured < 0.13) {
      this.plug.material.color.copy(a).multiplyScalar(0.86);
      this.plug.visible = true;
    }
    const first = Math.round(from * RINGS), last = Math.min(RINGS, Math.ceil(this.poured * RINGS) + 1);
    for (let i = first; i <= last; i++) for (let j = 0; j < SIDES; j++) {
      const k = i * SIDES + j;
      if (flavour === 'rainbow') {
        // Two pastel ribbons side by side, changing colour all the way up.
        const hue = (i / RINGS) * 2.6 + (Math.cos((j / SIDES) * 6.2832 + i * 0.016) > 0 ? 0 : 0.42);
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
    const { mid, rad } = makeRope(), i = Math.min(RINGS, Math.round(this.poured * RINGS));
    return mid[i]!.y + rad[i]! * 0.8;
  }

  /** Sauce runs down the side that faces `angle` (in the cone's own space). */
  drizzle(dt: number, angle: number): void {
    this.used.add('sauce');
    this.u.uTop.value = this.height + 0.02;
    const deep = this.height - 0.04;
    for (let i = 0; i < BINS; i++) {
      const a = ((i + 0.5) / BINS - 0.5) * Math.PI * 2;
      const near = Math.max(0, Math.cos(a - angle)) ** 1.5;
      this.want[i] = Math.min(this.rivulet[i]! * deep, Math.max(this.want[i]! + dt * near * 1.5 * this.rivulet[i]!, Math.min(0.2, this.want[i]! + dt * 0.5)));
    }
  }

  /** A free place on the surface, on the side that faces `angle`. */
  private spot(angle: number, wide = -0.1, upright = -0.2): Spot | null {
    const { spots } = makeRope();
    for (let i = 0; i < 90; i++) {
      const s = spots[Math.floor(Math.random() * spots.length)]!;
      if (s.along < this.poured - 0.03 && s.buried > this.poured - 0.02 && s.n.y > upright && Math.cos(Math.atan2(s.p.z, s.p.x) - angle) > wide) return s;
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
    if (id === 'fluff' && !mine.length) best = { p: new THREE.Vector3(0.0, this.height - 0.1, 0), n: up.clone(), along: this.poured - 0.02, buried: 9 };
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
    if (this.goal !== null) this.poured += (this.goal - this.poured) * (1 - Math.exp(-dt * 9));
    const fill = Math.min(1, this.poured / 0.13);
    this.plug.scale.set(0.35 + 0.65 * fill, 0.2 + 0.8 * fill, 0.35 + 0.65 * fill);
    this.u.uPour.value = this.poured * 1.0 + (this.poured > 0.995 ? 0.05 : 0);
    // Round while it comes out of the machine, drawn to a point when it stops.
    this.u.uTaper.value += ((this.pouring || this.goal !== null ? 0.018 : 0.05) - this.u.uTaper.value) * (1 - Math.exp(-dt * 7));
    let wet = false;
    for (let i = 0; i < BINS; i++) {
      const d = this.want[i]! - this.run[i]!;
      if (d < 0.0008) continue;
      this.run[i]! += d * (1 - Math.exp(-dt * 2.6));
      this.flow[i] = Math.min(255, (this.run[i]! / REACH) * 255);
      wet = true;
    }
    if (wet) this.flowMap.needsUpdate = true;
    for (const b of this.bits) {
      const gone = this.goal !== null && b.along > this.poured;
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
      if (before < 1 && b.t >= 1 && b.loud) this.onLand?.(!!b.mesh);
    }
  }

  /** One mouthful from the top; the cone goes last. Returns how much is left, 1–0. */
  bite(total: number): number {
    if (this.left === 1) this.start = this.poured;
    this.left = Math.max(0, this.left - 1 / total);
    const cold = Math.max(0, (this.left - 0.3) / 0.7);
    this.goal = this.start * cold;
    if (this.left < 0.32) {
      this.ice.visible = this.plug.visible = false;
      // A cone with its top bitten off is a smaller cone.
      const k = Math.max(0.0001, this.left * 2.4);
      this.cone.scale.setScalar(k);
      this.cone.position.y = FOOT * (1 - k);
    }
    return this.left < 0.01 ? 0 : this.left;
  }
  private start = 1;

  dispose(): void {
    this.group.removeFromParent();
    this.flowMap.dispose();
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

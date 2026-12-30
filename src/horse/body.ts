/**
 * The horse's body, sculpted from blended round shapes (a signed distance field) and turned into
 * one smooth mesh that every breed shares. The same shapes give the skin weights: each vertex
 * follows the bones of the shapes it is closest to.
 * Units are metres-ish; the horse faces +z, y is up, feet at y = 0.
 */
import * as THREE from 'three';

export type V3 = [number, number, number];

/** Bones: name → parent and where the joint sits in the resting pose. */
export const BONES = {
  body: { parent: null, at: [0, 0.92, -0.02] },
  neck: { parent: 'body', at: [0, 1.12, 0.4] },
  head: { parent: 'neck', at: [0, 1.62, 0.64] },
  earL: { parent: 'head', at: [0.15, 2.0, 0.63] },
  earR: { parent: 'head', at: [-0.15, 2.0, 0.63] },
  flU: { parent: 'body', at: [0.185, 0.84, 0.3] },
  flL: { parent: 'flU', at: [0.185, 0.46, 0.32] },
  flH: { parent: 'flL', at: [0.185, 0.17, 0.32] },
  frU: { parent: 'body', at: [-0.185, 0.84, 0.3] },
  frL: { parent: 'frU', at: [-0.185, 0.46, 0.32] },
  frH: { parent: 'frL', at: [-0.185, 0.17, 0.32] },
  blU: { parent: 'body', at: [0.19, 0.84, -0.38] },
  blL: { parent: 'blU', at: [0.19, 0.48, -0.42] },
  blH: { parent: 'blL', at: [0.19, 0.17, -0.41] },
  brU: { parent: 'body', at: [-0.19, 0.84, -0.38] },
  brL: { parent: 'brU', at: [-0.19, 0.48, -0.42] },
  brH: { parent: 'brL', at: [-0.19, 0.17, -0.41] },
} as const satisfies Record<string, { parent: string | null; at: V3 }>;
export type BoneName = keyof typeof BONES;
export const BONE_NAMES = Object.keys(BONES) as BoneName[];

/** A cone with round ends from a (radius ra) to b (radius rb). `mirror`: also on the other side. */
interface Shape {
  a: V3;
  b: V3;
  ra: number;
  rb: number;
  /** How softly it melts into the rest. */
  k: number;
  bone: string; // for mirrored shapes the name has a * where L/l or R/r goes
  mirror?: boolean;
}

const SHAPES: Shape[] = [
  { a: [0, 0.93, -0.36], b: [0, 0.95, 0.28], ra: 0.335, rb: 0.34, k: 0.1, bone: 'body' },
  { a: [0, 0.86, -0.12], b: [0, 0.86, 0.1], ra: 0.335, rb: 0.335, k: 0.12, bone: 'body' },
  { a: [0, 1.06, 0.38], b: [0, 1.56, 0.66], ra: 0.265, rb: 0.185, k: 0.13, bone: 'neck' },
  // Head: a round skull, a short soft muzzle, cheeks, brow.
  { a: [0, 1.79, 0.7], b: [0, 1.76, 0.76], ra: 0.3, rb: 0.285, k: 0.09, bone: 'head' },
  { a: [0, 1.67, 0.92], b: [0, 1.585, 1.12], ra: 0.205, rb: 0.175, k: 0.1, bone: 'head' },
  { a: [0.12, 1.65, 0.8], b: [0.1, 1.62, 0.92], ra: 0.17, rb: 0.13, k: 0.08, bone: 'head', mirror: true },
  { a: [0.07, 1.625, 1.17], b: [0.06, 1.6, 1.19], ra: 0.095, rb: 0.09, k: 0.06, bone: 'head', mirror: true },
  { a: [0.15, 1.99, 0.63], b: [0.215, 2.25, 0.61], ra: 0.092, rb: 0.034, k: 0.045, bone: 'ear*', mirror: true },
  // Front legs
  { a: [0.17, 0.86, 0.3], b: [0.185, 0.46, 0.32], ra: 0.17, rb: 0.092, k: 0.1, bone: 'f*U', mirror: true },
  { a: [0.185, 0.46, 0.32], b: [0.185, 0.2, 0.32], ra: 0.096, rb: 0.074, k: 0.03, bone: 'f*L', mirror: true },
  { a: [0.185, 0.17, 0.325], b: [0.185, 0.05, 0.35], ra: 0.08, rb: 0.138, k: 0.05, bone: 'f*H', mirror: true },
  // Back legs, with a proper haunch
  { a: [0.165, 0.9, -0.38], b: [0.19, 0.48, -0.42], ra: 0.24, rb: 0.096, k: 0.1, bone: 'b*U', mirror: true },
  { a: [0.19, 0.48, -0.42], b: [0.19, 0.2, -0.41], ra: 0.1, rb: 0.076, k: 0.03, bone: 'b*L', mirror: true },
  { a: [0.19, 0.17, -0.405], b: [0.19, 0.05, -0.38], ra: 0.082, rb: 0.14, k: 0.05, bone: 'b*H', mirror: true },
];

function roundCone(px: number, py: number, pz: number, s: Shape): number {
  const bax = s.b[0] - s.a[0], bay = s.b[1] - s.a[1], baz = s.b[2] - s.a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = s.ra - s.rb;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pax = px - s.a[0], pay = py - s.a[1], paz = pz - s.a[2];
  const y = pax * bax + pay * bay + paz * baz;
  const z = y - l2;
  const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - s.rb;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - s.ra;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - s.ra;
}

/** Distance to the body's surface (negative inside). */
export function sdf(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  let d = 1e3;
  for (const s of SHAPES) {
    const e = roundCone(s.mirror ? ax : x, y, z, s);
    const h = Math.max(s.k - Math.abs(d - e), 0) / s.k;
    d = Math.min(d, e) - h * h * s.k * 0.25;
  }
  // Ear hollows.
  d = Math.max(d, -(Math.hypot((ax - 0.185) / 0.62, (y - 2.125) / 1.8, z - 0.735) - 0.055) * 0.62);
  return d;
}

export function normalAt(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  const e = 0.004;
  return out
    .set(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e))
    .normalize();
}

/** Walk from `from` along `dir` until the surface. */
export function onSurface(from: V3, dir: V3): THREE.Vector3 {
  const d = new THREE.Vector3(...dir).normalize();
  const p = new THREE.Vector3(...from).addScaledVector(d, 1.2);
  for (let i = 0; i < 80; i++) {
    const s = sdf(p.x, p.y, p.z);
    if (s < 0.0006) break;
    p.addScaledVector(d, -s * 0.8);
  }
  return p;
}

/** Push a point out of the body until it is `margin` away from it (hair lies on the coat, not in it). */
export function pushOut(p: THREE.Vector3, margin: number): THREE.Vector3 {
  const n = new THREE.Vector3();
  for (let i = 0; i < 5; i++) {
    const s = sdf(p.x, p.y, p.z);
    if (s >= margin) break;
    p.addScaledVector(normalAt(p.x, p.y, p.z, n), margin - s);
  }
  return p;
}

/** The body as one smooth skinned mesh (surface nets on the field, then snapped to it). */
export function buildBody(cell = 0.033): THREE.BufferGeometry {
  const min: V3 = [-0.52, -0.16, -0.86];
  const n = [Math.ceil(1.04 / cell) + 1, Math.ceil(2.56 / cell) + 1, Math.ceil(2.26 / cell) + 1] as const;
  const [nx, ny, nz] = n;
  const field = new Float32Array(nx * ny * nz).fill(1);
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  // Coarse blocks first: far from the surface nothing needs measuring.
  const B = 4;
  const reach = cell * B * 1.0 + 0.05;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = sdf(min[0] + (i + B / 2) * cell, min[1] + (j + B / 2) * cell, min[2] + (k + B / 2) * cell);
    const near = Math.abs(c) < reach;
    for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++) {
      field[at(ii, jj, kk)] = near ? sdf(min[0] + ii * cell, min[1] + jj * cell, min[2] + kk * cell) : c;
    }
  }
  const pos: number[] = [];
  const index: number[] = [];
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1] as const);
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  const nrm = new THREE.Vector3();
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corners.map((c) => field[at(i + c[0], j + c[1], k + c[2])]!);
    let inside = 0;
    for (const x of v) if (x < 0) inside++;
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (const [a, b] of edges) {
      const va = v[a]!, vb = v[b]!;
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb), ca = corners[a]!, cb = corners[b]!;
      sx += ca[0] + (cb[0] - ca[0]) * t;
      sy += ca[1] + (cb[1] - ca[1]) * t;
      sz += ca[2] + (cb[2] - ca[2]) * t;
      m++;
    }
    const p = new THREE.Vector3(min[0] + (i + sx / m) * cell, min[1] + (j + sy / m) * cell, min[2] + (k + sz / m) * cell);
    for (let r = 0; r < 2; r++) p.addScaledVector(normalAt(p.x, p.y, p.z, nrm), -sdf(p.x, p.y, p.z));
    vert[at(i, j, k)] = pos.length / 3;
    pos.push(p.x, Math.max(0, p.y), p.z); // flat soles
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = field[at(i, j, k)]! < 0;
    if (s !== field[at(i + 1, j, k)]! < 0) quad(vert[at(i, j - 1, k - 1)]!, vert[at(i, j, k - 1)]!, vert[at(i, j, k)]!, vert[at(i, j - 1, k)]!, !s);
    if (s !== field[at(i, j + 1, k)]! < 0) quad(vert[at(i - 1, j, k - 1)]!, vert[at(i - 1, j, k)]!, vert[at(i, j, k)]!, vert[at(i, j, k - 1)]!, !s);
    if (s !== field[at(i, j, k + 1)]! < 0) quad(vert[at(i - 1, j - 1, k)]!, vert[at(i, j - 1, k)]!, vert[at(i, j, k)]!, vert[at(i - 1, j, k)]!, !s);
  }

  const count = pos.length / 3;
  const normals = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const dist = new Float32Array(BONE_NAMES.length);
  for (let v = 0; v < count; v++) {
    const x = pos[v * 3]!, y = pos[v * 3 + 1]!, z = pos[v * 3 + 2]!;
    normalAt(x, y, z, nrm);
    nrm.toArray(normals, v * 3);
    dist.fill(9);
    for (const s of SHAPES) {
      for (const side of s.mirror ? [1, -1] : [1]) {
        const bone = s.bone.startsWith('ear') ? (side > 0 ? 'earL' : 'earR') : s.bone.replace('*', side > 0 ? 'l' : 'r');
        const b = BONE_NAMES.indexOf(bone as BoneName);
        dist[b] = Math.min(dist[b]!, roundCone(s.mirror ? x * side : x, y, z, s));
      }
    }
    const best = Math.min(...dist);
    const w = [...dist].map((d, b) => [Math.exp(-(d - best) / 0.035), b] as const).sort((p, q) => q[0] - p[0]).slice(0, 4);
    const sum = w.reduce((s, q) => s + q[0], 0);
    w.forEach(([weight, b], c) => {
      skinIndex[v * 4 + c] = b;
      skinWeight[v * 4 + c] = weight / sum;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  g.setIndex(index);
  return g;
}

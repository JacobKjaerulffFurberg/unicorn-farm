/** Things that sit in the hair: flowers, bows and stars you put there, and leaves you didn't. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const DECOR = ['daisy', 'bow', 'star'] as const;
export type DecorId = (typeof DECOR)[number];
/** What, which lock of hair, and how far down it. */
export type Pinned = [DecorId, number, number];
export const MAX_DECOR = 14;

const shapes = new Map<string, THREE.BufferGeometry>();
let material: THREE.MeshStandardMaterial | null = null;

function tint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  const c = new THREE.Color(color), n = out.getAttribute('position').count;
  out.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  return out;
}
const ball = (x: number, y: number, z: number, w: number, h: number, d: number, turn = 0): THREE.BufferGeometry => new THREE.SphereGeometry(1, 14, 10).scale(w, h, d).rotateZ(turn).translate(x, y, z);

/** All face +z, about 0.2 across. */
function shape(id: DecorId | 'leaf'): THREE.BufferGeometry {
  const have = shapes.get(id);
  if (have) return have;
  const parts: THREE.BufferGeometry[] = [];
  if (id === 'daisy') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      parts.push(tint(ball(Math.cos(a) * 0.068, Math.sin(a) * 0.068, 0.006, 0.045, 0.021, 0.011, a), i % 2 ? '#ffffff' : '#fff1f6'));
    }
    parts.push(tint(ball(0, 0, 0.016, 0.036, 0.036, 0.022), '#ffc62e'));
  } else if (id === 'bow') {
    for (const s of [1, -1]) {
      parts.push(tint(ball(s * 0.068, 0.012, 0.012, 0.066, 0.046, 0.027, s * 0.3), '#ff5d92'));
      parts.push(tint(ball(s * 0.074, 0.014, 0.03, 0.034, 0.02, 0.014, s * 0.3), '#d93a72'));
      parts.push(tint(ball(s * 0.04, -0.07, 0.004, 0.02, 0.062, 0.01, s * 0.42), '#ff7fa8'));
    }
    parts.push(tint(ball(0, 0.004, 0.026, 0.026, 0.028, 0.023), '#ff9dbf'));
  } else if (id === 'star') {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.045 : 0.09;
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    parts.push(tint(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.012, bevelSegments: 3 }), '#ffcb3d'));
  } else {
    parts.push(tint(ball(0, 0, 0, 0.04, 0.085, 0.009, 0.5), '#8fae3f'));
    parts.push(tint(ball(0.002, -0.004, 0.006, 0.006, 0.09, 0.007, 0.5), '#5f7a2a'));
  }
  const g = mergeGeometries(parts)!;
  shapes.set(id, g);
  return g;
}
export function decorMesh(id: DecorId | 'leaf'): THREE.Mesh {
  material ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.7 });
  const m = new THREE.Mesh(shape(id), material);
  m.castShadow = true;
  return m;
}

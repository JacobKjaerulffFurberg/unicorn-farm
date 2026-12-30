/** Sweet things that go on bread and ice cream alike. Each is one mesh with its colours in the corners. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type SnackId = 'raspberry' | 'blueberry' | 'strawberry' | 'banana' | 'chocolate';
export const SNACKS: SnackId[] = ['raspberry', 'blueberry', 'strawberry', 'banana', 'chocolate'];

type Paint = (x: number, y: number, z: number, c: THREE.Color) => void;
export function painted(g: THREE.BufferGeometry, paint: Paint): THREE.BufferGeometry {
  const p = g.getAttribute('position'), col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    paint(p.getX(i), p.getY(i), p.getZ(i), c);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export const mix = (a: string, b: string): ((c: THREE.Color, t: number) => void) => {
  const x = new THREE.Color(a), y = new THREE.Color(b);
  return (c, t) => void c.copy(x).lerp(y, THREE.MathUtils.clamp(t, 0, 1));
};

function raspberry(): THREE.BufferGeometry {
  // Little juicy beads in rings round a hollow cone.
  const parts: THREE.BufferGeometry[] = [];
  const red = mix('#a30d3a', '#f2406f');
  const rows: [number, number, number][] = [[0.047, -0.03, 11], [0.055, -0.008, 12], [0.05, 0.015, 11], [0.037, 0.036, 8], [0.019, 0.051, 5], [0, 0.057, 1]];
  rows.forEach(([r, y, n], k) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) / 2) / n) * Math.PI * 2, size = 0.0175 * (0.94 + 0.12 * Math.sin(i * 7.3 + k * 3.1));
      const g = new THREE.SphereGeometry(size, 7, 6);
      const tone = 0.12 * Math.sin(i * 5.1 + k * 2.7);
      // Dark where the beads meet, bright on the outside.
      painted(g, (x, py, z, c) => red(c, 0.45 + tone + ((x * Math.cos(a) + z * Math.sin(a)) * (r / 0.055) + py * 0.6) / size * 0.42));
      parts.push(g.translate(Math.cos(a) * r, y, Math.sin(a) * r));
    }
  });
  parts.push(painted(new THREE.SphereGeometry(0.044, 12, 8).scale(1, 1.05, 1), (_x, _y, _z, c) => void c.set('#7d0a2c')));
  return mergeGeometries(parts);
}
function blueberry(): THREE.BufferGeometry {
  const skin = mix('#27306e', '#7f93d6');
  const g = painted(new THREE.SphereGeometry(0.047, 22, 16).scale(1, 0.88, 1), (x, y, z, c) => skin(c, 0.42 + 6 * y + 0.12 * Math.sin(x * 160) * Math.sin(z * 140)));
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const d = Math.hypot(p.getX(i), p.getZ(i));
    if (p.getY(i) > 0 && d < 0.017) p.setY(i, p.getY(i) - 0.009 * (1 - d / 0.017));
  }
  g.computeVertexNormals();
  // The little crown it was hanging by.
  const crown = Array.from({ length: 5 }, (_, i) => painted(new THREE.ConeGeometry(0.0075, 0.012, 5).scale(1, 1, 0.4).rotateX(0.7).translate(0, 0.043, 0.014).rotateY((i / 5) * 6.283), (_x, _y, _z, c) => void c.set('#1b2150')));
  return mergeGeometries([g, ...crown]);
}
function strawberry(): THREE.BufferGeometry {
  // A slice down the middle: red skin, pink flesh, pale heart.
  const skin = mix('#e01f3d', '#ff7d86'), flesh = mix('#ff8f92', '#ffe9e2');
  const g = new THREE.SphereGeometry(1, 30, 18), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wide = 0.098 * (1 - 0.34 * z) * (z < -0.75 ? 1 - (z + 0.75) * -0.5 : 1);
    p.setXYZ(i, x * wide, Math.sign(y) * Math.min(1, Math.abs(y) * 2.2) * 0.013, z * 0.118);
  }
  g.computeVertexNormals();
  return painted(g, (x, _y, z, c) => {
    const d = Math.hypot(x / (0.098 * (1 - 2.9 * z)), z / 0.118);
    if (d > 0.84) skin(c, (1 - d) * 3);
    else flesh(c, (0.8 - d) * 1.6 + 0.1 * Math.sin(Math.atan2(z, x) * 14) * d);
  });
}
function banana(): THREE.BufferGeometry {
  const cut = mix('#f3dc93', '#fff6d2');
  const pts = [[0.0001, -0.016], [0.07, -0.016], [0.088, -0.012], [0.094, 0], [0.088, 0.012], [0.07, 0.016], [0.045, 0.016], [0.034, 0.0165], [0.026, 0.0155], [0.018, 0.0155], [0.009, 0.016], [0.0001, 0.016]].map(([x, y]) => new THREE.Vector2(x, y));
  return painted(new THREE.LatheGeometry(pts, 36), (x, _y, z, c) => {
    const d = Math.hypot(x, z), a = Math.atan2(z, x);
    if (d > 0.016 && d < 0.03 && Math.cos(a * 3) > 0.35) c.set('#8a5a2c');
    else cut(c, d < 0.04 ? 0.25 : d < 0.08 ? 0.8 : 0.05);
  });
}
/** Pålægschokolade: thin chocolate made for bread. */
function chocolate(): THREE.BufferGeometry {
  const milk = mix('#5a2d18', '#8b5030');
  const parts = [new THREE.BoxGeometry(0.31, 0.012, 0.215)];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) {
    const g = new THREE.BoxGeometry(0.088, 0.009, 0.088), p = g.getAttribute('position');
    for (let v = 0; v < p.count; v++) if (p.getY(v) > 0) p.setXYZ(v, p.getX(v) * 0.86, p.getY(v), p.getZ(v) * 0.86);
    g.computeVertexNormals();
    parts.push(g.translate((i - 1) * 0.099, 0.01, (k - 0.5) * 0.101));
  }
  return painted(mergeGeometries(parts), (_x, y, _z, c) => milk(c, y > 0.012 ? 0.75 : 0.35));
}

const made = new Map<SnackId, THREE.BufferGeometry>();
export function snackGeometry(id: SnackId): THREE.BufferGeometry {
  if (!made.has(id)) made.set(id, { raspberry, blueberry, strawberry, banana, chocolate }[id]());
  return made.get(id)!;
}
export const SNACK_LOOK: Record<SnackId, THREE.MeshStandardMaterialParameters> = {
  raspberry: { roughness: 0.28 }, blueberry: { roughness: 0.55 }, strawberry: { roughness: 0.3 }, banana: { roughness: 0.5 }, chocolate: { roughness: 0.34 },
};

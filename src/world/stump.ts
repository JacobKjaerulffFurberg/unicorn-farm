/** The table: a storybook tree stump with roots, moss, a few mushrooms and a clean cloth. Its top is at y = 0.5. */
import * as THREE from 'three';

const sm = THREE.MathUtils.smoothstep;
/** Roots: where, how far out, how wide. */
const ROOTS = [[0.35, 0.3, 0.34], [1.5, 0.2, 0.3], [2.55, 0.28, 0.36], [3.85, 0.2, 0.3], [5.05, 0.31, 0.34]] as const;
const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function barkGeometry(): THREE.BufferGeometry {
  const N = 200, M = 34, pos: number[] = [], col: number[] = [], index: number[] = [];
  const light = new THREE.Color('#c79a72'), deep = new THREE.Color('#8f6547'), moss = new THREE.Color('#8fc25c'), pale = new THREE.Color('#f0d3a6'), c = new THREE.Color();
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const a = (i / N) * Math.PI * 2, t = j / M, up = Math.min(1, t / 0.86), lip = Math.max(0, (t - 0.86) / 0.14);
    const h = 1 - up;
    let root = 0;
    for (const [at, out, wide] of ROOTS) root = Math.max(root, out * Math.exp(-((apart(a, at) / wide) ** 2)));
    // Long soft folds in the bark that wander a little on their way up.
    const fold = Math.sin(a * 17 + 0.9 * Math.sin(up * 4 + a * 3)) * 0.6 + 0.4 * Math.sin(a * 29 - up * 3 + 1.3 * Math.sin(a * 5));
    let r = 0.585 + 0.012 * Math.sin(a * 3 + 1) + 0.05 * h ** 2 + root * h ** 2.6 + 0.013 * fold * (1 - lip);
    let y = 0.47 * up;
    if (lip) {
      // A rounded edge that rolls over onto the wood.
      r -= 0.045 * (1 - Math.cos((lip * Math.PI) / 2));
      y += 0.03 * Math.sin((lip * Math.PI) / 2);
    }
    pos.push(Math.cos(a) * r, y - 0.02 * h, Math.sin(a) * r);
    c.copy(deep).lerp(light, 0.5 + 0.5 * fold).lerp(light, 0.35 * up).lerp(pale, sm(lip, 0.35, 1) * 0.85);
    // Moss: a soft skirt at the foot, higher up between the folds, and a cushion on one root.
    const m = sm(h + 0.05 * Math.sin(a * 7 + 2) + 0.045 * fold + 0.05 * Math.sin(a * 3), 0.76, 0.84);
    c.lerp(moss, Math.min(1, m) * 0.85).toArray(col, col.length);
    if (i < N && j < M) {
      const p = i * (M + 1) + j, q = p + M + 1;
      index.push(p, p + 1, q, q, p + 1, q + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const n = g.getAttribute('normal'), v = new THREE.Vector3(), w = new THREE.Vector3();
  for (let j = 0; j <= M; j++) {
    const k = N * (M + 1) + j;
    v.fromBufferAttribute(n, j).add(w.fromBufferAttribute(n, k)).normalize();
    n.setXYZ(j, v.x, v.y, v.z);
    n.setXYZ(k, v.x, v.y, v.z);
  }
  return g;
}

function canvas(size: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildStump(): THREE.Group {
  const group = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    group.add(o);
    return o;
  };
  const plain = (color: string, roughness = 0.6): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.4 });
  add(barkGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.3 }));
  // Fresh pale wood; only a hint of a grain.
  const wood = canvas(256, (g) => {
    g.fillStyle = '#f3d8ad';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#e3bd88';
    g.lineWidth = 2;
    for (const r of [106, 116]) {
      g.beginPath();
      g.arc(128, 128, r, 0, 7);
      g.stroke();
    }
  });
  add(new THREE.CircleGeometry(0.556, 56).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.75, envMapIntensity: 0.35 }), 0, 0.497, 0).castShadow = false;

  // The cloth: gingham with a scalloped white edge.
  const R = 0.5, SCALLOPS = 22;
  const edge = (a: number, r = R): number => r - 0.026 + 0.026 * Math.abs(Math.sin((a * SCALLOPS) / 2)) ** 0.7;
  const cloth = canvas(1024, (g) => {
    const at = (a: number, r: number): [number, number] => [512 + (Math.cos(a) * edge(a, r) * 512) / R, 512 + (Math.sin(a) * edge(a, r) * 512) / R];
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1024, 1024);
    g.save();
    g.beginPath();
    g.arc(512, 512, 436, 0, 7);
    g.clip();
    g.fillStyle = 'rgba(255,140,180,.38)';
    for (let i = 0; i < 1024; i += 104) {
      g.fillRect(i, 0, 52, 1024);
      g.fillRect(0, i, 1024, 52);
    }
    g.restore();
    g.strokeStyle = '#ff9dbf';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(512, 512, 438, 0, 7);
    g.stroke();
    g.lineWidth = 4;
    g.beginPath();
    for (let i = 0; i <= 720; i++) g.lineTo(...at((i / 720) * Math.PI * 2, R - 0.012));
    g.stroke();
  });
  {
    const N = SCALLOPS * 8, rings = [0, 0.45, 0.8, 0.95, 1], pos: number[] = [], uv: number[] = [], index: number[] = [];
    for (let k = 0; k < rings.length; k++) for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, r = edge(a) * rings[k]!;
      // Not ironed: the edge lifts a little here and there.
      const y = 0.004 + (rings[k]! > 0.9 ? 0.006 * (1 + Math.sin(a * 5 + 1) * Math.sin(a * 3)) * (rings[k]! - 0.8) * 5 : 0);
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uv.push(0.5 + (Math.cos(a) * r) / (2 * R), 0.5 - (Math.sin(a) * r) / (2 * R));
      if (i < N && k) {
        const p = (k - 1) * (N + 1) + i, q = p + N + 1;
        index.push(p, p + 1, q, q, p + 1, q + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    add(g, new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.85, envMapIntensity: 0.3, side: THREE.DoubleSide }), 0, 0.5, 0).castShadow = false;
  }

  // A small family of mushrooms by the roots.
  const cap = new THREE.LatheGeometry([[0, 0.066], [0.03, 0.062], [0.058, 0.043], [0.073, 0.014], [0.071, 0.002], [0.05, 0.006], [0, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  const stem = new THREE.LatheGeometry([[0.03, 0], [0.022, 0.03], [0.018, 0.08], [0.02, 0.11]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const rose = new THREE.MeshStandardMaterial({ color: '#ff8fb0', roughness: 0.4, envMapIntensity: 0.6, side: THREE.DoubleSide }), cream = plain('#fff4e2'), white = plain('#ffffff');
  for (const [a, r, s, lean] of [[0.98, 0.79, 1.25, 0.1], [1.17, 0.86, 0.85, -0.16], [0.8, 0.89, 0.66, 0.2]] as const) {
    const m = new THREE.Group();
    m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    m.scale.setScalar(s);
    m.rotation.z = lean;
    const parts: [THREE.BufferGeometry, THREE.Material, number, number, number, number][] = [[stem, cream, 0, 0, 0, 1], [cap, rose, 0, 0.1, 0, 1]];
    for (const [b, d, y] of [[1.2, 0.036, 0.157], [2.9, 0.046, 0.15], [4.9, 0.03, 0.16]] as const) parts.push([new THREE.SphereGeometry(0.0115, 10, 7).scale(1, 0.55, 1), white, Math.cos(b) * d, y, Math.sin(b) * d, 1]);
    for (const [g, mat, x, y, z] of parts) {
      const o = new THREE.Mesh(g, mat);
      o.position.set(x, y, z);
      o.castShadow = true;
      m.add(o);
    }
    group.add(m);
  }
  return group;
}

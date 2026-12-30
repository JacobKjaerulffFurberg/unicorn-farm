/** The parts that give a horse its face and its magic: eyes, smile, horn and wings. */
import * as THREE from 'three';
import { normalAt, onSurface, sdf } from './body';
import type { Breed } from './breeds';
import { coatMaterial } from './materials';

const SKULL: [number, number, number] = [0, 1.77, 0.74];
const EYE_W = 0.082, EYE_H = 0.118;

function eyeTexture([dark, light]: [string, string]): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1d1024';
  g.fillRect(0, 0, 256, 256);
  // Iris: deep at the top, lit from below, with fine rays.
  const iris = g.createLinearGradient(0, 30, 0, 236);
  iris.addColorStop(0, '#1d1024');
  iris.addColorStop(0.35, dark);
  iris.addColorStop(1, light);
  g.fillStyle = iris;
  g.beginPath();
  g.ellipse(128, 134, 104, 108, 0, 0, 7);
  g.fill();
  g.globalAlpha = 0.25;
  g.strokeStyle = '#ffffff';
  for (let i = 0; i < 40; i++) {
    const a = 0.25 + (i / 39) * 2.65;
    g.lineWidth = 1 + (i % 3);
    g.beginPath();
    g.moveTo(128 + Math.cos(a) * 52, 128 + Math.sin(a) * 60);
    g.lineTo(128 + Math.cos(a) * 92, 134 + Math.sin(a) * 98);
    g.stroke();
  }
  g.globalAlpha = 1;
  const pupil = g.createRadialGradient(128, 122, 20, 128, 122, 66);
  pupil.addColorStop(0.6, '#150b1c');
  pupil.addColorStop(1, 'rgba(21,11,28,0)');
  g.fillStyle = pupil;
  g.beginPath();
  g.ellipse(128, 122, 58, 66, 0, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function arc(from: number, to: number, w: number, h: number, r: number, lift = 0): THREE.TubeGeometry {
  const pts = Array.from({ length: 9 }, (_, i) => {
    const a = from + ((to - from) * i) / 8;
    return new THREE.Vector3(Math.cos(a) * w, Math.sin(a) * h + lift, 0.012 - 0.035 * Math.cos(a) ** 2);
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 6);
}

export interface Face {
  open: THREE.Object3D[];
  happy: THREE.Object3D[];
}

/** Everything on the head, in resting-pose coordinates (the caller moves it into the head bone). */
export function buildFace(breed: Breed, into: THREE.Group): Face {
  const face: Face = { open: [], happy: [] };
  const n = new THREE.Vector3();
  const eyeMap = eyeTexture(breed.eye);
  const eyeMat = new THREE.MeshStandardMaterial({ map: eyeMap, emissiveMap: eyeMap, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.12, envMapIntensity: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2a1526', roughness: 0.6 });
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const ball = new THREE.SphereGeometry(1, 28, 20);
  {
    const p = ball.getAttribute('position'), uv = ball.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) * 0.5, 0.5 + p.getY(i) * 0.5);
  }
  for (const side of [1, -1]) {
    const at = onSurface(SKULL, [0.74 * side, 0.1, 0.68]);
    normalAt(at.x, at.y, at.z, n);
    n.y *= 0.3;
    n.normalize();
    const eye = new THREE.Group();
    eye.position.copy(at).addScaledVector(n, -0.012);
    eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    eye.up.set(0, 1, 0);
    eye.lookAt(at.clone().addScaledVector(n, 1));

    const open = new THREE.Group();
    const globe = new THREE.Mesh(ball, eyeMat);
    globe.scale.set(EYE_W, EYE_H, 0.042);
    open.add(globe);
    // Sparkles sit at the same side in both eyes, as real light would.
    const glint = (x: number, y: number, r: number): void => {
      const g = new THREE.Mesh(ball, shine);
      const z = 0.042 * Math.sqrt(Math.max(0, 1 - (x / EYE_W) ** 2 - (y / EYE_H) ** 2));
      g.position.set(x, y, z);
      g.scale.set(r, r * 1.2, 0.005);
      open.add(g);
    };
    glint(0.026, 0.05, 0.023);
    glint(-0.03, -0.045, 0.011);
    glint(-0.012, 0.072, 0.008);
    open.add(new THREE.Mesh(arc(0.15, Math.PI - 0.15, EYE_W * 1.03, EYE_H * 1.03, 0.0095), dark));
    // Lashes at the outer corner. The eye's own x axis points forwards on one side, backwards on the other.
    const back = side > 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const a = 0.35 + i * 0.36;
      const lash = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.062 - i * 0.008, 6), dark);
      const cx = Math.cos(a) * back, sy = Math.sin(a);
      lash.position.set(cx * (EYE_W + 0.018), sy * (EYE_H + 0.014), 0.004);
      lash.rotation.z = -back * (Math.PI / 2 - a) * 0.95;
      open.add(lash);
    }
    const happy = new THREE.Group();
    happy.add(new THREE.Mesh(arc(0.12, Math.PI - 0.12, EYE_W * 1.02, EYE_H * 0.72, 0.0145, -0.05), dark));
    happy.position.z = 0.02;
    happy.visible = false;
    eye.add(open, happy);
    face.open.push(open);
    face.happy.push(happy);
    into.add(eye);

    const nostril = onSurface([0, 1.6, 1.12], [0.5 * side, 0.22, 1]);
    const hole = new THREE.Mesh(ball, new THREE.MeshStandardMaterial({ color: new THREE.Color(breed.muzzle).multiplyScalar(0.42), roughness: 0.9 }));
    normalAt(nostril.x, nostril.y, nostril.z, n);
    hole.position.copy(nostril).addScaledVector(n, -0.004);
    hole.lookAt(nostril.clone().add(n));
    hole.rotateZ(-0.5 * side);
    hole.scale.set(0.015, 0.024, 0.008);
    into.add(hole);
  }
  const smile = Array.from({ length: 9 }, (_, i) => {
    const x = (i / 8) * 2 - 1;
    const p = onSurface([0, 1.6, 1.1], [x * 0.95, -0.62 + 0.42 * x * x + 0.05 * Math.cos(x * 6), 1]);
    return p;
  });
  into.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(smile), 24, 0.0065, 6), new THREE.MeshStandardMaterial({ color: new THREE.Color(breed.muzzle).multiplyScalar(0.45), roughness: 0.9 })));
  if (breed.horn) into.add(buildHorn(breed.horn));
  return face;
}

/** A spiral of pearl and gold. */
function buildHorn([from, to]: [string, string]): THREE.Mesh {
  const R = 72, S = 28, len = 0.56, r0 = 0.068, turns = 5.5;
  const pos: number[] = [], col: number[] = [], index: number[] = [];
  const a = new THREE.Color(from), b = new THREE.Color(to), white = new THREE.Color('#ffffff'), c = new THREE.Color();
  for (let i = 0; i <= R; i++) {
    const t = i / R;
    for (let j = 0; j <= S; j++) {
      const th = (j / S) * Math.PI * 2;
      const ph = th * 2 - t * turns * Math.PI * 2;
      const groove = Math.abs(Math.sin(ph / 2)) ** 0.6;
      const r = r0 * (1 - t) ** 0.85 * (0.8 + 0.24 * groove) + 0.002;
      pos.push(Math.cos(th) * r, t * len, Math.sin(th) * r);
      c.copy(b).lerp(a, groove * 0.75 + 0.1).lerp(white, 0.45 * t + 0.1 * groove);
      col.push(c.r, c.g, c.b);
      if (i < R && j < S) {
        const p = i * (S + 1) + j, q = p + S + 1;
        index.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const horn = new THREE.Mesh(g, coatMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.25, envMapIntensity: 1.3, emissive: to, emissiveIntensity: 0.12, rim: '#ffffff', rimStrength: 0.5, rimPower: 2 }));
  const base = onSurface(SKULL, [0, 0.9, 0.5]);
  const lean = new THREE.Vector3(0, 0.86, 0.5).normalize();
  horn.position.copy(base).addScaledVector(lean, -0.035);
  horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), lean);
  horn.castShadow = true;
  return horn;
}

interface Feather {
  u: number;
  row: number;
  len: number;
  width: number;
}

/** One pair of wings that can fold along the flanks or open and beat. */
export class Wings {
  readonly group = new THREE.Group();
  private readonly feathers: Feather[] = [];
  private readonly sides: THREE.InstancedMesh[] = [];
  private readonly at = Wings.root();

  private static root(): THREE.Vector3 {
    const p = new THREE.Vector3(0.2, 1.12, 0.16);
    const n = new THREE.Vector3();
    for (let i = 0; i < 4; i++) p.addScaledVector(normalAt(p.x, p.y, p.z, n), 0.005 - sdf(p.x, p.y, p.z));
    return p;
  }

  constructor([inner, outer]: [string, string], rim: string) {
    for (const [row, count, l0, l1, w] of [[0, 9, 0.44, 0.68, 0.085], [1, 8, 0.3, 0.42, 0.085], [2, 7, 0.19, 0.25, 0.08], [3, 6, 0.12, 0.13, 0.075]] as const) {
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        this.feathers.push({ u, row, len: l0 + (l1 - l0) * Math.sin(u * 2.2), width: w });
      }
    }
    // A feather: a flat leaf with a soft point and a slight bow. Lies along +y, faces +z.
    const g = new THREE.SphereGeometry(1, 14, 12);
    const p = g.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) * 0.5 + 0.5;
      const w = 0.55 + 0.6 * Math.sin(Math.min(1, y * 1.25) * 1.9);
      p.setXYZ(i, p.getX(i) * w, y, p.getZ(i) * 0.016 - 0.09 * y * y);
      const shade = 0.86 + 0.14 * y + 0.05 * Math.cos(p.getX(i) * 9);
      col.fill(shade, i * 3, i * 3 + 3);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = coatMaterial({ vertexColors: true, roughness: 0.55, rim, rimStrength: 0.35, side: THREE.DoubleSide });
    const a = new THREE.Color(inner), b = new THREE.Color(outer), c = new THREE.Color();
    for (const side of [1, -1]) {
      const mesh = new THREE.InstancedMesh(g, mat, this.feathers.length);
      this.feathers.forEach((f, i) => mesh.setColorAt(i, c.copy(a).lerp(b, f.row === 0 ? 0.45 + 0.55 * f.u : f.row === 1 ? 0.28 * f.u + 0.1 : 0)));
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const holder = new THREE.Group();
      holder.scale.x = side;
      holder.add(mesh);
      mesh.position.copy(this.at);
      mesh.scale.setScalar(1.32);
      this.group.add(holder);
      this.sides.push(mesh);
    }
    this.pose(0, 0);
  }

  /** `open` 0 folded … 1 spread; `flap` in radians, up is positive. */
  pose(open: number, flap: number): void {
    const o = open * open * (3 - 2 * open);
    const p = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), up = new THREE.Vector3(), across = new THREE.Vector3();
    const m = new THREE.Matrix4(), scale = new THREE.Matrix4();
    this.feathers.forEach((f, i) => {
      const { u, row } = f;
      // Spread: along an arched arm, fanning from straight back to straight out; the tip bends with the beat.
      const bend = flap * (0.7 + 0.6 * u);
      const reach = 0.06 + 0.66 * u;
      p.set(reach * Math.cos(bend), reach * Math.sin(bend) + 0.13 * Math.sin(u * 2.6) + 0.013 * row, 0.03 + 0.09 * Math.sin(u * 2.8) - 0.03 * (3 - row));
      const beta = 0.12 + 1.3 * u ** 1.25;
      d.set(Math.sin(beta) * Math.cos(bend), Math.sin(beta) * Math.sin(bend) + 0.05, -Math.cos(beta));
      up.set(-Math.sin(bend), Math.cos(bend), 0);
      // Folded: stacked along the flank, tips pointing back and a little up.
      q.set(0.075 + 0.014 * row + 0.03 * Math.sin(u * 3), 0.1 - 0.2 * u, 0.06 - 0.12 * u + 0.012 * row);
      e.set(0.1 - 0.12 * u, 0.12 - 0.42 * u, -1);
      p.lerpVectors(q, p, o);
      d.lerpVectors(e, d, o).normalize();
      up.lerpVectors(across.set(1, 0.35, 0.1), up, o);
      across.crossVectors(d, up).normalize();
      up.crossVectors(across, d);
      m.makeBasis(across, d, up).setPosition(p);
      m.multiply(scale.makeScale(f.width * (0.8 + 0.25 * o), f.len * (0.82 + 0.18 * o), 1));
      for (const s of this.sides) s.setMatrixAt(i, m);
    });
    for (const s of this.sides) s.instanceMatrix.needsUpdate = true;
  }
}

/** The parts that give a horse its face and its magic: eyes, smile, horn and wings. */
import * as THREE from 'three';
import { normalAt, onSurface, sdf, type V3 } from './body';
import type { Breed } from './breeds';
import { coatMaterial } from './materials';

const SKULL: [number, number, number] = [0, 1.77, 0.74];
const EYE_W = 0.09, EYE_H = 0.124;

/** The whole eye in one picture: white, iris, pupil, the shade under the lid, and the light in it. */
function eyeTexture([dark, light]: [string, string]): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const oval = (x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, turn = 0): void => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, 7);
    g.fill();
  };
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 512, 512);
  const ink = '#1c0f26', cx = 256, cy = 272, rx = 226, ry = 232;
  // A dark edge, then colour that glows from below, like light falling through glass.
  oval(cx, cy, rx, ry, ink);
  const deep = new THREE.Color(dark), glow = new THREE.Color(light);
  const mix = (t: number, k = 1): string => `#${deep.clone().lerp(glow, t).multiplyScalar(k).getHexString()}`;
  const iris = g.createLinearGradient(0, cy - ry, 0, cy + ry);
  iris.addColorStop(0, mix(0, 0.45));
  iris.addColorStop(0.42, mix(0.12));
  iris.addColorStop(0.75, mix(0.75));
  iris.addColorStop(1, mix(1));
  oval(cx, cy, rx - 15, ry - 15, iris);
  const pool = g.createRadialGradient(cx, cy + 118, 8, cx, cy + 118, 128);
  pool.addColorStop(0, `#${glow.clone().lerp(new THREE.Color('#ffffff'), 0.55).getHexString()}`);
  pool.addColorStop(1, `#${glow.getHexString()}00`);
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, rx - 15, ry - 15, 0, 0, 7);
  g.clip();
  oval(cx, cy + 118, 170, 110, pool);
  g.restore();
  oval(cx, cy - 8, 108, 122, ink);
  // The lid's shade over the top.
  const shade = g.createLinearGradient(0, 0, 0, 190);
  shade.addColorStop(0, '#1c0f26e6');
  shade.addColorStop(0.45, '#2a16407a');
  shade.addColorStop(1, '#2a164000');
  g.fillStyle = shade;
  g.fillRect(0, 0, 512, 190);
  // The same light in both eyes: a window, its echo, and a sparkle.
  oval(338, 158, 58, 66, '#ffffff', 0.35);
  oval(170, 372, 28, 32, '#ffffffd9', 0.35);
  oval(236, 122, 17, 19, '#ffffffe6');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A line as if drawn with a soft brush: `r` gives its thickness along the way, 0–1. */
function stroke(points: V3[], r: (s: number) => number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const N = 26, R = 8;
  const g = new THREE.TubeGeometry(curve, N, 1, R);
  const p = g.getAttribute('position'), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    curve.getPointAt(i / N, c);
    for (let j = 0; j <= R; j++) {
      const k = i * (R + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r(i / N)).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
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
  /** Closed: blinking, or asleep. */
  shut: THREE.Object3D[];
  /** The painted smile, out of the way when the mouth opens. */
  smile?: THREE.Object3D;
}

/** Everything on the head, in resting-pose coordinates (the caller moves it into the head bone). */
export function buildFace(breed: Breed, into: THREE.Group): Face {
  const face: Face = { open: [], happy: [], shut: [] };
  const n = new THREE.Vector3();
  const eyeMap = eyeTexture(breed.eye);
  const eyeMat = new THREE.MeshStandardMaterial({ map: eyeMap, emissiveMap: eyeMap, emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.16, envMapIntensity: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2a1526', roughness: 0.6 });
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
    // One soft line along the upper lid, thickening outwards into a flick, and two lashes.
    // The eye's own x axis points backwards on one side, forwards on the other.
    const back = side;
    const rim = (a: number, k = 1.02): V3 => [Math.cos(a) * EYE_W * k * back, Math.sin(a) * EYE_H * k, 0.016 - 0.034 * Math.cos(a) ** 2 * k];
    open.add(new THREE.Mesh(stroke([rim(2.95), rim(2.5), rim(2), rim(1.5), rim(1), rim(0.55), rim(0.3, 1.1), [EYE_W * 1.4 * back, EYE_H * 0.52, -0.018]], (s) => (s < 0.72 ? 0.0015 + 0.0135 * (s / 0.72) ** 1.3 : 0.0155 * (1 - ((s - 0.72) / 0.28) ** 1.4) + 0.0008)), dark));
    for (const [a, long] of [[0.72, 1.36], [1.05, 1.27]] as const) open.add(new THREE.Mesh(stroke([rim(a), rim(a - 0.03, 1 + (long - 1) * 0.6), rim(a - 0.12, long)], (s) => 0.0095 * (1 - s) + 0.0008), dark));
    const happy = new THREE.Group();
    happy.add(new THREE.Mesh(arc(0.12, Math.PI - 0.12, EYE_W * 1.02, EYE_H * 0.72, 0.0145, -0.05), dark));
    happy.position.z = 0.02;
    happy.visible = false;
    // Shut: the same curve the other way up, lashes resting on the cheek.
    const shut = new THREE.Group();
    const low = (a: number, k = 1): V3 => [Math.cos(a) * EYE_W * k * back, -Math.sin(a) * EYE_H * 0.42 * k - 0.02, 0.016 - 0.034 * Math.cos(a) ** 2 * k];
    shut.add(new THREE.Mesh(stroke([low(3.02), low(2.4), low(1.6), low(0.9), low(0.3), [EYE_W * 1.2 * back, -0.012, -0.024]], (s) => 0.004 + 0.0085 * Math.sin(Math.min(1, s * 1.15) * Math.PI) ** 0.7), dark));
    for (const a of [0.55, 1.0]) shut.add(new THREE.Mesh(stroke([low(a), low(a - 0.06, 1.18), low(a - 0.17, 1.36)], (s) => 0.0075 * (1 - s) + 0.001), dark));
    shut.position.z = 0.012;
    shut.visible = false;
    eye.add(open, happy, shut);
    face.open.push(open);
    face.happy.push(happy);
    face.shut.push(shut);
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
  face.smile = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(smile), 24, 0.0065, 6), new THREE.MeshStandardMaterial({ color: new THREE.Color(breed.muzzle).multiplyScalar(0.45), roughness: 0.9 }));
  into.add(face.smile);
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

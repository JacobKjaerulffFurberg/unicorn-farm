/** Everything you can put on a softice, standing ready on a little wooden stand: touch it to use it. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { snackGeometry } from './snacks';
import { fluffGeometry, starGeometry, waferGeometry, type TreatId } from './softice';

/** Its width in its own measure, and how tall it looks next to that. */
export const WIDE = 2.9, TALL = 0.5;
const FUN = ['#ff4f8b', '#ffc01f', '#3fa9f5', '#3fc98a', '#9466ea', '#ff8a3d', '#ffffff'];
const PLACES: [TreatId, number, number][] = [
  ['sauce', -0.95, 1], ['fluff', 0, 1], ['wafer', 0.95, 1],
  ['sprinkles', -0.95, 0], ['stars', 0, 0], ['raspberry', 0.95, 0],
];
const FRONT = 0.12, BACK = 0.6;
interface Item { id: TreatId; group: THREE.Group; home: THREE.Vector3; mid: THREE.Vector3; hop: number; up: number }

function heart(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.1).bezierCurveTo(-0.2, 0.02, -0.1, 0.16, 0, 0.07).bezierCurveTo(0.1, 0.16, 0.2, 0.02, 0, -0.1);
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2 });
}

export class Stand {
  readonly group = new THREE.Group();
  /** What a finger is on right now. */
  held: TreatId | null = null;
  private readonly items: Item[] = [];
  private time = 0;

  constructor(wood: THREE.Texture) {
    const plank = new THREE.MeshStandardMaterial({ map: wood, color: '#fff1dc', roughness: 0.6 });
    const enamel = (color: string): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.14, envMapIntensity: 0.8, side: THREE.DoubleSide });
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, into: THREE.Object3D): THREE.Mesh => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      into.add(o);
      return o;
    };
    put(new RoundedBoxGeometry(WIDE, FRONT, 1.75, 4, 0.05), plank, 0, FRONT / 2, 0, this.group);
    put(new RoundedBoxGeometry(WIDE - 0.06, BACK - 0.02, 0.86, 4, 0.05), plank, 0, BACK / 2 + 0.01, -0.43, this.group);

    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    /** A heap in a bowl; only the outside of it is really there. */
    const heap = (into: THREE.Object3D, g: THREE.BufferGeometry, n: number, colors: string[], under: string, dome: number, flat = false): void => {
      put(new THREE.SphereGeometry(0.36, 28, 10, 0, 6.2832, 0, Math.PI / 2).scale(1, dome / 0.36, 1), new THREE.MeshStandardMaterial({ color: under, roughness: 0.8 }), 0, 0.27, 0, into);
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.3, envMapIntensity: 0.8, vertexColors: !!g.getAttribute('color') }), n);
      for (let i = 0; i < n; i++) {
        const d = 0.365 * Math.sqrt((i + 0.5) / n), a = i * 2.39996;
        v.set(Math.cos(a) * d, 0.275 + dome * Math.sqrt(1 - (d / 0.37) ** 2), Math.sin(a) * d);
        if (flat) q.setFromEuler(new THREE.Euler(Math.sin(a) * d * 2.4 + (Math.random() - 0.5) * 0.7, Math.random() * 6, -Math.cos(a) * d * 2.4 + (Math.random() - 0.5) * 0.7));
        else q.random();
        mesh.setMatrixAt(i, m4.compose(v, q, one));
        mesh.setColorAt(i, c.set(colors[Math.floor(Math.random() * colors.length)]!));
      }
      mesh.castShadow = mesh.receiveShadow = true;
      into.add(mesh);
    };
    const bowl = new THREE.LatheGeometry([[0, 0], [0.19, 0], [0.22, 0.03], [0.35, 0.15], [0.415, 0.31], [0.4, 0.325], [0.38, 0.31], [0.32, 0.17], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
    const make: Record<TreatId, (g: THREE.Group) => void> = {
      sauce: (g) => {
        const body = [[0, 0], [0.25, 0], [0.29, 0.04], [0.29, 0.4], [0.25, 0.5], [0.13, 0.56], [0.12, 0.6]].map(([x, y]) => new THREE.Vector2(x, y));
        put(new THREE.LatheGeometry(body, 40), enamel('#6b3218'), 0, 0, 0, g);
        put(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 32), enamel('#ffcf73'), 0, 0.62, 0, g);
        put(new THREE.CylinderGeometry(0.03, 0.1, 0.22, 24), enamel('#ffcf73'), 0, 0.77, 0, g);
        put(heart(), enamel('#fff0d2'), 0, 0.24, 0.285, g);
      },
      fluff: (g) => {
        put(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.24, 0.04], [0.43, 0.08], [0.43, 0.1], [0.22, 0.07], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)), 48), enamel('#ffffff'), 0, 0, 0, g);
        const look = fluffGeometry().scale(1.55, 1.55, 1.55), choc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, envMapIntensity: 0.8 });
        for (const [x, y, z] of [[-0.21, 0.1, 0.05], [0.21, 0.1, 0.05], [0, 0.1, -0.16], [0, 0.36, 0.02]] as const) put(look, choc, x, y, z, g).rotation.y = x * 9;
      },
      wafer: (g) => {
        put(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.22, 0.03], [0.27, 0.4], [0.25, 0.4], [0.2, 0.04], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 40), enamel('#7cc4f2'), 0, 0, 0, g);
        const look = waferGeometry().scale(1.45, 1.05, 1.45), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9 + 0.3, r = i ? 0.15 : 0;
          const w = put(look, m, Math.cos(a) * r, 0.2 + 0.03 * (i % 3), Math.sin(a) * r, g);
          w.rotation.set(Math.sin(a) * r * 1.1, 0, -Math.cos(a) * r * 1.1);
        }
      },
      sprinkles: (g) => {
        put(bowl, enamel('#ffb3cb'), 0, 0, 0, g);
        heap(g, new THREE.CapsuleGeometry(0.024, 0.085, 3, 8).rotateX(Math.PI / 2), 330, FUN, '#e98fb0', 0.17, true);
      },
      stars: (g) => {
        put(bowl, enamel('#fff6e8'), 0, 0, 0, g);
        heap(g, starGeometry().scale(3.1, 3.1, 3.1), 62, ['#ffc01f', '#ffd54f', '#ff7fb0', '#6fbcf2', '#ffc01f'], '#f7c94a', 0.17, true);
      },
      raspberry: (g) => {
        put(bowl, enamel('#9fdcc4'), 0, 0, 0, g);
const berry = snackGeometry('raspberry').clone().center();
        berry.computeBoundingBox();
        const size = berry.boundingBox!.getSize(new THREE.Vector3());
        berry.scale(0.25 / size.x, 0.25 / size.x, 0.25 / size.x);
        const red = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, envMapIntensity: 0.8 });
        // Seven round the edge, three on top of those: each one a berry you could pick.
        for (let i = 0; i < 10; i++) {
          const a = i < 7 ? (i / 7) * 6.2832 + 0.22 : (i / 3) * 6.2832 + 0.5, d = i < 7 ? 0.27 : 0.13;
          put(berry, red, Math.cos(a) * d, i < 7 ? 0.35 : 0.5, Math.sin(a) * d, g).rotation.set(Math.sin(a) * d * 2, a * 3, -Math.cos(a) * d * 2);
        }
      },
    };
    for (const [id, x, back] of PLACES) {
      const group = new THREE.Group(), home = new THREE.Vector3(x, back ? BACK : FRONT, back ? -0.42 : 0.44);
      make[id](group);
      group.position.copy(home);
      this.group.add(group);
      this.items.push({ id, group, home, mid: home.clone().add(new THREE.Vector3(0, back ? 0.36 : 0.22, 0)), hop: 0, up: 0 });
    }
  }

  /** Where an item is on the screen, −1…1. */
  where(id: TreatId, camera: THREE.Camera): THREE.Vector3 {
    this.group.updateWorldMatrix(true, false);
    return this.group.localToWorld(this.items.find((i) => i.id === id)!.mid.clone()).project(camera);
  }
  /** The item under a finger. Small fingers miss: anywhere on the stand is the nearest thing on it. */
  under(at: THREE.Vector2, camera: THREE.PerspectiveCamera): TreatId | null {
    let best: TreatId | null = null, near = 1;
    const l = this.where('sprinkles', camera), r = this.where('raspberry', camera), cell = Math.abs(r.x - l.x) / 2;
    for (const i of this.items) {
      const p = this.where(i.id, camera);
      const d = Math.max(Math.abs(at.x - p.x) / (cell * 0.56), Math.abs(at.y - p.y) / (cell * camera.aspect * 0.52));
      if (d < near) {
        near = d;
        best = i.id;
      }
    }
    return best;
  }
  /** It jumps up to say it has been touched. */
  press(id: TreatId | null): void {
    this.held = id;
    const i = this.items.find((x) => x.id === id);
    if (i) i.hop = 1;
  }
  update(dt: number): void {
    this.time += dt;
    const k = 1 - Math.exp(-dt * 16);
    for (const i of this.items) {
      const on = this.held === i.id;
      i.hop = Math.max(0, i.hop - dt * 3.2);
      i.up += ((on ? 1 : 0) - i.up) * k;
      i.group.position.y = i.home.y + 0.13 * i.up + 0.12 * Math.sin(i.hop * Math.PI);
      i.group.rotation.z = i.up * 0.1 * Math.sin(this.time * 17);
      i.group.scale.setScalar(1 + 0.09 * i.up);
    }
  }
}

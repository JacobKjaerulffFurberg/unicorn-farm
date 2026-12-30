/** The softice machine: hold to pour, then the cone comes forward and turns while you decorate it. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { woodTexture } from './kitchen';
import { snackGeometry } from './snacks';
import { FLAVOURS, FOOT, CONE, GIANT, Softice, waffle, type FlavourId, type TreatId } from './softice';

const NOZZLE = 2.62;
const ENOUGH = 0.3;

function wallTexture(): THREE.Texture {
  // Shiny tiles, as in an old ice cream shop.
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8fd0cc';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
    const X = x * 128 + (y % 2) * 64 + 3, Y = y * 64 + 3;
    const s = g.createLinearGradient(X, Y, X + 40, Y + 58);
    const l = 86 + ((x * 7 + y * 13 + 40) % 5) * 0.8;
    s.addColorStop(0, `hsl(172 48% ${l + 5}%)`);
    s.addColorStop(1, `hsl(174 42% ${l - 4}%)`);
    g.fillStyle = s;
    g.beginPath();
    g.roundRect(X, Y, 122, 58, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function faceTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const x = 256 + s * 128;
    const b = g.createRadialGradient(x + s * 46, 168, 4, x + s * 46, 168, 44);
    b.addColorStop(0, 'rgba(255,110,150,.6)');
    b.addColorStop(1, 'rgba(255,110,150,0)');
    g.fillStyle = b;
    g.fillRect(x + s * 46 - 50, 110, 100, 110);
    g.strokeStyle = '#4a2350';
    g.lineWidth = 11;
    g.beginPath();
    g.arc(x, 84, 42, 0.35, Math.PI - 0.35);
    g.stroke();
    g.lineWidth = 8;
    for (const a of [0.45, 0.85, 1.25]) {
      const t = s > 0 ? a : Math.PI - a;
      g.beginPath();
      g.moveTo(x + Math.cos(t) * 44, 84 + Math.sin(t) * 44);
      g.lineTo(x + Math.cos(t) * 64, 84 + Math.sin(t) * 64);
      g.stroke();
    }
  }
  g.strokeStyle = '#4a2350';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(256, 138, 34, 0.45, Math.PI - 0.45);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function hornGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0, 0.17, 0.78, 40, 60), p = g.getAttribute('position'), col: number[] = [];
  const a = new THREE.Color('#ffd98a'), b = new THREE.Color('#ff9ec4'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wave = Math.sin(Math.atan2(z, x) + y * 24);
    const k = 1 + 0.09 * wave;
    p.setXYZ(i, x * k, y, z * k);
    c.copy(a).lerp(b, y / 0.78 + 0.5 - 0.25 * wave).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export class Parlor {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(27, 1, 0.1, 40);
  ice = new Softice();
  flavour: FlavourId = 'vanilla';
  stage: 'pour' | 'top' = 'pour';
  onLand?: (heavy: boolean) => void;
  /** The swirl is finished, or a topping was chosen: time to decorate. */
  onStage?: (stage: 'pour' | 'top') => void;
  private holding = false;
  private using: TreatId | null = null;
  private wait = 0;
  /** Pressed, but nothing has come out yet; and let go of in the meantime. */
  private fresher = false;
  private last = false;
  private spin = 0;
  private pushed = 0.75;
  private forward = 0;
  private full = 0;
  private flowing = 0;
  private sauce = 0;
  private readonly stream: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly drip: THREE.Mesh;
  private readonly lever = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly neck: THREE.Mesh;
  private readonly plate: THREE.Mesh;
  /** How far the neck is stretched. */
  private raise = 0;
  private readonly lift: THREE.Mesh;
  private view = { width: 1, height: 1, free: [0, 1] as [number, number] };

  constructor(env: THREE.Texture) {
    const s = this.scene;
    s.environment = env;
    s.environmentIntensity = 0.62;
    s.background = new THREE.Color('#d7f0ec');
    s.add(new THREE.HemisphereLight('#fff3ec', '#d8a58c', 0.95));
    const sun = new THREE.DirectionalLight('#ffeacb', 2.3);
    sun.position.set(-3.2, 6.2, 5.2);
    sun.target.position.set(0, 1.4, 0.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 3.4, bottom: -2.6, near: 1, far: 14 });
    s.add(sun, sun.target);

    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, into: THREE.Object3D = s): THREE.Mesh => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      into.add(mesh);
      return mesh;
    };
    const tiles = wallTexture();
    tiles.repeat.set(3.4, 3.4);
    put(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.35, envMapIntensity: 0.5 }), 0, 4, -2).castShadow = false;
    const wood = woodTexture('#eec08c', '#b07a44', 1);
    const counter = put(new RoundedBoxGeometry(16, 0.4, 9, 4, 0.1), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 }), 0, -0.2, 2.5);
    counter.castShadow = false;

    const enamel = (color: string): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.14, envMapIntensity: 0.8 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#f2f6fb', metalness: 0.95, roughness: 0.16, envMapIntensity: 1.5 });
    const pink = enamel('#ffb3cb'), white = enamel('#fff6f2'), gold = new THREE.MeshStandardMaterial({ color: '#ffcf73', metalness: 0.7, roughness: 0.25, envMapIntensity: 1.2 });
    this.dress(put, enamel);
    // The machine: a unicorn with a nozzle for a snout.
    // Its neck can stretch, for very big ice creams.
    put(new RoundedBoxGeometry(1.9, 3.4, 0.9, 6, 0.24), pink, 0, 1.7, -1.15);
    this.neck = put(new RoundedBoxGeometry(1.9, 3.4, 0.9, 6, 0.24), pink, 0, 1.7, -1.15);
    this.plate = put(new RoundedBoxGeometry(1.5, 2.35, 0.1, 4, 0.05).translate(0, 1.175, 0), chrome, 0, 0.225, -0.69);
    const head = this.head;
    s.add(head);
    put(new RoundedBoxGeometry(2.16, 1.16, 1.72, 8, 0.36), white, 0, 3.62, -0.72, head);
    put(new RoundedBoxGeometry(2.2, 0.16, 1.76, 4, 0.08), gold, 0, 3.12, -0.72, head);
    const face = put(new THREE.PlaneGeometry(1.72, 0.86), new THREE.MeshStandardMaterial({ map: faceTexture(), transparent: true, roughness: 0.5 }), 0, 3.64, 0.146, head);
    face.castShadow = false;
    put(hornGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.2, envMapIntensity: 1.2 }), 0, 4.5, -0.5, head).rotation.x = 0.14;
    for (const k of [-1, 1]) {
      const ear = put(new THREE.SphereGeometry(0.2, 20, 14).scale(0.85, 1.7, 0.5), white, k * 0.72, 4.26, -0.55, head);
      ear.rotation.z = -k * 0.24;
      const inner = put(new THREE.SphereGeometry(0.12, 16, 12).scale(0.8, 1.8, 0.4), pink, k * 0.72, 4.24, -0.475, head);
      inner.rotation.z = -k * 0.24;
      // A lick of mane on either side of the horn.
      ['#ff7fa8', '#ffc65a', '#7cc4f2'].forEach((c, i) => {
        const l = put(new THREE.SphereGeometry(0.17, 18, 12).scale(0.8, 0.62, 1.5), enamel(c), k * (0.2 + i * 0.15), 4.2 - i * 0.05, -0.42 - i * 0.05, head);
        l.rotation.z = -k * 0.4;
      });
    }
    // Snout, nozzle and lever.
    put(new THREE.CylinderGeometry(0.33, 0.27, 0.24, 40), chrome, 0, 2.95, 0, head);
    put(new THREE.CylinderGeometry(0.2, 0.15, 0.24, 7 * 4), chrome, 0, NOZZLE + 0.11, 0, head);
    this.lever.position.set(0, 2.98, 0.24);
    put(new THREE.CylinderGeometry(0.03, 0.036, 0.52, 14).rotateX(1.25).translate(0, 0.08, 0.24), chrome, 0, 0, 0, this.lever);
    put(new THREE.SphereGeometry(0.115, 26, 18), enamel('#ff4f7f'), 0, 0.17, 0.5, this.lever);
    head.add(this.lever);
    // The plate that sinks as the swirl grows.
    this.lift = put(new THREE.CylinderGeometry(0.1, 0.1, 1, 28), chrome, 0, 0, 0);
    put(new THREE.CylinderGeometry(0.62, 0.68, 0.07, 48), chrome, 0, 0.035, 0);

    const N = 7, SIDES = N * 6, pos: number[] = [], nor: number[] = [], index: number[] = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < SIDES; j++) {
      const f = (j / SIDES) * 6.2832, r = 1 + 0.13 * Math.cos(N * f), d = (-0.13 * N * Math.sin(N * f)) / r;
      pos.push(Math.cos(f) * r, -i, Math.sin(f) * r);
      nor.push(Math.cos(f) + d * Math.sin(f), 0, Math.sin(f) - d * Math.cos(f));
      if (!i) index.push(j, (j + 1) % SIDES, j + SIDES, (j + 1) % SIDES, ((j + 1) % SIDES) + SIDES, j + SIDES);
    }
    const rope = new THREE.BufferGeometry();
    rope.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rope.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    rope.setIndex(index);
    this.stream = new THREE.Mesh(rope, new THREE.MeshStandardMaterial({ roughness: 0.5, envMapIntensity: 0.75, side: THREE.DoubleSide }));
    this.stream.castShadow = true;
    this.stream.position.set(0, NOZZLE, 0);
    this.stream.visible = false;
    s.add(this.stream);
    this.drip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.017, 1, 14).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#4a1f10', roughness: 0.16 }));
    this.drip.visible = false;
    s.add(this.drip);
    s.add(this.ice.group);
  }

  /** An ice cream shop has more in it than a machine: jars, berries, spare cones, lights. */
  private dress(put: (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => THREE.Mesh, enamel: (c: string) => THREE.Material): void {
    const s = this.scene, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false });
    const fill = (g: THREE.BufferGeometry, n: number, x: number, y: number, z: number, r: number, h: number, colors: string[], dome = 0): void => {
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.3, envMapIntensity: 0.8, vertexColors: !!g.getAttribute('color') }), n);
      for (let i = 0; i < n; i++) {
        // Only the outside of a jar is worth filling.
        const a = i * 2.4, up = i / n, d = up > 0.75 ? r * Math.sqrt((1 - up) * 4) : r;
        v.set(x + Math.cos(a) * d, y + (up > 0.75 ? h + dome * (1 - (d / r) ** 2) : (up / 0.75) * h), z + Math.sin(a) * d);
        mesh.setMatrixAt(i, m4.compose(v, q.random(), one));
        mesh.setColorAt(i, c.set(colors[Math.floor(Math.random() * colors.length)]!));
      }
      s.add(mesh); // the soft shade below is shadow enough
    };
    const jar = (x: number, z: number, lid: string): void => {
      put(new THREE.CylinderGeometry(0.27, 0.25, 0.7, 36, 1, true), glass, x, 0.36, z).castShadow = false;
      put(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 36), glass, x, 0.012, z);
      put(new THREE.CylinderGeometry(0.29, 0.29, 0.09, 36), enamel(lid), x, 0.75, z);
      put(new THREE.SphereGeometry(0.065, 18, 12), enamel(lid), x, 0.83, z);
    };
    const candy = ['#ff4f8b', '#ffc01f', '#3fa9f5', '#3fc98a', '#9466ea', '#ff8a3d', '#ffffff'];
    fill(new THREE.SphereGeometry(0.048, 10, 8), 190, -1.4, 0.06, -0.5, 0.2, 0.46, candy);
    jar(-1.4, -0.5, '#7cc4f2');
    fill(new THREE.CapsuleGeometry(0.02, 0.07, 2, 6), 300, 1.42, 0.05, -0.75, 0.215, 0.42, candy);
    jar(1.42, -0.75, '#ffb3cb');
    // A bowl of raspberries, and a stack of cones waiting.
    const bowl = [[0.0, 0], [0.14, 0], [0.17, 0.03], [0.29, 0.15], [0.335, 0.27], [0.318, 0.27], [0.27, 0.16], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y));
    put(new THREE.LatheGeometry(bowl, 44), enamel('#ffffff'), 1.28, 0, 0.35);
    fill(snackGeometry('raspberry').clone().scale(1.7, 1.7, 1.7), 17, 1.28, 0.27, 0.35, 0.2, 0.02, ['#ffffff'], 0.13);
    const { map, bump } = waffle('cone', [0.14, 1.144], 2.05, 0.082);
    const wafer = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 5, roughness: 0.7, side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(0.03, 0.27, 0.68, 40, 1, true), wafer, -1.32, 0.36 + i * 0.085, 0.28);
    // Fairy lights.
    const bulbs = ['#ffd76a', '#ff9dbb', '#9fe0ff', '#c9f0a0'];
    const wire = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => new THREE.Vector3(-3 + i * 0.5, 4.62 - 0.26 * Math.abs(Math.sin((i / 4) * Math.PI)) - (i % 4 ? 0.08 : 0), -1.85)));
    put(new THREE.TubeGeometry(wire, 60, 0.009, 5), new THREE.MeshStandardMaterial({ color: '#5a7f7c' }), 0, 0, 0).castShadow = false;
    for (let i = 0; i < 17; i++) {
      const p = wire.getPointAt((i + 0.5) / 17), color = bulbs[i % 4]!;
      put(new THREE.SphereGeometry(0.06, 14, 10).scale(1, 1.25, 1), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.3 }), p.x, p.y - 0.08, p.z).castShadow = false;
    }
    // Soft shade where things stand.
    const dot = document.createElement('canvas');
    dot.width = dot.height = 64;
    const g = dot.getContext('2d')!, r = g.createRadialGradient(32, 32, 6, 32, 32, 32);
    r.addColorStop(0, 'rgba(70,30,10,.55)');
    r.addColorStop(1, 'rgba(70,30,10,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    const shade = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false });
    for (const [x, z, w, d] of [[-1.4, -0.5, 0.9, 0.9], [1.42, -0.75, 0.9, 0.9], [1.28, 0.35, 0.75, 0.75], [-1.32, 0.28, 0.85, 0.85], [0, -1.1, 3, 1.9]] as const) {
      const o = put(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), shade, x, 0.004, z);
      o.castShadow = o.receiveShadow = false;
    }
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2), shade);
    s.add(this.shade);
  }
  private shade!: THREE.Mesh;

  resize(width: number, height: number, free: [number, number]): void {
    this.view = { width, height, free };
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.aim(1);
  }
  private readonly eye = new THREE.Vector3(0, 2, 10);
  private readonly look = new THREE.Vector3(0, 2, 0);
  private aim(k: number): void {
    const { height, free } = this.view, c = this.camera, top = this.stage === 'top';
    // The whole machine first; closer as soon as something comes out of it.
    const [low, high, wide, z] = top ? [-0.12, Math.max(3.0, CONE + FOOT + this.ice.height + 0.8), 1.0, 1.25] : this.ice.poured || this.holding ? [0.16, 3.95 + this.raise, 0.9, 0] : [0.0, 4.9, 1.2, 0];
    const t = Math.tan((c.fov * Math.PI) / 360), room = Math.max(200, free[1] - free[0]);
    const dist = Math.max(wide / (t * c.aspect), (high - low) / 2 / (t * (room / height)));
    // The middle of the free part of the screen, not of the whole screen.
    const mid = (low + high) / 2 + (((free[0] + free[1]) / 2 - height / 2) / height) * 2 * t * dist;
    this.look.lerp(new THREE.Vector3(0, mid, z), k);
    this.eye.lerp(new THREE.Vector3(0, mid + dist * (top ? 0.2 : 0.07), z + dist), k);
    c.position.copy(this.eye);
    c.lookAt(this.look);
  }

  fresh(): void {
    this.ice.dispose();
    this.ice = new Softice();
    this.ice.onLand = (heavy) => this.onLand?.(heavy);
    this.scene.add(this.ice.group);
    this.holding = this.fresher = this.last = false;
    this.using = null;
    this.forward = this.full = this.flowing = 0;
    this.spin = 0;
    this.pushed = 0.75;
    this.raise = 0;
    this.go('pour');
    this.place(1);
    this.aim(1);
  }
  take(): Softice {
    this.ice.group.removeFromParent();
    this.ice.pouring = false;
    return this.ice;
  }
  private go(stage: 'pour' | 'top'): void {
    if (this.stage === stage) return;
    this.stage = stage;
    if (stage === 'top') this.spin = this.ice.group.rotation.y;
    this.onStage?.(stage);
  }
  get enough(): boolean {
    return this.ice.poured >= ENOUGH;
  }
  get canPour(): boolean {
    return this.ice.poured < GIANT && !this.ice.topped;
  }
  /** Is anything coming out right now? */
  get busy(): 'ice' | 'sauce' | null {
    return this.ice.pouring ? 'ice' : this.using === 'sauce' && this.stage === 'top' ? 'sauce' : null;
  }

  /** Finger down (or up) on the machine. */
  hold(on: boolean): void {
    this.holding = on && this.canPour && this.stage === 'pour';
  }
  pick(id: FlavourId, on: boolean): void {
    if (on) this.flavour = id;
    if (on && this.canPour) this.go('pour');
    this.hold(on);
  }
  /** A topping button goes down (or up). Down lets some fall at once; holding keeps it coming. */
  treat(id: TreatId | null): void {
    if (!id) {
      // A quick tap still gets its topping, even if the cone was on its way over.
      if (this.fresher) this.last = true;
      else this.using = null;
      return;
    }
    this.using = null;
    this.last = false;
    if (!this.enough) return;
    this.fresher = true;
    this.holding = false;
    this.go('top');
    this.using = id;
    this.wait = this.forward > 0.75 ? 0 : 0.42;
  }
  turn(dx: number): void {
    if (this.stage !== 'top') return;
    this.spin += dx * 0.011;
    this.pushed = THREE.MathUtils.clamp(dx * 0.5, -7, 7);
  }
  /** The ball on the lever, in the world. */
  get grip(): THREE.Vector3 {
    return this.lever.localToWorld(new THREE.Vector3(0, 0.17, 0.5));
  }
  /** Which side of the cone looks at the player. */
  private get facing(): number {
    return this.ice.group.rotation.y + Math.PI / 2;
  }

  private place(k: number): void {
    const g = this.ice.group, l = this.ice.landing(), f = this.forward * this.forward * (3 - 2 * this.forward);
    const y = NOZZLE + this.raise - 0.17 - l.y - (CONE + FOOT);
    const want = new THREE.Vector3(0, THREE.MathUtils.lerp(Math.max(0.1, y), 0.02, f), THREE.MathUtils.lerp(-l.r, 1.25, f));
    g.position.lerp(want, k);
    if (this.stage === 'pour') g.rotation.y = l.angle - Math.PI / 2;
    else g.rotation.y = this.spin;
    this.shade.position.set(g.position.x, 0.005, g.position.z);
    this.lift.visible = f < 0.9;
    const h = Math.max(0.02, g.position.y * (1 - f));
    this.lift.scale.y = h;
    this.lift.position.set(g.position.x, h / 2, g.position.z * (1 - f));
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 14), ice = this.ice;
    this.forward = THREE.MathUtils.clamp(this.forward + (this.stage === 'top' ? dt / 0.7 : -dt / 0.5), 0, 1);
    // The rope first falls to the cone, then starts to wind.
    const pour = this.holding && this.canPour && this.forward < 0.05;
    this.flowing = THREE.MathUtils.clamp(this.flowing + (pour ? dt / 0.16 : -dt / 0.13), 0, 1);
    ice.pouring = pour;
    if (pour && this.flowing >= 1) ice.pour(dt, this.flavour);
    if (ice.poured >= GIANT && this.stage === 'pour' && (this.full += dt) > 0.7) this.go('top');
    this.lever.rotation.x += ((pour ? 0.55 : 0) - this.lever.rotation.x) * k;

    if (this.stage === 'top') {
      this.pushed += (0.75 - this.pushed) * (1 - Math.exp(-dt * 1.6));
      this.spin += this.pushed * dt;
    }
    // The plate can only sink so far; then the neck grows.
    const need = this.stage === 'pour' ? Math.max(0, 0.27 + ice.landing().y + CONE + FOOT - NOZZLE) : this.raise;
    this.raise += (need - this.raise) * k;
    this.head.position.y = this.raise;
    this.neck.position.y = 1.7 + this.raise;
    this.plate.scale.y = 1 + this.raise / 2.35;
    this.stream.position.y = NOZZLE + this.raise;
    this.place(this.stage === 'pour' && this.forward <= 0 ? k : 1 - Math.exp(-dt * 9));
    // The stream hangs from the nozzle down to where it lands.
    const land = ice.group.position.y + CONE + FOOT + ice.landing().y;
    this.stream.visible = this.flowing > 0.01;
    if (this.stream.visible) {
      const thin = pour ? 1 : this.flowing;
      this.stream.scale.set(0.115 * thin, Math.max(0.02, (NOZZLE + this.raise - land) * (pour ? this.flowing : 1)), 0.115 * thin);
      const c = this.stream.material.color;
      if (this.flavour === 'rainbow') c.setHSL((ice.poured * 2.58 + 0.02) % 1, 0.92, 0.79);
      else c.set(FLAVOURS.find((f) => f.id === this.flavour)!.color);
    }

    // Toppings.
    this.wait -= dt;
    const ready = this.using && this.wait <= 0;
    this.sauce = THREE.MathUtils.clamp(this.sauce + (ready && this.using === 'sauce' ? dt / 0.12 : -dt / 0.12), 0, 1);
    if (ready && this.using === 'sauce') ice.drizzle(dt, this.facing);
    else if (ready && this.using) {
      const id = this.using as Exclude<TreatId, 'sauce'>;
      ice.add(id, this.facing, Math.round((id === 'sprinkles' ? 16 : 5) * Math.max(1, ice.poured)));
      // One berry per press, unless you keep holding.
      this.wait = id === 'sprinkles' ? 0.13 : id === 'stars' ? 0.2 : 0.55;
    }
    if (ready) {
      this.fresher = false;
      if (this.last && (this.using !== 'sauce' || this.wait < -0.25)) this.using = null;
    }
    this.drip.visible = this.sauce > 0.02;
    if (this.drip.visible) {
      const y = ice.group.position.y + CONE + FOOT + ice.height - 0.05;
      this.drip.position.set(ice.group.position.x + 0.012 * Math.sin(performance.now() / 90), y, ice.group.position.z);
      this.drip.scale.set(this.sauce, 4, this.sauce);
    }
    ice.update(dt);
    this.aim(1 - Math.exp(-dt * 5));
  }
}

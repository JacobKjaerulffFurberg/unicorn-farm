/** The kitchen table seen from above: a slice on a board, and your finger. */
import * as THREE from 'three';
import { HANDFUL, Bread, makeTopping, TOP, type ToppingId } from './bread';
import { D, W, inside } from './sim';
import { spreadById, type SpreadId } from './spreads';

export type Held = { kind: 'topping'; id: ToppingId } | { kind: 'spoon'; id: SpreadId };
export type Tool = { kind: 'finger' } | { kind: 'topping'; id: ToppingId };

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export function woodTexture(base: string, dark: string, planks: number): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);
  const w = 1024 / planks;
  for (let p = 0; p < planks; p++) {
    g.save();
    g.beginPath();
    g.rect(p * w, 0, w, 1024);
    g.clip();
    g.globalAlpha = rand(0, 0.16);
    g.fillStyle = Math.random() < 0.5 ? dark : '#fff';
    g.fillRect(p * w, 0, w, 1024);
    g.strokeStyle = dark;
    const kx = rand(0.2, 0.8) * w + p * w, ky = rand(100, 900);
    for (let i = -4; i < 60; i++) {
      g.globalAlpha = rand(0.06, 0.24);
      g.lineWidth = rand(0.8, 3.2);
      g.beginPath();
      const x0 = p * w + (i / 56) * w;
      for (let y = 0; y <= 1024; y += 24) {
        const d = x0 - kx, near = Math.exp(-(((y - ky) / 90) ** 2));
        const x = x0 + 7 * Math.sin(y / 170 + p * 5 + i * 0.03) + near * Math.sign(d) * 26 * Math.exp(-Math.abs(d) / 60);
        if (y) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    g.restore();
    if (planks > 1) {
      g.globalAlpha = 0.5;
      g.fillStyle = '#3a2415';
      g.fillRect(p * w - 1.5, 0, 3, 1024);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Kitchen {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  bread = new Bread();
  tool: Tool = { kind: 'finger' };
  onSpread?: (speed: number, loaded: boolean) => void;
  onTop?: () => void;
  onHit?: (speed: number) => void;
  private held: { what: Held; mesh: THREE.Object3D; to: THREE.Vector2 } | null = null;
  private last: THREE.Vector2 | null = null;
  private lastTop = new THREE.Vector2(99, 99);
  private slide = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP + 0.03));

  constructor(env: THREE.Texture) {
    const s = this.scene;
    s.environment = env;
    s.environmentIntensity = 0.5;
    s.background = new THREE.Color('#7fb0b0');
    s.add(new THREE.HemisphereLight('#fff6ea', '#c99a78', 0.85));
    const sun = new THREE.DirectionalLight('#ffe6c0', 2.7);
    sun.position.set(-2.6, 3.2, -2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 5;
    sun.shadow.normalBias = 0.01;
    Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.2, bottom: -2.2, near: 0.5, far: 9 });
    s.add(sun);

    const wood = woodTexture('#8fc0bd', '#4f8583', 9);
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(1, 1);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.75 }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.1;
    table.receiveShadow = true;
    s.add(table);

    // A round-cornered beech board with a hole to hang it by.
    const shape = new THREE.Shape();
    const w = 0.93, d = 1.16, r = 0.22;
    shape.moveTo(-w + r, -d).lineTo(w - r, -d).quadraticCurveTo(w, -d, w, -d + r).lineTo(w, d - r).quadraticCurveTo(w, d, w - r, d).lineTo(-w + r, d).quadraticCurveTo(-w, d, -w, d - r).lineTo(-w, -d + r).quadraticCurveTo(-w, -d, -w + r, -d);
    const hole = new THREE.Path();
    hole.absarc(0, 1.0, 0.055, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const bg = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 4 });
    const uv = bg.getAttribute('uv') as THREE.BufferAttribute, bp = bg.getAttribute('position');
    for (let i = 0; i < bp.count; i++) uv.setXY(i, bp.getX(i) / 2.3 + 0.5, bp.getY(i) / 2.5 + 0.5);
    bg.rotateX(-Math.PI / 2);
    const board = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: woodTexture('#e8b981', '#a8713c', 1), roughness: 0.6 }));
    board.position.y = -0.085;
    board.castShadow = board.receiveShadow = true;
    s.add(board);
    // Crumbs and seeds that got away.
    const crumbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#7a4c2c', roughness: 0.9 }), 46);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < 46; i++) {
      let x = 0, z = 0;
      do { x = rand(-0.9, 0.9); z = rand(-1.12, 1.12); } while (inside(x, z, -0.03) > 0);
      const k = rand(0.004, 0.013);
      m.compose(new THREE.Vector3(x, 0.004, z), q.random(), new THREE.Vector3(k, k * 0.7, k * 1.4));
      crumbs.setMatrixAt(i, m);
    }
    crumbs.castShadow = true;
    s.add(crumbs);
    s.add(this.bread.group);
  }

  /** `free`: the part of the screen that isn't under buttons, as [top, bottom] in px. */
  resize(width: number, height: number, free: [number, number]): void {
    const c = this.camera;
    c.aspect = width / height;
    const room = Math.max(200, free[1] - free[0]);
    const t = Math.tan((c.fov * Math.PI) / 360);
    // Fit the board into the free part, both ways.
    const dist = Math.max(2.02 / 2 / (t * c.aspect), 2.5 / 2 / (t * (room / height)));
    const shift = (((free[0] + free[1]) / 2 - height / 2) / height) * 2 * t * dist;
    c.position.set(0, dist * 0.985, dist * 0.17);
    c.lookAt(0, 0, 0);
    c.position.z += -shift;
    c.updateProjectionMatrix();
  }

  /** Handed over: there is nothing here to come back to. */
  private gone = true;
  /** Come back to what was being made. Returns false if that is a new slice. */
  open(): boolean {
    this.up();
    if (!this.gone && (Object.keys(this.bread.used).length || this.bread.toppings.length)) return true;
    this.fresh();
    return false;
  }
  /** A fresh slice slides in. */
  fresh(): void {
    this.gone = false;
    this.bread.dispose();
    this.bread = new Bread();
    this.listen();
    this.scene.add(this.bread.group);
    this.held?.mesh.removeFromParent();
    this.held = null;
    this.slide = 1;
    this.last = null;
  }
  private listen(): void {
    this.bread.physics.onHit = (v) => this.onHit?.(v);
  }
  /** Hand the finished slice over. */
  take(): Bread {
    this.bread.tidy();
    this.bread.group.removeFromParent();
    this.gone = true;
    return this.bread;
  }

  spoon(id: SpreadId): void {
    // First one in the middle, the next where it's barest.
    let best = [0, 0], bare = 9;
    if (Object.keys(this.bread.used).length) {
      for (let i = 0; i < 40; i++) {
        const x = rand(-0.42, 0.42), z = rand(-0.46, 0.46);
        const h = this.bread.sim.height(x, z) + 0.3 * this.bread.sim.height(x + 0.12, z) + 0.3 * this.bread.sim.height(x - 0.12, z);
        if (h < bare) { bare = h; best = [x, z]; }
      }
    }
    this.bread.dollop(id, best[0]!, best[1]!);
  }

  private hit(ndc: THREE.Vector2): THREE.Vector2 | null {
    this.ray.setFromCamera(ndc, this.camera);
    const p = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    return p ? new THREE.Vector2(p.x, p.z) : null;
  }
  private static clamp(p: THREE.Vector2): THREE.Vector2 {
    return new THREE.Vector2(THREE.MathUtils.clamp(p.x, -W / 2 + 0.03, W / 2 - 0.03), THREE.MathUtils.clamp(p.y, -D / 2 + 0.03, D / 2 - 0.03));
  }

  down(ndc: THREE.Vector2): void {
    const p = this.hit(ndc);
    if (!p) return;
    this.lastTop.set(99, 99);
    if (this.tool.kind === 'topping') this.sprinkle(p);
    else this.last = Kitchen.clamp(p);
  }
  move(ndc: THREE.Vector2): void {
    const p = this.hit(ndc);
    if (!p) return;
    if (this.tool.kind === 'topping') return this.sprinkle(p);
    const to = Kitchen.clamp(p);
    if (!this.last) this.last = to;
    const speed = this.last.distanceTo(to);
    this.bread.sim.stroke(this.last.x, this.last.y, to.x, to.y);
    if (speed > 0.001) this.bread.physics.push(to.x, to.y, THREE.MathUtils.clamp((to.x - this.last.x) * 40, -1.5, 1.5), THREE.MathUtils.clamp((to.y - this.last.y) * 40, -1.5, 1.5), 0.15);
    this.bread.refresh();
    this.last = to;
    if (speed > 0.002) this.onSpread?.(speed, this.bread.sim.carried > 0.0006);
  }
  up(): void {
    if (this.last) {
      this.bread.sim.lift(this.last.x, this.last.y);
      this.bread.refresh();
    }
    this.last = null;
  }
  private sprinkle(p: THREE.Vector2): void {
    if (this.tool.kind !== 'topping' || inside(p.x, p.y, -0.08) <= 0) return;
    const gap = { cucumber: 0.27, radish: 0.2, cress: 0.24, flower: 0.21, stars: 0.24, raspberry: 0.15, blueberry: 0.12, strawberry: 0.22, banana: 0.21, chocolate: 0.32 }[this.tool.id];
    if (p.distanceTo(this.lastTop) < gap) return;
    this.lastTop.copy(p);
    this.letGo(this.tool.id, p, 0.62);
  }
  private letGo(id: ToppingId, p: THREE.Vector2, height: number): void {
    if (this.bread.toppings.length >= 90) return;
    this.bread.drop(id, p.x, p.y, height);
    this.onTop?.();
  }

  /** Something dragged from the tray, hovering over the bread. */
  hover(what: Held, ndc: THREE.Vector2): void {
    const p = this.hit(ndc);
    if (!p) return;
    if (!this.held) {
      let mesh: THREE.Object3D;
      if (what.kind === 'topping') {
        mesh = new THREE.Group();
        for (let i = 0; i < (HANDFUL[what.id] ?? 1); i++) {
          const t = makeTopping(what.id);
          if (HANDFUL[what.id]) t.position.set(Math.cos(i * 1.05) * 0.1, 0, Math.sin(i * 1.05) * 0.1);
          mesh.add(t);
        }
      } else {
        const blob = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 18).scale(1, 0.55, 1), new THREE.MeshStandardMaterial({ color: spreadById(what.id).color, roughness: 0.45 }));
        blob.castShadow = true;
        mesh = blob;
      }
      this.held = { what, mesh, to: p };
      mesh.position.set(p.x, TOP + 0.42, p.y);
      this.scene.add(mesh);
    }
    this.held.to.copy(p);
  }
  /** Let go of it. Returns what landed on the bread, if anything. */
  release(): Held | null {
    const h = this.held;
    if (!h) return null;
    h.mesh.removeFromParent();
    this.held = null;
    const on = inside(h.to.x, h.to.y, h.what.kind === 'spoon' ? 0 : -0.08) > 0;
    if (!on) return null;
    if (h.what.kind === 'topping') this.letGo(h.what.id, h.to, 0.42);
    else this.bread.dollop(h.what.id, THREE.MathUtils.clamp(h.to.x, -0.5, 0.5), THREE.MathUtils.clamp(h.to.y, -0.56, 0.56));
    return h.what;
  }

  update(dt: number): void {
    this.slide = Math.max(0, this.slide - dt * 2.4);
    this.bread.group.position.x = 2.6 * this.slide ** 3;
    this.bread.group.rotation.y = 0.5 * this.slide ** 2;
    this.bread.update(dt);
    if (this.held) {
      const { mesh, to } = this.held;
      const k = 1 - Math.exp(-dt * 22);
      const dx = to.x - mesh.position.x, dz = to.y - mesh.position.z;
      mesh.position.x += dx * k;
      mesh.position.z += dz * k;
      // Leans into the movement, as if it hung from the fingertips.
      mesh.rotation.z += (THREE.MathUtils.clamp(dx * 5, -0.7, 0.7) - mesh.rotation.z) * k;
      mesh.rotation.x += (THREE.MathUtils.clamp(-dz * 5, -0.7, 0.7) - mesh.rotation.x) * k;
    }
  }
}

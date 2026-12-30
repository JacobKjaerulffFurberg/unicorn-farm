/** The hairbrush that follows the finger. */
import * as THREE from 'three';

export class Brush {
  readonly group = new THREE.Group();
  private readonly to = new THREE.Vector3();
  private lean = 0;

  constructor(scene: THREE.Scene) {
    const wood = new THREE.MeshStandardMaterial({ color: '#ff7fa8', roughness: 0.35 });
    const pad = new THREE.MeshStandardMaterial({ color: '#fff3e2', roughness: 0.7 });
    const pin = new THREE.MeshStandardMaterial({ color: '#8a5a46', roughness: 0.5 });
    const gold = new THREE.MeshStandardMaterial({ color: '#ffcf4d', roughness: 0.3 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): void => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      this.group.add(o);
    };
    // Its back is towards us (+z), the bristles towards the horse.
    add(new THREE.SphereGeometry(1, 28, 18).scale(0.135, 0.185, 0.042), wood, 0, 0, 0.05);
    add(new THREE.SphereGeometry(1, 24, 14).scale(0.112, 0.16, 0.03), pad, 0, 0, 0.025);
    add(new THREE.CapsuleGeometry(0.034, 0.26, 6, 14), wood, 0, -0.32, 0.05);
    add(new THREE.TorusGeometry(0.034, 0.01, 8, 20).rotateX(Math.PI / 2), gold, 0, -0.19, 0.05);
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.055);
    heart.bezierCurveTo(-0.1, 0.02, -0.045, 0.08, 0, 0.032);
    heart.bezierCurveTo(0.045, 0.08, 0.1, 0.02, 0, -0.055);
    add(new THREE.ExtrudeGeometry(heart, { depth: 0.006, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), gold, 0, 0.01, 0.088);
    const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.005, 0.004, 0.07, 5).rotateX(Math.PI / 2), pin, 45);
    const m = new THREE.Matrix4();
    let n = 0;
    for (let y = -4; y <= 4; y++) for (let x = -2; x <= 2; x++) pins.setMatrixAt(n++, m.makeTranslation(x * 0.038 * Math.sqrt(1 - (y / 5.4) ** 2), y * 0.033, -0.03));
    this.group.add(pins);
    this.group.visible = false;
    scene.add(this.group);
  }
  /** `side`: how fast it moves across the screen, for a little lean. */
  move(at: THREE.Vector3, camera: THREE.Camera, side: number, dt: number): void {
    this.to.copy(camera.position).sub(at).setLength(0.13).add(at);
    if (!this.group.visible) this.group.position.copy(this.to);
    this.group.visible = true;
    this.group.position.lerp(this.to, 1 - Math.exp(-dt * 28));
    this.lean += (THREE.MathUtils.clamp(-side * 0.35, -0.6, 0.6) - this.lean) * Math.min(1, dt * 10);
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateZ(this.lean - 0.18);
    this.group.rotateX(-0.22);
  }
  hide(): void {
    this.group.visible = false;
  }
}

/** The little brush from the polish bottle. */
export class PolishBrush {
  readonly group = new THREE.Group();
  private readonly tip = new THREE.MeshStandardMaterial({ roughness: 0.25 });
  private readonly to = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    const part = (g: THREE.BufferGeometry, m: THREE.Material, y: number): void => {
      const o = new THREE.Mesh(g, m);
      o.position.y = y;
      o.castShadow = true;
      this.group.add(o);
    };
    part(new THREE.CapsuleGeometry(0.026, 0.07, 6, 14), this.tip, 0.05);
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 10), new THREE.MeshStandardMaterial({ color: '#e8e2f2', roughness: 0.3 }), 0.13);
    part(new THREE.CylinderGeometry(0.03, 0.042, 0.26, 20), new THREE.MeshStandardMaterial({ color: '#4a2a5b', roughness: 0.3 }), 0.29);
    this.group.visible = false;
    scene.add(this.group);
  }
  move(at: THREE.Vector3, camera: THREE.Camera, color: string, dt: number): void {
    this.tip.color.set(color);
    this.to.copy(camera.position).sub(at).setLength(0.17).add(at);
    if (!this.group.visible) this.group.position.copy(this.to);
    this.group.visible = true;
    this.group.position.lerp(this.to, 1 - Math.exp(-dt * 30));
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateZ(-0.55);
    this.group.rotateX(0.35);
  }
  hide(): void {
    this.group.visible = false;
  }
}

/** A toothbrush a horse can be proud of, with a dab of striped toothpaste. */
export class Toothbrush {
  readonly group = new THREE.Group();
  private readonly paste: THREE.Mesh;
  private readonly to = new THREE.Vector3();
  private t = 0;
  constructor(scene: THREE.Scene) {
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      this.group.add(o);
      return o;
    };
    // The head is at the origin, bristles towards the teeth (-z), the handle hangs down.
    const soft = (color: string): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12 });
    const blue = soft('#3fbdf0'), white = soft('#ffffff'), pink = soft('#ff86b3');
    add(new THREE.CapsuleGeometry(0.0245, 0.052, 8, 22).scale(1, 1, 0.42), blue, 0, 0, 0.031);
    const curve = (...p: [number, number, number][]): THREE.CatmullRomCurve3 => new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q)));
    add(new THREE.TubeGeometry(curve([0, -0.03, 0.031], [0, -0.09, 0.034], [0, -0.17, 0.05], [0, -0.26, 0.061]), 20, 0.0125, 12), blue, 0, 0, 0);
    // A chubby grip with soft rings to hold on to, and a heart.
    add(new THREE.CapsuleGeometry(0.0245, 0.15, 8, 20), white, 0, -0.33, 0.061);
    add(new THREE.CapsuleGeometry(0.0262, 0.018, 8, 20), blue, 0, -0.258, 0.061);
    for (const y of [-0.375, -0.392, -0.409]) add(new THREE.TorusGeometry(0.0243, 0.0045, 8, 22).rotateX(Math.PI / 2), pink, 0, y, 0.061);
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.012);
    heart.bezierCurveTo(-0.022, 0.004, -0.01, 0.018, 0, 0.007);
    heart.bezierCurveTo(0.01, 0.018, 0.022, 0.004, 0, -0.012);
    add(new THREE.ExtrudeGeometry(heart, { depth: 0.002, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 8 }), pink, 0, -0.32, 0.0845);
    // Thick tufts, longer at both ends: a wave.
    const colors = ['#ff9cc0', '#ffffff', '#8fe6cb', '#ffffff', '#ff9cc0'].map((c) => new THREE.Color(c));
    const ROWS = 10, hair = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0044, 0.02, 3, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.55 }), ROWS * 5);
    const m = new THREE.Matrix4();
    for (let i = 0; i < ROWS * 5; i++) {
      const row = Math.floor(i / 5), x = (i % 5) - 2, end = Math.abs(row - (ROWS - 1) / 2) / ((ROWS - 1) / 2);
      hair.setMatrixAt(i, m.makeTranslation(x * 0.0084 * (end === 1 ? 0.72 : 1), (row - (ROWS - 1) / 2) * 0.0086, 0.013 - 0.004 * end ** 2));
      hair.setColorAt(i, colors[Math.floor(row / 2)]!);
    }
    this.group.add(hair);
    // Striped toothpaste, squeezed on in a wave.
    const line = (x: number): THREE.TubeGeometry => new THREE.TubeGeometry(curve(...Array.from({ length: 9 }, (_, i): [number, number, number] => [x + 0.004 * Math.sin(i * 1.6), (i - 4) * 0.0076, -0.004 - 0.003 * Math.sin((i / 8) * Math.PI)])), 24, 0.0062 + (x ? 0 : 0.002), 8);
    this.paste = add(line(0), new THREE.MeshPhysicalMaterial({ color: '#f4fdff', roughness: 0.22, clearcoat: 1, emissive: '#bfeeff', emissiveIntensity: 0.15 }), 0, 0, 0);
    this.paste.add(new THREE.Mesh(line(-0.0065), pink), new THREE.Mesh(line(0.0065), blue));
    this.group.visible = false;
    scene.add(this.group);
  }
  /** `paste`: how much is left on it, 0–1. */
  move(at: THREE.Vector3, camera: THREE.Camera, rubbing: boolean, paste: number, dt: number): void {
    this.t += dt;
    this.to.copy(camera.position).sub(at).setLength(0.018).add(at);
    if (!this.group.visible) this.group.position.copy(this.to);
    this.group.visible = true;
    this.group.position.lerp(this.to, 1 - Math.exp(-dt * 32));
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateZ(0.5 + (rubbing ? 0.07 * Math.sin(this.t * 46) : 0));
    this.group.rotateX(-0.12);
    this.paste.scale.setScalar(Math.max(0.001, paste));
  }
  hide(): void {
    this.group.visible = false;
  }
}

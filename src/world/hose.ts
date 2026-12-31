/** A garden hose held at the bottom of the screen, and the water that comes out of it. */
import * as THREE from 'three';
import { clock } from '../horse/materials';
import type { Particles } from './fx';

const RINGS = 22, SIDES = 7;
/** The rubber hose behind the nozzle. */
const BENDS = 26, ROUND = 10, THICK = 0.047, TAIL = -0.11;

export class Hose {
  private readonly held = new THREE.Group();
  private readonly nozzle = new THREE.Group();
  private readonly rubber: THREE.Mesh;
  private readonly water: THREE.Mesh;
  private readonly target = new THREE.Vector3();
  private on = 0;

  constructor(scene: THREE.Scene, private readonly camera: THREE.Camera, private readonly bits: Particles) {
    const brass = new THREE.MeshStandardMaterial({ color: '#f0b64a', metalness: 0.75, roughness: 0.25 });
    const grip = new THREE.MeshStandardMaterial({ color: '#cf3a72', roughness: 0.5 });
    const rubber = new THREE.MeshStandardMaterial({ color: '#3f9a57', roughness: 0.5 });
    const part = (r0: number, r1: number, len: number, z: number, m: THREE.Material): void => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 22).rotateX(Math.PI / 2), m);
      c.position.z = z;
      this.nozzle.add(c);
    };
    part(0.045, 0.06, 0.17, 0.3, brass);
    part(0.062, 0.062, 0.035, 0.39, brass);
    part(0.064, 0.056, 0.3, 0.07, grip);
    part(0.07, 0.07, 0.05, -0.1, brass);
    this.held.add(this.nozzle);
    this.held.position.set(0.2, -1.02, -3.1);
    const tube = new THREE.CylinderGeometry(THICK, THICK, 1, ROUND, BENDS, true);
    for (const n of ['position', 'normal']) (tube.getAttribute(n) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.rubber = new THREE.Mesh(tube, rubber);
    this.rubber.frustumCulled = false;
    this.held.add(this.rubber);
    this.held.visible = false;
    camera.add(this.held);

    const g = new THREE.BufferGeometry();
    const uv: number[] = [], index: number[] = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SIDES; j++) {
      uv.push(j / SIDES, i / (RINGS - 1));
      if (i < RINGS - 1 && j < SIDES) {
        const a = i * (SIDES + 1) + j;
        index.push(a, a + SIDES + 1, a + 1, a + 1, a + SIDES + 1, a + SIDES + 2);
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * (SIDES + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    this.water = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uTime: clock },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 vUv; uniform float uTime;
          void main(){
            float s = sin(vUv.x*18.85 + sin(vUv.y*9. - uTime*22.)*1.5) * .5 + .5;
            float f = sin(vUv.y*46. - uTime*48. + vUv.x*12.) * .5 + .5;
            vec3 c = mix(vec3(.45,.78,.97), vec3(1.), .35*s + .5*pow(f,3.));
            gl_FragColor = vec4(c, .5 + .3*s*f);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.water.frustumCulled = false;
    this.water.renderOrder = 4;
    this.water.visible = false;
    scene.add(this.water);
  }

  hold(yes: boolean): void {
    this.held.visible = yes;
    if (!yes) this.stop();
  }
  /** Where the water lands this frame, and which way the surface faces there. */
  spray(at: THREE.Vector3, normal: THREE.Vector3, dt: number): void {
    if (!this.on) this.target.copy(at);
    this.on = 1;
    this.target.lerp(at, 1 - Math.exp(-dt * 26));
    const v = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      v.randomDirection().multiplyScalar(1.1).addScaledVector(normal, 1.5);
      v.y += 0.7;
      this.bits.emit('drop', this.target, v, { color: ['#d9f3ff', '#a9defa', '#ffffff'][i % 3]!, size: 0.05 + Math.random() * 0.08, life: 0.6, gravity: 7 });
    }
    this.bits.emit('dot', this.target, normal.clone().multiplyScalar(0.7), { color: '#eaf8ff', size: 0.55, life: 0.35 });
  }
  stop(): void {
    this.on = 0;
    this.water.visible = false;
  }

  /** The rubber leaves the nozzle straight out of its back, wherever that points, and hangs down off the screen. */
  private bend(): void {
    const q = this.nozzle.quaternion;
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(q), side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const a = back.clone().multiplyScalar(-TAIL);
    const curve = new THREE.CubicBezierCurve3(a, a.clone().addScaledVector(back, 0.34), new THREE.Vector3(a.x + back.x * 0.3 + 0.04, -0.62, 0.34), new THREE.Vector3(a.x * 0.5 + 0.1, -1.3, 0.4));
    const p = this.rubber.geometry.getAttribute('position') as THREE.BufferAttribute, n = this.rubber.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const c = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3();
    for (let i = 0, k = 0; i <= BENDS; i++) {
      curve.getPoint(i / BENDS, c);
      curve.getTangent(i / BENDS, t);
      // Carried along from ring to ring, so it never twists.
      side.addScaledVector(t, -side.dot(t)).normalize();
      up.crossVectors(side, t);
      for (let j = 0; j <= ROUND; j++, k++) {
        const r = (j / ROUND) * Math.PI * 2;
        out.copy(side).multiplyScalar(Math.cos(r)).addScaledVector(up, Math.sin(r));
        n.setXYZ(k, out.x, out.y, out.z);
        p.setXYZ(k, c.x + out.x * THICK, c.y + out.y * THICK, c.z + out.z * THICK);
      }
    }
    p.needsUpdate = n.needsUpdate = true;
  }
  update(): void {
    if (!this.held.visible) return;
    const aim = this.on ? this.target : this.camera.localToWorld(new THREE.Vector3(0, 0.2, -9));
    this.nozzle.lookAt(aim);
    this.bend();
    this.water.visible = this.on > 0;
    if (!this.on) return;
    this.nozzle.updateWorldMatrix(true, false);
    const from = this.nozzle.localToWorld(new THREE.Vector3(0, 0, 0.41));
    // A shallow arc, a little thicker and livelier towards the end.
    const p = this.water.geometry.getAttribute('position') as THREE.BufferAttribute;
    const c = new THREE.Vector3(), side = new THREE.Vector3().subVectors(aim, from).cross(new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().subVectors(aim, from).cross(side).normalize().negate();
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      c.lerpVectors(from, aim, u);
      c.y += 0.5 * u * (1 - u);
      const w = 0.026 + 0.05 * u + 0.012 * Math.sin(u * 30 - clock.value * 45) * u;
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2;
        p.setXYZ(i * (SIDES + 1) + j, c.x + (side.x * Math.cos(a) + up.x * Math.sin(a)) * w, c.y + (side.y * Math.cos(a) + up.y * Math.sin(a)) * w, c.z + (side.z * Math.cos(a) + up.z * Math.sin(a)) * w);
      }
    }
    p.needsUpdate = true;
  }
}

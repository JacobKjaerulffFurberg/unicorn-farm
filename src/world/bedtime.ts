/** What bedtime needs: a patchwork blanket and dreams in soap bubbles. */
import * as THREE from 'three';
import { decorMesh } from '../horse/decor';
import { clock } from '../horse/materials';
import { makeTopping } from '../kitchen/bread';

const ALONG = 26, AROUND = 40;

/** In the horse's resting coordinates; hangs from its body bone while it lies down. */
export class Blanket {
  readonly mesh: THREE.Mesh;
  private pulled = -1;
  constructor() {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const k = c.getContext('2d')!;
    const patch = ['#e4527f', '#fff1d8', '#5f8fd8', '#ffc24d', '#8a6fd1', '#69b98b'];
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
      const p = (x * 2 + y * 3) % 6, s = 512 / 6;
      k.fillStyle = patch[p]!;
      k.fillRect(x * s, y * s, s + 1, s + 1);
      k.fillStyle = p === 1 ? '#e4527f' : '#ffffffd0';
      if ((x + y) % 2) {
        k.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * 6.283 - 1.571, r = i % 2 ? 10 : 23;
          k.lineTo((x + 0.5) * s + Math.cos(a) * r, (y + 0.5) * s + Math.sin(a) * r);
        }
        k.fill();
      } else for (let i = 0; i < 9; i++) {
        k.beginPath();
        k.arc((x + 0.24 + (i % 3) * 0.26) * s, (y + 0.24 + Math.floor(i / 3) * 0.26) * s, 5, 0, 7);
        k.fill();
      }
      k.strokeStyle = '#ffffffa0';
      k.lineWidth = 2.5;
      k.setLineDash([8, 7]);
      k.strokeRect(x * s + 6, y * s + 6, s - 12, s - 12);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const g = new THREE.PlaneGeometry(1, 1, AROUND, ALONG);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.4 }));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.pull(0);
  }
  /** 0: folded up over the rump … 1: up to the chin. */
  pull(p: number): void {
    if (Math.abs(p - this.pulled) < 0.002) return;
    this.pulled = p;
    const pos = this.mesh.geometry.getAttribute('position');
    const back = -0.78, front = 0.36, floor = 0.565;
    for (let i = 0; i <= ALONG; i++) {
      const v = i / ALONG, bunch = 1 - p;
      const z = back + (front - back) * v * (0.3 + 0.7 * p);
      const end = z < -0.34 ? Math.sqrt(Math.max(0, 1 - ((-0.34 - z) / 0.46) ** 2)) : 1;
      const R = 0.4 * end + 0.03 * bunch * Math.sin(v * 44) + 0.05 * bunch + (z > 0.24 ? (z - 0.24) * 0.16 : 0);
      for (let j = 0; j <= AROUND; j++) {
        const u = (j / AROUND) * 2 - 1, side = Math.sign(u), a = Math.abs(u) * 1.62;
        let x: number, y: number;
        if (a < 1.2) {
          const t = (a / 1.2) * Math.PI * 0.5;
          x = R * Math.sin(t);
          y = 0.94 + R * Math.cos(t);
        } else {
          const t = (a - 1.2) / 0.42;
          x = R + 0.13 * t * t + 0.03 * Math.sin(v * 21 + side) * t;
          y = 0.94 + (floor - 0.94) * Math.min(1, t * 1.05) + 0.012 * Math.sin(v * 21 + side) * t;
        }
        pos.setXYZ(i * (AROUND + 1) + j, x * side, y, z);
      }
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export const DREAMS = [
  { id: 'bread', of: 'flying rugbrød' },
  { id: 'rainbow', of: 'jumping over the moon' },
  { id: 'star', of: 'catching stars' },
  { id: 'cucumber', of: 'a mountain of cucumber' },
  { id: 'bow', of: 'winning the hair contest' },
  { id: 'daisy', of: 'a field of flowers' },
] as const;
export type DreamId = (typeof DREAMS)[number]['id'];

function thing(id: DreamId): THREE.Object3D {
  if (id === 'star' || id === 'bow' || id === 'daisy') {
    const m = decorMesh(id);
    m.scale.setScalar(1.25);
    return m;
  }
  const g = new THREE.Group();
  if (id === 'cucumber') {
    const c = makeTopping('cucumber');
    c.scale.setScalar(0.72);
    c.rotation.x = Math.PI / 2;
    g.add(c);
  } else if (id === 'rainbow') {
    ['#ff6b8b', '#ffb04a', '#ffe04f', '#7fdc8b', '#5cbcf0', '#a985f0'].forEach((color, i) => {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.135 - i * 0.017, 0.0095, 8, 28, Math.PI), new THREE.MeshStandardMaterial({ color, roughness: 0.5, emissive: color, emissiveIntensity: 0.25 }));
      t.position.y = -0.055;
      g.add(t);
    });
  } else {
    const box = (w: number, h: number, d: number, color: string, z: number): void => {
      const s = new THREE.Shape(), r = 0.03;
      s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
      m.position.z = z;
      g.add(m);
    };
    box(0.085, 0.09, 0.028, '#5b3420', -0.02);
    box(0.07, 0.075, 0.012, '#f0cc92', 0.012);
    // With little wings, of course
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.055 - i * 0.008, 0.017, 0.008), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }));
      w.position.set(s * (0.125 - i * 0.006), 0.045 - i * 0.03, -0.01);
      w.rotation.z = s * (0.5 - i * 0.3);
      g.add(w);
    }
  }
  return g;
}

export class Dream {
  readonly group = new THREE.Group();
  /** What's inside; null for a plain little bubble that's only there to pop. */
  readonly what: (typeof DREAMS)[number] | null;
  age = 0;
  private readonly item: THREE.Object3D;
  constructor(what: (typeof DREAMS)[number] | null, private readonly from: THREE.Vector3, private readonly drift: number) {
    this.what = what;
    this.item = what ? thing(what.id) : new THREE.Group();
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 28, 20),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: clock },
        vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 m = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); v = normalize(-m.xyz); gl_Position = projectionMatrix*m; }',
        fragmentShader: `varying vec3 n; varying vec3 v; uniform float uTime; void main(){
          float f = pow(1.-max(0.,dot(n,v)),2.);
          vec3 c = .72 + .28*cos(6.283*(f*1.1 + n.y*.35 + uTime*.12 + vec3(0.,.33,.67)));
          float s = smoothstep(.93,.97,dot(n,normalize(vec3(-.5,.6,.62))));
          gl_FragColor = vec4(mix(c,vec3(1.),s), .13 + .75*f + s*.8);
          #include <colorspace_fragment>
        }`,
      }),
    );
    bubble.renderOrder = 6;
    this.group.add(this.item, bubble);
    this.update(0, null);
  }
  /** Rises from the head; false once it has floated away. */
  update(dt: number, camera: THREE.Camera | null): boolean {
    this.age += dt;
    const t = this.age;
    const grow = Math.min(1, t * 1.6);
    this.group.position.copy(this.from).add(new THREE.Vector3(this.drift * (1 - Math.exp(-t * 0.6)) + 0.1 * Math.sin(t * 1.9 + this.drift * 3), 0.25 + t * 0.3, 0.25 * grow));
    this.group.scale.setScalar(grow * (1 + 0.03 * Math.sin(t * 5)) * (this.what ? 1.25 : 0.5) * Math.min(1, Math.max(0, (7.4 - t) * 2)));
    if (camera) this.group.quaternion.copy(camera.quaternion);
    this.item.rotation.set(0.12 * Math.sin(t * 1.4), 0.5 * Math.sin(t * 1.1), 0.15 * Math.sin(t * 1.7));
    return t < 7.4;
  }
}

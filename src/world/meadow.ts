/** The farm: a Danish summer evening with a half-timbered house, a rapeseed field and a unicorn flag. */
import * as THREE from 'three';
import { clock } from '../horse/materials';
import { unicornFlag } from './flag';
import { buildStump } from './stump';

const rand = (() => {
  let s = 4242;
  return (a = 0, b = 1): number => {
    s = (s * 16807) % 2147483647;
    return a + (s / 2147483647) * (b - a);
  };
})();
const sm = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const HOUSE = new THREE.Vector3(-5.4, 0, -10.5);

const LAKE = { x: 3.4, z: -18.5, rx: 8.2, rz: 4.6, level: -0.16 };
const MILL = new THREE.Vector3(-14, 0, -27);
const lakeEdge = (x: number, z: number): number => {
  const a = Math.atan2(z - LAKE.z, x - LAKE.x);
  return Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) / (1 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5));
};

export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z * 0.92);
  const hills = 1.7 + 1.35 * Math.sin(x * 0.13 + 1.2) + 1.2 * Math.sin(z * 0.11 + x * 0.06) + 0.5 * Math.sin(x * 0.31 - z * 0.17) + 2.2 * sm(26, 46, -z);
  const yard = sm(3.5, 8, Math.hypot(x - HOUSE.x, z - HOUSE.z));
  const land = Math.max(0, hills) * sm(8.5, 27, r) * yard * 1.35 + 0.3 * sm(8, 14, r) * yard;
  const e = lakeEdge(x, z);
  return THREE.MathUtils.lerp(-0.95, land * sm(1, 2.1, e), sm(0.72, 1.12, e));
}

/** The patchwork behind the meadow. Returns how close a point is to a field's edge (0 on it), in metres. */
const FIELD = 9.5;
function fieldEdge(x: number, z: number): number {
  const u = (x * 0.93 + z * 0.37 + 1.3 * Math.sin(z * 0.16)) / FIELD, v = (z * 0.93 - x * 0.37 + 1.3 * Math.sin(x * 0.14)) / FIELD;
  const f = (t: number): number => Math.min(t - Math.floor(t), Math.ceil(t) - t);
  return Math.min(f(u), f(v)) * FIELD;
}

function mat(color: string, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, envMapIntensity: 0.35, ...o });
}

/** Puffs melted together: used for clouds, bushes and tree crowns. */
function puffs(list: [number, number, number, number][], color: string, shade: string, detail = 18): THREE.Mesh {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [];
  const s = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
  const p = s.getAttribute('position');
  const a = new THREE.Color(shade), b = new THREE.Color(color), c = new THREE.Color();
  const lo = Math.min(...list.map((q) => q[1] - q[3])), hi = Math.max(...list.map((q) => q[1] + q[3]));
  for (const [x, y, z, r] of list) {
    const o = pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      const wob = 1 + 0.045 * Math.sin(p.getX(i) * 7 + x * 5) * Math.sin(p.getY(i) * 6 + y * 3) + 0.03 * Math.sin(p.getZ(i) * 11);
      const vy = y + p.getY(i) * r * wob;
      pos.push(x + p.getX(i) * r * wob, vy, z + p.getZ(i) * r * wob);
      nor.push(p.getX(i), p.getY(i), p.getZ(i));
      c.copy(a).lerp(b, sm(0, 1, (vy - lo) / (hi - lo)) * 0.7 + 0.3 * (p.getY(i) * 0.5 + 0.5));
      col.push(c.r, c.g, c.b);
    }
    for (const i of s.index!.array) index.push(o + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 }));
}

function house(): THREE.Group {
  const h = new THREE.Group();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    h.add(o);
    return o;
  };
  const wall = mat('#f2b53c'), beam = mat('#6b2f24'), white = mat('#fffaf0'), glass = new THREE.MeshStandardMaterial({ color: '#8fc7dd', roughness: 0.1, emissive: '#ffd58a', emissiveIntensity: 0.35 });
  const L = 6.4, H = 1.9, B = 2.9;
  add(new THREE.BoxGeometry(L, H, B), wall, 0, H / 2, 0);
  add(new THREE.BoxGeometry(L + 0.1, 0.28, B + 0.1), mat('#3f3a3d'), 0, 0.14, 0);
  for (let i = 0; i <= 8; i++) add(new THREE.BoxGeometry(0.13, H, 0.06), beam, -L / 2 + 0.065 + (i * (L - 0.13)) / 8, H / 2, B / 2 + 0.02);
  for (const y of [0.98, H - 0.07]) add(new THREE.BoxGeometry(L, 0.12, 0.06), beam, 0, y, B / 2 + 0.022);
  for (let i = 0; i <= 4; i++) add(new THREE.BoxGeometry(0.06, H, 0.13), beam, L / 2 + 0.02, H / 2, -B / 2 + 0.065 + (i * (B - 0.13)) / 4);
  add(new THREE.BoxGeometry(0.06, 0.12, B), beam, L / 2 + 0.022, 0.98, 0);
  for (const x of [-2.4, -0.98, 2.2]) {
    add(new THREE.BoxGeometry(0.74, 0.72, 0.08), white, x, 1.3, B / 2 + 0.05);
    for (const dx of [-0.17, 0.17]) for (const dy of [-0.16, 0.16]) add(new THREE.BoxGeometry(0.27, 0.26, 0.04), glass, x + dx, 1.3 + dy, B / 2 + 0.08);
    // Hollyhocks under the windows
    for (let k = 0; k < 3; k++) {
      const sx = x - 0.4 + k * 0.38 + rand(-0.06, 0.06), t = rand(0.65, 1.15);
      add(new THREE.CylinderGeometry(0.018, 0.025, t, 5), mat('#5c9a48'), sx, t / 2, B / 2 + 0.34);
      for (let f = 0; f < 5; f++) add(new THREE.SphereGeometry(0.085 - f * 0.009, 8, 6), mat(['#f2789f', '#fff0f0', '#d94f8a'][(k + Math.round(x)) % 3] ?? '#f2789f'), sx + 0.04 * Math.sin(f * 2), t * 0.45 + f * t * 0.14, B / 2 + 0.38);
    }
  }
  add(new THREE.BoxGeometry(0.86, 1.55, 0.09), white, 0.72, 0.79, B / 2 + 0.04);
  add(new THREE.BoxGeometry(0.68, 1.42, 0.1), mat('#3f8f8a', { roughness: 0.5 }), 0.72, 0.74, B / 2 + 0.06);
  add(new THREE.SphereGeometry(0.035, 8, 8), mat('#ffd870', { metalness: 0.6, roughness: 0.3 }), 0.96, 0.74, B / 2 + 0.13);
  // Thatch: one thick rounded blanket over the house.
  const rows = 26, cols = 34;
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3), c = new THREE.Color(), d1 = new THREE.Color('#8f6d45'), d2 = new THREE.Color('#d9b57a');
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) * 2; // −1…1
    const a = Math.abs(v);
    const z = v * (B / 2 + 0.52);
    let y = H + 1.95 - a ** 1.12 * 1.95 - 0.16 * Math.exp(-((a / 0.13) ** 2)) * -0.6;
    y -= sm(0.86, 1, a) * 0.16;
    const x = u * (L / 2 + 0.4 - 0.28 * (1 - a));
    y -= sm(0.9, 1, Math.abs(u)) * 0.14;
    p.setXYZ(i, x, y + 0.03 * Math.sin(u * 40) * Math.sin(v * 9), z);
    c.copy(d1).lerp(d2, 0.5 + 0.3 * Math.sin(u * 61 + v * 3) * Math.sin(v * 23) + 0.25 * (1 - a) - 0.2).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const thatch = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  thatch.castShadow = thatch.receiveShadow = true;
  h.add(thatch);
  for (const s of [-1, 1]) {
    const tri = new THREE.Shape();
    tri.moveTo(-B / 2, 0).lineTo(B / 2, 0).lineTo(0, 1.8);
    const m = add(new THREE.ShapeGeometry(tri), new THREE.MeshStandardMaterial({ color: '#7d3a2b', roughness: 0.9, side: THREE.DoubleSide }), s * (L / 2 + 0.005), H, 0);
    m.rotation.y = Math.PI / 2;
  }
  add(new THREE.BoxGeometry(0.5, 1.1, 0.5), mat('#b5503c'), -1.6, H + 1.95, 0);
  add(new THREE.BoxGeometry(0.62, 0.14, 0.62), white, -1.6, H + 2.52, 0);
  return h;
}

export class Meadow {
  readonly group = new THREE.Group();
  readonly sun: THREE.DirectionalLight;
  readonly stump = new THREE.Vector3(1.75, 0.506, 1.15);
  private readonly clouds: THREE.Object3D[] = [];
  /** What can stand between the camera and the horses, and how much of it is there. */
  private readonly blocks: { o: THREE.Object3D; x: number; z: number; r: number; k: number }[] = [];
  private readonly flag: THREE.Mesh;
  private readonly sails = new THREE.Group();
  private readonly hemi: THREE.HemisphereLight;
  /** Grass and flowers, and how many there are at most. */
  private readonly thick: [THREE.InstancedMesh, number][] = [];
  private readonly fog: THREE.Fog;
  private readonly dark = { value: 0 };

/** 1 all the grass there is … 0 none. */
  lush(k: number): void {
    for (const [mesh, n] of this.thick) mesh.count = Math.round(n * k);
  }
  constructor(scene: THREE.Scene) {
    const g = this.group;
    scene.add(g);
    this.hemi = new THREE.HemisphereLight('#dfeaff', '#e6b9a6', 0.95);
    scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#ffe4b8', 2.45));
    sun.position.set(6, 9, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -9, near: 0.5, far: 34 });
    scene.add(sun);

    // Sky
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uNight: this.dark, uTime: clock },
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 d; uniform float uNight, uTime;
          float h3(vec3 p){ p = fract(p*.3183+vec3(.1,.2,.3)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
          void main(){ float y = normalize(d).y;
          vec3 c = mix(vec3(1.,.86,.74), vec3(.98,.79,.82), smoothstep(-.02,.1,y));
          c = mix(c, vec3(.68,.82,.95), smoothstep(.07,.3,y)); c = mix(c, vec3(.36,.64,.90), smoothstep(.26,.85,y));
          if (uNight > .001) {
            vec3 k = normalize(d);
            vec3 n = mix(vec3(.40,.33,.62), vec3(.17,.20,.47), smoothstep(-.02,.22,y)); n = mix(n, vec3(.07,.09,.27), smoothstep(.2,.8,y));
            vec3 q = k*46., id = floor(q); float r = h3(id);
            float s = step(.925,r) * smoothstep(.32,.05,length(fract(q)-.5)) * (.55+.45*sin(uTime*(1.+r*3.)+r*90.));
            n += s * smoothstep(.02,.16,y);
            vec3 m = normalize(vec3(.115,.285,-1.)); float e = length(k-m), e2 = length(k-normalize(m+vec3(.027,.014,0.)));
            n += vec3(.55,.52,.42)*exp(-e*9.)*.55;
            n = mix(n, vec3(1.,.95,.78), smoothstep(.052,.049,e)*smoothstep(.041,.044,e2));
            c = mix(c, n, uNight);
          }
          gl_FragColor = vec4(c,1.); }`,
      }),
    );
    sky.renderOrder = -10;
    g.add(sky);
    scene.fog = this.fog = new THREE.Fog('#f3d9d0', 26, 74);

    this.ground();
    this.plants();

    const home = house();
    home.position.copy(HOUSE);
    home.rotation.y = 0.32;
    g.add(home);
    this.blocks.push({ o: home, x: HOUSE.x, z: HOUSE.z, r: 3.9, k: 1 });

    // Apple tree
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.3, 2.2, 9), mat('#8a6246'));
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    const leaves: [number, number, number, number][] = [[0, 2.9, 0, 1.15], [0.95, 2.6, 0.2, 0.85], [-0.95, 2.65, 0.1, 0.9], [0.3, 3.65, -0.1, 0.85], [-0.45, 3.4, 0.4, 0.75], [0.35, 2.5, 0.8, 0.7], [-0.4, 2.45, 0.75, 0.62]];
    const crown = puffs(leaves, '#a6d164', '#4d8f49', 24);
    crown.castShadow = crown.receiveShadow = true;
    tree.add(trunk, crown);
    const apples: THREE.Vector3[] = [];
    for (let i = 0; i < 16; i++) {
      // On the outside of a puff, and not inside its neighbour.
      const at = new THREE.Vector3();
      do {
        const [x, y, z, r] = leaves[Math.floor(rand(0, leaves.length))]!;
        at.set(rand(-1, 1), rand(-0.5, 0.8), rand(0, 1)).normalize().multiplyScalar(r).add(new THREE.Vector3(x, y, z));
      } while (leaves.some(([x, y, z, r]) => at.distanceTo(new THREE.Vector3(x, y, z)) < r - 0.02) || apples.some((p) => p.distanceTo(at) < 0.42));
      apples.push(at);
      const apple = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat('#e2463c', { roughness: 0.35 }));
      apple.position.copy(at);
      tree.add(apple);
    }
    tree.position.set(6.3, groundHeight(6.3, -5.2), -5.2);
    g.add(tree);
    this.blocks.push({ o: tree, x: 6.3, z: -5.2, r: 1.9, k: 1 });
    for (const [x, z, s] of [[-17, -19, 1.5], [-8.5, -17.5, 1.05], [15.5, -20.5, 1.5], [18, -14, 1.3], [11.5, -27, 1.4], [-20, -12, 1.25], [-3.5, -28, 1.5], [-1.2, -29.5, 1.15], [22, -27, 1.6],
      // and behind you, for whoever turns round
      [-11, 25, 1.5], [7, 28, 1.35], [17, 23, 1.6], [-20, 20, 1.3], [-1, 32, 1.6], [24, 13, 1.35], [-24, 7, 1.4]] as const) {
      const far = puffs([[0, 1.2, 0, 1.2], [0.9, 1, 0.3, 0.9], [-0.9, 0.95, 0.2, 0.95], [0.1, 2.1, 0, 0.9]], '#9cc672', '#4f8c5a', 16);
      far.scale.setScalar(s);
      far.position.set(x, groundHeight(x, z) + 0.75 * s, z);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.24 * s, 1.6 * s, 8), mat('#8a6246'));
      stem.position.set(x, groundHeight(x, z) + 0.6 * s, z);
      g.add(far, stem);
    }

    // Flagpole: it's always somebody's birthday.
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 5.6, 8), mat('#fffdf8', { roughness: 0.4 }));
    const mast = new THREE.Group();
    mast.position.set(0.6, 0, -8.6);
    pole.position.y = 2.8;
    pole.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), mat('#ffd15a', { metalness: 0.7, roughness: 0.25 }));
    knob.position.y = 5.65;
    mast.add(pole, knob);
    g.add(mast);
    this.blocks.push({ o: mast, x: 1.3, z: -8.6, r: 1.1, k: 1 });
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.32, 30, 14).translate(0.875, 0, 0), new THREE.MeshStandardMaterial({ map: unicornFlag(), side: THREE.DoubleSide, roughness: 0.75 }));
    this.flag.position.set(0.04, 4.8, 0);
    this.flag.castShadow = true;
    mast.add(this.flag);

    // White fence along the back
    const rail = mat('#fffaf0', { roughness: 0.6 });
    const posts: [number, number][] = [];
    for (let i = 0; i <= 13; i++) {
      const a = Math.PI * (1.06 + (0.9 * i) / 13);
      posts.push([Math.cos(a) * 8.3, Math.sin(a) * 7.4]);
    }
    posts.forEach(([x, z], i) => {
      const y = groundHeight(x, z);
      const post = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.85, 4, 10), rail);
      post.position.set(x, y + 0.42, z);
      post.castShadow = true;
      g.add(post);
      const n = posts[i + 1];
      if (!n || i === 6) return; // the gate is open
      for (const h of [0.38, 0.72]) {
        const a = new THREE.Vector3(x, y + h, z), b = new THREE.Vector3(n[0], groundHeight(...n) + h, n[1]);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, a.distanceTo(b)), rail);
        bar.position.copy(a).lerp(b, 0.5);
        bar.lookAt(b);
        bar.castShadow = true;
        g.add(bar);
      }
    });

    const stump = buildStump();
    stump.position.set(this.stump.x, 0, this.stump.z);
    g.add(stump);

    for (let i = 0; i < 11; i++) {
      const n = 4 + Math.floor(rand(0, 3));
      const cloud = puffs(Array.from({ length: n }, (_, j) => [(j - (n - 1) / 2) * 1.35, rand(0, 0.35) + 0.7 * Math.sin(((j + 0.5) / n) * 3.14), rand(-0.4, 0.4), rand(0.7, 0.95) + 0.65 * Math.sin(((j + 0.5) / n) * 3.14)] as [number, number, number, number]), '#ffffff', '#ffd9dc', 16);
      const m = cloud.material as THREE.MeshStandardMaterial;
      m.fog = false;
      m.emissive = new THREE.Color('#ffe9ea');
      m.emissiveIntensity = 0.32;
      cloud.position.set(i < 6 ? -24 + i * 10 + rand(-2, 2) : -26 + (i - 6) * 13 + rand(-3, 3), rand(9, 16), rand(34, 44) * (i < 6 ? -1 : 1));
      cloud.scale.set(1.25, 0.95, 1);
      this.clouds.push(cloud);
      g.add(cloud);
    }
  }

  private ground(): void {
    const g = new THREE.PlaneGeometry(150, 150, 130, 130).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      // Denser in the middle, where we are.
      const x0 = p.getX(i) / 75, z0 = p.getZ(i) / 75;
      const x = 75 * x0 * (0.3 + 0.7 * Math.abs(x0)), z = 75 * z0 * (0.3 + 0.7 * Math.abs(z0));
      p.setXYZ(i, x, groundHeight(x, z), z);
    }
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.25 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vAt;
          float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
          float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
          vec3 srgb(float r, float g, float b){ return pow(vec3(r,g,b), vec3(2.2)); }`,
        )
        .replace(
          '#include <color_fragment>',
          `vec2 w = vAt.xz; float far = length(w);
          float big = n2(w*.22)*.6 + n2(w*.55+7.)*.4, small = n2(w*2.6)*.55 + n2(w*7.)*.45, fine = n2(w*24.);
          // Meadow: sunny and shady patches, clover, blades too small to draw
          vec3 c = mix(srgb(.47,.70,.31), srgb(.69,.85,.44), smoothstep(.25,.75,big));
          c = mix(c, srgb(.40,.63,.33), smoothstep(.56,.78,small)*.45);
          c *= .9 + .2*fine*smoothstep(26.,8.,far);
          // Fields with rows, each its own crop
          vec2 q = vec2(w.x*.93 + w.y*.37 + 1.3*sin(w.y*.16), w.y*.93 - w.x*.37 + 1.3*sin(w.x*.14)) / ${FIELD.toFixed(1)};
          vec2 id = floor(q), f = fract(q);
          float crop = h2(id+3.7), rows = sin((crop > .5 ? f.x : f.y)*${(FIELD * 9).toFixed(1)});
          vec3 k = crop < .3 ? srgb(.98,.86,.28) : crop < .5 ? srgb(.91,.81,.53) : crop < .68 ? srgb(.52,.74,.38) : crop < .84 ? srgb(.72,.85,.47) : srgb(.62,.55,.80);
          k *= .95 + .07*rows + .1*(small-.5);
          float e = min(min(f.x,1.-f.x), min(f.y,1.-f.y))*${FIELD.toFixed(1)};
          k = mix(srgb(.40,.60,.31), k, smoothstep(.35,.6,e));
          float out1 = smoothstep(13.6,14.1, max(-w.y, abs(w.x)*1.02));
          c = mix(c, k, out1);
          // Sand by the water
          float shore = smoothstep(.32,.02,vAt.y + (small-.5)*.12) * smoothstep(-10.5,-12.,w.y);
          c = mix(c, srgb(.93,.84,.64)*(.93+.14*fine), shore);
          // The trodden path from the door
          float px = w.x - (-4.4 + (w.y + 8.8)*1.15) - .35*sin(w.y*1.3);
          float path = smoothstep(-9.3,-8.7,w.y)*smoothstep(-3.6,-5.6,w.y)*smoothstep(.75,.4,abs(px)+(small-.5)*.5);
          c = mix(c, srgb(.86,.74,.55)*(.9+.2*fine), path*.9);
          diffuseColor.rgb = c;`,
        );
    };
    const land = new THREE.Mesh(g, m);
    land.receiveShadow = true;
    this.group.add(land);

    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(1.35, 64).rotateX(-Math.PI / 2).scale(LAKE.rx, 1, LAKE.rz),
      new THREE.ShaderMaterial({
        uniforms: { uTime: clock, uNight: this.dark },
        vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: `varying vec3 vW; uniform float uTime, uNight;
          void main(){
            float a = sin(vW.x*1.7+uTime*.8)*sin(vW.z*4.2-uTime*1.1) + sin(vW.x*3.1-uTime*.6+vW.z*7.)*.6;
            vec3 v = normalize(cameraPosition - vW);
            vec3 c = mix(vec3(.16,.47,.62), vec3(.86,.72,.80), pow(1.-v.y,2.5));
            c = mix(c, vec3(.45,.72,.86), .35 + .12*a);
            float glint = smoothstep(1.25,1.5,a + sin(vW.x*9.+uTime*2.)*.25);
            gl_FragColor = vec4((c + glint*.5) * mix(vec3(1.), vec3(.2,.24,.5), uNight), 1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    lake.position.set(LAKE.x, LAKE.level, LAKE.z);
    this.group.add(lake);

    // The old windmill
    const mill = new THREE.Group();
    const part = (geo: THREE.BufferGeometry, m2: THREE.Material, x = 0, y = 0, z = 0, to: THREE.Object3D = mill): THREE.Mesh => {
      const o = new THREE.Mesh(geo, m2);
      o.position.set(x, y, z);
      to.add(o);
      return o;
    };
    const white = mat('#fff8ec'), red = mat('#a63c2e'), dark = mat('#5a3a2b');
    part(new THREE.CylinderGeometry(1.0, 1.6, 4.2, 8), white, 0, 2.1, 0);
    part(new THREE.CylinderGeometry(1.75, 1.75, 0.16, 20), dark, 0, 1.5, 0);
    part(new THREE.SphereGeometry(1.12, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1), red, 0, 4.15, 0);
    part(new THREE.BoxGeometry(0.5, 0.9, 0.1), dark, 0, 0.45, 1.55);
    this.sails.position.set(0, 4.5, 1.25);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i / 4) * Math.PI * 2;
      part(new THREE.BoxGeometry(0.09, 3.1, 0.07), dark, 0, 1.55, 0, arm);
      part(new THREE.BoxGeometry(0.62, 2.3, 0.03), mat('#fffaf0', { side: THREE.DoubleSide }), 0.34, 1.9, 0.02, arm);
      for (let k = 0; k < 5; k++) part(new THREE.BoxGeometry(0.66, 0.05, 0.05), dark, 0.34, 0.85 + k * 0.52, 0.04, arm);
      this.sails.add(arm);
    }
    mill.add(this.sails);
    mill.position.set(MILL.x, groundHeight(MILL.x, MILL.z) - 0.2, MILL.z);
    mill.rotation.y = 0.45;
    mill.scale.setScalar(1.25);
    this.group.add(mill);
  }

  private plants(): void {
    /** Bends in the wind, and is lit like the ground it grows from (no dark undersides). */
    const sway = (m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uTime = clock;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 at = instanceMatrix[3].xyz; float bend = position.y * position.y * 3.0;
          transformed.x += bend * (.35*sin(uTime*1.6 + at.x*.8 + at.z*.5) + .12*sin(uTime*4.1 + at.z*2.));
          transformed.z += bend * .2*cos(uTime*1.3 + at.x*.6);`,
        );
        s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      };
      m.customProgramCacheKey = () => 'sway';
      return m;
    };
    const instances = (geo: THREE.BufferGeometry, m: THREE.Material, n: number, colors: string[], size: [number, number], spots: () => [number, number], o: { sink?: number; shadow?: boolean; squash?: number; keep?: (x: number, z: number) => boolean } = {}): void => {
      const mesh = new THREE.InstancedMesh(geo, m, n);
      const d = new THREE.Object3D(), c = new THREE.Color(), white = new THREE.Color('#fff');
      for (let i = 0; i < n; i++) {
        let [x, z] = spots();
        for (let t = 0; t < 40 && o.keep && !o.keep(x, z); t++) [x, z] = spots();
        const k = rand(...size);
        d.position.set(x, groundHeight(x, z) - (o.sink ?? 0.01) * k, z);
        d.rotation.y = rand(0, 6.28);
        d.scale.set(k, k * rand(1 - (o.squash ?? 0), 1 + (o.squash ?? 0)), k);
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
        mesh.setColorAt(i, c.set(colors[Math.floor(rand(0, colors.length))]!).lerp(white, rand(0, 0.08)));
      }
      mesh.receiveShadow = true;
      mesh.castShadow = !!o.shadow;
      mesh.frustumCulled = false;
      if (n > 100) this.thick.push([mesh, n]);
      this.group.add(mesh);
    };
    const geometry = (P: number[], N: number[], C: number[]): THREE.BufferGeometry => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      return g;
    };
    const spot = (r0: number, r1: number) => (): [number, number] => {
      const r = Math.sqrt(rand(r0 * r0, r1 * r1)), a = rand(0, 6.28);
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const open = (x: number, z: number): boolean =>
      Math.hypot(x - this.stump.x, z - this.stump.z) > 0.7 && !(Math.abs(x - HOUSE.x) < 3.9 && Math.abs(z - HOUSE.z) < 2.6) && lakeEdge(x, z) > 1.25 && Math.max(-z, Math.abs(x) * 1.02) < 13.7
      && !(z < -4.4 && z > -9.3 && Math.abs(x - (-4.4 + (z + 8.8) * 1.15) - 0.35 * Math.sin(z * 1.3)) < 0.5);

    // A tuft: soft curved blades, as light as the meadow at the root and sunlit at the tip.
    const P: number[] = [], N: number[] = [], C: number[] = [];
    for (let b = 0; b < 6; b++) {
      const a = (b / 6) * 6.28 + (b % 2) * 0.4, l = 0.1 + 0.05 * ((b * 5) % 3) * 0.6, w = 0.017;
      const dx = Math.cos(a), dz = Math.sin(a);
      const at = (h: number, out: number, side: number): number[] => [dx * out - dz * side, h, dz * out + dx * side];
      const quad = (h0: number, o0: number, w0: number, h1: number, o1: number, w1: number, s0: number, s1: number): void => {
        const A = at(h0, o0, -w0), B = at(h0, o0, w0), D = at(h1, o1, -w1), E = at(h1, o1, w1);
        P.push(...A, ...B, ...E);
        if (w1 > 0.003) P.push(...A, ...E, ...D);
        for (const s of w1 > 0.003 ? [s0, s0, s1, s0, s1, s1] : [s0, s0, s1]) { N.push(dx * 0.18, 1, dz * 0.18); C.push(s, s, s * 0.95); }
      };
      quad(0, 0.02, w, l * 0.6, 0.045, w * 0.85, 0.88, 1);
      quad(l * 0.6, 0.045, w * 0.85, l, 0.1, 0.002, 1, 1.18);
    }
    instances(geometry(P, N, C), sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.25 })), 5400, ['#93c65c', '#a3d268', '#84b953', '#b1da78'], [0.75, 1.55], spot(0, 14.5), { keep: open });

    // Flowers: daisies, poppies, cornflowers — petals and stem in one shape
    const bloom = (petals: number, len: number, wide: number, cup: number, heart: string): THREE.BufferGeometry => {
      const P: number[] = [], N: number[] = [], C: number[] = [];
      const y = 0.19, green = new THREE.Color('#6aa84e'), hc = new THREE.Color(heart), w = new THREE.Color('#fff');
      const tri = (a: number[], b: number[], c: number[], k: THREE.Color): void => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { N.push(0, 1, 0); C.push(k.r, k.g, k.b); } };
      tri([-0.006, 0, 0], [0.006, 0, 0], [0, y, 0], green);
      tri([0, 0, -0.006], [0, 0, 0.006], [0, y, 0], green);
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * 6.283, d = [Math.cos(a), Math.sin(a)] as const, s = [-d[1] * wide, d[0] * wide] as const;
        const m = len * 0.62;
        tri([0, y, 0], [d[0] * m + s[0], y + cup * 0.6, d[1] * m + s[1]], [d[0] * m - s[0], y + cup * 0.6, d[1] * m - s[1]], w);
        tri([d[0] * m + s[0], y + cup * 0.6, d[1] * m + s[1]], [d[0] * len, y + cup, d[1] * len], [d[0] * m - s[0], y + cup * 0.6, d[1] * m - s[1]], w);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283, b = ((i + 1) / 6) * 6.283, r = 0.018;
        tri([0, y + 0.018, 0], [Math.cos(a) * r, y + 0.007, Math.sin(a) * r], [Math.cos(b) * r, y + 0.007, Math.sin(b) * r], hc);
      }
      return geometry(P, N, C);
    };
    const fm = (): THREE.MeshStandardMaterial => sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.3 }));
    // Flowers grow in company.
    const drifts = (n: number, r0: number, r1: number, wide: number) => {
      const at = Array.from({ length: n }, () => spot(r0, r1)());
      return (): [number, number] => {
        const [x, z] = at[Math.floor(rand(0, n))]!;
        const [dx, dz] = spot(0, wide)();
        return [x + dx, z + dz];
      };
    };
    instances(bloom(9, 0.058, 0.012, 0.004, '#ffc93a'), fm(), 420, ['#ffffff', '#fff6fb'], [0.85, 1.4], drifts(15, 2, 12, 1.5), { keep: open });
    instances(bloom(4, 0.066, 0.038, 0.03, '#3a2030'), fm(), 190, ['#ff5a4a', '#ff7a5c'], [0.95, 1.6], drifts(9, 4.5, 12.5, 1.3), { keep: open });
    instances(bloom(7, 0.052, 0.015, 0.018, '#5b3fb0'), fm(), 210, ['#6f8cff', '#8a7cff', '#ff9fd0'], [0.85, 1.4], drifts(10, 3.5, 12.5, 1.2), { keep: open });

    // Smooth stones, half sunk into the grass
    const stone = new THREE.IcosahedronGeometry(1, 2);
    const sp = stone.getAttribute('position');
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), k = 1 + 0.12 * Math.sin(x * 3 + 1) * Math.cos(z * 2.4) + 0.07 * Math.sin(y * 4 + z * 3);
      sp.setXYZ(i, x * k, y * k * 0.62, z * k * 0.82);
    }
    stone.computeVertexNormals();
    instances(stone, mat('#ffffff', { roughness: 0.9 }), 26, ['#c9c3bd', '#b4b0b3', '#d8cdc0'], [0.12, 0.42], spot(5.8, 13), { sink: 0.2, shadow: true, squash: 0.2, keep: open });
    instances(stone, mat('#ffffff', { roughness: 0.9 }), 34, ['#c9c3bd', '#b4b0b3', '#e0d5c6'], [0.12, 0.38], () => { const a = rand(0, 6.28), k = rand(1.02, 1.16); return [LAKE.x + Math.cos(a) * LAKE.rx * k, LAKE.z + Math.sin(a) * LAKE.rz * k]; }, { sink: 0.2 });

    // Hedges along the fields, and reeds in the shallows
    const bush = puffs([[0, 0.45, 0, 0.62], [0.5, 0.35, 0.1, 0.45], [-0.5, 0.36, -0.05, 0.48], [0.05, 0.75, 0, 0.42]], '#ffffff', '#8fa08a', 5).geometry;
    const hedge = (): [number, number] => {
      let x = 0, z = 0;
      for (let t = 0; t < 400; t++) {
        x = rand(-44, 44);
        z = rand(-50, 6);
        if (Math.max(-z, Math.abs(x) * 1.02) > 14.4 && fieldEdge(x, z) < 0.22 && lakeEdge(x, z) > 1.35 && Math.hypot(x - MILL.x, z - MILL.z) > 3.2) break;
      }
      return [x, z];
    };
    instances(bush, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 }), 520, ['#6da552', '#7fb45a', '#5a9450', '#93bf62'], [0.5, 1.15], hedge, { sink: 0.1, squash: 0.25 });
    const reeds: number[][] = [[], [], []];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.05 + 0.025 * i, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.55 + 0.05 * ((i * 7) % 6);
      reeds[0]!.push(x - 0.014, 0, z, x + 0.014, 0, z, x + Math.cos(a) * 0.1, h, z + Math.sin(a) * 0.1);
      for (let k = 0; k < 3; k++) { reeds[1]!.push(0, 1, 0); reeds[2]!.push(k > 1 ? 1.15 : 0.85, k > 1 ? 1.1 : 0.85, 0.8); }
    }
    instances(geometry(reeds[0]!, reeds[1]!, reeds[2]!), sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.25 })), 150, ['#7ea84e', '#a5b45c', '#c0b36a'], [0.9, 1.8], () => { const a = rand(-0.3, 3.4) + (rand() < 0.4 ? 3.1 : 0), k = rand(0.93, 1.05); return [LAKE.x + Math.cos(a) * LAKE.rx * k, LAKE.z + Math.sin(a) * LAKE.rz * k]; });
  }

  /** 0 day … 1 night. */
  night(n: number): void {
    if (n === this.dark.value) return;
    this.dark.value = n;
    const mix = (c: THREE.Color, a: string, b: string): void => void c.set(a).lerp(new THREE.Color(b), n);
    mix(this.sun.color, '#ffe4b8', '#a9bcff');
    this.sun.intensity = 2.45 - 1.75 * n;
    mix(this.hemi.color, '#dfeaff', '#7d8bea');
    mix(this.hemi.groundColor, '#e6b9a6', '#5a4a8a');
    this.hemi.intensity = 0.95 - 0.42 * n;
    mix(this.fog.color, '#f3d9d0', '#5b4f92');
    for (const c of this.clouds) {
      const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 0.32 * (1 - n);
      mix(m.color, '#ffffff', '#8f8fd0');
    }
  }
  /** Whatever is in the way of the view ducks out of it, and comes back afterwards. */
  clear(eye: THREE.Vector3, at: THREE.Vector3, dt: number): void {
    const dx = at.x - eye.x, dz = at.z - eye.z, l = dx * dx + dz * dz || 1;
    for (const b of this.blocks) {
      const u = THREE.MathUtils.clamp(((b.x - eye.x) * dx + (b.z - eye.z) * dz) / l, 0, 1);
      const gap = Math.hypot(eye.x + dx * u - b.x, eye.z + dz * u - b.z);
      const want = gap < b.r + (b.k < 1 ? 0.5 : 0) ? 0 : 1;
      if (b.k === want) continue;
      b.k = THREE.MathUtils.clamp(b.k + Math.sign(want - b.k) * dt * 5, 0, 1);
      b.o.visible = b.k > 0;
      b.o.scale.setScalar(Math.max(0.001, b.k * b.k * (3 - 2 * b.k)));
    }
  }
  update(dt: number): void {
    this.sails.rotation.z -= dt * 0.45;
    for (const c of this.clouds) {
      c.position.x += dt * 0.28;
      if (c.position.x > 38) c.position.x = -38;
    }
    const p = this.flag.geometry.getAttribute('position');
    const t = clock.value;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, x * 0.17 * Math.sin(x * 3.6 - t * 4.2) + x * 0.05 * Math.sin(p.getY(i) * 3 + t * 2));
    }
    p.needsUpdate = true;
    this.flag.geometry.computeVertexNormals();
  }
}

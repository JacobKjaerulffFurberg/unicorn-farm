/** Rainbows and sparkles. */
import * as THREE from 'three';
import { clock } from '../horse/materials';

/** A rainbow drawn along a jump: it unrolls behind the horse, stays a while, then fades from the start. */
export class Rainbow {
  readonly mesh: THREE.Mesh;
  private age = 0;
  private readonly u = { uHead: { value: 0 }, uFade: { value: 0 }, uTime: clock };
  constructor(from: THREE.Vector3, to: THREE.Vector3, height: number, private readonly air: number, private readonly stay = 7) {
    const N = 72, M = 1;
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    const flat = to.clone().sub(from);
    const len = flat.length();
    flat.normalize();
    const lift = 0.95, band = 0.42;
    for (let i = 0; i <= N; i++) {
      // Starts and ends a little inside the ground, as rainbows do.
      const u = i / N;
      const x = u * len, y = 4 * height * u * (1 - u);
      const slope = (4 * height * (1 - 2 * u)) / len;
      const nx = -slope / Math.hypot(1, slope), ny = 1 / Math.hypot(1, slope);
      for (let j = 0; j <= M; j++) {
        const v = j / M - 0.5;
        const w = v * band * 2;
        const grow = Math.min(1, Math.min(u, 1 - u) * 9);
        const px = x + nx * w, py = y + lift * grow + ny * w - (1 - grow) * 0.35;
        pos.push(from.x + flat.x * px, py, from.z + flat.z * px);
        uv.push(u, j / M);
        if (i < N && j < M) {
          const a = i * (M + 1) + j;
          index.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          varying vec2 vUv; uniform float uHead, uFade, uTime;
          vec3 band(float t){
            vec3 c[7]; c[0]=vec3(.62,.42,.95); c[1]=vec3(.36,.55,.98); c[2]=vec3(.32,.82,.92); c[3]=vec3(.45,.88,.52); c[4]=vec3(1.,.88,.36); c[5]=vec3(1.,.62,.33); c[6]=vec3(1.,.42,.55);
            float x = clamp(t,0.,.9999)*7.; int i = int(x); float f = smoothstep(.78,1.,fract(x));
            vec3 a = c[i]; vec3 b = c[min(i+1,6)]; return mix(a,b,f); }
          float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
          void main(){
            vec3 c = band(vUv.y);
            float edge = smoothstep(0.,.07,vUv.y) * smoothstep(1.,.93,vUv.y);
            float ends = smoothstep(0.,.1,vUv.x) * smoothstep(1.,.9,vUv.x);
            float head = smoothstep(uHead, uHead-.05, vUv.x);
            float gone = smoothstep(uFade*1.35-.35, uFade*1.35, vUv.x);
            vec2 g = vUv * vec2(70.,10.); vec2 id = floor(g); float r = h(id);
            float s = step(.93,r) * pow(max(0., sin(uTime*(2.+3.*r)+r*50.)),8.) * smoothstep(.45,.0,length(fract(g)-.5));
            c = mix(c, vec3(1.), .16 + .25*pow(abs(vUv.y-.5)*2.,3.));
            c += s;
            c += smoothstep(.1,.0,uHead-vUv.x)*.5;
            gl_FragColor = vec4(c, .86*edge*ends*head*gone);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
  }
  /** Returns false when it's gone. */
  update(dt: number): boolean {
    this.age += dt;
    this.u.uHead.value = Math.min(1.1, (this.age / this.air) * 1.03 - 0.02);
    this.u.uFade.value = Math.max(0, (this.age - this.stay) / 1.8);
    return this.u.uFade.value < 1;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

export type Bit = 'star' | 'heart' | 'crumb' | 'dot' | 'drop';
const KIND: Record<Bit, number> = { star: 0, heart: 1, crumb: 2, dot: 3, drop: 4 };

/** A pool of little flying things, drawn as crisp shapes. */
export class Particles {
  readonly points: THREE.Points;
  private readonly N = 420;
  private next = 0;
  private readonly p: { v: THREE.Vector3; life: number; max: number; g: number; size: number }[];
  private readonly a: Record<'position' | 'color' | 'look', THREE.BufferAttribute>;
  readonly scale = { value: 600 };
  constructor() {
    const g = new THREE.BufferGeometry();
    this.a = {
      position: new THREE.BufferAttribute(new Float32Array(this.N * 3), 3),
      color: new THREE.BufferAttribute(new Float32Array(this.N * 3), 3),
      look: new THREE.BufferAttribute(new Float32Array(this.N * 4), 4), // size, kind, alpha, turn
    };
    for (const [k, v] of Object.entries(this.a)) g.setAttribute(k, v.setUsage(THREE.DynamicDrawUsage));
    this.p = Array.from({ length: this.N }, () => ({ v: new THREE.Vector3(), life: 0, max: 1, g: 0, size: 0 }));
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uScale: this.scale },
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec3 color; attribute vec4 look; varying vec3 vC; varying vec4 vL; uniform float uScale;
          void main(){ vC = color; vL = look; vec4 m = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * m; gl_PointSize = look.x * uScale / -m.z; }`,
        fragmentShader: `varying vec3 vC; varying vec4 vL;
          void main(){
            vec2 q = gl_PointCoord*2.-1.; q.y = -q.y; float s = sin(vL.w), c = cos(vL.w);
            vec2 r = mat2(c,-s,s,c)*q; float a; vec3 col = vC;
            if (vL.y < .5) { vec2 k = abs(r); float st = pow(k.x,.55)+pow(k.y,.55); a = smoothstep(1.,.86,st); a = max(a, .35*smoothstep(.7,.0,length(r))); col = mix(vC, vec3(1.), smoothstep(.75,.3,st)); }
            else if (vL.y < 1.5) { vec2 k = q*1.25; k.y -= .1; k.x = abs(k.x); float d = k.x*k.x + pow(k.y - .72*sqrt(k.x), 2.); a = smoothstep(.8,.68,d); col += .25*smoothstep(.3,.0,length(q-vec2(-.3,.35))); }
            else if (vL.y < 2.5) { float an = atan(r.y,r.x); a = smoothstep(.98,.84,length(r*vec2(1.,1.25))*(1.+.13*sin(an*3.)+.08*sin(an*5.+1.))); col *= .82+.3*smoothstep(.9,-.9,r.x+r.y); }
            else if (vL.y < 3.5) { a = smoothstep(1.,.0,length(q)); }
            else { a = smoothstep(1.,.75,length(q))*.85; col = mix(vC*vec3(.72,.88,1.), vec3(1.), smoothstep(.5,.1,length(q-vec2(-.25,.3)))); }
            if (a*vL.z < .01) discard;
            gl_FragColor = vec4(col, a*vL.z);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  emit(kind: Bit, at: THREE.Vector3, v: THREE.Vector3, o: { color: string; size: number; life: number; gravity?: number }): void {
    const i = (this.next = (this.next + 1) % this.N);
    const c = new THREE.Color(o.color);
    this.a.position.setXYZ(i, at.x, at.y, at.z);
    this.a.color.setXYZ(i, c.r, c.g, c.b);
    this.a.look.setXYZW(i, o.size, KIND[kind], 1, kind === 'heart' ? 0 : Math.random() * 6);
    const p = this.p[i]!;
    p.v.copy(v);
    p.life = p.max = o.life;
    p.g = o.gravity ?? 0;
    p.size = o.size;
  }
  burst(kind: Bit, at: THREE.Vector3, n: number, speed: number, o: { colors: string[]; size: number; life: number; gravity?: number; up?: number }): void {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      v.y += o.up ?? 0;
      this.emit(kind, at, v, { color: o.colors[i % o.colors.length]!, size: o.size * (0.6 + Math.random() * 0.7), life: o.life * (0.6 + Math.random() * 0.7), gravity: o.gravity ?? 0 });
    }
  }
  update(dt: number): void {
    const { position, look } = this.a;
    this.p.forEach((p, i) => {
      if (p.life <= 0) {
        if (look.getZ(i) !== 0) look.setZ(i, 0);
        return;
      }
      p.life -= dt;
      p.v.y -= p.g * dt;
      p.v.multiplyScalar(Math.exp(-dt * 0.9));
      position.setXYZ(i, position.getX(i) + p.v.x * dt, Math.max(0.03, position.getY(i) + p.v.y * dt), position.getZ(i) + p.v.z * dt);
      const u = p.life / p.max;
      look.setX(i, p.size * Math.min(1, (1 - u) * 8));
      look.setZ(i, Math.max(0, Math.min(1, u * 2.5)));
      look.setW(i, look.getW(i) + dt * 1.5);
    });
    position.needsUpdate = look.needsUpdate = this.a.color.needsUpdate = true;
  }
}

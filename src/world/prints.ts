/** Glowing hoofprints left by painted hooves. */
import * as THREE from 'three';
import { clock } from '../horse/materials';

export class Prints {
  readonly mesh: THREE.InstancedMesh;
  private readonly N = 72;
  private next = 0;
  private readonly look: THREE.InstancedBufferAttribute;
  constructor() {
    // A horseshoe, open at the back, lying on the ground.
    const g = new THREE.RingGeometry(0.1, 0.18, 22, 1, -0.95, Math.PI + 1.9).rotateX(-Math.PI / 2).rotateY(Math.PI);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('look', this.look);
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uTime: clock },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: 'attribute vec4 look; varying vec4 vL; varying vec3 vP; void main(){ vL = look; vP = position; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec4 vL; varying vec3 vP; uniform float uTime;
          void main(){
            float age = uTime - vL.w; float a = smoothstep(0.,.12,age)*smoothstep(7.,3.,age);
            if (a < .01) discard;
            float tw = .5 + .5*sin(age*5. + vP.x*60. + vP.z*40.);
            gl_FragColor = vec4(mix(vL.rgb, vec3(1.), .12 + .35*tw*smoothstep(1.6,.0,age)), a*.92);
            #include <colorspace_fragment>
          }`,
      }),
      this.N,
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  add(x: number, z: number, heading: number, color: THREE.Color, size = 1): void {
    const i = (this.next = (this.next + 1) % this.N);
    this.mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.06, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading), new THREE.Vector3(size, 1, size)));
    this.look.setXYZW(i, color.r, color.g, color.b, clock.value);
    this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = true;
  }
}

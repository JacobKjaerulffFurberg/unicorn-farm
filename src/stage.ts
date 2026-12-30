/** The renderer and the light every scene shares. */
import * as THREE from 'three';

/** Sharp on a good screen; `pace` turns it down on a phone that can't keep up. */
export const MAX_RATIO = 2.5;
export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(MAX_RATIO, window.devicePixelRatio || 1));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.0;
  return r;
}

/** A soft pastel sky to reflect in eyes, horns and hummus. */
export function softEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d);
          vec3 c = mix(vec3(1.0,0.86,0.76), vec3(0.62,0.80,1.0), smoothstep(0.0,0.7,n.y));
          c = mix(c, vec3(0.42,0.52,0.30), smoothstep(0.05,-0.25,n.y));
          c += vec3(5.0,4.2,3.2) * smoothstep(0.93,0.99,dot(n, normalize(vec3(0.5,0.75,0.5))));
          c += vec3(1.3,1.1,1.5) * smoothstep(0.86,0.96,dot(n, normalize(vec3(-0.8,0.45,0.3))));
          gl_FragColor = vec4(c,1.0); }`,
      }),
    ),
  );
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = gen.fromScene(scene, 0.03).texture;
  gen.dispose();
  return tex;
}

/** A bright little shop to reflect in metal, glass and glaze: lamps overhead, a window, a warm counter. */
export function shopEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `varying vec3 d;
          float box(vec2 p, vec2 c, vec2 r){ vec2 q = smoothstep(r + 0.05, r - 0.03, abs(p - c)); return q.x * q.y; }
          void main(){ vec3 n = normalize(d); vec2 p = vec2(atan(n.x, n.z), n.y);
          vec3 c = mix(vec3(0.62,0.80,0.79), vec3(1.0,0.97,0.94), smoothstep(-0.1,0.75,n.y));
          c = mix(c, vec3(0.62,0.40,0.26), smoothstep(-0.12,-0.2,n.y));
          c = mix(c, vec3(0.30,0.36,0.42), 0.55 * box(p, vec2(0.0,0.02), vec2(0.35,0.1)));
          c += vec3(6.0,5.4,4.6) * box(p, vec2(-0.85,0.5), vec2(0.34,0.24));
          c += vec3(3.2,3.6,4.4) * box(p, vec2(1.15,0.35), vec2(0.2,0.34));
          c += vec3(4.0,3.7,3.4) * smoothstep(0.93,0.97,n.y);
          c += vec3(1.6,0.9,1.2) * box(p, vec2(2.6,0.3), vec2(0.5,0.25));
          gl_FragColor = vec4(c,1.0); }`,
      }),
    ),
  );
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = gen.fromScene(scene, 0.01).texture;
  gen.dispose();
  return tex;
}

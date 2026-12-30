/** The renderer and the light every scene shares. */
import * as THREE from 'three';

export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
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

import * as THREE from 'three';

/** One clock for every shader that moves. */
export const clock = { value: 0 };

interface CoatOptions extends THREE.MeshStandardMaterialParameters {
  rim?: string;
  rimPower?: number;
  rimStrength?: number;
  stars?: string;
  /** Paints hooves (drawn per pixel, for a clean edge). */
  hoof?: string;
  /** Nail polish: colour, what's under it and how much is covered, per hoof (fl, fr, bl, br). */
  paint?: { over: THREE.Color[]; under: THREE.Color[]; fill: { value: number[] } };
  /** Can get muddy: reads a `mud` attribute, 0–1 per vertex. */
  mud?: boolean;
}

/** A matte, velvety surface: light wraps softly around the edges, optionally with stars in the coat. */
export function coatMaterial({ rim = '#ffffff', rimPower = 2.6, rimStrength = 0.4, stars, hoof, mud, paint, ...rest }: CoatOptions): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, envMapIntensity: 0.55, ...rest });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: new THREE.Color(rim) };
    s.uniforms.uStars = { value: new THREE.Color(stars ?? '#000') };
    s.uniforms.uHoof = { value: new THREE.Color(hoof ?? '#000') };
    if (paint) {
      s.uniforms.uOver = { value: paint.over };
      s.uniforms.uUnder = { value: paint.under };
      s.uniforms.uFill = paint.fill;
    }
    s.uniforms.uTime = clock;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;${mud ? ' attribute float mud; varying float vMud;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position;${mud ? ' vMud = mud;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uHoof; uniform vec3 uRim; uniform vec3 uStars; uniform float uTime; varying vec3 vRest;
        ${paint ? 'uniform vec3 uOver[4]; uniform vec3 uUnder[4]; uniform float uFill[4]; float polish = 0.0; vec3 polishC = vec3(0.0);' : ''}
        vec3 hash3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
        ${
          mud
            ? `varying float vMud; float mudOn;
        float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          #define H(o) hash3(i + o).x
          return mix(mix(mix(H(vec3(0,0,0)),H(vec3(1,0,0)),f.x),mix(H(vec3(0,1,0)),H(vec3(1,1,0)),f.x),f.y),
            mix(mix(H(vec3(0,0,1)),H(vec3(1,0,1)),f.x),mix(H(vec3(0,1,1)),H(vec3(1,1,1)),f.x),f.y),f.z); }`
            : ''
        }`,
      )
      .replace(
        '#include <color_fragment>',
        hoof
          ? `#include <color_fragment>
        float hoofEdge = 0.15 + 0.012 * sin(atan(vRest.x, vRest.z) * 3.0), hw = fwidth(vRest.y) + 0.001;
        vec3 hoofC = uHoof;
        ${
          paint
            ? `int hi = (vRest.z > 0.0 ? 0 : 2) + (vRest.x > 0.0 ? 0 : 1);
        float pn = vnoise(vRest * 24.0) * 0.8 + vnoise(vRest * 60.0) * 0.2;
        polish = smoothstep(pn - 0.05, pn + 0.05, uFill[hi] * 1.15 - 0.07) * (1.0 - smoothstep(hoofEdge - hw, hoofEdge + hw, vRest.y));
        polishC = uOver[hi];
        hoofC = mix(uUnder[hi], polishC, polish);`
            : ''
        }
        diffuseColor.rgb = mix(hoofC * (0.85 + 1.1 * vRest.y), diffuseColor.rgb, smoothstep(hoofEdge - hw, hoofEdge + hw, vRest.y));
        ${
          mud
            ? `float mn = vnoise(vRest * 15.0) * 0.65 + vnoise(vRest * 41.0) * 0.35;
        mudOn = smoothstep(0.47, 0.53, vMud * 1.05 + (mn - 0.5) * 0.75) * step(0.02, vMud);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.115,0.058,0.028), vec3(0.27,0.15,0.078), mn), mudOn * 0.96);`
            : ''
        }`
          : '#include <color_fragment>',
      )
      .replace(
        '#include <opaque_fragment>',
        `float rimF = ${mud ? '(1.0 - 0.85 * mudOn) * ' : ''}pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), ${rimPower.toFixed(2)});
        outgoingLight += uRim * rimF * ${rimStrength.toFixed(2)};
        ${
          paint
            ? `vec3 gq = vRest * 85.0, gh = hash3(floor(gq));
        float fleck = step(0.72, gh.x) * smoothstep(0.5, 0.15, length(fract(gq) - 0.5)) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.5 + gh.y * 3.0) + gh.z * 40.0), 3.0));
        outgoingLight += polish${mud ? ' * (1.0 - mudOn)' : ''} * (polishC * 0.22 + mix(polishC, vec3(1.0), 0.6) * fleck);`
            : ''
        }
        ${
          stars
            ? `for (int o = 0; o < 2; o++) {
          vec3 q = vRest * (o == 0 ? 9.0 : 17.0) + float(o) * 7.3;
          vec3 c = floor(q), h = hash3(c);
          float d = length(fract(q) - 0.25 - h * 0.5);
          float tw = 0.65 + 0.35 * sin(uTime * (1.0 + h.x * 2.5) + h.y * 40.0);
          float on = ${mud ? '(1.0 - mudOn) * ' : ''}step(0.62, h.z) * smoothstep(0.35, 1.0, vRest.y);
          // None on the muzzle: under a smile they look like teeth.
          on *= smoothstep(0.24, 0.34, distance(vRest, vec3(0.0, 1.56, 1.18)));
          outgoingLight += uStars * on * tw * (smoothstep(0.16, 0.05, d) * 0.95 + smoothstep(0.42, 0.0, d) * 0.14);
        }`
            : ''
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `coat${rimPower}|${rimStrength}|${stars ? 1 : 0}|${hoof ? 1 : 0}|${mud ? 1 : 0}|${paint ? 1 : 0}`;
  return m;
}

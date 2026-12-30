/**
 * How hair is drawn. The graphics card bends every lock along its guide chains (read from a small
 * texture), and paints single strands on it: frayed edges and tips, soft shade between the layers
 * and a silky band of light that travels over the hair as you look around it.
 */
import * as THREE from 'three';
import type { Breed } from './breeds';
import { clock } from './materials';

/**
 * Points along a guide, and what the texture holds per chain: those with two more before the root and
 * one past the tip, then the normals with one more before the root. A mane chain starts on the other
 * side of the crest that way, and hair can be draped right over it.
 */
export const POINTS = 6;
export const TEXELS = POINTS + 3 + POINTS + 1;
/** Where the braid is tied, along the tail. */
export const TIE = 0.7;

const TILE = 256;
let strandMap: THREE.DataTexture | null = null;

/** Red: how high each strand lies. Green: slow streaks, a few strands wide. Blue: where the shine sits. */
function strands(): THREE.DataTexture {
  if (strandMap) return strandMap;
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Streaks: noise that is quick across and slow along, and tiles both ways.
  const streaks = (across: number, along: number, sway: number): ((x: number, y: number) => number) => {
    const grid = Float32Array.from({ length: across * along }, rnd), turn = rnd() * 6.28;
    const ease = (f: number): number => f * f * (3 - 2 * f);
    return (x, y) => {
      const u = (((x + sway * Math.sin(y * Math.PI * 2 + turn)) % 1) + 1) % 1 * across, v = y * along;
      const i = Math.floor(u), j = Math.floor(v), f = ease(u - i), g = ease(v - j);
      const at = (a: number, b: number): number => grid[(b % along) * across + (a % across)]!;
      return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
    };
  };
  const fine = streaks(96, 3, 0.012), mid = streaks(41, 3, 0.02), wide = streaks(13, 2, 0.03), slow = streaks(9, 3, 0.02), shine = streaks(48, 4, 0.015);
  const data = new Uint8Array(TILE * TILE * 4);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const u = x / TILE, v = y / TILE, k = (y * TILE + x) * 4;
    const h = 0.4 * fine(u, v) + 0.36 * mid(u, v) + 0.24 * wide(u, v);
    data[k] = 255 * Math.min(1, Math.max(0, (h - 0.5) * 1.75 + 0.5));
    data[k + 1] = 255 * slow(u, v);
    data[k + 2] = 255 * shine(u, v);
    data[k + 3] = 255;
  }
  strandMap = new THREE.DataTexture(data, TILE, TILE);
  strandMap.wrapS = strandMap.wrapT = THREE.RepeatWrapping;
  strandMap.magFilter = THREE.LinearFilter;
  strandMap.minFilter = THREE.LinearMipmapLinearFilter;
  strandMap.generateMipmaps = true;
  strandMap.anisotropy = 4;
  strandMap.needsUpdate = true;
  return strandMap;
}

/** The colours of a mane, melting into each other. */
function ramp(colors: string[]): THREE.DataTexture {
  const N = 64, c = colors.map((x) => new THREE.Color(x)), v = new THREE.Color();
  const data = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const x = (i / N) * c.length, a = Math.floor(x), f = x - a;
    v.copy(c[a]!).lerp(c[(a + 1) % c.length]!, f * f * (3 - 2 * f)).convertLinearToSRGB();
    data.set([v.r * 255, v.g * 255, v.b * 255, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, N, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** What the hair turns to in its own shade: its average colour, a good deal stronger. */
function shadeOf(colors: string[]): THREE.Color {
  const c = new THREE.Color(0, 0, 0), hsl = { h: 0, s: 0, l: 0 };
  for (const x of colors) c.add(new THREE.Color(x));
  c.multiplyScalar(1 / colors.length).getHSL(hsl);
  return c.setHSL(hsl.h, Math.min(0.62, hsl.s * 1.2), 0.77);
}

const VERTEX = /* glsl */ `
  uniform highp sampler2D uGuide;
  uniform vec3 uAcross; uniform float uScale; uniform float uBraid; uniform float uCenter;
  attribute vec4 aShape; // half width, arch, lift, shade
  attribute float aSeed; // and as 'normal', without which three.js shades flat: wave, its phase, drift
  attribute vec4 aLook;  // colour, across in tiles, along the lock 0-1, fray
  attribute vec4 aBraid; // strand (-1: none), where round it, half as wide, how far out
  varying vec4 vLook; varying vec4 vMore; varying vec3 vStrand;
  vec3 hairP, hairN, hairT; float hairMess, hairShade, hairPlait, hairTuft;

  void chain(float id, float s, out vec4 p, out vec3 d, out vec3 n) {
    float x = clamp(s, -0.2, 1.0) * ${(POINTS - 1).toFixed(1)} + 1.0; int a = min(int(x), ${POINTS - 1}), c = int(id); float f = x - float(a);
    vec4 p0 = texelFetch(uGuide, ivec2(a, c), 0), p1 = texelFetch(uGuide, ivec2(a + 1, c), 0), p2 = texelFetch(uGuide, ivec2(a + 2, c), 0), p3 = texelFetch(uGuide, ivec2(a + 3, c), 0);
    float f2 = f * f, f3 = f2 * f;
    p = p0 * (-0.5 * f3 + f2 - 0.5 * f) + p1 * (1.5 * f3 - 2.5 * f2 + 1.0) + p2 * (-1.5 * f3 + 2.0 * f2 + 0.5 * f) + p3 * (0.5 * f3 - 0.5 * f2);
    p.w = mix(p1.w, p2.w, f);
    d = (p0.xyz * (-1.5 * f2 + 2.0 * f - 0.5) + p1.xyz * (4.5 * f2 - 5.0 * f) + p2.xyz * (-4.5 * f2 + 4.0 * f + 0.5) + p3.xyz * (1.5 * f2 - f)) * ${(POINTS - 1).toFixed(1)};
    n = mix(texelFetch(uGuide, ivec2(a + ${POINTS + 3}, c), 0).xyz, texelFetch(uGuide, ivec2(a + ${POINTS + 4}, c), 0).xyz, f);
  }
  float woven(float s) { return smoothstep(0.0, 1.0, (uBraid * 1.3 - s) / 0.3); }

  void hair() {
    float s = position.y, x = position.z, q = aLook.z, seed = aSeed;
    vec4 p; vec3 d, n;
    chain(position.x, s, p, d, n);
    float run = max(length(d), 1e-4), mess = p.w;
    vec3 T = d / run, N = normalize(n - T * dot(n, T)), B = cross(T, N);
    // Every lock sways its own way about the chain it follows; a tangled one goes all over the place.
    float a = 6.4 * s + normal.y, far = max(s, 0.0), k = 13.0 + 7.0 * fract(seed * 7.3), kink = mess * min(1.0, q * 3.0) * (aShape.x > 0.0 ? 1.0 : 0.3);
    float side = normal.x * far * sin(a) + normal.z * far * far + kink * (0.042 * sin(s * k + seed * 40.0) + 0.1 * (fract(seed * 13.7) - 0.5));
    float dside = step(0.0, s) * (normal.x * (sin(a) + s * 6.4 * cos(a)) + 2.0 * normal.z * s) + kink * 0.042 * k * cos(s * k + seed * 40.0);
    float up = aShape.z + kink * (0.035 + 0.1 * fract(seed * 3.1) * q + 0.036 * cos(s * k + seed * 40.0));
    float w = aShape.x * (1.0 + kink * (0.15 + 0.3 * sin(s * 11.0 + seed * 20.0))), arch = aShape.y;
    #ifdef HAIR_SHADOW
      w *= 1.7; // no scratches of light between the tips
    #endif
    hairTuft = 0.0;
    if (aBraid.x > -0.5) hairTuft = smoothstep(${TIE.toFixed(2)}, ${(TIE + 0.12).toFixed(2)}, s) * woven(${TIE.toFixed(2)});
    w *= 1.0 + 0.7 * hairTuft;
    float tilt = kink * 0.7 * sin(s * 9.0 + seed * 60.0);
    hairP = p.xyz + (B * (side + x * w) + N * (up + arch * (1.0 - x * x) + tilt * x * w)) * uScale;
    hairT = normalize(T + B * dside * uScale / run);
    hairN = normalize(N + B * (min(0.9, 1.4 * arch / max(w, 0.004)) * x - tilt));
    hairMess = mess; hairShade = aShape.w; hairPlait = 0.0;
    if (aBraid.x > -0.5 && uBraid > 0.004) {
      // Three strands swinging over and under each other; the locks lie round them like bark.
      float on = woven(s) * smoothstep(0.0, 0.07, s) * (1.0 - smoothstep(${TIE.toFixed(2)}, ${(TIE + 0.1).toFixed(2)}, s));
      float pinch = 1.0 - 0.62 * smoothstep(0.62, 1.0, 1.0 - abs(s - ${(TIE + 0.02).toFixed(2)}) * 6.0) * woven(${TIE.toFixed(2)});
      vec4 c; vec3 e, m;
      chain(uCenter, s, c, e, m);
      float l = max(length(e), 1e-4), thin = (1.0 - 0.34 * smoothstep(0.35, ${TIE.toFixed(2)}, s)) * uScale, turns = 6.2832 * 2.75;
      e /= l;
      vec3 b = normalize(cross(e, uAcross));
      float th = turns * s + aBraid.x * 2.0944, A = 0.074 * thin, D = 0.042 * thin;
      vec3 off = uAcross * A * sin(th) + b * D * sin(2.0 * th);
      vec3 t = normalize(e + (uAcross * A * cos(th) + b * 2.0 * D * cos(2.0 * th)) * turns / l);
      vec3 w1 = normalize(uAcross - t * dot(uAcross, t)), w2 = cross(t, w1);
      float ph = aBraid.y + x * aBraid.z;
      vec3 r = w1 * cos(ph) + w2 * sin(ph);
      vec3 bp = c.xyz + (off + r * 0.07 * thin * (aBraid.w + 0.06 * (1.0 - x * x)));
      hairP = mix(c.xyz + (hairP - c.xyz) * pinch, bp, on);
      hairT = normalize(mix(hairT, t, on));
      hairN = normalize(mix(hairN, r, on) + 1e-4);
      hairPlait = on;
      // Dark where the strands meet.
      hairShade *= mix(1.0, 0.62 + 0.38 * smoothstep(-0.7, 0.5, dot(r, off) / A), on);
    }
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uStrands; uniform sampler2D uRamp; uniform vec3 uTips; uniform vec3 uShade; uniform vec3 uRimC; uniform float uGlow; uniform float uTime;
  varying vec4 vLook; varying vec4 vMore; varying vec3 vStrand;
  vec4 lock; float shift; float cut; vec3 shade; vec3 sheen = vec3(0.0);
`;

const LIGHT = /* glsl */ `
  varying vec3 vViewPosition;
  struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
  float band(vec3 T, vec3 H, float e) { float d = dot(T, H); return pow(max(0.0, 1.0 - d * d), e); }
  void hairDirect(const in IncidentLight light, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cN, const in LambertMaterial m, inout ReflectedLight r) {
    float nl = dot(N, light.direction);
    // Light seeps through hair: it wraps round, and warms up on the way.
    float wrap = saturate(nl * 0.62 + 0.38);
    r.directDiffuse += light.color * wrap * mix(m.diffuseColor, m.diffuseColor * m.diffuseColor * 1.25, 0.3 * (1.0 - wrap)) * RECIPROCAL_PI;
    vec3 H = normalize(light.direction + V), T = normalize(vStrand);
    float lit = smoothstep(-0.15, 0.45, nl) * m.specularStrength;
    sheen += light.color * lit * (0.34 * band(normalize(T + N * (shift - 0.1)), H, 60.0) * (0.45 + 0.55 * m.diffuseColor) + 0.2 * band(normalize(T + N * (shift * 0.7 + 0.2)), H, 16.0) * m.diffuseColor);
  }
  void hairIndirect(const in vec3 irradiance, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cN, const in LambertMaterial m, inout ReflectedLight r) {
    r.indirectDiffuse += irradiance * 1.12 * BRDF_Lambert(m.diffuseColor * mix(shade, vec3(1.0), 0.55));
  }
  #define RE_Direct hairDirect
  #define RE_IndirectDiffuse hairIndirect
`;

export interface HairUniforms {
  uGuide: { value: THREE.DataTexture };
  uAcross: { value: THREE.Vector3 };
  uScale: { value: number };
  uBraid: { value: number };
  uCenter: { value: number };
}

/** What you see, and the same shape for its shadow. */
export function hairMaterials(breed: Breed, own: HairUniforms): { look: THREE.Material; shadow: THREE.Material; dispose(): void } {
  const colors = ramp(breed.mane);
  const look = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  look.alphaToCoverage = true;
  // Coverage goes by alpha, but the canvas has to stay opaque or the page behind it shines through.
  Object.assign(look, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  look.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own, { uStrands: { value: strands() }, uRamp: { value: colors }, uTips: { value: new THREE.Color(breed.tips) }, uShade: { value: shadeOf(breed.mane) }, uRimC: { value: new THREE.Color(breed.rim) }, uGlow: { value: breed.hairGlow ?? 0 }, uTime: clock });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX}`)
      .replace('#include <beginnormal_vertex>', 'hair(); vec3 objectNormal = hairN;')
      .replace('#include <begin_vertex>', `vec3 transformed = hairP;
        vStrand = (viewMatrix * vec4(hairT, 0.0)).xyz;
        vLook = vec4(aLook.x, aLook.y, aLook.z, aLook.w * (1.0 - hairPlait * 0.8 - hairTuft * 0.5));
        vMore = vec4(position.z * (1.0 - 0.8 * hairPlait), position.y, hairShade, hairMess);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT}`)
      .replace('#include <lights_lambert_pars_fragment>', LIGHT)
      .replace(
        '#include <color_fragment>',
        `float mess = vMore.w, along = vMore.y, edge = abs(vMore.x);
        vec2 at = vec2(vLook.y + mess * 0.035 * sin(along * 37.0 + vLook.y * 9.0), along * 0.9 + vLook.y * 0.13);
        lock = texture2D(uStrands, at);
        // Strands come loose along the edges and, one by one, towards the tip.
        float tip = smoothstep(0.62 - 0.25 * mess, 1.0, vLook.z);
        cut = vLook.w * max(smoothstep(0.55 - 0.25 * mess, 1.06, edge) * (0.42 + 0.22 * mess), tip * (0.5 + 0.1 * mess)) * smoothstep(0.0, 0.12, vLook.z);
        float keep = lock.r + 0.12 - cut * 1.12;
        diffuseColor.a = saturate(keep / max(fwidth(keep), 0.03) + 0.5);
        if (diffuseColor.a < 0.04) discard;
        vec3 c = texture2D(uRamp, vec2(vLook.x + (lock.g - 0.5) * 0.17, 0.5)).rgb;
        c = mix(c, uTips, 0.42 * smoothstep(0.5, 1.1, along + (lock.g - 0.5) * 0.4));
        c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), 0.22 * mess) * (1.0 - 0.1 * mess);
        // In the shade a colour only gets deeper; white takes on the tint of the rest, so it never greys.
        float top = max(c.r, max(c.g, c.b));
        shade = mix(uShade, c / top * 0.75 + 0.25, saturate(1.6 * (1.0 - min(c.r, min(c.g, c.b)) / top)));
        // Deep between the strands and at the roots; the tint stays warm there, never grey.
        float deep = (0.76 + 0.36 * lock.r) * vMore.z * (0.86 + 0.14 * smoothstep(0.0, 0.2, abs(along))) * (1.0 - 0.2 * edge * edge * edge) * (1.0 - 0.42 * cut);
        if (!gl_FrontFacing) deep *= 0.8;
        diffuseColor.rgb = c * mix(shade * 0.85, vec3(1.0), saturate(deep)) * (0.3 + 0.75 * deep) * 0.98;
        shift = (lock.b - 0.5) * 0.26;`,
      )
      .replace('#include <lights_lambert_fragment>', `LambertMaterial material; material.diffuseColor = diffuseColor.rgb; material.specularStrength = (0.35 + 0.95 * lock.r) * vMore.z * (1.0 - 0.8 * mess) * (1.0 - cut) * (gl_FrontFacing ? 1.0 : 0.2);`)
      // The sky in one line, instead of reading the environment map.
      .replace(
        '#include <lights_fragment_maps>',
        `float sky = dot(normal, viewMatrix[1].xyz) * 0.5 + 0.5;
        #ifdef USE_ENVMAP
          irradiance += envMapIntensity * PI * mix(vec3(0.62, 0.52, 0.44), vec3(1.02, 0.99, 1.02), sky);
        #endif`,
      )
      .replace(
        '#include <opaque_fragment>',
        `// A halo that is there from every side, and light catching the outline.
        vec3 Vv = normalize(vViewPosition), Tt = normalize(vStrand), Hh = normalize(Vv + viewMatrix[1].xyz * 0.9);
        sheen += irradiance * 0.075 * material.specularStrength * band(normalize(Tt + normal * (shift + 0.05)), Hh, 40.0) * (0.3 + 0.7 * diffuseColor.rgb);
        float rimF = pow(1.0 - saturate(dot(normal, Vv)), 3.0) * (1.0 - cut);
        outgoingLight += sheen + uRimC * rimF * (0.1 + 0.4 * uGlow) * min(vec3(1.0), irradiance * 0.4) + c * uGlow * (0.55 + 0.35 * lock.r + 0.14 * sin(uTime * 1.6 - along * 7.0));
        #include <opaque_fragment>`,
      );
  };
  look.customProgramCacheKey = () => 'hair';
  const shadow = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  shadow.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n#define HAIR_SHADOW\n${VERTEX}`).replace('#include <begin_vertex>', '// A little inside itself, so locks shade the horse and each other but never speckle.\nhair(); vec3 transformed = hairP - hairN * 0.03 * uScale;');
  };
  shadow.customProgramCacheKey = () => 'hair shadow';
  return { look, shadow, dispose: () => { colors.dispose(); look.dispose(); shadow.dispose(); } };
}

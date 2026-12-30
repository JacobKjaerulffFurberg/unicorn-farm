/**
 * Wings: a soft rounded arm with overlapping feathers that have real volume.
 *
 * Everything hangs on "stations", little frames along every feather's shaft. Their places are worked
 * out once for a row of key poses from folded to spread: folded, each feather is laid on the flank
 * using the body's own distance field; opening, the arm unrolls from the shoulder and the fan follows.
 * A frame of animation only blends two key poses, bends the result with the beat and moves the skin.
 * Built for the left wing (x > 0); the right one is the same geometry in a mirror.
 */
import * as THREE from 'three';
import { normalAt, sdf, type V3 } from './body';
import { coatMaterial } from './materials';

const KEYS = 17;
/** Numbers per station: place, across (towards the leading edge), up, and how far the neighbour above covers it. */
const F = 10;
/** Where the wing hinges when it beats. */
const HINGE_X = 0.22, HINGE_Y = 1.13;
const REACH = 1.2;
/** Room between feathers and coat: folded, and open (where the beat needs some). */
const CLEAR = 0.007, ROOM = 0.013;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

type Kind = 'arm' | 'flight' | 'greater' | 'median' | 'lesser' | 'under';
interface Row {
  kind: Kind;
  count: number;
  from: number;
  to: number;
  stations: number;
  /** Length spread out, inner to outer. */
  long: [number, number];
  /** Half the width, inner to outer. */
  wide: [number, number];
  thick: number;
  camber: number;
  /** Height above the arm's middle at the root and at the tip: spread, then folded (above the coat). */
  lift: [number, number];
  lay: [number, number];
  /** How far along something above hides it. */
  cover: number;
}
const ROWS: Row[] = [
  { kind: 'flight', count: 12, from: 0.07, to: 1, stations: 15, long: [0.42, 0.68], wide: [0.074, 0.067], thick: 0.013, camber: 0.16, lift: [-0.006, 0], lay: [0.034, 0.026], cover: 0.42 },
  { kind: 'greater', count: 9, from: 0.09, to: 0.97, stations: 10, long: [0.24, 0.33], wide: [0.07, 0.06], thick: 0.016, camber: 0.2, lift: [0.004, 0.028], lay: [0.036, 0.052], cover: 0.48 },
  { kind: 'median', count: 8, from: 0.07, to: 0.95, stations: 10, long: [0.16, 0.21], wide: [0.068, 0.054], thick: 0.02, camber: 0.2, lift: [0.008, 0.042], lay: [0.036, 0.068], cover: 0.46 },
  { kind: 'lesser', count: 9, from: 0.03, to: 0.96, stations: 10, long: [0.115, 0.13], wide: [0.058, 0.042], thick: 0.026, camber: 0.22, lift: [0, 0.052], lay: [0.024, 0.08], cover: 0 },
  { kind: 'under', count: 8, from: 0.1, to: 0.96, stations: 9, long: [0.19, 0.25], wide: [0.07, 0.056], thick: 0.014, camber: 0.2, lift: [-0.006, -0.026], lay: [0.034, 0.03], cover: 0 },
];
const ARM = 18, ARM_ROUND = 10;
const armRadius = (u: number): number => 0.043 * (1 - 0.62 * u) * Math.min(1, Math.sqrt(Math.max(0, 1.02 - u) * 9));

/** Feathers come out of the arm and then lie flat: 0 at the root, 1 for most of the way. */
const rise = (s: number): number => 1 - (1 - s) ** 3;
/** The first row up starts right at the leading edge, so nothing shows a cut end. */
const AHEAD: Partial<Record<Kind, number>> = { lesser: 0.03, median: 0.008 };

interface Feather {
  row: Row | null;
  u: number;
  /** First station. */
  at: number;
  n: number;
  /** Half width per station. */
  w: number[];
  s: number[];
}

/** Resting shapes: the arm and a flight feather's line, on the flank (z, y) and in the air. */
const flankArm = new THREE.CatmullRomCurve3([[0.05, 1.2], [0.15, 1.175], [0.205, 1.085], [0.2, 0.98], [0.135, 0.895], [0.03, 0.853], [-0.09, 0.842]].map(([z, y]) => new THREE.Vector3(0, y, z)));
const airArm = new THREE.CatmullRomCurve3(([[0.225, 1.13, 0.06], [0.34, 1.265, 0.13], [0.49, 1.41, 0.18], [0.65, 1.52, 0.175], [0.79, 1.58, 0.11], [0.89, 1.61, 0.02]] as V3[]).map((p) => new THREE.Vector3(...p)));

/** The point `h` above the coat at this height and depth. */
function onFlank(y: number, z: number, h: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(0.75, y, z);
  for (let i = 0; i < 40; i++) {
    const d = sdf(out.x, y, z) - h;
    out.x -= d;
    if (Math.abs(d) < 1e-5) break;
  }
  return out;
}

interface Pose {
  place: THREE.Vector3[];
  turn: THREE.Quaternion[];
}
/** Frames along a line of points: across towards the leading edge, along the shaft, up from the surface. */
function frames(place: THREE.Vector3[], up: (j: number, out: THREE.Vector3) => void): Pose {
  const m = new THREE.Matrix4(), a = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  const last = place.length - 1;
  return {
    place,
    turn: place.map((_, j) => {
      d.subVectors(place[Math.min(last, j + 1)]!, place[Math.max(0, j - 1)]!).normalize();
      up(j, n);
      a.crossVectors(d, n).normalize();
      n.crossVectors(a, d);
      return new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(a, d, n));
    }),
  };
}

function folded(f: Feather): Pose {
  const { row, u } = f;
  const p = flankArm.getPointAt(u);
  const place: THREE.Vector3[] = [];
  if (!row) for (const s of f.s) {
    flankArm.getPointAt(s, p);
    place.push(onFlank(p.y, p.z, s < 0.02 ? 0.012 : 0.034, new THREE.Vector3()));
  } else {
    // The flight feathers' tips step down and back; the rows above follow the same lines.
    const tz = mix(-0.2, -0.665, u ** 0.85), ty = mix(1.185, 1.05, u ** 1.3);
    const far = Math.hypot(tz - p.z, ty - p.y);
    const k = row.kind === 'flight' ? 1 : (mix(...row.long, u) / far) * (row.kind === 'under' ? 0.5 : 1.02);
    const ahead = (AHEAD[row.kind] ?? 0) / far;
    const sag = 0.03 * Math.sin(u * 2.6) + 0.035 * u;
    for (const s of f.s) {
      const t = s * k - ahead;
      const h = mix(row.lay[0], row.lay[1], rise(s)) + 0.0011 * (1 - u) * row.count * (row.kind === 'flight' ? 1 : 0.4);
      place.push(onFlank(mix(p.y, ty, t) - sag * Math.sin(Math.max(0, t) * Math.PI), mix(p.z, tz, t), h, new THREE.Vector3()));
    }
  }
  return frames(place, (j, n) => normalAt(place[j]!.x, place[j]!.y, place[j]!.z, n));
}

function spread(f: Feather): Pose {
  const { row, u } = f;
  // The wing as a surface: rising from the shoulder, level at the wrist, lower towards the back.
  const sheet = (v: number, n: THREE.Vector3): THREE.Vector3 => n.set(-mix(0.95, 0.22, v ** 0.8), 1, -mix(0.06, 0.5, v)).normalize();
  const n = sheet(u, new THREE.Vector3());
  if (!row) {
    const place = f.s.map((s) => airArm.getPointAt(s));
    return frames(place, (j, out) => sheet(f.s[j]!, out));
  }
  const place = [airArm.getPointAt(u).addScaledVector(n, row.lift[0])];
  const d = new THREE.Vector3(), up = f.s.map(() => new THREE.Vector3());
  const len = mix(row.long[0], row.long[1], smooth(0.1, 0.8, u)) * (row.kind === 'flight' ? 1 - 0.1 * smooth(0.86, 1, u) : 1);
  up[0]!.copy(n);
  place[0]!.addScaledVector(d.set(Math.sin(u * 1.1) * 0.6, 0, -1).addScaledVector(n, -n.dot(d) / n.lengthSq()).normalize(), -(AHEAD[row.kind] ?? 0));
  for (let j = 1; j < f.n; j++) {
    const s = (f.s[j]! + f.s[j - 1]!) / 2;
    const out = mix(0.2, 1.2, u ** 1.1) - mix(0.1, 0.42, u) * s;
    d.set(Math.sin(out), 0, -Math.cos(out));
    d.y = -(n.x * d.x + n.z * d.z) / n.y;
    // Secondaries curve down a little, the long ones lift at the tips.
    const bow = row.kind === 'flight' ? mix(-0.3, 0.2, u) * s : -0.18 * (s - 0.3);
    d.normalize().addScaledVector(n, ((row.lift[1] - row.lift[0]) * (rise(f.s[j]!) - rise(f.s[j - 1]!))) / (len * (f.s[j]! - f.s[j - 1]!)) + bow).normalize();
    place.push(place[j - 1]!.clone().addScaledVector(d, len * (f.s[j]! - f.s[j - 1]!)));
    up[j]!.copy(n);
  }
  return frames(place, (j, o) => o.copy(up[j]!));
}

/** The outline: a narrow quill, a full vane, a round tip. */
function outline(s: number, u: number, kind: Kind): number {
  const flight = kind === 'flight';
  const base = flight ? 0.45 + 0.55 * smooth(0, 0.4, s) : 0.2 + 0.8 * smooth(-0.12, 0.42, s);
  const from = flight ? mix(0.7, 0.58, u) : 0.5;
  const t = Math.max(0, (s - from) / (1 - from));
  return base * Math.max(0, 1 - t * t) ** (flight ? mix(0.5, 0.62, u) : 0.5);
}

interface Skin {
  station: Uint16Array;
  /** Across and up from the shaft. */
  off: Float32Array;
  /** Normal: across, along, up. */
  nor: Float32Array;
  vane: Float32Array;
  /** Which row, how far out, how far along: for the colours. */
  tint: Float32Array;
  index: number[];
}
export interface Rig {
  stations: number;
  keys: Float32Array[];
  skin: Skin;
  /** How much each station gives when the tips lag behind the beat. */
  give: Float32Array;
}

let shared: Rig | null = null;
/** The same for every horse, so worked out once. */
export function wingRig(): Rig {
  if (shared) return shared;
  const feathers: Feather[] = [{ row: null, u: 0, at: 0, n: ARM, w: [], s: Array.from({ length: ARM }, (_, j) => j / (ARM - 1)) }];
  feathers[0]!.w = feathers[0]!.s.map((u, j) => armRadius(u) * (j ? 1 : 0.25)); // closed where it meets the coat
  let stations = ARM;
  for (const row of ROWS) for (let i = 0; i < row.count; i++) {
    const u = mix(row.from, row.to, i / (row.count - 1));
    const s = Array.from({ length: row.stations }, (_, j) => 1 - (1 - j / (row.stations - 1)) ** 1.6);
    // Never two quite the same.
    const own = 1 + 0.05 * Math.sin(i * 2.4 + row.count);
    feathers.push({ row, u, at: stations, n: row.stations, s, w: s.map((x) => mix(row.wide[0], row.wide[1], u) * own * outline(x, u, row.kind)) });
    stations += row.stations;
  }

  // ---- skin
  const station: number[] = [], off: number[] = [], nor: number[] = [], vane: number[] = [], tint: number[] = [], index: number[] = [];
  const ring = (n: number, around: number, first: number): void => {
    for (let j = 0; j < n - 1; j++) for (let k = 0; k < around; k++) {
      const a = first + j * around + k, b = first + j * around + ((k + 1) % around);
      index.push(a, a + around, b, b, a + around, b + around);
    }
  };
  const V = [1, 0.6, 0, -0.6, -1, -0.55, 0, 0.55];
  for (const f of feathers) {
    const first = station.length;
    const { row } = f;
    if (!row) {
      f.s.forEach((s, j) => {
        for (let k = 0; k < ARM_ROUND; k++) {
          const a = (k / ARM_ROUND) * Math.PI * 2, r = f.w[j]!;
          station.push(f.at + j);
          off.push(Math.cos(a) * r, Math.sin(a) * r * 0.86);
          nor.push(Math.cos(a), j === f.n - 1 ? 0.8 : 0, Math.sin(a));
          vane.push(0.5, 0.5, 0, -1);
          tint.push(0, s, 0);
        }
      });
      ring(f.n, ARM_ROUND, first);
      continue;
    }
    const kind = ROWS.indexOf(row) + 1;
    const wide = Math.max(...f.w);
    f.s.forEach((s, j) => {
      const w = f.w[j]!, full = w / wide;
      const { camber } = row;
      const down = row.kind === 'under' ? -1 : 1; // these face the other way
      V.forEach((v, k) => {
        const top = k < 5;
        const arch = camber * w * (1 - v * v), body = row.thick * full * Math.sqrt(1 - Math.min(1, v * v));
        // The leading vane is a little narrower than the other.
        station.push(f.at + j);
        off.push(v * w * (row.kind === 'flight' && v > 0 ? 0.86 : 1), down > 0 ? arch + (top ? body * 0.6 : -body * 0.4) : -arch + (top ? body * 0.4 : -body * 0.6));
        const edge = Math.abs(v) === 1;
        const tip = smooth(0.8, 1, s) * 0.8;
        const nx = v * (edge ? 0.75 : 0.42), nz = edge ? 0.62 * down : top ? 1 : -1;
        const l = Math.hypot(nx, tip, nz);
        nor.push(nx / l, tip / l, nz / l);
        vane.push(v, s, row.cover, edge ? 0.5 : top === down > 0 ? 1 : 0);
        tint.push(kind, f.u, s);
      });
    });
    ring(f.n, V.length, first);
  }

  // ---- key poses
  const rest = feathers.map((f) => [folded(f), spread(f)] as const);
  const local = rest.map(([a, b]) => [a, b].map(({ place, turn }) => place.slice(1).map((p, j) => p.clone().sub(place[j]!).applyQuaternion(turn[j]!.clone().invert()))));
  const M = 40;
  const line = (at: (u: number, out: THREE.Vector3) => THREE.Vector3): THREE.Vector3[] => Array.from({ length: M + 1 }, (_, i) => at(i / M, new THREE.Vector3()));
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), n = new THREE.Vector3(), a = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(), c = new THREE.Vector3();
  const low = line((u, out) => onFlank(flankArm.getPointAt(u, p).y, p.z, u < 0.02 ? 0.012 : 0.034, out)), high = line((u, out) => airArm.getPointAt(u, out));
  const along = (arm: THREE.Vector3[], u: number, out: THREE.Vector3): THREE.Vector3 => {
    const x = Math.min(M - 1e-6, u * M), i = Math.floor(x);
    return out.lerpVectors(arm[i]!, arm[i + 1]!, x - i);
  };
  const roots = feathers.map((f, i) => [low, high].map((arm, k) => rest[i]![k]!.place[0]!.clone().sub(along(arm, f.u, p)).applyQuaternion(rest[i]![k]!.turn[0]!.clone().invert())));
  const keys: Float32Array[] = [];
  for (let k = 0; k < KEYS; k++) {
    const o = k / (KEYS - 1);
    const out = new Float32Array(stations * F);
    // The arm unrolls from the shoulder outwards.
    const arm = [low[0]!.clone().lerp(high[0]!, smooth(0, 0.7, o))];
    for (let i = 1; i <= M; i++) {
      const t = smooth(0, 1, o * 1.3 - 0.3 * (i / M));
      a.subVectors(low[i]!, low[i - 1]!);
      d.subVectors(high[i]!, high[i - 1]!);
      const la = a.length(), ld = d.length();
      q.setFromUnitVectors(a.divideScalar(la), d.divideScalar(ld));
      a.applyQuaternion(new THREE.Quaternion().slerp(q, t));
      arm.push(arm[i - 1]!.clone().addScaledVector(a, mix(la, ld, t)));
    }
    const places: THREE.Vector3[][] = [], turns: THREE.Quaternion[][] = [];
    feathers.forEach((f, i) => {
      const [fold, wide] = rest[i]!;
      const place: THREE.Vector3[] = [], turn: THREE.Quaternion[] = [];
      for (let j = 0; j < f.n; j++) {
        const s = f.s[j]!;
        const u = f.row ? f.u : s;
        const t = smooth(0, 1, f.row ? o * 1.24 - 0.03 - 0.18 * u - 0.03 * s : o * 1.3 - 0.3 * u);
        turn.push(fold.turn[j]!.clone().slerp(wide.turn[j]!, t));
        if (!f.row) place.push(along(arm, s, new THREE.Vector3()));
        else if (j === 0) place.push(p.copy(roots[i]![0]!).lerp(roots[i]![1]!, t).applyQuaternion(turn[0]!).add(along(arm, f.u, c)).clone());
        else place.push(p.copy(local[i]![0]![j - 1]!).lerp(local[i]![1]![j - 1]!, t).applyQuaternion(turn[j - 1]!).add(place[j - 1]!).clone());
      }
      places.push(place);
      turns.push(turn);
    });
    feathers.forEach((f, i) => {
      const place = places[i]!, turn = turns[i]!, inner = feathers[i - 1]?.row === f.row && f.row ? places[i - 1]! : null;
      // Folded they press flat; the arm is plumper spread out.
      const flat = !f.row ? mix(0.8, 1.2, smooth(0.1, 0.8, o)) : mix(f.row.kind === 'flight' ? 0.55 : 0.75, 1, smooth(0.1, 0.8, o));
      const push = new Float32Array(f.n), tilt = new Float32Array(f.n), cover = new Float32Array(f.n).fill(-1.6);
      for (let j = 0; j < f.n; j++) {
        a.set(1, 0, 0).applyQuaternion(turn[j]!);
        // Like roof tiles: each one tucks its inner edge under the neighbour's outer one.
        let gap = 0.05;
        if (inner && f.row) {
          const g = feathers[i - 1]!;
          let near = 9, m = 0;
          for (let x = 0; x < g.n; x++) {
            const dd = inner[x]!.distanceTo(place[j]!);
            if (dd < near) { near = dd; m = x; }
          }
          gap = Math.max(0.008, p.subVectors(place[j]!, inner[m]!).dot(a));
          const past = m === g.n - 1 ? 1 : 0;
          cover[j] = past ? -1.6 : Math.min(1, Math.max(-1.6, (g.w[m]! - gap) / Math.max(0.012, f.w[j]!)));
        }
        tilt[j] = f.row ? Math.min(0.42, flat * ((f.row.thick * 0.95) / gap + f.row.camber * 1.1)) : 0;
      }
      for (let pass = 0; pass < 2; pass++) {
        let was = cover[0]!;
        for (let j = 0; j < f.n; j++) {
          const here = cover[j]!;
          cover[j] = (was + 2 * here + (cover[j + 1] ?? here)) / 4;
          was = here;
        }
      }
      const w = f.w;
      const write = (): void => {
        for (let j = 0; j < f.n; j++) {
          const e = (tilt[j]! + tilt[Math.max(0, j - 1)]! + tilt[Math.min(f.n - 1, j + 1)]!) / 3;
          a.set(1, 0, 0).applyQuaternion(turn[j]!);
          up.set(0, 0, 1).applyQuaternion(turn[j]!);
          const x = (f.at + j) * F;
          // Under-feathers fold away between the wing and the flank.
          const small = f.row?.kind === 'under' ? mix(0.55, 1, smooth(0.05, 0.6, o)) : f.row ? mix(0.92, 1, o) : flat;
          place[j]!.toArray(out, x);
          for (let y = 0; y < 3; y++) {
            const A = a.getComponent(y), U = up.getComponent(y);
            out[x + 3 + y] = (A * Math.cos(e) + U * Math.sin(e)) * small;
            out[x + 6 + y] = (U * Math.cos(e) - A * Math.sin(e)) * flat;
          }
          out[x + 9] = cover[j]!;
        }
      };
      write();
      // Off the coat, everywhere, whatever the curve says.
      for (let round = 0; round < 4 && f.row; round++) {
        let any = false;
        for (let j = 0; j < f.n; j++) {
          const x = (f.at + j) * F;
          push[j] = 0;
          if (out[x]! > 0.62) continue;
          for (const v of [-1, -0.5, 0, 0.5, 1]) {
            const h = v ? 0 : -f.row.thick * 0.6;
            const X = out[x]! + out[x + 3]! * v * w[j]! + out[x + 6]! * h, Y = out[x + 1]! + out[x + 4]! * v * w[j]! + out[x + 7]! * h, Z = out[x + 2]! + out[x + 5]! * v * w[j]! + out[x + 8]! * h;
            push[j] = Math.max(push[j]!, mix(CLEAR, ROOM, smooth(0.3, 0.6, o)) - sdf(X, Y, Z));
          }
          if (push[j]! > 0) any = true;
        }
        if (!any) break;
        for (let j = 0; j < f.n; j++) {
          const by = Math.max(push[j]!, 0.7 * (push[j - 1] ?? 0), 0.7 * (push[j + 1] ?? 0));
          if (by > 0) place[j]!.addScaledVector(normalAt(place[j]!.x, place[j]!.y, place[j]!.z, n), by * 1.05);
        }
        write();
      }
    });
    keys.push(out);
  }
  const give = new Float32Array(stations);
  for (const f of feathers) if (f.row) f.s.forEach((s, j) => (give[f.at + j] = s * s * (f.row!.kind === 'flight' ? 1 : 0.35)));
  return (shared = { stations, keys, give, skin: { station: Uint16Array.from(station), off: Float32Array.from(off), nor: Float32Array.from(nor), vane: Float32Array.from(vane), tint: Float32Array.from(tint), index } });
}

/** Feathers: a pale shaft, fine barbs, soft shade where one slips under the next, light through the tips. */
function featherMaterial(rim: string): THREE.MeshStandardMaterial {
  const m = coatMaterial({ vertexColors: true, roughness: 0.46, envMapIntensity: 0.7, rim, rimStrength: 0.26, rimPower: 3 });
  const coat = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    coat.call(m, s, r);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 vane; attribute float cover; varying vec4 vVane; varying float vCover;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVane = vane; vCover = cover;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vVane; varying float vCover; float thin = 0.0;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float v = vVane.x, s = vVane.y, isVane = step(-0.5, vVane.w), upper = max(0.0, vVane.w);
          float px = fwidth(v) + 0.0001;
          float shaft = smoothstep(0.075 * (1.15 - s) + px, 0.0, abs(v)) * (1.0 - smoothstep(0.8, 0.95, s));
          float b = (s * 34.0 - abs(v) * 5.0), bw = fwidth(b);
          float barb = sin(b * 6.2832) * (1.0 - smoothstep(0.18, 0.5, bw));
          float under = smoothstep(0.6, 0.0, v - vCover) * upper;
          float root = (1.0 - smoothstep(vVane.z - 0.04, vVane.z + 0.24, s)) * step(0.01, vVane.z);
          float shade = 1.0 - 0.46 * under - 0.32 * root * (1.0 - 0.4 * under);
          vec3 deep = diffuseColor.rgb * mix(vec3(0.94, 0.9, 0.95), diffuseColor.rgb, 0.4);
          diffuseColor.rgb = mix(deep * 0.7, diffuseColor.rgb, mix(1.0, (shade - 0.5) * 2.0, isVane));
          diffuseColor.rgb *= 1.0 + isVane * (0.028 * barb * (0.3 + 0.7 * abs(v)) - 0.05 * smoothstep(0.24, 0.07, abs(v)) * (1.0 - shaft));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), isVane * (0.34 * shaft + 0.3 * smoothstep(0.7, 1.0, abs(v)) * (1.0 - under)));
          thin = isVane * smoothstep(0.25, 0.9, s) * (1.0 - 0.6 * under);
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#if NUM_DIR_LIGHTS > 0
          outgoingLight += diffuseColor.rgb * directionalLights[0].color * saturate(-dot(normal, directionalLights[0].direction)) * (0.06 + 0.2 * thin) * 0.5;
        #endif
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `${key}|feather`;
  return m;
}

/** One pair of wings that can fold along the flanks or open and beat. */
export class Wings {
  readonly group = new THREE.Group();
  private readonly rig = wingRig();
  private readonly geometry = new THREE.BufferGeometry();
  private readonly now = new Float32Array(this.rig.stations * F);
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private readonly cover: THREE.BufferAttribute;
  private slow = 0;
  private wasOpen = -1;
  private wasFlap = 0;
  private wasLag = 0;

  constructor([inner, outer]: [string, string], rim: string) {
    const { skin } = this.rig;
    const count = skin.station.length;
    const moving = (size: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    this.position = moving(3);
    this.normal = moving(3);
    this.cover = moving(1);
    const col = new Float32Array(count * 3);
    const a = new THREE.Color(inner), b = new THREE.Color(outer), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const row = skin.tint[i * 3]!, u = skin.tint[i * 3 + 1]!, s = skin.tint[i * 3 + 2]!;
      const t = row === 0 ? 0.05 : row === 1 ? mix(0.1, 1, smooth(0.42, 1, s)) * mix(0.8, 1, u) : row === 2 ? 0.05 + 0.36 * smooth(0.3, 1, s) : row === 3 ? 0.03 + 0.2 * smooth(0.3, 1, s) : row === 4 ? 0.1 * s : 0.12 + 0.2 * s;
      c.copy(a).lerp(b, t).toArray(col, i * 3);
    }
    const g = this.geometry;
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    g.setAttribute('cover', this.cover);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('vane', new THREE.BufferAttribute(skin.vane, 4));
    g.setIndex(skin.index);
    const mat = featherMaterial(rim);
    for (const side of [1, -1]) {
      const mesh = new THREE.Mesh(g, mat);
      mesh.scale.x = side;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    this.pose(0, 0);
  }

  /** `open` 0 folded … 1 spread; `flap` in radians, up is positive; `dt` lets the tips trail behind the beat. */
  pose(open: number, flap: number, dt = 1 / 60): void {
    const o = Math.min(1, Math.max(0, open));
    this.slow += (flap - this.slow) * (1 - Math.exp(-13 * dt));
    const lag = this.slow - flap;
    // Folded and still: nothing to do.
    if (Math.abs(o - this.wasOpen) < 2e-4 && Math.abs(flap - this.wasFlap) * o < 2e-4 && Math.abs(lag - this.wasLag) * o < 2e-4) return;
    this.wasOpen = o;
    this.wasFlap = flap;
    this.wasLag = lag;
    const { keys, give, skin, stations } = this.rig, now = this.now;
    const x = Math.min(KEYS - 1.0001, o * (KEYS - 1)), k = Math.floor(x), t = x - k;
    const K = keys[k]!, L = keys[k + 1]!;
    const beat = smooth(0.25, 0.95, o);
    // On the way it is lifted clear of the flank, so it opens like a fan and not like a shelf.
    const lift = 0.55 * smooth(0.1, 0.5, o) * smooth(1, 0.55, o);
    for (let i = 0; i < stations; i++) {
      const at = i * F;
      for (let j = 0; j < F; j++) now[at + j] = K[at + j]! + (L[at + j]! - K[at + j]!) * t;
      if (beat === 0 && lift === 0) continue;
      const dx = now[at]! - HINGE_X, dy = now[at + 1]! - HINGE_Y;
      const far = Math.sqrt(dx * dx + dy * dy) / REACH;
      // The root hardly moves; the beat grows outwards.
      const near = far < 0.3 ? far * far * (33.33 - 74.07 * far) : 1;
      const turn = lift * near + beat * (flap * (0.72 + 0.26 * far) * (0.3 + 0.7 * near) + lag * (0.55 * far + 0.5 * give[i]! * Math.min(1, far * 1.6)));
      const c = Math.cos(turn), s = Math.sin(turn);
      now[at] = HINGE_X + dx * c - dy * s;
      now[at + 1] = HINGE_Y + dx * s + dy * c;
      for (let j = 3; j < 9; j += 3) {
        const vx = now[at + j]!, vy = now[at + j + 1]!;
        now[at + j] = vx * c - vy * s;
        now[at + j + 1] = vx * s + vy * c;
      }
    }
    const P = this.position.array as Float32Array, N = this.normal.array as Float32Array, C = this.cover.array as Float32Array;
    const { station, off, nor } = skin;
    for (let i = 0, n = station.length; i < n; i++) {
      const at = station[i]! * F, v = i * 3;
      const ax = now[at + 3]!, ay = now[at + 4]!, az = now[at + 5]!, ux = now[at + 6]!, uy = now[at + 7]!, uz = now[at + 8]!;
      const w = off[i * 2]!, h = off[i * 2 + 1]!;
      P[v] = now[at]! + ax * w + ux * h;
      P[v + 1] = now[at + 1]! + ay * w + uy * h;
      P[v + 2] = now[at + 2]! + az * w + uz * h;
      const na = nor[v]!, nd = nor[v + 1]!, nu = nor[v + 2]!;
      N[v] = ax * na + (uy * az - uz * ay) * nd + ux * nu;
      N[v + 1] = ay * na + (uz * ax - ux * az) * nd + uy * nu;
      N[v + 2] = az * na + (ux * ay - uy * ax) * nd + uz * nu;
      C[i] = now[at + 9]!;
    }
    this.position.needsUpdate = this.normal.needsUpdate = this.cover.needsUpdate = true;
  }

  /** Triangles for the pair. */
  get triangles(): number {
    return (this.rig.skin.index.length / 3) * 2;
  }
}

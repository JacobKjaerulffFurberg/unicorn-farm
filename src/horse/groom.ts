/**
 * The cut: where the guide chains rest, and the locks combed over them. Guides are few and swing
 * like hair; every lock follows a blend of its nearest guides, so neighbours always move together.
 * A closed layer underneath keeps the skin from ever showing.
 */
import * as THREE from 'three';
import { normalAt, pushOut, sdf, type BoneName } from './body';
import { POINTS } from './strands';

export interface Guide {
  bone: BoneName;
  /** What moves its root, and how much: like the skin it grows from, only softer, so no gap opens at the withers. */
  grip: [BoneName, number][];
  rest: THREE.Vector3[];
  /** Away from the horse at each point, at rest. */
  away: THREE.Vector3[];
  /** Tail only: the middle of the tail, which a braid follows. */
  center?: THREE.Vector3[];
  /** Which way is "away from the horse" on the whole. */
  out: THREE.Vector3;
  /** How much it hangs straight down whichever way the horse leans: 0 not at all … 1. */
  hang: number;
  /** The guides on either side in the same sheet. */
  prev: number;
  next: number;
  /** The same guide on the other side of the neck: the two run into each other over the crest. */
  partner: number;
  /** 0 floppy … 1 stiff. */
  stiff: number;
  /** How far the hair lies outside this guide: what is pinned on sits there. */
  lift: number;
}

/** A blend of up to four guides. */
export interface Chain {
  guides: [number, number, number, number];
  weights: [number, number, number, number];
}

export interface Groom {
  guides: Guide[];
  chains: Chain[];
  /** The chain down the middle of the tail. */
  center: number;
  geometry: THREE.BufferGeometry;
}

/** Repeatable randomness, so everyone has the same good hair day. */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Spread points evenly along a path, so every part of a lock swings alike. */
function even(path: THREE.Vector3[]): THREE.Vector3[] {
  return new THREE.CatmullRomCurve3(path, false, 'centripetal').getSpacedPoints(POINTS - 1);
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** The body's own shapes along the crest (see SHAPES in body.ts): from (y, z), to (y, z), radius there and there. */
const CREST: [BoneName, number, number, number, number, number, number][] = [
  ['body', 0.93, -0.36, 0.95, 0.28, 0.335, 0.34], ['neck', 1.06, 0.38, 1.56, 0.66, 0.265, 0.185], ['head', 1.79, 0.7, 1.76, 0.76, 0.3, 0.285],
];
function gripAt(p: THREE.Vector3): Guide['grip'] {
  const d = CREST.map(([, ay, az, by, bz, ra, rb]) => {
    const y = by - ay, z = bz - az, u = Math.min(1, Math.max(0, ((p.y - ay) * y + (p.z - az) * z) / (y * y + z * z)));
    return Math.hypot(p.x, p.y - ay - y * u, p.z - az - z * u) - ra - (rb - ra) * u;
  });
  const best = Math.min(...d), w = d.map((x) => Math.exp((best - x) / 0.12)), sum = w.reduce((a, b) => a + b, 0);
  return CREST.map(([bone], i): [BoneName, number] => [bone, w[i]! / sum]).filter(([, x]) => x > 0.01);
}
/** Down onto the horse, `gap` above the skin. */
function lay(p: THREE.Vector3, gap: number): THREE.Vector3 {
  const n = V(0, 0, 0);
  for (let k = 0; k < 4; k++) p.addScaledVector(normalAt(p.x, p.y, p.z, n), gap - sdf(p.x, p.y, p.z));
  return p;
}
const mix = THREE.MathUtils.lerp, step = THREE.MathUtils.smoothstep;
// Saved flowers know their guide by number, so these stay as they are: mane left and right, forelock, tail.
const MANE = 6, FRINGE = 4, TAIL = 8;
/** Added after them: the crown, between the ears and down behind them, three on each side. */
const CROWN = 3;
/** And the temples: the forelock swept back in front of and under each ear, until it meets the crown. */
const TEMPLE = 2;

function guides(r: () => number, winged: boolean, horned: boolean): Guide[] {
  const list: Guide[] = [];
  const add = (g: Omit<Guide, 'away' | 'rest' | 'grip'> & { path: THREE.Vector3[] }, away?: (p: THREE.Vector3, i: number) => THREE.Vector3): void => {
    const { path, ...rest } = g, points = even(path);
    list.push({ ...rest, grip: g.partner < 0 ? [[g.bone, 1]] : gripAt(points[0]!), rest: points, away: points.map((p, i) => (away ? away(p, i) : normalAt(p.x, p.y, p.z, V(0, 0, 0)))) });
  };
  // ---- the mane: up off the crest, over, and down both sides of the neck in one long S.
  const crest = new THREE.CatmullRomCurve3([[2.07, 0.53], [1.86, 0.39], [1.6, 0.4], [1.4, 0.28], [1.22, 0.1]].map(([y, z]) => pushOut(V(0, y!, z!), 0.045)));
  for (const side of [1, -1]) for (let i = 0; i < MANE; i++) {
    const u = (i + 0.5) / MANE, wild = r() - 0.5;
    const root = crest.getPointAt(0.03 + (winged ? 0.8 : 0.93) * u);
    const tip = winged ? V(0.37, mix(1.0, 0.9, u), mix(0.6, 0.25, u)) : V(0.38, mix(0.9, 0.62, u ** 0.8), mix(0.6, -0.1, u));
    tip.y += wild * 0.1 + (side > 0 ? -0.03 : 0.03);
    const path = [root];
    const N = 14;
    for (let k = 1; k <= N; k++) {
      const s = k / N, over = Math.sin(Math.min(1, s * mix(1.9, 1.5, u)) * Math.PI * 0.5);
      const v = V(
        side * tip.x * over * mix(mix(0.8, 1, u), 1, s),
        mix(root.y, tip.y, s ** 1.25) + mix(0.08, 0.03, u) * Math.sin(Math.min(1, s * 3) * Math.PI),
        // Back from the poll, then sweeping forward to the chest and out again at the tips.
        mix(root.z, tip.z, step(s, 0.05, 1)) - mix(0.13, 0.07, u) * Math.sin(Math.min(1, s * 1.4) * Math.PI) + (winged ? 0.035 : 0.075) * Math.sin((s - 0.35) * 5.2) * step(s, 0.35, 0.7),
      );
      path.push(lay(v, 0.03 + 0.045 * Math.sin(Math.min(1, s * 2.6 + 0.12) * Math.PI) ** 2 + 0.015 * (1 - step(s, 0, 0.3))));
    }
    const at = list.length;
    add({ path, prev: i ? at - 1 : -1, next: i < MANE - 1 ? at + 1 : -1, partner: side > 0 ? at + MANE : at - MANE, bone: u < 0.25 ? 'head' : 'neck', out: V(side, 0.35, -0.2).normalize(), hang: mix(0.35, 0.88, Math.min(1, u * 1.6)), stiff: 0.8, lift: 0.062 });
  }
  // ---- the forelock: out between the ears, parted by the horn: short in front, long past the temples.
  const fringe: [THREE.Vector3[], number][] = [
    [[V(-0.02, 2.07, 0.6), V(-0.1, 2.11, 0.72), V(-0.2, 2.03, 0.82), V(-0.29, 1.88, 0.79), V(-0.32, 1.7, 0.75), V(-0.3, 1.55, 0.79)], 0.03],
    [horned ? [V(-0.012, 2.08, 0.62), V(-0.05, 2.11, 0.75), V(-0.105, 2.07, 0.88), V(-0.16, 2.02, 0.95), V(-0.22, 1.96, 0.91)] : [V(0.03, 2.08, 0.62), V(0.02, 2.12, 0.75), V(-0.01, 2.06, 0.92), V(-0.06, 1.95, 1.02), V(-0.12, 1.87, 1.05)], 0.03],
    [horned ? [V(0.012, 2.08, 0.62), V(0.05, 2.12, 0.75), V(0.1, 2.08, 0.89), V(0.165, 2.02, 0.97), V(0.235, 1.95, 0.92)] : [V(-0.03, 2.08, 0.62), V(-0.005, 2.125, 0.75), V(0.045, 2.065, 0.92), V(0.09, 1.96, 1.02), V(0.15, 1.9, 1.02)], 0.03],
    [[V(0.02, 2.07, 0.6), V(0.1, 2.12, 0.72), V(0.21, 2.03, 0.82), V(0.3, 1.87, 0.79), V(0.33, 1.66, 0.74), V(0.31, 1.46, 0.79)], 0.03],
  ];
  fringe.forEach(([path, gap], i) => {
    const at = list.length;
    add({ path: path.map((p, k) => (k ? pushOut(p, gap) : p)), prev: i ? at - 1 : -1, next: i < FRINGE - 1 ? at + 1 : -1, partner: -1, bone: 'head', out: V(i < 2 ? -0.5 : 0.5, 0.5, 0.7).normalize(), hang: 0, stiff: 1.8, lift: 0.035 });
  });
  // ---- the tail: up in a proud arch, then one long full fall with a flick at the end.
  const spine = new THREE.CatmullRomCurve3([[1.04, -0.5], [1.14, -0.61], [1.235, -0.73], [1.25, -0.87], [1.12, -0.99], [0.88, -1.05], [0.6, -1.02], [0.34, -1.03], [0.16, -1.13]].map(([y, z]) => V(0, y!, z!)));
  const center = even(spine.points);
  const x = V(1, 0, 0), t = V(0, 0, 0), b = V(0, 0, 0);
  for (let i = 0; i < TAIL; i++) {
    const long = 0.92 + 0.08 * Math.cos(i * 2.4) + 0.05 * (r() - 0.5);
    const path = Array.from({ length: 13 }, (_, k) => {
      const q = k / 12, s = q * Math.min(1, long), a = (i / TAIL) * Math.PI * 2 + 0.5 * q;
      spine.getPointAt(s, b);
      spine.getTangentAt(s, t);
      const n = V(0, 0, 0).crossVectors(t, x).normalize();
      // Underneath it stays gathered until the arch is past: no lock has to fold back on itself in the bend.
      const under = Math.max(0, Math.sin(a)), R = 0.066 - 0.016 * under + 0.155 * step(q, 0.17 + 0.25 * under, 0.62 + 0.16 * under) * (1 - 0.35 * step(q, 0.6, 1));
      return b.clone().addScaledVector(x, Math.cos(a) * R * 1.15).addScaledVector(n, Math.sin(a) * R);
    });
    const at = list.length, first = at - i, a = (i / TAIL) * Math.PI * 2 + 0.25;
    const out = V(Math.cos(a), 0.1, Math.sin(a)).normalize();
    add({ path, prev: first + ((i + TAIL - 1) % TAIL), next: first + ((i + 1) % TAIL), partner: -1, bone: 'body', center, out, hang: 0.45, stiff: 0.42, lift: 0.08 }, (p, k) => p.clone().sub(center[k]!).normalize());
  }
  // ---- the crown: from between the ears, round behind them and down into the mane.
  const crown = [
    [[0.0, 2.08, 0.63], [0.05, 2.1, 0.54], [0.15, 2.04, 0.48], [0.25, 1.92, 0.48], [0.3, 1.76, 0.5], [0.3, 1.58, 0.52], [0.26, 1.42, 0.54]],
    [[0.0, 2.07, 0.55], [0.07, 2.07, 0.47], [0.17, 1.98, 0.42], [0.25, 1.83, 0.42], [0.28, 1.65, 0.44], [0.27, 1.46, 0.48], [0.27, 1.3, 0.5]],
    [[0.0, 2.02, 0.47], [0.08, 1.99, 0.4], [0.17, 1.88, 0.37], [0.24, 1.73, 0.37], [0.26, 1.55, 0.4], [0.26, 1.36, 0.44], [0.29, 1.18, 0.47]],
  ];
  for (const side of [1, -1]) crown.forEach((path, i) => {
    const at = list.length, n = path.length - 1;
    add({ path: path.map(([x, y, z], k) => lay(V(side * x!, y!, z!), 0.03 + 0.016 * Math.sin(Math.min(1, (k / n) * 2 + 0.2) * Math.PI))), prev: i ? at - 1 : -1, next: i < CROWN - 1 ? at + 1 : -1, partner: side > 0 ? at + CROWN : at - CROWN, bone: 'head', out: V(side, 0.4, -0.4).normalize(), hang: 0.35, stiff: 1.1, lift: 0.05 });
  });
  // ---- the temples
  const temple = [
    [[0.02, 2.08, 0.64], [0.09, 2.11, 0.73], [0.2, 2.03, 0.77], [0.29, 1.88, 0.73], [0.32, 1.71, 0.69], [0.31, 1.53, 0.68], [0.28, 1.38, 0.69]],
    [[0.02, 2.08, 0.62], [0.1, 2.1, 0.71], [0.22, 1.98, 0.7], [0.29, 1.83, 0.62], [0.31, 1.66, 0.59], [0.3, 1.48, 0.59], [0.27, 1.32, 0.6]],
  ];
  for (const side of [1, -1]) temple.forEach((path, i) => {
    const at = list.length;
    add({ path: path.map(([x, y, z], k) => (k ? lay(V(side * x!, y!, z!), 0.026) : V(side * x!, y!, z!))), prev: i ? at - 1 : -1, next: i < TEMPLE - 1 ? at + 1 : -1, partner: -1, bone: 'head', out: V(side, 0.4, 0.2).normalize(), hang: 0, stiff: 1.6, lift: 0.04 });
  });
  return list;
}

interface Style {
  /** Along the chain, from … to. */
  from?: number;
  to: number;
  width: number;
  arch: number;
  lift: number;
  /** Lifts off towards the tip. */
  flick: number;
  shade: number;
  wave: number;
  phase: number;
  drift: number;
  color: number;
  /** Which way the colours run across it. */
  tint?: number;
  fray?: number;
  rings: number;
  /** Quads across. */
  across: number;
  braid?: [number, number, number, number];
  /** How deep under the rest it starts. */
  sink?: number;
  /** Where along the chain it rises out of the rest. */
  grow?: [number, number];
  /** Wide where it grows, or gathered. */
  root?: number;
  /** Higher: comes to its point later. */
  taper?: number;
  /** How far along it is at its widest. */
  full?: number;
}

export function groom(seed: number, winged: boolean, horned: boolean): Groom {
  const r = rng(seed), list = guides(r, winged, horned);
  const chains: Chain[] = [];
  const P: number[] = [], shape: number[] = [], flow: number[] = [], seeds: number[] = [], look: number[] = [], braid: number[] = [], index: number[] = [];

  /** A chain at `g` guides along a sheet that starts at `first`. */
  const chain = (first: number, count: number, g: number, ring = false): number => {
    const x = ring ? g : Math.min(count - 1, Math.max(0, g)), beyond = g - x;
    const a = ring ? Math.floor(x) : Math.min(count - 2, Math.floor(x)), f = x - a, f2 = f * f, f3 = f2 * f;
    const w: Chain['weights'] = [-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1, -1.5 * f3 + 2 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2];
    const at = [-1, 0, 1, 2].map((d) => first + (ring ? (a + d + count) % count : Math.min(count - 1, Math.max(0, a + d)))) as Chain['guides'];
    // Past the last guide, carry straight on.
    if (beyond) { w[1] -= beyond; w[2] += beyond; }
    return chains.push({ guides: at, weights: w }) - 1;
  };
  const vertex = (c: number, s: number, x: number, sh: number[], fl: number[], lk: number[], br: number[]): number => {
    P.push(c, s, x);
    shape.push(...sh);
    flow.push(fl[0]!, fl[1]!, fl[2]!);
    seeds.push(fl[3]!);
    look.push(...lk);
    braid.push(...br);
    return P.length / 3 - 1;
  };
  const quad = (a: number, b: number, c: number, d: number): void => { index.push(a, b, c, b, d, c); };

  const lock = (c: number, o: Style): void => {
    const id = r(), from = o.from ?? 0, tile = r();
    let last = -1;
    for (let i = 0; i <= o.rings; i++) {
      const u = i / o.rings, q = o.rings > 40 ? (u < 0.88 ? u / 0.88 * 0.76 : 0.76 + (u - 0.88) * 2) : u, s = mix(from, o.to, q); // a braid bends most, its tuft hardly
      // Gathered at the root, full in the middle, down to a point.
      const w = o.width * mix(o.root ?? 0.6, 1, step(q, 0, o.full ?? 0.3)) * Math.max(0.02, 1 - q ** (o.taper ?? 2.1));
      const grown = step(s, o.grow?.[0] ?? from, o.grow?.[1] ?? from + 0.2);
      for (let j = 0; j <= o.across; j++) {
        const x = (j / o.across) * 2 - 1;
        const v = vertex(c, s, x, [w, o.arch * grown * (w / o.width), mix(-(o.sink ?? 0.045), o.lift, grown) + o.flick * q ** 3, o.shade], [o.wave, o.phase, o.drift, id], [o.color + x * o.width * 0.5 * (o.tint ?? 1), tile + x * w * 3.2, q, o.fray ?? 1], o.braid ?? [-1, 0, 0, 0]);
        if (!j) { if (last >= 0) for (let k = 0; k < o.across; k++) quad(last + k, last + k + 1, v + k, v + k + 1); last = v; }
      }
    }
  };

  // ---- the mane
  const span = 5 / 6; // the last colour ends at the withers, it doesn't run back into the first
  /** Closed underneath, from the crest down, its hem hidden and frayed. */
  const sheet = (first: number, count: number, flip: number, hue: [number, number]): void => {
    const COLS = 13, ROWS = 10;
    let last = -1;
    for (let i = 0; i <= COLS; i++) {
      const u = i / COLS, g = mix(-0.75, count - 0.25, u), c = chain(first, count, g), rim = Math.min(1, Math.min(i, COLS - i));
      const base = P.length / 3;
      for (let k = 0; k <= ROWS; k++) {
        // It folds back up inside itself to the crest, along the hem and at both ends: closed whichever way it swings.
        const down = Math.min(1, k / 7), back = Math.max(0, k - 7) / 3, tuck = Math.max(1 - rim, back);
        const s = 0.55 * (0.6 + 0.4 * Math.min(1, Math.min(i, COLS - i) / 3)) * down * (1 - tuck);
        vertex(c, s, 0, [0, 0, mix(0.004, -0.08, tuck), mix(0.84, 0.72, tuck)], [0, 0, 0, 0.5], [mix(hue[0], hue[1], u), u * 3.1, k / ROWS, 0], [-1, 0, 0, 0]);
      }
      if (last >= 0) for (let k = 0; k < ROWS; k++) if (flip > 0) quad(base + k, last + k, base + k + 1, last + k + 1); else quad(last + k, base + k, last + k + 1, base + k + 1);
      last = base;
    }
  };
  for (const first of [0, MANE]) {
    const flip = first ? -1 : 1;
    sheet(first, MANE, flip, [0, span]);
    const locks = (n: number, o: (i: number, u: number) => Style): void => {
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 + (r() - 0.5) * 0.7) / n;
        const s = o(i, u);
        // At the poll it stays on its own side: an end there would stick up between the ears.
        lock(chain(first, MANE, u * MANE - 0.5), { tint: -flip, sink: 0.01, grow: [-0.17, 0.34], ...s, from: u < 0.16 || u > 0.9 ? 0 : (s.from ?? 0) });
      }
    };
    const color = (u: number, by: number): number => Math.min(span, Math.max(0, u * span + (r() - 0.5) * by));
    const wave = (u: number): number => 1.2 + u * 1.4 + r() * 0.6;
    // Every other lock starts on the far side of the crest, so there is no parting to see.
    const over = (i: number): number => (((first ? 1 : 0) + i) % 2 ? -0.17 + 0.05 * r() : -0.03);
    // From the inside out: a full layer, long locks over it, a few slim ones on top, and wisps.
    locks(8, (_, u) => ({ to: 0.86 + 0.1 * r(), width: 0.09, arch: 0.024, lift: 0.012, flick: 0.01, shade: 0.9, wave: 0.05, phase: wave(u), drift: (r() - 0.5) * 0.06, color: color(u, 0.1), rings: 17, across: 2, root: 0.12 }));
    locks(9, (i, u) => ({ from: over(i), to: 0.84 + 0.16 * r(), width: 0.055 + 0.035 * r(), arch: 0.034, lift: 0.024 + 0.012 * (i % 3), flick: 0.03, shade: 0.99, wave: 0.07, phase: wave(u), drift: (r() - 0.5) * 0.1, color: color(u, 0.16), rings: 20, across: 4, root: 0.08 }));
    locks(6, (i, u) => ({ from: over(i + 1), to: 0.62 + 0.34 * r(), width: 0.026 + 0.018 * r(), arch: 0.016, lift: 0.058 + 0.007 * (i % 2), flick: 0.04, shade: 1.04, wave: 0.085, phase: wave(u), drift: (r() - 0.5) * 0.16, color: color(u, 0.22), rings: 20, across: 2, root: 0.08 }));
    locks(4, (_, u) => ({ to: 0.8 + 0.2 * r(), width: 0.011, arch: 0.004, lift: 0.065, flick: 0.05, shade: 1.05, wave: 0.1, phase: wave(u) + 0.6, drift: (r() - 0.5) * 0.16, color: color(u, 0.3), rings: 13, across: 2 }));
  }
  // ---- the forelock: two sweeps that never cross the horn
  const F = MANE * 2;
  for (const half of [0, 1]) {
    const put = (g: number, o: Partial<Style>): void => lock(chain(F + half * 2, 2, half ? g : 1 - g), { to: 1, width: 0.055, arch: 0.024, lift: 0.008, flick: 0.012, shade: 1, wave: 0.018, phase: r() * 2 + (half ? 0 : 3), drift: 0, color: half ? 0.04 + g * 0.16 : 0.5 + g * 0.2, rings: 14, across: 4, root: 0.8, ...o });
    put(0.05, { width: 0.06 });
    put(0.4, { width: 0.06, lift: 0.004, to: 0.85, shade: 0.92 });
    put(0.75, { width: 0.06, lift: 0.002, to: 0.9, shade: 0.92 });
    put(1, { width: 0.055, lift: 0.012 });
    put(0.25, { width: 0.02, lift: 0.024, arch: 0.01, to: 0.95, across: 2, shade: 1.06 });
    put(0.9, { width: 0.02, lift: 0.028, arch: 0.01, to: 0.92, across: 2, shade: 1.06, drift: 0.04 });
    // Fuller: a second layer over the first.
    put(0.2, { width: 0.045, lift: 0.018, to: 0.94, color: half ? 0.08 : 0.56 });
    put(0.55, { width: 0.045, lift: 0.014, to: 0.88, shade: 0.97 });
    put(0.85, { width: 0.045, lift: 0.02, to: 0.97 });
    put(0.6, { width: 0.008, lift: 0.028, arch: 0.003, across: 2, wave: 0.04, flick: 0.03, shade: 1.06 });
  }
  // ---- the tail: a ring of locks round a closed middle
  const Z = F + FRINGE;
  {
    const COLS = 12, ROWS = 12;
    let last = -1;
    for (let i = 0; i <= COLS; i++) {
      const c = chain(Z, TAIL, ((i % COLS) / COLS) * TAIL, true), base = P.length / 3;
      for (let k = 0; k <= ROWS; k++) vertex(c, (k / ROWS) * 0.76, 0, [0, 0, -0.012 - 0.13 * step(k / ROWS, 0.6, 1), 0.74], [0, 0, 0, 0.5], [i / COLS, (i / COLS) * 3, k / ROWS, 1], [i % 3, (i / COLS) * 6.28, 0, 0.1]);
      if (last >= 0) for (let k = 0; k < ROWS; k++) quad(last + k, base + k, last + k + 1, base + k + 1);
      last = base;
    }
    const ring = (n: number, o: (i: number, u: number) => Style): void => {
      for (let i = 0; i < n; i++) {
        const u = (i + (r() - 0.5) * 0.4) / n;
        lock(chain(Z, TAIL, u * TAIL, true), { sink: 0.006, grow: [0.1, 0.4], full: 0.55, ...o(i, u) });
      }
    };
    // Twelve wide ones, four to each strand once it is braided; the rest hides inside until the tuft.
    ring(12, (i, u) => ({ to: 0.9 + 0.1 * r(), taper: 2.4, width: 0.092, arch: 0.026, lift: 0.004 + 0.008 * (i % 2), flick: 0.02, shade: 0.95, wave: 0.05, phase: 1 + 0.7 * r(), drift: (r() - 0.5) * 0.08, color: u + (r() - 0.5) * 0.08, rings: 46, across: 3, root: 0.2, braid: [Math.floor(i / 4), ((i % 4) / 4) * 6.2832, 1.0, i % 2 ? 0.87 : 1] }));
    const inside = (): [number, number, number, number] => [Math.floor(r() * 3), r() * 6.28, 0.5, 0.3];
    ring(10, (i, u) => ({ to: 0.8 + 0.2 * r(), taper: 2.6, width: 0.036 + 0.024 * r(), arch: 0.018, lift: 0.028 + 0.008 * (i % 2), flick: 0.03, shade: 1.04, wave: 0.05, phase: 1 + r(), drift: (r() - 0.5) * 0.14, color: u + (r() - 0.5) * 0.25, rings: 18, across: 2, root: 0.2, braid: inside() }));
    ring(7, (_, u) => ({ to: 0.86 + 0.14 * r(), width: 0.011, arch: 0.004, lift: 0.035, flick: 0.04, shade: 1.05, wave: 0.07, phase: 1 + r(), drift: (r() - 0.5) * 0.12, color: u + (r() - 0.5) * 0.3, rings: 13, across: 2, braid: inside() }));
  }
  // ---- the crown
  for (const side of [0, 1]) {
    const first = Z + TAIL + side * CROWN, flip = side ? -1 : 1;
    sheet(first, CROWN, flip, [0, 0.05]);
    const put = (n: number, o: (i: number) => Partial<Style>): void => {
      for (let i = 0; i < n; i++) lock(chain(first, CROWN, ((i + 0.5 + (r() - 0.5) * 0.5) / n) * CROWN - 0.5), { from: (side + i) % 2 ? -0.17 + 0.05 * r() : -0.03, to: 0.85 + 0.15 * r(), width: 0.07, arch: 0.026, lift: 0.014 + 0.01 * (i % 3), flick: 0.012, shade: 0.98, wave: 0.03, phase: 1.2 + r(), drift: (r() - 0.5) * 0.06, color: 0.07 * r(), tint: -flip, rings: 17, across: 3, root: 0.3, sink: 0.01, grow: [-0.17, 0.34], ...o(i) });
    };
    put(6, () => ({}));
    put(4, (i) => ({ width: 0.026 + 0.014 * r(), arch: 0.014, lift: 0.042 + 0.006 * (i % 2), shade: 1.04, wave: 0.05, color: 0.14 * r(), across: 2 }));
  }
  // ---- the temples
  for (const side of [0, 1]) {
    const first = Z + TAIL + 2 * CROWN + side * TEMPLE, flip = side ? -1 : 1;
    // From the colour of the forelock on that side to the colour of the crown.
    const hue = (u: number): number => (side ? mix(0.72, 1, u) : mix(0.2, 0.03, u));
    const put = (n: number, o: (i: number) => Partial<Style>): void => {
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 + (r() - 0.5) * 0.4) / n;
        lock(chain(first, TEMPLE, mix(-0.45, 1.6, u)), { to: 0.84 + 0.16 * r(), width: 0.062, arch: 0.022, lift: 0.006 + 0.008 * (i % 2), flick: 0.012, shade: 0.97, wave: 0.025, phase: 1 + r(), drift: (r() - 0.5) * 0.05, color: hue(u), tint: -flip * 0.8, rings: 15, across: 3, root: 0.5, sink: 0.012, ...o(i) });
      }
    };
    put(5, () => ({}));
    put(3, (i) => ({ width: 0.024 + 0.012 * r(), arch: 0.012, lift: 0.026 + 0.005 * (i % 2), shade: 1.04, wave: 0.04, across: 2 }));
  }
  const center = chains.push({ guides: [Z, Z + 2, Z + 4, Z + 6], weights: [0.25, 0.25, 0.25, 0.25] }) - 1;

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aShape', new THREE.Float32BufferAttribute(shape, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(flow, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  g.setAttribute('aLook', new THREE.Float32BufferAttribute(look, 4));
  g.setAttribute('aBraid', new THREE.Float32BufferAttribute(braid, 4));
  g.setIndex(index);
  return { guides: list, chains, center, geometry: g };
}

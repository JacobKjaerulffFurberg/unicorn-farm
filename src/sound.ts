/** Every sound is made on the spot: chimes, squish, munch, hooves. */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
let on = true;
export function setSound(v: boolean): void {
  on = v;
  if (out && ctx) out.gain.setTargetAtTime(v ? 0.5 : 0, ctx.currentTime, 0.03);
}
/** Nobody has touched the screen yet: stay silent, and don't save sounds up for later either. */
let awake = false;
/** Starting up sound takes a moment, so do it before anybody taps. */
export function prepare(): void {
  if (ctx) return;
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = on ? 0.5 : 0;
  const comp = ctx.createDynamicsCompressor();
  out.connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
/** Browsers only allow sound after a touch: call this from one. */
export function unlock(): void {
  prepare();
  awake = true;
  if (ctx!.state === 'suspended') void ctx!.resume();
}
function tone(freq: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to?: number): void {
  if (!awake || !ctx || !out || !on) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}
function hiss(at: number, len: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass'): void {
  if (!awake || !ctx || !out || !noise || !on) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.6, len + 0.05);
}
const bell = (f: number, at: number, v: number): void => {
  tone(f, at, 1.1, v);
  tone(f * 2.76, at, 0.45, v * 0.3);
  tone(f * 2, at, 0.7, v * 0.25);
};
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];
let hoseGain: GainNode | null = null;
/** Running water, on or off; `hit` is duller against a horse than past it. */
function hose(run: boolean, hit = true): void {
  if (!awake || !ctx || !out || !noise) return;
  if (!hoseGain) {
    if (!run) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    s.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 2100;
    f.Q.value = 0.5;
    hoseGain = ctx.createGain();
    hoseGain.gain.value = 0;
    s.connect(f).connect(hoseGain).connect(out);
    s.start();
  }
  hoseGain.gain.setTargetAtTime(run ? (hit ? 0.17 : 0.08) : 0, ctx.currentTime, 0.05);
}
let machineGain: GainNode | null = null, machineTone: BiquadFilterNode | null = null;
/** The softice machine: a low purr, and something soft coming out of it. */
function machine(run: 'ice' | 'sauce' | null): void {
  if (!awake || !ctx || !out || !noise) return;
  if (!machineGain) {
    if (!run) return;
    const s = ctx.createBufferSource(), o = ctx.createOscillator(), low = ctx.createGain();
    machineTone = ctx.createBiquadFilter();
    s.buffer = noise;
    s.loop = true;
    machineTone.type = 'lowpass';
    machineTone.Q.value = 3;
    o.type = 'triangle';
    o.frequency.value = 82;
    low.gain.value = 0.35;
    machineGain = ctx.createGain();
    machineGain.gain.value = 0;
    s.connect(machineTone).connect(machineGain).connect(out);
    o.connect(low).connect(machineGain);
    s.start();
    o.start();
  }
  if (run) machineTone!.frequency.setTargetAtTime(run === 'ice' ? 420 : 900, ctx.currentTime, 0.05);
  machineGain.gain.setTargetAtTime(run === 'ice' ? 0.2 : run ? 0.07 : 0, ctx.currentTime, 0.06);
}
let squishAt = 0, brushAt = 0, note = 0;
export const sound = {
  hose,
  machine,
  shake: (): void => { for (let i = 0; i < 9; i++) hiss(i * 0.105, 0.08, 0.16, 1100 + (i % 2) * 500, 1.2); },
  rainbow: (seconds: number): void => PENTA.forEach((f, i) => bell(f, (i / PENTA.length) * seconds, 0.13)),
  star: (): void => { bell(1318.5, 0, 0.12); bell(1975.5, 0.08, 0.1); },
  brush: (speed: number): void => {
    const now = performance.now();
    if (now - brushAt < 85) return;
    brushAt = now;
    hiss(0, 0.16, Math.min(0.11, 0.03 + speed * 0.03), 2600 + Math.random() * 900, 0.8);
  },
  paint: (): void => {
    const now = performance.now();
    if (now - brushAt < 110) return;
    brushAt = now;
    hiss(0, 0.1, 0.06, 1500 + Math.random() * 500, 2.2);
  },
  /** A music box, one note at a time. */
  lullaby: (i: number): void => {
    const f = [659.25, 783.99, 523.25, 587.33, 659.25, 523.25, 440, 392, 440, 523.25, 587.33, 523.25][i % 12]!;
    bell(f, 0, 0.05);
    if (i % 4 === 0) tone(f / 4, 0, 2.2, 0.06);
  },
  /** Each finished lock is the next note up. */
  silky: (): void => bell(PENTA[note++ % PENTA.length]!, 0, 0.08),
  hop: (): void => tone(300, 0, 0.16, 0.16, 'sine', 620),
  land: (): void => { tone(130, 0, 0.14, 0.4, 'sine', 55); hiss(0, 0.09, 0.09, 500); },
  tap: (): void => tone(720, 0, 0.07, 0.09, 'triangle', 980),
  plop: (): void => { tone(210, 0, 0.13, 0.4, 'sine', 85); hiss(0.02, 0.12, 0.12, 700, 1.5); },
  squish: (speed: number): void => {
    const now = performance.now();
    if (now - squishAt < 75) return;
    squishAt = now;
    hiss(0, 0.13, Math.min(0.13, 0.03 + speed * 0.9), 480 + Math.random() * 500 + speed * 2500, 2.4);
  },
  sprinkle: (): void => { tone(900 + Math.random() * 500, 0, 0.05, 0.07, 'triangle'); hiss(0, 0.05, 0.05, 3600, 1.5); },
  munch: (): void => { for (let i = 0; i < 3; i++) hiss(i * 0.17 + Math.random() * 0.02, 0.09, 0.22, 1300 + Math.random() * 700, 1.3); },
  drop: (v: number): void => { tone(150 + Math.random() * 60, 0, 0.07, Math.min(0.2, 0.07 * v), 'sine', 90); hiss(0, 0.05, Math.min(0.12, 0.04 * v), 900, 1.2); },
  love: (): void => { bell(783.99, 0, 0.09); bell(987.77, 0.09, 0.09); },
  friend: (): void => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => bell(f, i * 0.12, 0.16)),
};

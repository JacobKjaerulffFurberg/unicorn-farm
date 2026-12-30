import { describe, expect, it } from 'vitest';
import { SpreadSim } from '../src/kitchen/sim';

describe('spreading', () => {
  it('neither makes nor loses paste', () => {
    const s = new SpreadSim();
    s.dollop(0, 0, [1, 1, 1]);
    const before = s.volume();
    for (let i = 0; i < 300; i++) {
      const a = i * 0.35, b = a + 0.35, r = 0.75 * Math.abs(Math.sin(i * 0.05));
      s.stroke(Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r, Math.sin(b) * r);
    }
    s.lift(0, 0);
    expect(s.volume()).toBeCloseTo(before, 4);
    expect(Math.min(...s.h)).toBeGreaterThanOrEqual(0);
  });

  it('covers a whole slice with two spoonfuls and a patient finger', () => {
    const s = new SpreadSim();
    s.dollop(-0.2, -0.2, [1, 1, 1]);
    s.dollop(0.2, 0.3, [1, 1, 1]);
    const start = s.coverage();
    let [x, z] = [0, 0];
    for (let pass = 0; pass < 6; pass++) for (let i = 0; i <= 12; i++) {
      const u = (i / 12) * 1.36 - 0.68, v = i % 2 ? 0.74 : -0.74;
      const [nx, nz] = pass % 2 ? [v * 0.92, u * 1.08] : [u, v];
      s.stroke(x, z, nx, nz);
      [x, z] = [nx, nz];
    }
    expect(start).toBeLessThan(0.4);
    expect(s.coverage()).toBeGreaterThan(0.9);
  });

  it('marbles two colours together', () => {
    const s = new SpreadSim();
    s.dollop(-0.25, 0, [1, 0, 0]);
    s.dollop(0.25, 0, [0, 0, 1]);
    s.stroke(-0.5, 0, 0.5, 0);
    const c = Math.round(s.nz / 2) * s.nx + Math.round(s.nx * 0.62);
    expect(s.color[c * 3]!).toBeGreaterThan(0.02);
    expect(s.color[c * 3 + 2]!).toBeGreaterThan(0.02);
  });
});

import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Body, Topple } from '../src/kitchen/topple';

const flat = { slice: (x: number, z: number) => (Math.abs(x) < 0.75 && Math.abs(z) < 0.8 ? 0.19 : null), board: 0 };
const drop = (t: Topple, x: number, z: number, y = 1): Body => {
  const b = new Body(0.17, 0.012);
  b.p.set(x, y, z);
  b.q.setFromEuler(new THREE.Euler(0.4, 0, 0.3));
  b.w.set(3, 1, -4);
  t.bodies.push(b);
  return b;
};
const run = (t: Topple, s: number): void => { for (let i = 0; i < s * 60; i++) t.update(1 / 60); };

it('falls, bounces, and lies flat on the slice', () => {
  const t = new Topple(flat);
  let bounced = false;
  const b = drop(t, 0, 0);
  for (let i = 0; i < 300; i++) { t.update(1 / 60); if (b.v.y > 0.3) bounced = true; }
  expect(bounced).toBe(true);
  expect(b.asleep).toBe(true);
  expect(b.p.y).toBeCloseTo(0.202, 1);
  expect(Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(b.q).y)).toBeGreaterThan(0.97);
});
it('stacks on what is already there', () => {
  const t = new Topple(flat);
  const a = drop(t, 0, 0);
  run(t, 3);
  const b = drop(t, a.p.x + 0.02, a.p.z);
  run(t, 5);
  expect(a.asleep && b.asleep).toBe(true);
  expect(b.p.y).toBeGreaterThan(0.2);
  expect(b.p.y).toBeLessThan(0.3);
});
it('ends up on the board when dropped beside the bread', () => {
  const t = new Topple(flat);
  const b = drop(t, 1.0, 0);
  run(t, 5);
  expect(b.p.y).toBeLessThan(0.06);
  expect(b.p.y).toBeGreaterThan(0);
});
it('a big pile comes to rest without exploding', () => {
  const t = new Topple(flat);
  for (let i = 0; i < 24; i++) { drop(t, Math.sin(i) * 0.4, Math.cos(i * 2.3) * 0.4); run(t, 0.25); }
  run(t, 6);
  for (const b of t.bodies) { expect(b.p.length()).toBeLessThan(2.5); expect(b.asleep).toBe(true); }
});
it('three slices dropped close together all end up lying down', () => {
  for (let k = 0; k < 200; k++) {
    const t = new Topple(flat);
    for (const [x, z] of [[-0.3, -0.35], [-0.05, -0.25], [-0.2, -0.1]] as const) {
      const b = drop(t, x, z, 0.8);
      b.w.set(Math.sin(k * 3 + x * 9) * 3.4, 1, Math.cos(k * 5 + z * 9) * 3.4);
    }
    run(t, 6);
    for (const b of t.bodies) {
      expect(b.asleep).toBe(true);
      expect(b.p.y).toBeLessThan(0.32); // three deep, not hovering
      // One that slid off may stay propped against the crust.
      if (b.p.y > 0.19) expect(Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(b.q).y)).toBeGreaterThan(0.8);
    }
  }
});

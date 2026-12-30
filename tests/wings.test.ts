import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { sdf } from '../src/horse/body';
import { Wings } from '../src/horse/wings';

const wings = new Wings(['#ffffff', '#ffcc88'], '#ffffff');
const mesh = wings.group.children[0] as THREE.Mesh;
const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!;
/** The arm grows out of the body, so its first rings (18 rings of 10 points) may touch it. */
const JOINT = 40;

/** How deep the deepest corner or triangle middle is in the body (negative: nothing touches). */
function depth(): number {
  let deep = -9;
  const test = (x: number, y: number, z: number): void => {
    if (x < 0.7) deep = Math.max(deep, -sdf(x, y, z));
  };
  for (let v = JOINT; v < position.count; v++) test(position.getX(v), position.getY(v), position.getZ(v));
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (Math.min(a, b, c) < JOINT) continue;
    const mid = (g: (v: number) => number): number => (g(a) + g(b) + g(c)) / 3;
    test(mid((v) => position.getX(v)), mid((v) => position.getY(v)), mid((v) => position.getZ(v)));
  }
  return deep;
}

describe('wings', () => {
  it('never go into the body: folded, opening, spread and beating', () => {
    for (let o = 0; o <= 1.0001; o += 0.05) {
      for (const flap of [-0.5, -0.25, 0, 0.5, 1]) {
        wings.pose(o, flap, 9);
        expect(depth(), `open ${o.toFixed(2)}, flap ${flap}`).toBeLessThan(0);
      }
    }
  });
  it('stay clear with the tips trailing, as in a jump, and never cross over the back', () => {
    wings.pose(0, 0, 9);
    for (let t = 0; t < 1.5; t += 1 / 60) {
      wings.pose(Math.min(1, t * 4), 0.25 + 0.75 * Math.sin(t * 13), 1 / 60);
      expect(depth()).toBeLessThan(0);
      let inner = 9;
      for (let v = 0; v < position.count; v++) inner = Math.min(inner, position.getX(v));
      expect(inner).toBeGreaterThan(0.02);
    }
  });
  it('lie close to the flank when folded, where the hair expects them', () => {
    wings.pose(0, 0, 9);
    let far = 0;
    for (let v = 0; v < position.count; v++) far = Math.max(far, sdf(position.getX(v), position.getY(v), position.getZ(v)));
    const box = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
    expect(far).toBeLessThan(0.12);
    expect(box.max.z).toBeLessThan(0.3);
  });
  it('are light', () => {
    expect(wings.triangles).toBeLessThan(20000);
  });
});

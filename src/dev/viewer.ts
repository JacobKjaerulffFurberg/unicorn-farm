/** Dev page (/viewer.html): look at the horses up close. ?b=rosa,nat&a=0.6&p=jump
 * Wings: ?p=wings&o=0.5&f=0.3 (how open, how far up); `viewer.look({ a, o, f, up })` takes another look without reloading. */
import * as THREE from 'three';
import { breedById } from '../horse/breeds';
import { Horse } from '../horse/horse';
import { clock } from '../horse/materials';
import type { Wings } from '../horse/wings';
import { createRenderer, softEnvironment } from '../stage';

const q = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas')!;
const r = createRenderer(canvas);
r.setSize(innerWidth, innerHeight, false);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#bfe3f0');
scene.environmentIntensity = 0.55;
scene.environment = softEnvironment(r);
scene.add(new THREE.HemisphereLight('#e4ecff', '#e8b7b4', 0.95));
const sun = new THREE.DirectionalLight('#ffeccc', 2.1);
sun.position.set(3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshStandardMaterial({ color: '#a8d58c' }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const names = (q.get('b') ?? 'rosa').split(',');
const horses = names.map((id, i) => {
  const h = new Horse(breedById(id), scene);
  h.place((i - (names.length - 1) / 2) * 1.9, 0, Number(q.get('a') ?? 0.7));
  return h;
});
const cam = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 60);
const d = Number(q.get('d') ?? 6.5), ty = Number(q.get('y') ?? 1.15);
cam.position.set(0, ty + 0.35, d);
cam.lookAt(0, ty, 0);
const pose = q.get('p');
if (pose === 'graze' || pose === 'eat' || pose === 'petted') horses.forEach((h) => (h.activity = pose));
if (pose === 'walk') horses.forEach((h) => h.goTo(new THREE.Vector3(Math.sin(h.heading) * 99, 0, Math.cos(h.heading) * 99), !!q.get('run')));
if (pose === 'jump') horses.forEach((h) => h.jump(h.position.clone().add(new THREE.Vector3(Math.sin(h.heading) * 3, 0, Math.cos(h.heading) * 3)), 1.6));
const wing = { o: Number(q.get('o') ?? 0), f: Number(q.get('f') ?? 0) };
const run = (seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    clock.value += 1 / 60;
    horses.forEach((h) => {
      const w = h as unknown as { wings: Wings | null; wingOpen: number };
      if (pose === 'wings') w.wingOpen = wing.o; // so the hair knows
      h.update(1 / 60);
      if (pose === 'wings') w.wings?.pose(wing.o, wing.f, 1);
      if (pose === 'walk') h.position.set(h.position.x * 0, 0, 0);
    });
  }
};
run(Number(q.get('t') ?? 1.2));
r.render(scene, cam);
const look = (v: { a?: number; o?: number; f?: number; up?: number; d?: number; y?: number; t?: number }): void => {
  wing.o = v.o ?? wing.o;
  wing.f = v.f ?? wing.f;
  if (v.a !== undefined) horses.forEach((h, i) => h.place((i - (names.length - 1) / 2) * 1.9, 0, v.a!));
  const e = v.up ?? 0.07, far = v.d ?? d, y = v.y ?? ty;
  cam.position.set(0, y + Math.sin(e) * far, Math.cos(e) * far);
  cam.lookAt(0, y, 0);
  run(v.t ?? 0.5);
  r.render(scene, cam);
};
Object.assign(window, { viewer: { look, horses, renderer: r } });
document.title = 'ready';

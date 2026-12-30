import './styles.css';
import * as THREE from 'three';
import { BUILD, buildLabel, checkForUpdate, installApk, installWebUpdate, isNativeApp, markAppReady, type UpdateState } from './app-update';
import { tick } from './haptics';
import { BREEDS, breedById, type Breed } from './horse/breeds';
import { decorMesh, MAX_DECOR, type DecorId } from './horse/decor';
import { Horse, HOOVES } from './horse/horse';
import { clock } from './horse/materials';
import { Kitchen } from './kitchen/kitchen';
import { Parlor } from './kitchen/parlor';
import { load, MAX_FUEL, PAINTS, nextFriend, store, taste, tasteIce, type Meal } from './state';
import { setSound, sound, unlock } from './sound';
import { createRenderer, MAX_RATIO, shopEnvironment, softEnvironment } from './stage';
import { Ui, type LookTool } from './ui';
import { Blanket, Dream, DREAMS } from './world/bedtime';
import { Particles, Rainbow } from './world/fx';
import { Brush, PolishBrush, Toothbrush } from './world/brush';
import { Hose } from './world/hose';
import { Meadow } from './world/meadow';
import { Prints } from './world/prints';

document.body.classList.add('loading');
const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = createRenderer(canvas);
const env = softEnvironment(renderer);
const save = load();
setSound(save.sound);

const farm = new THREE.Scene();
farm.environment = env;
farm.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 140);

// ---------------------------------------------------------------- portraits
function portraits(): Record<string, string> {
  const s = new THREE.Scene();
  s.environment = env;
  s.environmentIntensity = 0.55;
  s.background = new THREE.Color('#bfe3f0');
  s.add(new THREE.HemisphereLight('#e4ecff', '#e8b7b4', 1));
  const sun = new THREE.DirectionalLight('#ffeccc', 2.1);
  sun.position.set(3, 5, 4);
  s.add(sun);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  const out: Record<string, string> = {};
  renderer.setPixelRatio(1);
  renderer.setSize(176, 176, false);
  for (const b of BREEDS) {
    const h = new Horse(b, s);
    h.place(0, 0, 0.62);
    for (let i = 0; i < 40; i++) h.update(1 / 60);
    const at = h.point('head', [0, 1.8, 0.78]);
    cam.position.set(at.x + 0.1, at.y + 0.2, at.z + 3.4);
    cam.lookAt(at.x - 0.04, at.y + 0.06, at.z);
    renderer.render(s, cam);
    out[b.id] = canvas.toDataURL('image/png');
    h.dispose();
  }
  renderer.setPixelRatio(Math.min(MAX_RATIO, window.devicePixelRatio || 1));
  return out;
}

// ---------------------------------------------------------------- the farm
const meadow = new Meadow(farm);
const bits = new Particles();
farm.add(bits.points);
const prints = new Prints();
farm.add(prints.mesh);
farm.add(camera); // it holds the hose
const hose = new Hose(farm, camera, bits);
const rainbows: Rainbow[] = [];
const horses = new Map<string, Horse>();
const rest = new Map<string, number>(); // seconds until each horse thinks of something new
const RAINBOW = ['#ff7fa8', '#ffb35a', '#ffe15e', '#8fe39a', '#7cc8f8', '#b99bf5'];
const tangleOf = (id: string): number => save.tangle[id] ?? 0;
const TANGLED = 0.3;
const teethOf = (id: string): number => save.teeth[id] ?? 0;
const PLAQUE = 0.55;
const mudOf = (id: string): number => save.mud[id] ?? 0;
const MUDDY = 0.22;
const fuelOf = (id: string): number => save.fuel[id] ?? 0;

let selected: string | null = null;
let mode: 'farm' | 'kitchen' | 'parlor' | 'wash' | 'groom' | 'sleep' | 'teeth' = 'farm';
let cookingFor: Breed = BREEDS[0]!;
/** Anything a horse can eat off the stump. */
interface Food { group: THREE.Group; update(dt: number): void; bite(total: number): number; dispose(): void }
let meal: { horse: Horse; food: Food; ice: boolean; size: number; score: ReturnType<typeof taste>; bites: number; eating: boolean } | null = null;
let switching = false;
let watch: { at: THREE.Vector3; until: number } | null = null; // the camera follows a jump
let bubble: { horse: Horse; text: string; until: number } | null = null;

function moveIn(b: Breed, i: number, entrance = false): Horse {
  const h = new Horse(b, farm);
  const spots = [[-0.95, 0.5, 0.75], [1.15, -0.9, -0.7], [-1.7, -2.6, 0.9], [1.9, -3.4, -0.5], [0.1, -4.2, 0.4], [-2.6, -4.7, 0.8]] as const;
  const [x, z, a] = spots[i % spots.length]!;
  h.place(x, z, a);
  if (entrance) {
    h.place(7.5, -3.5, -1.8);
    h.goTo(new THREE.Vector3(2.4, 0, -1.6), true, () => rainbowJump(h, true));
  }
  horses.set(b.id, h);
  if (mudOf(b.id) > 0.02) h.splash(mudOf(b.id));
  if (tangleOf(b.id) > 0.02) h.hair.tousle(tangleOf(b.id));
  h.hair.wear(save.style[b.id] ?? []);
  h.hair.braid = save.braid[b.id] ?? 0;
  save.hooves[b.id]?.forEach((c, k) => c >= 0 && h.paintHoof(k, PAINTS[c]!, 1));
  h.onStep = (k, at) => {
    const c = h.polished(k)!;
    prints.add(at.x, at.z, h.heading, c, h.breed.size);
    bits.emit('star', at.setY(0.12), new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.7, (Math.random() - 0.5) * 0.5), { color: `#${c.getHexString()}`, size: 0.17, life: 0.7, gravity: 0.5 });
  };
  h.hair.onLeaf = (at) => {
    bits.burst('crumb', at, 5, 1.2, { colors: ['#8fae3f', '#6f9334', '#b3c95a'], size: 0.13, life: 1.2, up: 1.2, gravity: 3 });
    sound.sprinkle();
  };
  h.hair.onSilky = (at) => {
    bits.burst('star', at, 3, 0.6, { colors: ['#fff6c9', '#ffffff', '#ffd1e6'], size: 0.2, life: 0.8, up: 0.5, gravity: 0.6 });
    sound.silky();
    tick();
  };
  rest.set(b.id, 2 + i * 1.7);
  return h;
}
save.owned.forEach((id, i) => moveIn(breedById(id), i));

function view(): void {
  const list = save.owned.map((id) => ({ breed: breedById(id), fuel: fuelOf(id), muddy: mudOf(id) > MUDDY, tangled: tangleOf(id) > TANGLED, plaque: teethOf(id) > PLAQUE }));
  const hungriest = list.reduce((a, b) => (b.fuel < a.fuel ? b : a)).breed;
  const next = nextFriend(save);
  ui.farm({ stars: save.stars, horses: list, ...(next ? { next } : {}), selected, hungriest, busy: !!meal || switching || !!watch, sound: save.sound });
}
function addStars(n: number, at: THREE.Vector3): void {
  save.stars += n;
  store(save);
  bits.burst('star', at, 10, 1.6, { colors: ['#ffd24a', '#fff0b0'], size: 0.34, life: 1.1, up: 1.4, gravity: 1.5 });
  sound.star();
  ui.popStars();
}

/** Landing in the wet grass has consequences. */
function getMuddy(h: Horse, amount: number): void {
  if (mudOf(h.breed.id) >= 1) return;
  h.splash(amount);
  save.mud[h.breed.id] = Math.min(1, mudOf(h.breed.id) + amount);
  store(save);
  bits.burst('crumb', h.position.clone().setY(0.1), Math.round(14 + amount * 70), 1.9, { colors: ['#4a2c1a', '#6f4527', '#3a2114'], size: 0.13, life: 0.9, up: 2, gravity: 7 });
}

/** A jump to the side as seen from the camera, so the whole arc shows. */
function jumpSpot(h: Horse, length: number): THREE.Vector3 {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
  const side = right.dot(h.position) > 0 ? -1 : 1;
  const to = h.position.clone().addScaledVector(right, side * length);
  if (to.length() > 5) to.setLength(5);
  // Not onto the table.
  if (Math.hypot(to.x - meadow.stump.x, to.z - meadow.stump.z) < 1.3) to.z -= 1.6;
  return to;
}
function rainbowJump(h: Horse, free = false, spin = false): void {
  if (h.busy) return;
  const winged = h.breed.wings ? 0.45 : 0;
  const height = 1.9 + winged + (spin ? 0.35 : 0);
  const to = jumpSpot(h, 4.3 + winged);
  const from = h.position.clone();
  const mid = from.clone().lerp(to, 0.5).setY(1.7);
  h.jump(to, height, {
    spin,
    onTakeoff: () => {
      const air = 0.46 + 0.42 * Math.sqrt(height) + (h.breed.wings ? 0.25 : 0);
      const r = new Rainbow(from, to, height, air);
      rainbows.push(r);
      farm.add(r.mesh);
      sound.rainbow(air);
      tick(true);
      bits.burst('dot', from.clone().setY(0.15), 10, 1, { colors: ['#e9f5c8', '#ffffff'], size: 0.4, life: 0.6 });
      if (!free) {
        save.fuel[h.breed.id] = Math.max(0, fuelOf(h.breed.id) - 1);
        store(save);
      }
    },
    onLand: () => {
      sound.land();
      tick(true);
      bits.burst('star', to.clone().setY(0.3), 22, 2.4, { colors: RAINBOW, size: 0.3, life: 1.2, up: 1.6, gravity: 2.6 });
      addStars(spin ? 3 : 2, to.clone().setY(1.6));
      getMuddy(h, 0.5);
      h.hair.tousle(0.28);
      save.tangle[h.breed.id] = h.hair.mess;
      store(save);
      if (mudOf(h.breed.id) > 0.4) setTimeout(() => !bubble && mode === 'farm' && say(h, 'Muddy! Hose me down?'), 1300);
      else if (h.hair.mess > TANGLED) setTimeout(() => !bubble && mode === 'farm' && say(h, 'My hair! Brush me?'), 1300);
      rest.set(h.breed.id, 4 + Math.random() * 5);
    },
  });
  watch = { at: mid, until: clock.value + 3.6 };
}
function hop(h: Horse): void {
  if (h.busy) return;
  h.jump(h.position.clone().add(new THREE.Vector3(Math.sin(h.heading), 0, Math.cos(h.heading)).multiplyScalar(0.35)), 0.55, { onTakeoff: () => sound.hop(), onLand: () => sound.land() });
}
function say(h: Horse, text: string): void {
  bubble = { horse: h, text, until: clock.value + 2.6 };
}
function askJump(h: Horse): void {
  if (h.busy) return;
  if (fuelOf(h.breed.id) > 0) rainbowJump(h, false, Math.random() < 0.3);
  else {
    hop(h);
    say(h, 'No rainbows left. Rugbrød?');
  }
}

/** What horses do when nobody asks. */
function daydream(h: Horse, dt: number): void {
  if (h.busy || still(h) || mode === 'sleep' || mode === 'teeth') return;
  const id = h.breed.id;
  const left = (rest.get(id) ?? 0) - dt;
  rest.set(id, left);
  if (id === selected) {
    if (h.activity === 'walk' || h.activity === 'graze') h.stop();
    h.lookAt = camera.position;
    return;
  }
  if (left > 0) return;
  const r = Math.random();
  rest.set(id, 3 + Math.random() * 5);
  h.lookAt = null;
  if (r < 0.4) {
    let to = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      to = new THREE.Vector3((Math.random() - 0.5) * 6.4, 0, washing || grooming ? -5 + Math.random() * 2.6 : -4.8 + Math.random() * 6);
      const free = [...horses.values()].every((o) => o === h || o.position.distanceTo(to) > 1.9);
      if (free && Math.hypot(to.x - meadow.stump.x, to.z - meadow.stump.z) > 1.7) break;
    }
    h.goTo(to, Math.random() < 0.3);
  } else if (r < 0.58) h.activity = 'graze';
  else if (r < 0.74) {
    h.stop();
    h.lookAt = camera.position;
  } else if (r < 0.9) hop(h);
  else if (fuelOf(id) > 1 && !meal && !selected && !washing && !grooming) rainbowJump(h);
  else h.stop();
}
const still = (h: Horse): boolean => meal?.horse === h || washing?.horse === h || grooming?.horse === h;
/** Nobody walks through anybody, or through the table. */
function personalSpace(dt: number): void {
  if (mode === 'sleep') return;
  const all = [...horses.values()];
  all.forEach((a, i) => {
    if (a.airborne) return;
    for (const b of all.slice(i + 1)) {
      if (b.airborne) continue;
      const d = a.position.clone().sub(b.position).setY(0);
      const gap = 1.35 - d.length();
      if (gap <= 0) continue;
      d.normalize().multiplyScalar(gap * Math.min(1, dt * 4) * 0.5);
      if (!still(a)) a.position.add(d);
      if (!still(b)) b.position.sub(d);
    }
    if (!still(a)) {
      const d = a.position.clone().sub(meadow.stump).setY(0);
      const room = meal ? 2.6 : 1.25;
      if (d.length() < room) a.position.add(d.setLength((room - d.length()) * Math.min(1, dt * 4)));
    }
  });
}

// ---------------------------------------------------------------- the kitchen
const kitchen = new Kitchen(env);
let spread = 0; // seconds since coverage was last measured
let covered = 0;
kitchen.onSpread = (speed, loaded) => {
  if (loaded) sound.squish(speed);
  tick(false, 90);
};
kitchen.onHit = (v) => {
  sound.drop(v);
  tick(false, 60);
};
kitchen.onTop = () => {
  sound.sprinkle();
  tick();
};
const spoonfuls = (): number => Object.values(kitchen.bread.used).reduce((a, b) => a + (b ?? 0), 0);
function hint(): void {
  const n = spoonfuls();
  ui.ready(n > 0);
  if (n === 0) ui.hint('Pick something to spread');
  else if (kitchen.bread.helpings > 2 && covered > 0.82) ui.hint('That’s a rugbrødsmad!');
  else if (covered > 0.82) ui.hint(kitchen.bread.toppings.length ? 'A bit more on top?' : 'All the way out! Now something on top');
  else if (kitchen.tool.kind === 'topping') ui.hint('Tap or drag on the bread');
  else if (covered > 0.5) ui.hint(n < 2 ? 'Out to the edges, or one more spoonful' : 'Out to the edges');
  else ui.hint('Drag your finger to spread it');
}
function cook(id: string): void {
  if (switching || meal || washing || grooming || sleeping || teething) return;
  switching = true;
  cookingFor = breedById(id);
  unlock();
  void ui.wipe(() => {
    mode = 'kitchen';
    selected = null;
    kitchen.fresh();
    kitchen.tool = { kind: 'finger' };
    covered = 0;
    ui.tool('finger');
    ui.bubble(null);
    ui.kitchen(true, cookingFor);
    hint();
    resize();
    switching = false;
  });
}
// ---------------------------------------------------------------- teeth
const toothbrush = new Toothbrush(farm);
let teething: { horse: Horse; start: number; at: { x: number; y: number } | null; was: THREE.Vector3 | null; paste: number; rubbed: number; done: number } | null = null;
function brushTeeth(id: string): void {
  const h = horses.get(id);
  if (!h || mode !== 'farm' || switching || meal || washing || grooming || sleeping || teething || watch) return;
  unlock();
  switching = true;
  void ui.wipe(() => {
    switching = false;
    mode = 'teeth';
    selected = watch = bubble = null;
    orbit.yaw = 0;
    orbit.pitch = 0.05;
    orbit.zoom = 1;
    h.stop();
    h.lookAt = null;
    h.place(WASH_AT.x, WASH_AT.z, 0.16);
    h.activity = 'teeth';
    let i = 0;
    for (const o of horses.values()) if (o !== h && o.position.z > -2.4 && !o.busy) o.place(-1.9 + 1.9 * i++, -3.4 - (i % 2) * 0.9, 0.3 - 0.3 * i);
    // Always something to brush: that's what one came for.
    h.mouth.spoil(Math.max(0.6, teethOf(id)));
    h.mouth.grin = 1;
    h.mouth.onBit = (at) => {
      bits.burst('crumb', at, 3, 0.5, { colors: ['#58b947', '#ff5d8f', '#ffc928', '#3fb4f7'], size: 0.035, life: 0.7, up: 0.5, gravity: 3 });
      sound.sprinkle();
      tick();
    };
    teething = { horse: h, start: h.mouth.dirt, at: null, was: null, paste: 1, rubbed: 0, done: 0 };
    ui.washing(true);
    ui.clean(0, 'Brush all the teeth');
    aim(1);
  });
}
function endTeeth(): void {
  const t = teething;
  if (!t) return;
  t.horse.mouth.grin = 0;
  t.horse.mouth.rinse();
  t.horse.activity = 'idle';
  toothbrush.hide();
  ui.cue(null);
  teething = null;
  mode = 'farm';
  ui.washing(false);
  rest.set(t.horse.breed.id, 3);
  store(save);
  hop(t.horse);
}
function teethStep(dt: number): void {
  const t = teething;
  if (!t) return;
  const { mouth } = t.horse;
  if (t.done) {
    // Clean: rinse, then show them off.
    const before = t.done;
    t.done += dt;
    if (t.done < 1.1) for (let i = 0; i < 4; i++) bits.emit('drop', mouth.foamAt(), new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.5 + Math.random() * 0.7, 0.5 + Math.random() * 0.5), { color: i ? '#c9efff' : '#ffffff', size: 0.04, life: 0.7, gravity: 4.5 });
    if (before < 0.35 && t.done >= 0.35) mouth.rinse();
    if (before < 1.15 && t.done >= 1.15) {
      mouth.glint();
      t.horse.happy = 2.6;
      sound.hose(false);
      sound.friend();
      bits.burst('star', mouth.foamAt(), 9, 0.7, { colors: ['#ffffff', '#fff3b0', '#c9efff'], size: 0.1, life: 1, up: 0.3, gravity: 0.2 });
      addStars(2, t.horse.point('head', [0, 1.95, 1.1]));
    }
    if (t.done > 3.6) endTeeth();
    return;
  }
  if (!t.at) {
    toothbrush.hide();
    t.was = null;
    if (!t.rubbed) {
      const p = t.horse.point('head', [0.02, 1.5, 1.28]).project(camera);
      ui.cue('swipe', (p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight);
    }
    return;
  }
  ui.cue(null);
  ray.setFromCamera(ndc(t.at.x, t.at.y), camera);
  const hit = mouth.under(ray.ray, 0.07);
  if (!hit) {
    // Beside the teeth: the brush still follows the finger.
    toothbrush.move(ray.ray.at(camera.position.distanceTo(t.horse.point('head', [0, 1.5, 1.28])), new THREE.Vector3()), camera, false, t.paste, dt);
    t.was = null;
    return;
  }
  const rub = t.was ? Math.min(0.75 * dt, hit.local.distanceTo(t.was)) : 0;
  t.was = hit.local;
  toothbrush.move(hit.at, camera, rub > 0.0008, t.paste, dt);
  if (rub <= 0.0004) return;
  t.rubbed += rub;
  t.paste = Math.max(0, 1 - t.rubbed / 1.6);
  mouth.brush(hit.local, rub);
  for (let n = rub * 130; n > Math.random(); n--) mouth.lather(hit.local, hit.normal);
  sound.brush(1.4);
  tick(false, 60);
  const left = mouth.dirt;
  ui.clean(1 - left / t.start, left < t.start * 0.35 ? 'Nearly there' : 'Brush all the teeth');
  if (left < 0.035) {
    mouth.finish();
    ui.clean(1, 'Squeaky clean!');
    save.teeth[t.horse.breed.id] = 0;
    store(save);
    toothbrush.hide();
    t.done = 0.001;
    sound.hose(true);
    tick(true);
  }
}

// ---------------------------------------------------------------- softice
const parlor = new Parlor(shopEnvironment(renderer));
parlor.onLand = (heavy) => {
  if (heavy) sound.drop(1.2);
  else sound.sprinkle();
  tick(heavy, 50);
};
let purring: 'ice' | 'sauce' | null = null;
function serveIce(id: string): void {
  if (switching || meal || washing || grooming || sleeping || teething) return;
  switching = true;
  cookingFor = breedById(id);
  unlock();
  void ui.wipe(() => {
    mode = 'parlor';
    selected = null;
    ui.bubble(null);
    parlor.fresh();
    ui.parlor(true, cookingFor);
    iceHint();
    resize();
    switching = false;
  });
}
function iceHint(): void {
  const { ice } = parlor;
  ui.icing(parlor.flavour, parlor.canPour, parlor.enough, !ice.poured ? 'Hold to pour' : parlor.canPour && parlor.stage === 'pour' && ice.poured < 0.8 ? 'Keep holding' : parlor.stage === 'pour' ? (ice.poured < 1.15 ? 'Hold for a bigger one' : ice.poured < 2 ? 'Big! Bigger?' : parlor.canPour ? 'Huge! Even bigger?' : 'GIANT!') : ice.topped ? (ice.used.size > 2 ? 'What an ice cream!' : 'Hold a topping for more') : 'Now something on top');
  // The lever shows where to press until the first ice cream is out.
  if (ice.poured || parlor.busy) ui.cue(null);
  else {
    const p = parlor.grip.project(parlor.camera);
    ui.cue('tap', (p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight);
  }
}
function parlorStep(dt: number): void {
  parlor.update(dt);
  iceHint();
  if (parlor.busy !== purring) sound.machine((purring = parlor.busy));
  if (purring) tick(false, 70);
}

function leaveKitchen(after?: () => void): void {
  if (switching) return;
  switching = true;
  sound.machine((purring = null));
  ui.cue(null);
  void ui.wipe(() => {
    mode = 'farm';
    ui.kitchen(false);
    ui.parlor(false);
    after?.();
    switching = false;
    resize();
    view();
  });
}
function serve(): void {
  if (switching || (mode === 'parlor' ? !parlor.enough : spoonfuls() === 0)) return;
  const eater = cookingFor, iced = mode === 'parlor';
  leaveKitchen(() => {
    const h = horses.get(eater.id)!;
    let food: Food;
    if (iced) {
      const ice = parlor.take();
      food = ice;
      ice.group.scale.setScalar(0.48);
      meal = { horse: h, food, ice: true, size: Math.min(2, (1.04 + ice.height) / 1.84), score: tasteIce(ice.poured, ice.used.size), bites: 0, eating: false };
    } else {
      const bread = kitchen.take();
      food = bread;
      const m: Meal = { coverage: bread.sim.coverage(), toppings: bread.helpings, used: bread.used };
      bread.group.scale.setScalar(0.52);
      meal = { horse: h, food, ice: false, size: 1, score: taste(m, eater), bites: 0, eating: false };
    }
    h.treat = iced ? meal!.size : 0;
    food.group.position.copy(meadow.stump);
    food.group.rotation.set(0, 0.06, 0);
    farm.add(food.group);
    const spot = meadow.stump.clone().add(new THREE.Vector3(-1.62 * eater.size, 0, 0)).setY(0);
    const start = (): void => {
      h.place(spot.x, spot.z, h.heading);
      h.lookAt = null;
      const turnTo = (): void => {
        if (!meal) return;
        const off = Math.atan2(Math.sin(Math.PI / 2 - h.heading), Math.cos(Math.PI / 2 - h.heading));
        h.root.rotation.y += off * 0.14;
        if (Math.abs(off) > 0.03) requestAnimationFrame(turnTo);
        else {
          h.root.rotation.y = Math.PI / 2;
          h.activity = 'eat';
          meal.eating = true;
        }
      };
      turnTo();
    };
    h.onBite = () => bite();
    // Near already: just walk over. Otherwise come trotting in from the side.
    if (h.position.distanceTo(spot) > 3) h.place(spot.x - 2.6, spot.z - 0.8, 1.2);
    h.goTo(spot, true, start);
  });
}
function bite(): void {
  if (!meal) return;
  const { food, ice, horse, score } = meal;
  const left = food.bite(meal.size > 1.3 ? 10 : ice ? 7 : 6);
  if (ice) horse.treat = left * meal.size;
  meal.bites++;
  sound.munch();
  tick();
  const at = meadow.stump.clone().add(ice ? new THREE.Vector3(-0.08, 0.15 + 0.75 * left * meal.size, 0) : new THREE.Vector3(-0.3 + 0.1 * meal.bites, 0.14, 0));
  bits.burst('crumb', at, 12, 1.1, { colors: ice ? ['#fff3d6', '#ff9dbb', '#e0a052', '#6fc5ff'] : ['#6b4228', '#a87445', '#e9c78b'], size: 0.06, life: 0.8, up: 1.3, gravity: 6 });
  if (left > 0) return;
  // All gone: how was it?
  meal.horse.stop();
  food.dispose();
  save.served++;
  save.teeth[horse.breed.id] = Math.min(1, teethOf(horse.breed.id) + (ice ? 0.6 : 0.4));
  save.fuel[horse.breed.id] = Math.min(MAX_FUEL, fuelOf(horse.breed.id) + score.fuel);
  store(save);
  horse.happy = 2;
  const head = horse.point('head', [0, 2.1, 0.8]);
  bits.burst('heart', head, score.points * 5 + (score.loved ? 6 : 0), 0.9, { colors: ['#ff5f8f', '#ff9dbb', '#ffc2d2'], size: 0.3, life: 1.5, up: 1.2 });
  sound.love();
  ui.note(score.loved ? `${horse.breed.name} loves it! ${score.fuel} rainbows` : `${['Mums!', 'So good!', ice ? 'Best softice in Denmark!' : 'Best rugbrød in Denmark!'][score.points - 1]} ${score.fuel} ${score.fuel === 1 ? 'rainbow' : 'rainbows'}`, 3200);
  meal = null;
  setTimeout(() => rainbowJump(horse, false, score.points === 3), 900);
}

// ---------------------------------------------------------------- the hose
const WASH_AT = new THREE.Vector3(-0.25, 0, 0.3);
let washing: { horse: Horse; start: number; facing: number; done: boolean; at: { x: number; y: number } | null; check: number; best: number; stuck: number; sideDone: boolean; mud: number } | null = null;
/** Everything there is to see, all the way round: how bad is the worst side? */
const allRound = (h: Horse, look: (from: THREE.Vector3) => number): number =>
  Math.max(...[0, 1.57, 3.14, 4.71].map((a) => look(h.position.clone().add(new THREE.Vector3(Math.sin(h.heading + a) * 7, 1.6, Math.cos(h.heading + a) * 7)))));
/** You turn the horse: a finger beside it, or two fingers anywhere. */
let turning = false;
function turnHorse(dx: number): void {
  const t = washing ?? grooming;
  if (t && !t.done) t.facing += dx * 0.0125;
  else if (grooming) grooming.facing += dx * 0.0125;
}
function showTurn(yes: boolean): void {
  if (!yes || turning) return ui.cue(null);
  const p = WASH_AT.clone().setY(0.1).project(camera);
  ui.cue('swipe', innerWidth / 2, (0.5 - p.y * 0.5) * innerHeight + 34);
}
function wash(id: string): void {
  const h = horses.get(id);
  if (!h || mode !== 'farm' || switching || meal || washing || grooming || sleeping || teething || watch) return;
  unlock();
  switching = true;
  void ui.wipe(() => {
    switching = false;
    mode = 'wash';
    selected = null;
    watch = null;
    bubble = null;
    orbit.yaw = 0;
    orbit.pitch = 0.12;
    orbit.zoom = 1;
    h.stop();
    h.lookAt = null;
    h.place(WASH_AT.x, WASH_AT.z, 1.25);
    h.activity = 'wash';
    // The others watch from a dry distance.
    let i = 0;
    for (const o of horses.values()) if (o !== h && o.position.z > -2.4 && !o.busy) o.place(-1.9 + 1.9 * i++, -3.4 - (i % 2) * 0.9, 0.3 - 0.3 * i);
    washing = { horse: h, start: Math.max(0.05, h.dirt()), facing: 1.25, done: false, at: null, check: 0, best: 1, stuck: 0, sideDone: false, mud: 0 };
    hose.hold(true);
    ui.washing(true);
    ui.clean(0, 'Point the hose at the mud');
    aim(1);
  });
}
function endWash(): void {
  if (!washing) return;
  const { horse } = washing;
  if (horse.activity === 'wash') horse.activity = 'idle';
  save.mud[horse.breed.id] = washing.done ? 0 : Math.min(mudOf(horse.breed.id), horse.dirt());
  store(save);
  washing = null;
  turning = false;
  ui.cue(null);
  sound.hose(false);
  hose.hold(false);
  mode = 'farm';
  ui.washing(false);
  rest.set(horse.breed.id, 3);
}
function washStep(dt: number): void {
  const w = washing;
  if (!w) return;
  const h = w.horse;
  const off = Math.atan2(Math.sin(w.facing - h.heading), Math.cos(w.facing - h.heading));
  h.root.rotation.y += off * Math.min(1, dt * 16);
  showTurn(w.sideDone && !w.done && !w.at);
  if (w.at && !w.done) {
    ray.setFromCamera(ndc(w.at.x, w.at.y), camera);
    const hit = h.rinse(ray.ray, dt);
    let at = hit?.at;
    let normal = hit?.normal;
    if (!at) {
      // Past the horse: onto the grass, or off into the evening.
      at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()) ?? undefined;
      if (!at || at.distanceTo(camera.position) > 16) at = ray.ray.at(14, new THREE.Vector3());
      normal = new THREE.Vector3(0, 1, 0);
    }
    hose.spray(at, normal!, dt);
    sound.hose(true, !!hit);
    if (hit) tick(false, 110);
    // Brown splashes, only from where mud is really coming off, and only as many as there is mud for.
    if (hit?.from) {
      w.mud = Math.min(3, w.mud + hit.mud * 0.45);
      for (; w.mud >= 1; w.mud--) {
        const v = new THREE.Vector3().randomDirection().multiplyScalar(0.9).addScaledVector(hit.normal, 1.1);
        v.y += 0.4;
        bits.emit('crumb', hit.from, v, { color: ['#6b4327', '#4a2c1a', '#8a5a36'][Math.floor(Math.random() * 3)]!, size: 0.05 + Math.random() * 0.08, life: 0.6, gravity: 8 });
      }
    } else w.mud = 0;
  } else {
    hose.stop();
    sound.hose(false);
  }
  if (w.done) return;
  w.check += dt;
  if (w.check < 0.2) return;
  w.check = 0;
  const left = h.dirt();
  const share = Math.max(0, Math.min(1, 1 - (left - 0.09) / Math.max(0.01, w.start - 0.09)));
  const near = h.dirt(camera.position);
  if (left < w.best - 0.004) {
    w.best = left;
    w.stuck = 0;
  } else if (w.at) w.stuck += 0.2;
  // The last specks sit where no hose can reach: close enough is clean.
  if (near < 0.08 || (w.stuck > 0.5 && near < 0.25)) h.scrubSide(camera.position);
  w.sideDone = h.dirt(camera.position) < 0.05;
  if (left < 0.05 || (w.sideDone && allRound(h, (from) => h.dirt(from)) < 0.05)) {
    w.done = true;
    w.at = null;
    h.scrubAll();
    ui.clean(1, 'Squeaky clean!');
    h.wet = 1;
    sound.shake();
    h.shake(() => {
      sound.friend();
      addStars(3, h.point('head', [0, 2.1, 0.8]));
      bits.burst('heart', h.point('head', [0, 2.1, 0.8]), 8, 0.9, { colors: ['#ff5f8f', '#ff9dbb'], size: 0.28, life: 1.4, up: 1.1 });
      setTimeout(() => {
        endWash();
        hop(h);
      }, 1100);
    });
    return;
  }
  ui.clean(share, w.sideDone ? 'Swipe to turn' : share > 0.7 ? 'Nearly there' : 'Point the hose at the mud');
}

// ---------------------------------------------------------------- the hair salon
const brush = new Brush(farm);
let grooming: { horse: Horse; start: number; facing: number; done: boolean; at: { x: number; y: number } | null; was: { x: number; y: number } | null; tool: LookTool; side: number; run: number; x: number; ghost: THREE.Mesh | null; touch: { x: number; y: number; moved: boolean } | null; check: number; best: number; stuck: number; sideDone: boolean } | null = null;
function groom(id: string): void {
  const h = horses.get(id);
  if (!h || mode !== 'farm' || switching || meal || washing || grooming || sleeping || teething || watch) return;
  unlock();
  switching = true;
  void ui.wipe(() => {
    switching = false;
    mode = 'groom';
    selected = watch = bubble = null;
    orbit.yaw = 0;
    orbit.pitch = 0.14;
    orbit.zoom = 1;
    h.stop();
    h.lookAt = null;
    h.place(WASH_AT.x, WASH_AT.z, 1.25);
    h.activity = 'wash';
    let i = 0;
    for (const o of horses.values()) if (o !== h && o.position.z > -2.4 && !o.busy) o.place(-1.9 + 1.9 * i++, -3.4 - (i % 2) * 0.9, 0.3 - 0.3 * i);
    const mess = h.hair.mess, neat = mess < 0.08;
    if (neat) h.hair.silky();
    grooming = { horse: h, start: Math.max(0.05, mess), facing: 1.25, done: neat, at: null, was: null, tool: neat ? 'daisy' : 'brush', side: 0, run: 0, x: 0, ghost: null, touch: null, check: 0, best: 1, stuck: 0, sideDone: false };
    ui.grooming(true);
    ui.look(grooming.tool);
    ui.groomed(neat ? 1 : 0, neat ? 'Tap the hair to decorate it' : 'Brush through the mane and tail');
    aim(1);
  });
}
function endGroom(): void {
  const g = grooming;
  if (!g) return;
  dropGhost(false);
  g.horse.activity = 'idle';
  brush.hide();
  polishBrush.hide();
  save.tangle[g.horse.breed.id] = g.horse.hair.mess;
  save.style[g.horse.breed.id] = g.horse.hair.decor;
  store(save);
  grooming = null;
  turning = false;
  ui.cue(null);
  mode = 'farm';
  ui.grooming(false);
  rest.set(g.horse.breed.id, 3);
  hop(g.horse);
}
const isDecor = (t: LookTool): t is DecorId => t === 'daisy' || t === 'bow' || t === 'star';
/** A flower or bow on its way to the hair, shown where it would sit. */
function moveGhost(x: number, y: number): void {
  const g = grooming;
  if (!g || !isDecor(g.tool)) return;
  if (!g.ghost) farm.add((g.ghost = decorMesh(g.tool)));
  ray.setFromCamera(ndc(x, y), camera);
  const spot = g.horse.hair.under(ray.ray, 0.2);
  g.ghost.position.copy(ray.ray.at((spot ? spot.at.distanceTo(camera.position) : camera.position.distanceTo(g.horse.position)) - 0.25, new THREE.Vector3()));
  g.ghost.quaternion.copy(camera.quaternion);
  g.ghost.scale.setScalar(spot ? 1.3 : 1);
  g.at = { x, y };
}
function dropGhost(place: boolean): void {
  const g = grooming;
  if (!g?.ghost) return;
  g.ghost.removeFromParent();
  g.ghost = null;
  if (place && g.at) pinAt(g.at.x, g.at.y);
  g.at = null;
}
function pinAt(x: number, y: number): void {
  const g = grooming;
  if (!g || !isDecor(g.tool)) return;
  ray.setFromCamera(ndc(x, y), camera);
  const hair = g.horse.hair;
  if (hair.decor.length >= MAX_DECOR) return ui.groomed(g.done ? 1 : 0, 'That’s all it can carry! Tap one to take it off');
  if (!hair.pin(g.tool, ray.ray)) return;
  g.horse.happy = 1;
  sound.plop();
  sound.silky();
  tick(true);
  save.style[g.horse.breed.id] = hair.decor;
  store(save);
}
const polishBrush = new PolishBrush(farm);
let color = 0;
/** What already gave stars this visit. */
const praised = new Set<string>();
function praise(what: string, h: Horse, at: THREE.Vector3): void {
  h.happy = 2;
  sound.friend();
  bits.burst('star', at, 24, 1.5, { colors: RAINBOW, size: 0.24, life: 1.3, up: 0.9, gravity: 1 });
  bits.burst('heart', h.point('head', [0, 2.1, 0.8]), 6, 0.8, { colors: ['#ff5f8f', '#ff9dbb'], size: 0.26, life: 1.3, up: 1 });
  const key = `${what} ${h.breed.id}`;
  if (praised.has(key)) return;
  praised.add(key);
  addStars(2, at);
}
function stitch(side: number): void {
  const g = grooming!;
  const hair = g.horse.hair;
  if (hair.braid >= 1) return;
  hair.weave(1 / 8, side);
  sound.silky();
  tick(true);
  const tail = g.horse.point('body', [0, 1.05 - 0.75 * hair.braid, -1.05]);
  bits.burst('star', tail, 3, 0.6, { colors: ['#fff6c9', '#ffd1e6'], size: 0.17, life: 0.7, up: 0.3 });
  if (hair.braid > 0.99) {
    hair.braid = 1;
    praise('braid', g.horse, tail);
    ui.groomed(1, 'What a braid! Tap it to undo');
  } else ui.groomed(hair.braid, side > 0 ? 'Now left' : 'Now right');
  save.braid[g.horse.breed.id] = hair.braid;
}
function paintStep(dt: number): void {
  const g = grooming!;
  if (!g.at) {
    polishBrush.hide();
    g.was = null;
    return;
  }
  const h = g.horse, was = g.was ?? g.at, to = g.at;
  const px = Math.hypot(to.x - was.x, to.y - was.y);
  g.was = { ...to };
  // The nearest hoof is the one you mean.
  let best = -1, near = 78, depth = camera.position.distanceTo(h.position) - 0.4;
  HOOVES.forEach((_, i) => {
    const p = h.hoofAt(i), away = p.distanceTo(camera.position), s = p.clone().project(camera);
    const d = Math.hypot((s.x * 0.5 + 0.5) * innerWidth - to.x, (0.5 - s.y * 0.5) * innerHeight - to.y) + (away - depth) * 14;
    if (d < near) {
      near = d;
      best = i;
    }
  });
  if (best >= 0) depth = h.hoofAt(best).distanceTo(camera.position) - 0.1;
  ray.setFromCamera(ndc(to.x, to.y), camera);
  const at = ray.ray.at(depth, new THREE.Vector3());
  polishBrush.move(at, camera, PAINTS[color]!, dt);
  if (best < 0 || px < 0.5) return;
  const id = h.breed.id, mine = (save.hooves[id] ??= [-1, -1, -1, -1]);
  const before = mine[best] === color ? 1 : 0;
  const full = h.paintHoof(best, PAINTS[color]!, Math.min(0.12, px / 230));
  sound.paint();
  tick(false, 90);
  if (Math.random() < 0.4) bits.emit('star', at, new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.5, 0.2), { color: PAINTS[color]!, size: 0.13, life: 0.6 });
  if (full >= 1 && !before) {
    mine[best] = color;
    store(save);
    sound.silky();
    tick(true);
    bits.burst('star', h.hoofAt(best), 9, 0.9, { colors: [PAINTS[color]!, '#ffffff'], size: 0.2, life: 0.9, up: 0.6 });
    const n = mine.filter((c) => c >= 0).length;
    if (n === 4) {
      praise('paint', h, h.position.clone().setY(0.4));
      ui.groomed(1, 'Glitter hooves! Go for a jump');
    } else ui.groomed(n / 4, n === 2 ? 'Lovely! Two more' : 'Next hoof');
  }
}
function groomTouch(kind: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void {
  const g = grooming;
  if (!g) return;
  if (g.tool === 'braid') {
    // Left, right, left: every swipe the other way lays one strand over.
    if (kind === 'down') {
      g.x = x;
      g.run = 0;
      g.touch = { x, y, moved: false };
    } else if (kind === 'move' && g.touch) {
      const d = x - g.x;
      g.x = x;
      g.run = Math.sign(d) === Math.sign(g.run) || !g.run ? g.run + d : d;
      if (Math.hypot(x - g.touch.x, y - g.touch.y) > 12) g.touch.moved = true;
      if (Math.abs(g.run) > 34 && Math.sign(g.run) !== g.side) {
        g.side = Math.sign(g.run);
        stitch(g.side);
      }
    } else {
      if (kind === 'up' && g.touch && !g.touch.moved && g.horse.hair.braid >= 1) {
        g.horse.hair.braid = 0;
        g.side = 0;
        sound.hop();
        ui.groomed(0, 'Loose again. Swipe left and right');
      }
      g.touch = null;
    }
    return;
  }
  if (g.tool === 'brush' || g.tool === 'paint') {
    g.at = kind === 'up' || kind === 'cancel' ? null : { x, y: y - LIFT };
    if (kind === 'down') g.was = { ...g.at! };
    return;
  }
  if (kind === 'down') g.touch = { x, y, moved: false };
  else if (kind === 'move' && g.touch) {
    if (Math.hypot(x - g.touch.x, y - g.touch.y) > 12) g.touch.moved = true;
    if (g.touch.moved) moveGhost(x, y - LIFT);
  } else if (g.touch) {
    if (g.touch.moved) dropGhost(kind === 'up');
    else if (kind === 'up') {
      // A plain tap: put it right there, or take off the one that's there already.
      ray.setFromCamera(ndc(x, y), camera);
      if (g.horse.hair.pluck(ray.ray)) {
        sound.hop();
        tick();
        save.style[g.horse.breed.id] = g.horse.hair.decor;
        store(save);
      } else pinAt(x, y);
    }
    g.touch = null;
  }
}
function groomStep(dt: number): void {
  const g = grooming;
  if (!g) return;
  const h = g.horse, hair = h.hair;
  const off = Math.atan2(Math.sin(g.facing - h.heading), Math.cos(g.facing - h.heading));
  h.root.rotation.y += off * Math.min(1, dt * 16);
  showTurn(g.sideDone && !g.done && g.tool === 'brush' && !g.at);
  if (g.tool === 'paint') paintStep(dt);
  if (g.tool !== 'brush' || !g.at) {
    brush.hide();
    if (g.tool !== 'paint') g.was = null;
  } else {
    const from = g.was ?? g.at, to = g.at;
    const px = Math.hypot(to.x - from.x, to.y - from.y);
    const parts = Math.min(8, Math.max(1, Math.ceil(px / 14)));
    const depth = camera.position.distanceTo(h.position);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    let hit = false;
    for (let i = 0; i < parts; i++) {
      const p = (u: number): THREE.Vector2 => ndc(from.x + (to.x - from.x) * u, from.y + (to.y - from.y) * u);
      ray.setFromCamera(p(i / parts), camera);
      ray.ray.at(depth, a);
      ray.setFromCamera(p((i + 1) / parts), camera);
      ray.ray.at(depth, b);
      hit = hair.brush(ray.ray, b.sub(a)) || hit;
    }
    const spot = hair.under(ray.ray, 0.3);
    brush.move(ray.ray.at(spot ? spot.at.distanceTo(camera.position) - 0.06 : depth - 0.45, a), camera, (to.x - from.x) * 0.09, dt);
    if (hit && px > 1.5) {
      sound.brush(px / 10);
      tick(false, 90);
      h.happy = Math.max(h.happy, 0.35);
      if (Math.random() < dt * 5) bits.emit('heart', a.clone(), new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.8, 0), { color: ['#ff5f8f', '#ff9dbb'][Math.floor(Math.random() * 2)]!, size: 0.2, life: 1.1 });
    }
    g.was = { ...to };
  }
  if (g.done || g.tool !== 'brush') return;
  g.check += dt;
  if (g.check < 0.2) return;
  g.check = 0;
  const mess = hair.mess, share = THREE.MathUtils.clamp(1 - (mess - 0.06) / Math.max(0.01, g.start - 0.06), 0, 1);
  if (mess < g.best - 0.004) {
    g.best = mess;
    g.stuck = 0;
  } else if (g.at && g.tool === 'brush') g.stuck += 0.2;
  // The last strands lie where no brush reaches.
  const near = hair.messFrom(camera.position);
  if (near < 0.1 || (g.stuck > 0.5 && near < 0.28)) hair.silkySide(camera.position);
  g.sideDone = hair.messFrom(camera.position) < 0.07;
  if (mess < 0.05 || (g.sideDone && allRound(h, (from) => hair.messFrom(from)) < 0.1)) {
    g.done = true;
    g.at = null;
    hair.silky();
    h.happy = 2;
    save.tangle[h.breed.id] = 0;
    const head = h.point('head', [0, 2.1, 0.8]);
    sound.friend();
    addStars(3, head);
    bits.burst('star', h.point('neck', [0, 1.5, 0.3]), 26, 1.6, { colors: RAINBOW, size: 0.26, life: 1.4, up: 1, gravity: 1 });
    bits.burst('heart', head, 8, 0.9, { colors: ['#ff5f8f', '#ff9dbb'], size: 0.28, life: 1.4, up: 1.1 });
    ui.groomed(1, 'So silky! Now something pretty');
    g.tool = 'daisy';
    ui.look('daisy');
    return;
  }
  ui.groomed(share, g.sideDone ? 'Swipe to turn' : share > 0.75 ? 'Nearly silky' : 'Brush through the mane and tail');
}

// ---------------------------------------------------------------- bedtime
let dusk = 0; // 0 day … 1 night, on its way to where it should be
/** Nothing to work out: the horse tucks itself in and dreams, and you pop the dreams. */
let sleeping: { horse: Horse; blanket: Blanket; holder: THREE.Group; phase: 'tuck' | 'dream' | 'morning'; t: number; dreams: Dream[]; made: number; caught: string[]; first: string; wait: number; plain: number; note: number } | null = null;
function bedtime(id: string): void {
  const h = horses.get(id);
  if (!h || mode !== 'farm' || switching || meal || washing || grooming || sleeping || teething || watch) return;
  unlock();
  switching = true;
  void ui.wipe(() => {
    switching = false;
    mode = 'sleep';
    selected = watch = bubble = null;
    orbit.yaw = 0;
    orbit.pitch = 0.07;
    orbit.zoom = 1;
    let i = 0;
    for (const o of horses.values()) {
      o.stop();
      o.lookAt = null;
      if (o !== h) o.place(-2 + 2 * (i % 3), -2.9 - 1.5 * Math.floor(i / 3) - (i++ % 2) * 0.6, 0.9 - 0.5 * (i % 3));
      o.activity = 'sleep';
      o.sleepy = o === h ? 0 : 1;
    }
    h.place(WASH_AT.x - 0.1, WASH_AT.z, 1.05);
    h.activity = 'sleep';
    const blanket = new Blanket(), holder = h.attach('body');
    holder.add(blanket.mesh);
    sleeping = { horse: h, blanket, holder, phase: 'tuck', t: 0, dreams: [], made: 0, caught: [], first: '', wait: 0, plain: 1, note: 0 };
    ui.sleeping(true);
    aim(1);
  });
}
function endSleep(): void {
  const s = sleeping;
  if (!s) return;
  for (const d of s.dreams) d.group.removeFromParent();
  s.holder.removeFromParent();
  s.blanket.mesh.geometry.dispose();
  for (const h of horses.values()) {
    h.sleepy = 0;
    h.showWings(true);
    h.activity = 'idle';
    rest.set(h.breed.id, 1.5 + Math.random() * 4);
  }
  sleeping = null;
  mode = 'farm';
  ui.cue(null);
  ui.sleeping(false);
}
function sleepTouch(kind: 'down' | 'move' | 'up', x: number, y: number): void {
  const s = sleeping;
  if (!s || kind === 'up') return;
  // Pop what floats by; near enough counts.
  const near = s.dreams
    .map((d) => {
      const p = d.group.position.clone().project(camera);
      const sx = (p.x * 0.5 + 0.5) * innerWidth, sy = (0.5 - p.y * 0.5) * innerHeight;
      return { d, sx, sy, far: Math.hypot(sx - x, sy - y) - (d.what ? 22 : 0) };
    })
    .filter((q) => q.d.age > 0.25 && q.far < 36)
    .sort((a, b) => a.far - b.far)[0];
  if (near) {
    const { d, sx, sy } = near;
    s.dreams.splice(s.dreams.indexOf(d), 1);
    d.group.removeFromParent();
    bits.burst('dot', d.group.position, d.what ? 12 : 6, d.what ? 1.3 : 0.8, { colors: ['#ffffff', '#ffd1e6', '#c9e6ff', '#d6ffe9'], size: 0.13, life: 0.5, up: 0.1 });
    sound.plop();
    tick(!!d.what);
    if (!d.what || s.phase !== 'dream') return;
    s.caught.push(d.what.id);
    s.first ||= d.what.of;
    bits.burst('star', d.group.position, 10, 1.1, { colors: ['#fff0b0', '#ffd1e6', '#c9e6ff'], size: 0.24, life: 1.1, up: 0.4 });
    sound.star();
    ui.dream(d.what.id, sx, sy);
    if (s.caught.length >= DREAMS.length) {
      s.phase = 'morning';
      s.wait = 2.8;
    }
  } else if (kind === 'down' && horseAt(x, y) === s.horse) {
    bits.emit('heart', s.horse.point('head', [0.1, 2.1, 0.9]), new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.6, 0), { color: '#ff9dbb', size: 0.24, life: 1.2 });
    sound.love();
    tick();
  }
}
function sleepStep(dt: number): void {
  const s = sleeping;
  dusk += ((s && s.phase !== 'morning' ? 1 : 0) - dusk) * (1 - Math.exp(-dt * 1.5));
  if (!s && dusk < 0.004) dusk = 0;
  meadow.night(dusk);
  farm.environmentIntensity = 0.55 - 0.36 * dusk;
  if (!s) return;
  s.t += dt;
  const ease = (from: number, to: number): number => THREE.MathUtils.smoothstep(s.t, from, to);
  const pull = s.phase === 'morning' ? THREE.MathUtils.clamp(s.wait / 1.6, 0, 1) : ease(0.7, 2);
  s.blanket.pull(pull);
  s.horse.showWings(pull < 0.25);
  s.horse.sleepy = s.phase === 'morning' ? THREE.MathUtils.clamp(s.wait / 1.8, 0, 1) : ease(1.4, 3);
  s.wait -= dt;
  s.note -= dt;
  if (Math.random() < dt * 5 && dusk > 0.5) bits.emit('dot', new THREE.Vector3((Math.random() - 0.5) * 7, 0.3 + Math.random() * 1.6, -3 + Math.random() * 3), new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.12, (Math.random() - 0.5) * 0.3), { color: '#eaff8a', size: 0.17, life: 2.6 });
  if (s.phase !== 'morning' && s.note < 0) {
    s.note = 0.62;
    sound.lullaby(lull++);
  }
  if (s.phase === 'tuck' && s.t > 2.3) s.phase = 'dream';
  if (s.phase === 'dream') {
    const head = s.horse.point('head', [0, 2.15, 0.75]);
    // Every dream comes back until it's caught, so the row always fills up.
    const missing = DREAMS.filter((d) => !s.caught.includes(d.id) && !s.dreams.some((x) => x.what === d));
    if (s.wait < 0 && missing.length && s.dreams.filter((d) => d.what).length < 3) {
      s.wait = 1;
      const d = new Dream(missing[s.made % missing.length]!, head, [-0.75, 0.35, -0.2, 0.6, -1.15, 0.1][s.made % 6]!);
      s.made++;
      s.dreams.push(d);
      farm.add(d.group);
    }
    if ((s.plain -= dt) < 0) {
      s.plain = 0.5 + Math.random() * 0.8;
      const d = new Dream(null, head, -1.3 + Math.random() * 2.1);
      s.dreams.push(d);
      farm.add(d.group);
    }
  }
  // A hand taps the first bubble, until you've popped one.
  const show = s.phase === 'dream' && !s.caught.length ? s.dreams.find((d) => d.what && d.age > 0.7 && d.age < 6.4) : undefined;
  if (show) {
    const p = show.group.position.clone().project(camera);
    ui.cue('tap', (p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight + 6);
  } else ui.cue(null);
  for (let i = s.dreams.length - 1; i >= 0; i--) if (!s.dreams[i]!.update(dt, camera)) s.dreams.splice(i, 1)[0]!.group.removeFromParent();
  if (s.phase !== 'morning') return;
  // The sun comes up and everybody stretches.
  if (s.wait > 0) return;
  const h = s.horse, id = h.breed.id;
  const text = `${h.breed.name} dreamt of ${s.first}`;
  endSleep();
  save.fuel[id] = Math.min(MAX_FUEL, fuelOf(id) + 1);
  addStars(3, h.point('head', [0, 2.1, 0.8]));
  ui.note(`${text}! +1 rainbow`, 3600);
  hop(h);
}
let lull = 0;
function shakeDrops(h: Horse): void {
  const p = h.point('body', [(Math.random() - 0.5) * 0.7, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2]);
  bits.emit('drop', p, new THREE.Vector3((Math.random() - 0.5) * 5, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 5), { color: Math.random() < 0.35 ? RAINBOW[Math.floor(Math.random() * 6)]! : '#d9f3ff', size: 0.12, life: 0.9, gravity: 6 });
}

// ---------------------------------------------------------------- interface
/** Things you carry (and the water you aim) sit a little above the fingertip, where you can see them. */
const LIFT = matchMedia('(pointer: coarse)').matches ? 58 : 0;
function dolloped(): void {
  kitchen.tool = { kind: 'finger' };
  ui.tool('finger');
  sound.plop();
  tick(true);
  covered = kitchen.bread.sim.coverage();
  hint();
}
let update: UpdateState = { kind: 'current' };
const ui = new Ui({
  select: (id) => {
    selected = id;
    if (id) {
      const h = horses.get(id)!;
      h.happy = 0.8;
      sound.love();
    }
    sound.tap();
  },
  makeBread: cook,
  makeIce: serveIce,
  flavour: (id, down) => {
    if (down) sound.tap();
    parlor.pick(id, down);
  },
  treat: (id) => {
    if (id && id !== 'sauce') tick();
    parlor.treat(id);
  },
  wash,
  groom,
  look: (what) => {
    const g = grooming;
    if (!g) return;
    dropGhost(false);
    polishBrush.hide();
    g.at = g.was = g.touch = null;
    g.side = 0;
    g.tool = what;
    const id = g.horse.breed.id;
    ui.look(what);
    sound.tap();
    if (what === 'braid') ui.groomed(g.horse.hair.braid, g.horse.hair.braid >= 1 ? 'Tap the braid to undo it' : 'Swipe left and right to braid');
    else if (what === 'paint') {
      ui.color(color);
      ui.groomed((save.hooves[id] ?? []).filter((c) => c >= 0).length / 4, 'Pick a colour and rub the hooves');
    } else if (g.done && what === 'brush') ui.groomed(1, 'Already silky, but it feels nice');
    else if (what !== 'brush') ui.groomed(g.done ? 1 : 1 - g.horse.hair.mess / g.start, 'Tap the hair, or drag it on');
  },
  color: (i) => {
    color = i;
    ui.color(i);
    sound.tap();
  },
  sleep: bedtime,
  teeth: brushTeeth,
  lookCarry: (x, y) => moveGhost(x, y - LIFT),
  lookDrop: () => dropGhost(true),
  jump: () => selected && askJump(horses.get(selected)!),
  befriend: () => {
    const b = nextFriend(save);
    if (!b) return;
    if (save.stars < b.cost) return ui.note(`${b.name} the ${b.kind.toLowerCase()} comes for ${b.cost} stars. Rainbows make stars!`, 3400);
    save.stars -= b.cost;
    save.owned.push(b.id);
    save.fuel[b.id] = 2;
    store(save);
    moveIn(b, save.owned.length - 1, true);
    sound.friend();
    ui.note(`Welcome, ${b.name}!`, 3400);
  },
  spoon: (id) => {
    if (spoonfuls() >= 5) return ui.hint('That’s plenty! Spread it out');
    kitchen.spoon(id);
    dolloped();
  },
  carry: (what, x, y) => {
    if (what.kind === 'spoon' && spoonfuls() >= 5) return ui.hint('That’s plenty! Spread it out');
    kitchen.hover(what, ndc(x, y - LIFT));
  },
  letGo: () => {
    const what = kitchen.release();
    if (what?.kind === 'spoon') dolloped();
    else if (what) {
      kitchen.tool = what;
      ui.tool(what.id);
      hint();
    }
  },
  finger: () => {
    kitchen.tool = { kind: 'finger' };
    ui.tool('finger');
    hint();
  },
  topping: (id) => {
    kitchen.tool = { kind: 'topping', id };
    ui.tool(id);
    sound.tap();
    hint();
  },
  restart: () => {
    if (mode === 'parlor') return parlor.fresh();
    kitchen.fresh();
    covered = 0;
    kitchen.tool = { kind: 'finger' };
    ui.tool('finger');
    hint();
  },
  serve,
  leave: () => (mode === 'teeth' ? (sound.hose(false), endTeeth()) : mode === 'wash' ? endWash() : mode === 'groom' ? endGroom() : mode === 'sleep' ? endSleep() : leaveKitchen()),
  sound: (on) => {
    save.sound = on;
    setSound(on);
    store(save);
  },
  checkUpdate: () => {
    ui.updateButton('Checking…');
    void look().then(() => ui.updateButton(update.kind === 'current' ? 'You have the newest' : update.kind === 'offline' ? 'No connection. Try again' : 'New version found!'));
  },
  installUpdate: () => void install(),
});
ui.setPortraits(portraits());
ui.setVersion(buildLabel(BUILD));

async function look(): Promise<void> {
  update = await checkForUpdate();
  if (update.kind === 'web') ui.update('New version');
  else if (update.kind === 'apk') ui.update('Get the new app');
}
let installing = false;
async function install(): Promise<void> {
  if (installing) return;
  installing = true;
  const progress = (p: number): void => ui.update('Updating…', p);
  try {
    if (update.kind === 'web') {
      try {
        await installWebUpdate(update, progress);
      } catch {
        // The in-place update didn't take: the whole app is the sure way.
        update = { kind: 'apk', url: update.apk };
      }
    }
    if (update.kind === 'apk') {
      const how = await installApk(update.url, progress);
      if (how === 'allow-first') ui.note('Allow Unicorn Farm to install updates, then come back and tap again', 6000);
      ui.update('Get the new app');
    }
  } catch {
    ui.update('Try again');
  } finally {
    installing = false;
  }
}

// ---------------------------------------------------------------- touch
const orbit = { yaw: 0, pitch: 0.17, zoom: 1 };
const cam = { at: new THREE.Vector3(0, 1.4, -0.4), dist: 13, pitch: 0.17, yaw: 0 };
const pointers = new Map<number, { x: number; y: number }>();
let press: { x: number; y: number; moved: number; horse: Horse | null; petting: number } | null = null;
let pinch = 0;
const ndc = (x: number, y: number): THREE.Vector2 => new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
const ray = new THREE.Raycaster();
function horseAt(x: number, y: number): Horse | null {
  ray.setFromCamera(ndc(x, y), camera);
  let best: Horse | null = null, near = 1e9;
  for (const h of horses.values()) {
    for (const [bone, at, r] of [['body', [0, 0.95, 0], 0.62], ['head', [0, 1.8, 0.8], 0.42], ['neck', [0, 1.35, 0.5], 0.34], ['body', [0, 0.4, 0], 0.45]] as const) {
      const p = h.point(bone, [...at]);
      const d = p.distanceTo(camera.position);
      if (ray.ray.distanceToPoint(p) < r + 0.06 && d < near) {
        near = d;
        best = h;
      }
    }
  }
  return best;
}
/** While washing or styling: does a finger here mean "turn it", rather than "use this on it"? */
function beside(x: number, y: number): boolean {
  const t = washing ?? grooming!, h = t.horse;
  // This side is finished: every swipe shows the next one.
  if (t.sideDone && !t.done && (washing || grooming!.tool === 'brush')) return true;
  if (grooming?.tool === 'braid') return false;
  if (grooming?.tool === 'paint') {
    return !HOOVES.some((_, i) => {
      const p = h.hoofAt(i).project(camera), px = (p.x * 0.5 + 0.5) * innerWidth, py = (0.5 - p.y * 0.5) * innerHeight;
      return Math.abs(px - x) < 62 && y > py - 50 && y < py + LIFT + 50;
    });
  }
  const on = (yy: number): boolean => {
    ray.setFromCamera(ndc(x, yy), camera);
    return !!h.hair.under(ray.ray, 0.22) || ([['body', [0, 0.95, -0.2], 0.46], ['body', [0, 0.95, 0.2], 0.46], ['head', [0, 1.8, 0.8], 0.4], ['head', [0, 1.6, 1.15], 0.24], ['neck', [0, 1.35, 0.5], 0.34], ['body', [0, 0.35, 0.3], 0.36], ['body', [0, 0.35, -0.38], 0.36]] as const).some(([bone, at, r]) => ray.ray.distanceToPoint(h.point(bone, [...at])) < r);
  };
  return !on(y) && !on(y - LIFT);
}
canvas.addEventListener('pointerdown', (e) => {
  unlock();
  try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mode === 'kitchen') {
    if (pointers.size === 1) kitchen.down(ndc(e.clientX, e.clientY));
    return;
  }
  if (mode === 'parlor') return parlor.hold(true);
  if (mode === 'teeth') {
    if (teething) teething.at = { x: e.clientX, y: e.clientY - LIFT };
    return;
  }
  if (mode === 'wash' || mode === 'groom') {
    if (pointers.size > 1) {
      // A second finger: this is about turning, not washing.
      if (washing) washing.at = null;
      else groomTouch('cancel', e.clientX, e.clientY);
      turning = true;
    } else turning = beside(e.clientX, e.clientY);
    if (turning) return;
  }
  if (mode === 'wash') {
    if (washing) washing.at = { x: e.clientX, y: e.clientY - LIFT };
    return;
  }
  if (mode === 'sleep') return sleepTouch('down', e.clientX, e.clientY);
  if (mode === 'groom') {
    if (pointers.size === 1) groomTouch('down', e.clientX, e.clientY);
    return;
  }
  if (pointers.size === 1) press = { x: e.clientX, y: e.clientY, moved: 0, horse: horseAt(e.clientX, e.clientY), petting: 0 };
  else press = null;
  pinch = 0;
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (mode === 'kitchen') {
    if (pointers.size === 1) for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) kitchen.move(ndc(c.clientX, c.clientY));
    return;
  }
  if (mode === 'parlor') return parlor.turn(dx);
  if (mode === 'teeth') {
    if (teething?.at) teething.at = { x: e.clientX, y: e.clientY - LIFT };
    return;
  }
  if (turning) return turnHorse(dx / pointers.size);
  if (mode === 'wash') {
    if (washing?.at) washing.at = { x: e.clientX, y: e.clientY - LIFT };
    return;
  }
  if (mode === 'sleep') return sleepTouch('move', e.clientX, e.clientY);
  if (mode === 'groom') {
    if (pointers.size === 1) groomTouch('move', e.clientX, e.clientY);
    return;
  }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) orbit.zoom = THREE.MathUtils.clamp(orbit.zoom * (pinch / d), 0.55, 1.35);
    pinch = d;
    return;
  }
  if (!press) return;
  press.moved += Math.hypot(dx, dy);
  // Stroking the chosen horse pets it; anywhere else looks around.
  if (press.horse && press.horse.breed.id === selected && !press.horse.busy) {
    if (press.moved > 12) {
      const h = press.horse;
      h.activity = 'petted';
      press.petting += Math.hypot(dx, dy);
      if (press.petting > 55) {
        press.petting = 0;
        ray.setFromCamera(ndc(e.clientX, e.clientY), camera);
        const at = ray.ray.at(camera.position.distanceTo(h.position) - 1, new THREE.Vector3());
        bits.emit('heart', at, new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.9, 0), { color: ['#ff5f8f', '#ff9dbb', '#ff7a6a'][Math.floor(Math.random() * 3)]!, size: 0.24, life: 1.3 });
        sound.love();
        tick();
      }
    }
    return;
  }
  orbit.yaw = THREE.MathUtils.clamp(orbit.yaw - dx * 0.0055, -1.15, 1.15);
  orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + dy * 0.004, 0.06, 0.62);
});
const release = (e: PointerEvent): void => {
  if (!pointers.delete(e.pointerId)) return;
  if (mode === 'kitchen') {
    kitchen.up();
    covered = kitchen.bread.sim.coverage();
    hint();
    return;
  }
  if (mode === 'parlor') return parlor.hold(pointers.size > 0);
  if (mode === 'teeth') {
    if (teething && !pointers.size) teething.at = null;
    return;
  }
  if (turning) {
    if (!pointers.size) turning = false;
    return;
  }
  if (mode === 'wash') {
    if (washing && !pointers.size) washing.at = null;
    return;
  }
  if (mode === 'sleep') return sleepTouch('up', e.clientX, e.clientY);
  if (mode === 'groom') {
    if (!pointers.size) groomTouch(e.type === 'pointerup' ? 'up' : 'cancel', e.clientX, e.clientY);
    return;
  }
  if (press?.horse?.activity === 'petted') press.horse.stop();
  if (press && press.moved < 10 && e.type === 'pointerup' && !meal) {
    const h = press.horse;
    if (!h) selected = null;
    else if (h.breed.id === selected) askJump(h);
    else {
      selected = h.breed.id;
      hop(h);
      h.happy = 0.9;
    }
  }
  press = null;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => (orbit.zoom = THREE.MathUtils.clamp(orbit.zoom * (1 + e.deltaY * 0.001), 0.55, 1.35)), { passive: true });

function resize(): void {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  bits.scale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  if (mode === 'kitchen') kitchen.resize(w, h, ui.freeSpace());
  if (mode === 'parlor') parlor.resize(w, h, ui.freeSpace());
}
addEventListener('resize', resize);

function aim(dt: number): void {
  const wide = Math.max(0.62, Math.min(1.25, 0.5 / camera.aspect));
  const want = new THREE.Vector3(0, 1.75, -0.9);
  let dist = 12.6 * wide, pitch = orbit.pitch, yaw = orbit.yaw;
  if (watch && clock.value > watch.until) watch = null;
  if (watch) {
    want.copy(watch.at);
    dist = 13.6 * wide;
  } else if (washing) {
    want.copy(WASH_AT).setY(1.05);
    dist = 7.4 * wide;
  } else if (teething) {
    teething.horse.point('head', [0, 1.62, 1.15], want);
    dist = (teething.done > 1.1 ? 2.1 : 1.55) * wide;
    pitch = 0.02;
  } else if (grooming) {
    // Above the tray, close enough to see every strand.
    want.copy(WASH_AT).setY(0.8);
    dist = 7.3 * wide;
    if (grooming.tool === 'braid') {
      grooming.horse.point('body', [0, 0.72, -1.0], want);
      want.y -= 0.32;
      dist = 5 * wide;
    } else if (grooming.tool === 'paint') {
      want.setY(-0.16);
      dist = 4.5 * wide;
      pitch = 0.2;
    }
  } else if (sleeping) {
    // Room above for the moon, the stars and the dreams.
    want.copy(WASH_AT).setY(1.75);
    want.x += 0.42;
    dist = 8.6 * wide;
  } else if (meal) {
    // Looking down over the plate, as in the kitchen: that's where a rugbrødsmad looks its best.
    want.copy(meadow.stump).add(new THREE.Vector3(-0.28, 0.12, 0.06));
    dist = 4.5 * wide;
    pitch = meal.ice ? 0.3 : 0.92;
    yaw = 0.3;
    if (meal.ice) {
      want.y += 0.42;
      dist *= 1.12;
    }
  } else if (selected) {
    const h = horses.get(selected)!;
    // Above the card: aim lower than the horse's middle.
    want.copy(h.position).setY(0.78 + h.position.y * 0.6);
    dist = 7.6 * wide;
  }
  dist *= orbit.zoom;
  const k = 1 - Math.exp(-dt * 3.4);
  cam.at.lerp(want, k);
  cam.dist += (dist - cam.dist) * k;
  // Fingers steer directly; the meal's own angle glides in and out.
  const free = !meal && !grooming && Math.abs(cam.pitch - pitch) < 0.06;
  cam.pitch += (pitch - cam.pitch) * (free ? 1 : k);
  cam.yaw += (yaw - cam.yaw) * (free ? 1 : k);
  camera.position.set(
    cam.at.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
    Math.max(0.5, cam.at.y + Math.sin(cam.pitch) * cam.dist),
    cam.at.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
  );
  camera.lookAt(cam.at);
}

function step(dt: number): void {
  clock.value += dt;
  if (mode === 'parlor') return parlorStep(dt);
  if (mode === 'kitchen') {
    kitchen.update(dt);
    spread += dt;
    if (spread > 0.4 && pointers.size) {
      spread = 0;
      covered = kitchen.bread.sim.coverage();
      hint();
    }
    return;
  }
  for (const h of horses.values()) {
    daydream(h, dt);
    h.hair.eye.copy(camera.position);
    h.update(dt);
  }
  personalSpace(dt);
  washStep(dt);
  groomStep(dt);
  sleepStep(dt);
  teethStep(dt);
  if (washing?.horse.activity === 'shake') for (let i = 0; i < 3; i++) shakeDrops(washing.horse);
  meal?.food.update(dt);
  meadow.update(dt);
  for (let i = rainbows.length - 1; i >= 0; i--) {
    if (!rainbows[i]!.update(dt)) rainbows.splice(i, 1)[0]!.dispose();
  }
  // Glitter from everyone who is in the air
  for (const h of horses.values()) {
    // Painted hooves draw their own lines in the air.
    if (h.airborne) for (let i = 0; i < 4; i++) {
      const c = h.polished(i);
      if (c && Math.random() < dt * 34) bits.emit('dot', h.hoofAt(i), new THREE.Vector3(0, 0.05, 0), { color: `#${c.getHexString()}`, size: 0.27, life: 1.5 });
    }
    if (h.airborne && h.position.y > 0.9 && Math.random() < dt * 40) {
      bits.emit('star', h.point('body', [0, 0.8, -0.8]), new THREE.Vector3().randomDirection().multiplyScalar(0.6), { color: RAINBOW[Math.floor(Math.random() * 6)]!, size: 0.24, life: 1, gravity: 0.8 });
    }
  }
  bits.update(dt);
  aim(dt);
  camera.updateMatrixWorld();
  hose.update();
  ui.quiet(!!watch || !!meal);
  if (bubble && (clock.value > bubble.until || meal)) bubble = null;
  if (bubble) {
    const p = bubble.horse.point('head', [0, 2.75, 0.8]).project(camera);
    const x = (p.x * 0.5 + 0.5) * innerWidth;
    ui.bubble({ x: THREE.MathUtils.clamp(x, 125, innerWidth - 125), y: (0.5 - p.y * 0.5) * innerHeight }, bubble.text);
  } else ui.bubble(null);
  view();
}
const draw = (): void => (mode === 'kitchen' ? renderer.render(kitchen.scene, kitchen.camera) : mode === 'parlor' ? renderer.render(parlor.scene, parlor.camera) : renderer.render(farm, camera));

/** Android's back button: one step back, and out of the app from the meadow. */
if (isNativeApp()) {
  void import('@capacitor/app').then(({ App }) =>
    App.addListener('backButton', () => {
      if (ui.settingsOpen) ui.closeSettings();
      else if (mode === 'kitchen' || mode === 'parlor') leaveKitchen();
      else if (mode === 'wash') endWash();
      else if (mode === 'teeth') endTeeth();
      else if (mode === 'groom') endGroom();
      else if (mode === 'sleep') endSleep();
      else if (selected) selected = null;
      else void App.exitApp();
    }),
  );
}

resize();
aim(1);
let before = performance.now();
/** A phone that can't keep up gets fewer pixels instead of a stutter. */
let slow = 0, frames = 0;
function pace(ms: number): void {
  if (ms > 200) return; // came back from the background
  frames++;
  if (ms > 25) slow++;
  if (frames < 120) return;
  const ratio = renderer.getPixelRatio();
  if (slow > 60 && ratio > 1) {
    renderer.setPixelRatio(Math.max(1, ratio - 0.35));
    resize();
  }
  frames = slow = 0;
}
renderer.setAnimationLoop((now: number) => {
  pace(now - before);
  const dt = Math.min(0.05, Math.max(0, (now - before) / 1000));
  before = now;
  step(dt);
  draw();
});
document.body.classList.remove('loading');
// Only a build that really got this far counts as working; otherwise the updater rolls back.
markAppReady();
// Have both kitchens ready before anybody opens the door.
void renderer.compileAsync(kitchen.scene, kitchen.camera).then(() => renderer.compileAsync(parlor.scene, parlor.camera));
void look();
// Back from the pocket: anything new since? (Not in the middle of an update.)
let looked = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || installing || Date.now() - looked < 60_000) return;
  looked = Date.now();
  void look();
});

if (import.meta.env.DEV) Object.assign(window, { game: { farm, step, draw, horses, save, kitchen, parlor, serveIce, cook, serve, askJump, rainbowJump, ui, orbit, bits, camera, renderer, wash, washing: () => washing, groom, grooming: () => grooming, brushTeeth, teething: () => teething, bedtime, sleeping: () => sleeping, getMuddy, select: (id: string | null) => (selected = id), pause: () => renderer.setAnimationLoop(null), hint, meal: () => meal, state: () => ({ mode, selected, meal: !!meal, covered }) } });

/** Everything flat on top of the 3D view. */
import type { Breed } from './horse/breeds';
import { SPREADS, spreadById, type SpreadId } from './kitchen/spreads';
import type { ToppingId } from './kitchen/bread';
import type { Held } from './kitchen/kitchen';
import { FLAVOURS, type FlavourId, type TreatId } from './kitchen/softice';
import type { DecorId } from './horse/decor';
import { MAX_FUEL, PAINTS } from './state';

export type LookTool = DecorId | 'brush' | 'braid' | 'paint';

const svg = (inner: string, box = 24): string => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${inner}</svg>`;
export const ICON = {
  star: svg('<path fill="#ffc531" stroke="#a4620f" stroke-width="1.5" stroke-linejoin="round" d="M12 2.6l2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.8 3.2 1.3-6.5L2.7 9.4l6.5-.8z"/>'),
  gear: svg('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M4 7h9M18.500 7H20M4 17h2M11.500 17H20"/><circle cx="15.700" cy="7" r="2.500" fill="none" stroke="currentColor" stroke-width="2.400"/><circle cx="8.700" cy="17" r="2.500" fill="none" stroke="currentColor" stroke-width="2.400"/>'),
  back: svg('<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M14.500 5L7.500 12l7 7"/>'),
  close: svg('<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/>'),
  rainbow: svg('<g fill="none" stroke-width="2.600" stroke-linecap="round"><path stroke="#ff6b8b" d="M2.500 18a9.500 9.500 0 0119 0"/><path stroke="#ffc940" d="M5.600 18a6.400 6.400 0 0112.800 0"/><path stroke="#5cbcf0" d="M8.700 18a3.300 3.300 0 016.600 0"/></g>'),
  bread: svg('<path fill="#7a4a2c" stroke="#3f2214" stroke-width="1.500" d="M4 7.500C4 5 6 4 12 4s8 1 8 3.500V18c0 1.500-.8 2.200-2.200 2.200H6.200C4.800 20.200 4 19.500 4 18z"/><path fill="#f0cf95" d="M6.500 9c1.200-2.500 3-1.200 5-1.800 2.500-.8 5.500-.2 5.800 2.300.3 2-.6 2.700 0 4.500.7 2.400-1.300 3.700-3.500 3.200-2-.4-2.600.6-4.500.3-2.600-.4-3-2.300-2.500-4.200.3-1.500-1-2.700-.3-4.300z"/>'),
  ice: svg('<path fill="#e9a54f" stroke="#7d4316" stroke-width="1.400" stroke-linejoin="round" d="M7 13.500h10L12.600 22c-.3.6-.9.6-1.200 0z"/><path fill="#ff9dbb" stroke="#7d2f4c" stroke-width="1.400" stroke-linejoin="round" d="M12.500 1.500c.8 1.700 3.200 1.900 3 4.200 1.900.3 2.500 2.300 1.500 3.500 2.200.6 2.300 4.300-.2 4.300H7.200c-2.500 0-2.400-3.700-.2-4.300-1-1.700.1-3.300 1.900-3.500C8.800 3.600 11.700 3.800 12.500 1.500z"/><path fill="none" stroke="#fff" stroke-width="1.300" stroke-linecap="round" d="M9 10.800c2 .7 4.300.4 6-.4M10.300 7.300c1.200.4 2.500.2 3.500-.3"/>'),
  hose: svg('<path fill="#57b4ee" stroke="#1d6fae" stroke-width="1.500" stroke-linejoin="round" d="M12 2.800c3.500 4.700 6 7.900 6 11.300a6 6 0 01-12 0c0-3.400 2.500-6.600 6-11.300z"/><path fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" d="M9 14.500a3.200 3.200 0 002.300 2.700"/>'),
  redo: svg('<path fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" d="M5 12a7 7 0 107-7H7.500M10.500 1.800L7.300 5l3.200 3.200"/>'),
};
const BRUSH = '<path fill="none" stroke="#c94777" stroke-width="5" stroke-linecap="round" d="M17.500 17.500L27 27"/><ellipse cx="11.500" cy="11.500" rx="7.500" ry="10" transform="rotate(-45 11.500 11.500)" fill="#ff7fa8" stroke="#c94777" stroke-width="1.500"/><path fill="#ffd24a" d="M11.500 16c-5-3.500-3.800-7.500-1.300-7.300.8.100 1.300.800 1.300 1.300 0-.5.5-1.200 1.300-1.300 2.500-.2 3.700 3.800-1.300 7.300z"/>';
const TOOTH = '<path fill="#fff" stroke="#6f8fae" stroke-width="1.600" stroke-linejoin="round" d="M9 5c3-1.500 5 .8 7 .8S20 3.500 23 5c5 2.500 4.500 8.500 2.800 12.500C24.500 20.500 25 28 21.500 28.500 18.500 29 19 20 16 20s-2.500 9-5.500 8.500C7 28 7.500 20.500 6.200 17.500 4.500 13.500 4 7.500 9 5z"/><path fill="none" stroke="#bfe3f5" stroke-width="2.400" stroke-linecap="round" d="M8.500 13c-.5-2 0-4 1.800-4.800"/><path fill="#ffd24a" d="M26 1.500l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1z"/>';
const MOON = '<path fill="#ffd76a" stroke="#b98419" stroke-width="1.500" stroke-linejoin="round" d="M19.500 4A12.500 12.500 0 1027 21.500 10.500 10.500 0 0119.500 4z"/><path fill="#fff0b8" d="M25 4l1.200 2.600 2.800.4-2 2 .5 2.800L25 10.400l-2.500 1.400.5-2.800-2-2 2.800-.4z"/>';
const LOOKS: { id: LookTool; name: string; art: string }[] = [
  { id: 'brush', name: 'Brush', art: BRUSH },
  { id: 'braid', name: 'Braid', art: '<g stroke="#9a5fc9" stroke-width="1.200"><path fill="#ff8fb4" d="M12 3c6 1 9 4 8 7s-6 4-8 1-2-6 0-8z"/><path fill="#8fd0ff" d="M20 6c-6 2-9 5-8 8s6 4 8 1 2-7 0-9z"/><path fill="#ffd86b" d="M12 11c6 1 9 4 8 7s-6 4-8 1-2-6 0-8z"/><path fill="#ff8fb4" d="M20 15c-6 2-8 4-7 6.500s5 3 7 .5 1.500-5 0-7z"/><path fill="#8fd0ff" d="M14 24h4l3 5.500h-10z"/></g><path fill="#ff5d92" stroke="#c93a6e" stroke-width="1" d="M16 23.500l-5-2.500v5zM16 23.500l5-2.500v5z"/>' },
  { id: 'paint', name: 'Hooves', art: '<path fill="#5b3a6e" d="M12.500 2h7l1 10h-9z"/><path fill="#8d5cf6" stroke="#5b32b5" stroke-width="1.500" stroke-linejoin="round" d="M10 12.500h12c3.500 2 5 5 5 9 0 5-2.500 8-5.500 8h-11C7.500 29.500 5 26.500 5 21.500c0-4 1.500-7 5-9z"/><path fill="#fff" d="M12 18l1 2.200 2.400.3-1.800 1.600.5 2.400L12 23.300l-2.100 1.200.5-2.400-1.800-1.600 2.400-.3z"/>' },
  { id: 'daisy', name: 'Flower', art: `<g fill="#fff" stroke="#e7c3d0" stroke-width=".8">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<ellipse cx="16" cy="7.500" rx="3.300" ry="5.800" transform="rotate(${a} 16 16)"/>`).join('')}</g><circle cx="16" cy="16" r="4.600" fill="#ffc62e"/>` },
  { id: 'bow', name: 'Bow', art: '<path fill="#ff7fa8" stroke="#c93a6e" stroke-width="1.300" stroke-linejoin="round" d="M15 17l-5 11 4.500-1.500L16 19l1.500 7.500L22 28l-5-11z"/><path fill="#ff5d92" stroke="#c93a6e" stroke-width="1.300" stroke-linejoin="round" d="M16 14C11 7 4 6 3 9s0 9 2 10.500S13 18 16 14c5-7 12-8 13-5s0 9-2 10.500S19 18 16 14z"/><circle cx="16" cy="14" r="3.400" fill="#ff9dbf" stroke="#c93a6e" stroke-width="1.200"/>' },
  { id: 'star', name: 'Star', art: '<path fill="#ffcb3d" stroke="#d1911b" stroke-width="1.500" stroke-linejoin="round" d="M16 3.500l3.700 8 8.700 1-6.400 6 1.700 8.700L16 22.900l-7.700 4.300L10 18.500l-6.400-6 8.700-1z"/>' },
];
const TOPPINGS: { id: ToppingId; name: string; art: string }[] = [
  { id: 'cucumber', name: 'Cucumber', art: '<circle cx="16" cy="16" r="13" fill="#3d8a3b"/><circle cx="16" cy="16" r="11" fill="#cdE79a"/><g fill="#f7fbdc" stroke="#9cc768" stroke-width=".7"><ellipse cx="16" cy="9.500" rx="1.700" ry="3.200"/><ellipse cx="16" cy="22.500" rx="1.700" ry="3.200"/><ellipse cx="9.500" cy="16" rx="3.200" ry="1.700"/><ellipse cx="22.500" cy="16" rx="3.200" ry="1.700"/></g>' },
  { id: 'radish', name: 'Radish', art: '<circle cx="16" cy="16" r="12.500" fill="#e23c78"/><circle cx="16" cy="16" r="10.300" fill="#fff8f7"/><path stroke="#f3c3d2" stroke-width="1.200" stroke-linecap="round" d="M16 13V8M16 19v5M13 16H8M19 16h5M13.900 13.900l-3.500-3.500M18.100 18.100l3.500 3.500M18.100 13.900l3.500-3.500M13.900 18.100l-3.500 3.500"/>' },
  { id: 'cress', name: 'Cress', art: '<g stroke="#b9dc84" stroke-width="2" stroke-linecap="round" fill="none"><path d="M16 29V14M12 29c0-6-1-8-3-11M20 29c0-6 1-8 3-11"/></g><g fill="#55a63a"><ellipse cx="16" cy="8.500" rx="3" ry="4.500"/><ellipse cx="11.800" cy="12.500" rx="4.300" ry="2.800" fill="#7cc44d"/><ellipse cx="20.200" cy="12.500" rx="4.300" ry="2.800" fill="#7cc44d"/><ellipse cx="6.500" cy="17" rx="3.600" ry="2.500"/><ellipse cx="25.500" cy="17" rx="3.600" ry="2.500"/></g>' },
  { id: 'flower', name: 'Flowers', art: '<g fill="#8a5fdc"><ellipse cx="16" cy="8.500" rx="4.800" ry="6"/><ellipse cx="16" cy="8.500" rx="4.800" ry="6" transform="rotate(72 16 16)"/><ellipse cx="16" cy="8.500" rx="4.800" ry="6" transform="rotate(144 16 16)" fill="#b49af0"/><ellipse cx="16" cy="8.500" rx="4.800" ry="6" transform="rotate(216 16 16)" fill="#b49af0"/><ellipse cx="16" cy="8.500" rx="4.800" ry="6" transform="rotate(288 16 16)"/></g><circle cx="16" cy="16" r="3.400" fill="#ffd64a"/>' },
  { id: 'stars', name: 'Stars', art: '<g stroke-linejoin="round" stroke-width="2"><path fill="#ff7fa8" stroke="#ff7fa8" d="M11 4l1.700 3.600 4 .5-3 2.700.8 4L11 12.900l-3.500 1.900.8-4-3-2.700 4-.5z"/><path fill="#ffc83a" stroke="#ffc83a" d="M22 11l1.500 3.200 3.500.4-2.600 2.400.7 3.500L22 18.800l-3.100 1.700.7-3.500-2.600-2.400 3.500-.4z"/><path fill="#6fbcf2" stroke="#6fbcf2" d="M11.500 19l1.300 2.700 3 .4-2.200 2 .6 3-2.700-1.500L8.800 27l.6-3-2.200-2 3-.4z"/></g>' },
];

const SNACK_ART: { id: ToppingId; name: string; art: string }[] = [
  { id: 'raspberry', name: 'Raspberry', art: `<path fill="#a30d3a" d="M16 29C9 26 4.500 18 7 12c3-5 15-5 18 0 2.500 6-2 14-9 17z"/><g fill="#ee3b6d" stroke="#a81541" stroke-width=".8">${[[10.500, 13], [16, 11.500], [21.500, 13], [8.800, 17.500], [13.300, 17], [18.700, 17], [23.200, 17.500], [11, 21.500], [16, 21.500], [21, 21.500], [13.500, 25.300], [18.500, 25.300]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.900"/>`).join('')}</g><path fill="#5fae45" stroke="#2f7a2c" stroke-width="1" stroke-linejoin="round" d="M16 10L9 8l4-1-1-4 4 3 4-3-1 4 4 1z"/>` },
  { id: 'blueberry', name: 'Blueberry', art: '<g stroke="#27306e" stroke-width="1.300"><circle cx="11" cy="19" r="8.500" fill="#5b6fc0"/><circle cx="22" cy="13" r="7.500" fill="#7688d4"/></g><path fill="#27306e" d="M11 13.500l1.500 2.500 2.800.3-1.900 2 .6 2.800-3-1.200-2.700 1.200.5-2.800-2-2 2.800-.3zM22 8.500l1.200 2 2.300.3-1.600 1.600.4 2.300-2.300-1-2.200 1 .4-2.300-1.600-1.600 2.300-.3z"/>' },
  { id: 'strawberry', name: 'Strawberry', art: '<path fill="#e6294a" stroke="#ad1534" stroke-width="1.200" d="M16 30C9 27 3.500 17 6 11.500 9 6.500 23 6.500 26 11.500 28.500 17 23 27 16 30z"/><path fill="#ff9a9c" d="M16 26.500C11 24 7 17 8.800 13c2.200-3.500 12.200-3.500 14.400 0C25 17 21 24 16 26.500z"/><path fill="#ffe9e2" d="M16 22.500c-2.500-2-4-5.500-3-7.300 1-1.500 5-1.500 6 0 1 1.800-.5 5.300-3 7.300z"/><path fill="#5fae45" d="M16 9.500L8 7l5-1 .5-3.500L16 5l2.500-2.500L19 6l5 1z"/>' },
  { id: 'banana', name: 'Banana', art: '<circle cx="16" cy="16" r="12.500" fill="#f1d27b" stroke="#c9a03f" stroke-width="1.300"/><circle cx="16" cy="16" r="9.800" fill="#fff4cd"/><g fill="#8a5a2c"><ellipse cx="16" cy="11.800" rx="1.200" ry="2.200"/><ellipse cx="16" cy="11.800" rx="1.200" ry="2.200" transform="rotate(120 16 16)"/><ellipse cx="16" cy="11.800" rx="1.200" ry="2.200" transform="rotate(240 16 16)"/></g>' },
  { id: 'chocolate', name: 'Chocolate', art: '<g transform="rotate(-8 16 16)"><rect x="3" y="7" width="26" height="18" rx="2" fill="#5a2d18"/><g fill="#8b5030">${0}</g></g>'.replace('${0}', [0, 1, 2].flatMap((i) => [0, 1].map((k) => `<rect x="${5 + i * 7.700}" y="${9 + k * 7.500}" width="6.500" height="6.300" rx="1"/>`)).join('')) },
];
const TREATS: { id: TreatId; name: string; art: string }[] = [
  { id: 'sauce', name: 'Sauce', art: '<path fill="#5e2f1a" stroke="#351608" stroke-width="1.300" stroke-linejoin="round" d="M13.500 8h5l1 4c3 1.500 4 3.500 4 6v9c0 2-1 3-3 3h-9c-2 0-3-1-3-3v-9c0-2.500 1-4.500 4-6z"/><path fill="#ffcf73" stroke="#a4620f" stroke-width="1.200" stroke-linejoin="round" d="M15 1.500h2l1.500 6.500h-5z"/><path fill="#ffe9bf" d="M16 25.500c-4.500-3-3.500-6.500-1.400-6.400.8.1 1.200.600 1.400 1.200.2-.6.600-1.100 1.400-1.200 2.100-.1 3.100 3.400-1.400 6.400z"/>' },
  { id: 'sprinkles', name: 'Sprinkles', art: `<g stroke-width="3.400" stroke-linecap="round">${[['#ff4f8b', 6, 9, 10, 6], ['#ffc01f', 15, 5, 19, 8], ['#3fa9f5', 24, 7, 26, 12], ['#3fc98a', 5, 17, 9, 19], ['#9466ea', 14, 14, 18, 13], ['#ff8a3d', 22, 18, 27, 18], ['#ff4f8b', 14, 21, 17, 24], ['#3fa9f5', 7, 26, 10, 23], ['#ffc01f', 21, 27, 25, 24]].map(([c, a, b, x, y]) => `<path stroke="${c}" d="M${a} ${b}L${x} ${y}"/>`).join('')}</g>` },
  { id: 'stars', name: 'Stars', art: '' },
  { id: 'raspberry', name: 'Berry', art: '' },
  { id: 'fluff', name: 'Flødebolle', art: '<path fill="#5a2d18" stroke="#351608" stroke-width="1.300" d="M5 25C5 11 9 4 16 4s11 7 11 21z"/><path fill="#e9b268" stroke="#a4620f" stroke-width="1.200" d="M3.500 24.500h25c.6 3-1 4.500-3 4.500h-19c-2 0-3.600-1.500-3-4.500z"/><path fill="none" stroke="#a9694a" stroke-width="2.200" stroke-linecap="round" d="M9.500 18c.3-4 1.500-7 3.500-9"/><g stroke="#fff" stroke-width="1.700" stroke-linecap="round"><path d="M16 6.500l2 .5M19.500 9.500l1.500 1M15 10l1.700-.6M18.500 13l2-.3"/></g>' },
  { id: 'wafer', name: 'Wafer', art: '<g transform="rotate(28 16 16)"><rect x="11.500" y="1.500" width="9" height="29" rx="3" fill="#f0c077" stroke="#a4620f" stroke-width="1.300"/><g stroke="#6b3a1f" stroke-width="3"><path d="M12 9l8-4M12 16.500l8-4M12 24l8-4"/></g></g>' },
];
TREATS[2]!.art = `<circle cx="8" cy="24" r="4" fill="#3fc98a"/><circle cx="25" cy="8" r="4" fill="#9466ea"/><circle cx="24.500" cy="25" r="3.400" fill="#ff8a3d"/>${TOPPINGS.find((t) => t.id === 'stars')!.art.replace(/<path fill="#6fbcf2".*?\/>/, '')}`;
TREATS[3]!.art = SNACK_ART[0]!.art;

const art32 = (list: { id: string; art: string }[], id: string): string => svg(list.find((x) => x.id === id)!.art, 32);
const DREAM_ART: [string, string][] = [['bread', ICON.bread], ['rainbow', ICON.rainbow], ['star', art32(LOOKS, 'star')], ['cucumber', art32(TOPPINGS, 'cucumber')], ['bow', art32(LOOKS, 'bow')], ['daisy', art32(LOOKS, 'daisy')]];

export interface UiEvents {
  select(id: string | null): void;
  makeBread(id: string): void;
  makeIce(id: string): void;
  /** A flavour or topping button goes down (true) or up. */
  flavour(id: FlavourId, on: boolean): void;
  treat(id: TreatId | null): void;
  jump(): void;
  /** Take the hose or the brush in hand, or put it away. */
  pick(what: 'hose' | 'brush' | null): void;
  groom(id: string): void;
  look(what: LookTool): void;
  color(i: number): void;
  sleep(id: string): void;
  teeth(id: string): void;
  /** Dragging a flower or bow out of the tray. */
  lookCarry(x: number, y: number): void;
  lookDrop(): void;
  befriend(): void;
  spoon(id: SpreadId): void;
  /** Dragging something out of the tray, and letting go of it (screen position in px). */
  carry(what: Held, x: number, y: number): void;
  letGo(): void;
  finger(): void;
  topping(id: ToppingId): void;
  restart(): void;
  serve(): void;
  leave(): void;
  sound(on: boolean): void;
  checkUpdate(): void;
  installUpdate(): void;
}
export interface FarmView {
  stars: number;
  horses: { breed: Breed; fuel: number; muddy: boolean; tangled: boolean; plaque: boolean }[];
  next?: Breed;
  selected: string | null;
  hungriest: Breed;
  busy: boolean;
  sound: boolean;
}

export class Ui {
  private readonly root = document.getElementById('ui')!;
  private portraits: Record<string, string> = {};
  private noteTimer = 0;
  private was = '';

  constructor(on: UiEvents) {
    this.root.innerHTML = `
      <div class="top">
        <button class="round back" data-do="leave" aria-label="Back to the farm">${ICON.back}</button>
        <output class="stars" aria-label="Stars">${ICON.star}<b>0</b></output>
        <button class="update" data-do="installUpdate" hidden></button>
        <button class="round gear" data-do="settings" aria-label="Settings">${ICON.gear}</button>
      </div>
      <div class="note" role="status"></div>
      <div class="bubble" hidden></div>
      <div class="progress" hidden><i></i></div>
      <section class="farm"></section>
      <div class="tools" role="group" aria-label="Hose and brush">
        <button data-pick="hose" aria-label="Hose">${ICON.hose}</button>
        <button data-pick="brush" aria-label="Brush">${svg(BRUSH, 32)}</button>
      </div>
      <section class="kitchen" hidden>
        <p class="hint"></p>
        <div class="tray spreads" role="group" aria-label="Spreads">
          ${SPREADS.map((s) => `<button data-spoon="${s.id}"><i style="--c:${s.color}"></i><span>${s.name.replace(' hummus', '')}</span></button>`).join('')}
        </div>
        <div class="tray toppings" role="group" aria-label="Toppings">
          <button data-do="finger" class="tool on"><i>${svg('<path fill="#f0cf95" d="M3 24c-1-4 3-5 6-6s6-4 11-3 9 4 9 8-5 6-12 6-13-1-14-5z"/><path fill="#f7c9a4" stroke="#8a4a2c" stroke-width="1.700" stroke-linejoin="round" d="M12.500 22.500c-2.300-1.200-2.700-3.600-1.500-5.800l7-13c1.200-2 9 1.500 7.700 4.300l-6.500 12.700c-1.200 2.200-4 3-6.700 1.800z"/><path fill="#ffe9dc" stroke="#8a4a2c" stroke-width="1.100" d="M12.200 18.200l2-3.600c.9-1.300 4 .3 3.400 1.800l-1.800 3.700c-.9 1.500-4.300-.200-3.600-1.900z"/>', 32)}</i><span>Spread</span></button>
          ${TOPPINGS.map((t) => `<button data-topping="${t.id}" class="tool"><i>${svg(t.art, 32)}</i><span>${t.name}</span></button>`).join('')}
        </div>
        <div class="tray toppings snacks" role="group" aria-label="Snacks">
          ${SNACK_ART.map((t) => `<button data-topping="${t.id}" class="tool"><i>${svg(t.art, 32)}</i><span>${t.name}</span></button>`).join('')}
        </div>
        <div class="row">
          <button class="quiet" data-do="restart">${ICON.redo}Start over</button>
          <button class="main" data-do="serve">Serve</button>
        </div>
      </section>
      <section class="parlor" hidden>
        <p class="hint"></p>
        <div class="tray flavours" role="group" aria-label="Flavours">
          ${FLAVOURS.map((f) => `<button data-flavour="${f.id}"><i class="${f.id}" style="--c:${f.color}"></i><span>${f.name}</span></button>`).join('')}
        </div>
        <div class="tray toppings treats" role="group" aria-label="On top">
          ${TREATS.map((t) => `<button data-treat="${t.id}"><i>${svg(t.art, 32)}</i><span>${t.name}</span></button>`).join('')}
        </div>
        <div class="row">
          <button class="quiet" data-do="restart">${ICON.redo}New cone</button>
          <button class="main" data-do="serve">Serve</button>
        </div>
      </section>
      <section class="wash" hidden>
        <p class="hint">Point the hose at the mud</p>
        <div class="meter" role="progressbar" aria-label="How clean"><i></i></div>
      </section>
      <section class="groom" hidden>
        <p class="hint"></p>
        <div class="meter" role="progressbar" aria-label="How silky"><i></i></div>
        <div class="tray paints" role="group" aria-label="Polish" hidden>${PAINTS.map((c, i) => `<button data-paint="${i}" aria-label="Polish ${i + 1}"><i style="--c:${c}"></i></button>`).join('')}</div>
        <div class="tray toppings looks" role="group" aria-label="Brush and decorations">
          ${LOOKS.map((t) => `<button data-look="${t.id}" class="tool"><i>${svg(t.art, 32)}</i><span>${t.name}</span></button>`).join('')}
        </div>
        <div class="row">
          <button class="main" data-do="leave">Done</button>
        </div>
      </section>
      <section class="dreams" hidden>
        <div class="tray" role="group" aria-label="Dreams to catch">${DREAM_ART.map(([id, art]) => `<i data-dream="${id}">${art}</i>`).join('')}</div>
      </section>
      <div class="cue" hidden>${svg('<g class="arrows" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 14H6m7-8l-8 8 8 8"/><path d="M58 14h16m-7-8l8 8-8 8"/></g><circle class="ring" cx="40" cy="27" r="11" fill="none" stroke="#fff" stroke-width="4"/><path class="hand" fill="#fff" stroke="#4a2a1b" stroke-width="3.500" stroke-linejoin="round" d="M35 29a5 5 0 0110 0v15l13 3c5 1 7 4 6 9l-2 11c-1 5-4 7-9 7H41c-4 0-6-1-8-4L22 56c-3-4 2-9 6-6l7 5z"/>', 80)}</div>
      <dialog class="settings">
        <button class="round" data-do="closeSettings" aria-label="Close">${ICON.close}</button>
        <h2>Unicorn Farm</h2>
        <label class="switch"><span>Sound</span><input type="checkbox" checked><i></i></label>
        <div class="version"><span>Version <b></b></span><button class="quiet" data-do="checkUpdate">Check for update</button></div>
      </dialog>
      <div class="wipe"></div>`;
    // Trays: tap to choose, or drag straight onto the bread.
    let drag: { what: Held; x: number; y: number; out: boolean; id: number } | null = null;
    let dragged = false;
    const kitchen = this.q('.kitchen');
    kitchen.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-spoon], [data-topping]');
      dragged = false;
      if (!b || drag) return;
      drag = { what: b.dataset.spoon ? { kind: 'spoon', id: b.dataset.spoon as SpreadId } : { kind: 'topping', id: b.dataset.topping as ToppingId }, x: e.clientX, y: e.clientY, out: false, id: e.pointerId };
      try { b.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    });
    kitchen.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.out && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 14) drag.out = dragged = true;
      if (drag.out) on.carry(drag.what, e.clientX, e.clientY);
    });
    const end = (e: PointerEvent): void => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.out) on.letGo();
      drag = null;
    };
    kitchen.addEventListener('pointerup', end);
    kitchen.addEventListener('pointercancel', end);
    // Ice cream comes for as long as you hold the button.
    const parlor = this.q('.parlor');
    let held: { b: HTMLElement; id: number } | null = null;
    parlor.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-flavour], [data-treat]');
      if (!b || held) return;
      held = { b, id: e.pointerId };
      b.classList.add('down');
      try { b.setPointerCapture(e.pointerId); } catch { /* already gone */ }
      if (b.dataset.flavour) on.flavour(b.dataset.flavour as FlavourId, true);
      else on.treat(b.dataset.treat as TreatId);
    });
    const letGo = (e: PointerEvent): void => {
      if (!held || e.pointerId !== held.id) return;
      held.b.classList.remove('down');
      if (held.b.dataset.flavour) on.flavour(held.b.dataset.flavour as FlavourId, false);
      else on.treat(null);
      held = null;
    };
    parlor.addEventListener('pointerup', letGo);
    parlor.addEventListener('pointercancel', letGo);
    parlor.addEventListener('contextmenu', (e) => e.preventDefault());
    const groom = this.q('.groom');
    let carry: { x: number; y: number; out: boolean; id: number } | null = null;
    groom.addEventListener('pointerdown', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-look]');
      dragged = false;
      if (!b || carry) return;
      on.look(b.dataset.look as LookTool);
      if (['brush', 'braid', 'paint'].includes(b.dataset.look!)) return;
      carry = { x: e.clientX, y: e.clientY, out: false, id: e.pointerId };
      try { b.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    });
    groom.addEventListener('pointermove', (e) => {
      if (!carry || e.pointerId !== carry.id) return;
      if (!carry.out && Math.hypot(e.clientX - carry.x, e.clientY - carry.y) > 14) carry.out = dragged = true;
      if (carry.out) on.lookCarry(e.clientX, e.clientY);
    });
    const put = (e: PointerEvent): void => {
      if (!carry || e.pointerId !== carry.id) return;
      if (carry.out) on.lookDrop();
      carry = null;
    };
    groom.addEventListener('pointerup', put);
    groom.addEventListener('pointercancel', put);
    this.root.addEventListener('click', (e) => {
      // The click that ends a drag isn't a tap (on a keyboard click, detail is 0).
      if (dragged && e.detail > 0) {
        dragged = false;
        return;
      }
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      const { do: action, id, spoon, topping } = b.dataset;
      if (spoon) on.spoon(spoon as SpreadId);
      else if (topping) on.topping(topping as ToppingId);
      else if (action === 'select') on.select(id ?? null);
      else if (action === 'makeBread') on.makeBread(id!);
      else if (action === 'makeIce') on.makeIce(id!);
      else if (b.dataset.flavour || b.dataset.treat) {
        // From a keyboard: one squirt per press.
        if (e.detail > 0) return;
        const { flavour, treat } = b.dataset;
        if (flavour) on.flavour(flavour as FlavourId, true);
        else on.treat(treat as TreatId);
        setTimeout(() => (flavour ? on.flavour(flavour as FlavourId, false) : on.treat(null)), 600);
      }
      else if (b.dataset.pick) on.pick(b.dataset.pick as 'hose' | 'brush');
      else if (action === 'groom') on.groom(id!);
      else if (action === 'sleep') on.sleep(id!);
      else if (action === 'teeth') on.teeth(id!);
      else if (b.dataset.paint) on.color(Number(b.dataset.paint));
      else if (b.dataset.look && e.detail === 0) on.look(b.dataset.look as LookTool);
      else if (action === 'settings') this.q<HTMLDialogElement>('dialog').showModal();
      else if (action === 'closeSettings') this.q<HTMLDialogElement>('dialog').close();
      else if (action) (on as unknown as Record<string, () => void>)[action]?.();
    });
    this.q<HTMLDialogElement>('dialog').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) (e.currentTarget as HTMLDialogElement).close();
    });
    this.q<HTMLInputElement>('.switch input').addEventListener('change', (e) => on.sound((e.target as HTMLInputElement).checked));
  }

  private q<T extends HTMLElement>(s: string): T {
    return this.root.querySelector<T>(s)!;
  }
  setPortraits(p: Record<string, string>): void {
    this.portraits = p;
  }
  setVersion(label: string): void {
    this.q('.version b').textContent = label;
  }

  farm(v: FarmView): void {
    const key = JSON.stringify([v.stars, v.horses.map((h) => [h.breed.id, h.fuel, h.muddy, h.tangled, h.plaque]), v.next?.id, v.selected, v.hungriest.id, v.busy, v.sound]);
    if (key === this.was) return;
    this.was = key;
    this.q('.stars b').textContent = String(v.stars);
    this.q<HTMLInputElement>('.switch input').checked = v.sound;
    const chosen = v.horses.find((h) => h.breed.id === v.selected);
    const face = (h: { breed: Breed; fuel: number }): string =>
      `<button class="face${h.breed.id === v.selected ? ' on' : ''}" data-do="select" data-id="${h.breed.id}" aria-label="${h.breed.name}, ${h.fuel} rainbows left" style="--fuel:${h.fuel / MAX_FUEL}"><img src="${this.portraits[h.breed.id] ?? ''}" alt=""></button>`;
    const smelly = v.horses.find((h) => h.plaque);
    const next = v.next
      ? `<button class="face next${v.stars >= v.next.cost ? ' ready' : ''}" data-do="befriend" aria-label="Invite ${v.next.name}, ${v.next.kind}, for ${v.next.cost} stars" style="--fuel:${Math.min(1, v.stars / v.next.cost)}"><img src="${this.portraits[v.next.id] ?? ''}" alt=""><em>${ICON.star}${v.next.cost}</em></button>`
      : '';
    const pips = (n: number): string => Array.from({ length: MAX_FUEL }, (_, i) => `<i class="${i < n ? 'on' : ''}">${ICON.rainbow}</i>`).join('');
    this.q('.farm').innerHTML = chosen
      ? `<article class="card">
          <button class="round" data-do="select" aria-label="Close">${ICON.close}</button>
          <h2>${chosen.breed.name}</h2>
          <p>${chosen.breed.kind}. <span class="loves"><i style="--c:${spreadById(chosen.breed.loves).color}"></i>Loves ${spreadById(chosen.breed.loves).name.toLowerCase()}</span></p>
          <div class="pips" aria-label="${chosen.fuel} rainbows left">${pips(chosen.fuel)}</div>
          <div class="acts">
            <button class="act" data-do="jump" ${v.busy ? 'disabled' : ''}>${ICON.rainbow}Jump</button>
            <button class="act feed" data-do="makeBread" data-id="${chosen.breed.id}" ${v.busy ? 'disabled' : ''}>${ICON.bread}Rugbrød</button>
            <button class="act sweet" data-do="makeIce" data-id="${chosen.breed.id}" ${v.busy ? 'disabled' : ''}>${ICON.ice}Softice</button>
            <button class="act${chosen.muddy ? ' wants' : ''}" data-pick="hose" ${v.busy ? 'disabled' : ''}>${ICON.hose}Hose</button>
            <button class="act" data-do="groom" data-id="${chosen.breed.id}" ${v.busy ? 'disabled' : ''}>${svg(BRUSH, 32)}Style</button>
            <button class="act${chosen.plaque ? ' wants' : ''}" data-do="teeth" data-id="${chosen.breed.id}" ${v.busy ? 'disabled' : ''}>${svg(TOOTH, 32)}Teeth</button>
            <button class="act" data-do="sleep" data-id="${chosen.breed.id}" ${v.busy ? 'disabled' : ''}>${svg(MOON, 32)}Bedtime</button>
          </div>
        </article>`
      : `<div class="faces">${v.horses.map(face).join('')}${next}</div>
         <div class="row">
           ${smelly ? `<button class="quiet" data-do="teeth" data-id="${smelly.breed.id}" aria-label="Brush ${smelly.breed.name}’s teeth" ${v.busy ? 'disabled' : ''}>${svg(TOOTH, 32)}Teeth</button>` : ''}
           <button class="main" data-do="makeBread" data-id="${v.hungriest.id}" ${v.busy ? 'disabled' : ''}>${ICON.bread}${smelly ? `Feed ${v.hungriest.name}` : `Rugbrød for ${v.hungriest.name}`}</button>
           <button class="quiet cone" data-do="makeIce" data-id="${v.hungriest.id}" aria-label="Softice for ${v.hungriest.name}" ${v.busy ? 'disabled' : ''}>${ICON.ice}</button>
         </div>`;
  }

  private toolsWere = '';
  /** The two things you can pick up; a drop or a knot on them says somebody needs it. */
  tools(held: 'hose' | 'brush' | null, show: boolean, mud: boolean, wild: boolean): void {
    const key = [held, show, mud, wild].join();
    if (key === this.toolsWere) return;
    this.toolsWere = key;
    this.root.classList.toggle('tooling', !!held);
    this.q('.tools').classList.toggle('away', !show);
    for (const [id, wanted] of [['hose', mud], ['brush', wild]] as const) {
      const b = this.q(`.tools [data-pick="${id}"]`);
      b.classList.toggle('on', held === id);
      b.classList.toggle('wanted', wanted && held !== id);
      b.setAttribute('aria-pressed', String(held === id));
    }
  }
  /** How far along, right above the horse it is about. */
  progress(at: { x: number; y: number } | null, share = 0, wet = true): void {
    const b = this.q('.progress');
    b.hidden = !at;
    if (!at) return;
    b.classList.toggle('wet', wet);
    b.style.transform = `translate(${Math.min(innerWidth - 60, Math.max(60, at.x))}px, ${Math.max(90, at.y)}px) translate(-50%, -100%)`;
    this.q('.progress i').style.transform = `scaleX(${Math.max(0.06, share)})`;
  }
  kitchen(open: boolean, breed?: Breed): void {
    this.root.classList.toggle('cooking', open);
    this.q('.kitchen').hidden = !open;
    this.q('.farm').hidden = open;
    if (open && breed) this.q('.kitchen .main').textContent = `Serve ${breed.name}`;
  }
  parlor(open: boolean, breed?: Breed): void {
    this.root.classList.toggle('cooking', open);
    this.q('.parlor').hidden = !open;
    this.q('.farm').hidden = open;
    if (open && breed) this.q('.parlor .main').textContent = `Serve ${breed.name}`;
  }
  /** What can be used now: more ice cream, toppings, the serve button. */
  icing(flavour: FlavourId, pour: boolean, enough: boolean, text: string): void {
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-flavour]')) {
      b.classList.toggle('on', b.dataset.flavour === flavour);
      b.classList.toggle('off', !pour);
    }
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-treat]')) b.classList.toggle('off', !enough);
    this.q<HTMLButtonElement>('.parlor .main').disabled = !enough;
    const h = this.q('.parlor .hint');
    if (h.textContent !== text) h.textContent = text;
  }
  washing(open: boolean): void {
    this.root.classList.toggle('washing', open);
    this.q('.wash').hidden = !open;
    this.q('.farm').hidden = open;
  }
  sleeping(open: boolean): void {
    this.root.classList.toggle('washing', open);
    this.q('.dreams').hidden = !open;
    this.q('.farm').hidden = open;
    for (const d of this.root.querySelectorAll('[data-dream]')) d.classList.remove('on');
  }
  /** A caught dream flies from its bubble to its own place in the row. */
  dream(id: string, x: number, y: number): void {
    const slot = this.q(`[data-dream="${id}"]`), r = slot.getBoundingClientRect();
    const fly = document.createElement('i');
    fly.className = 'fly';
    fly.innerHTML = slot.innerHTML;
    this.root.append(fly);
    const to = `translate(${r.x + r.width / 2}px, ${r.y + r.height / 2}px) translate(-50%, -50%)`;
    const done = (): void => {
      fly.remove();
      slot.classList.add('on');
    };
    fly.animate([
      { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(1.5)` },
      { transform: `translate(${x}px, ${y - 26}px) translate(-50%, -50%) scale(2.1)`, offset: 0.3, easing: 'ease-in' },
      { transform: to },
    ], { duration: 720 }).finished.then(done, done);
  }
  /** Shows what to do with a hand instead of words. */
  cue(kind: 'tap' | 'swipe' | null, x = 0, y = 0): void {
    const c = this.q('.cue');
    c.hidden = !kind;
    if (!kind) return;
    c.classList.toggle('swipe', kind === 'swipe');
    c.style.transform = `translate(${x}px, ${y}px)`;
  }
  grooming(open: boolean): void {
    this.root.classList.toggle('washing', open);
    this.q('.groom').hidden = !open;
    this.q('.farm').hidden = open;
  }
  groomed(share: number, text: string): void {
    this.q('.groom .meter i').style.width = `${Math.round(share * 100)}%`;
    const h = this.q('.groom .hint');
    if (h.textContent !== text) h.textContent = text;
  }
  color(i: number): void {
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-paint]')) b.classList.toggle('on', b.dataset.paint === String(i));
  }
  look(which: LookTool): void {
    this.q('.paints').hidden = which !== 'paint';
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-look]')) b.classList.toggle('on', b.dataset.look === which);
  }
  clean(share: number, text: string): void {
    this.q('.wash .meter i').style.width = `${Math.round(share * 100)}%`;
    this.q('.wash .hint').textContent = text;
  }
  /** Step aside while there's a rainbow to look at. */
  quiet(yes: boolean): void {
    this.root.classList.toggle('watching', yes);
  }
  /** The part of the screen the kitchen can use, in px from the top. */
  freeSpace(): [number, number] {
    return [this.q('.top').getBoundingClientRect().bottom + 6, this.q(this.q('.parlor').hidden ? '.kitchen' : '.parlor').getBoundingClientRect().top - 4];
  }
  hint(text: string): void {
    const h = this.q('.hint');
    if (h.textContent !== text) h.textContent = text;
  }
  tool(which: ToppingId | 'finger'): void {
    for (const b of this.root.querySelectorAll<HTMLElement>('.tool')) b.classList.toggle('on', (b.dataset.topping ?? 'finger') === which);
  }
  ready(can: boolean): void {
    this.q<HTMLButtonElement>('.kitchen .main').disabled = !can;
  }
  note(text: string, ms = 2600): void {
    const n = this.q('.note');
    n.textContent = text;
    n.classList.add('on');
    clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => n.classList.remove('on'), ms);
  }
  bubble(at: { x: number; y: number } | null, text = ''): void {
    const b = this.q('.bubble');
    b.hidden = !at;
    if (!at) return;
    if (b.textContent !== text) b.textContent = text;
    b.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
  }
  popStars(): void {
    const s = this.q('.stars');
    s.classList.remove('pop');
    void s.offsetWidth;
    s.classList.add('pop');
  }
  update(text: string | null, progress?: number): void {
    const b = this.q<HTMLButtonElement>('.update');
    b.hidden = text === null;
    if (text !== null) b.textContent = text;
    b.style.setProperty('--p', String(progress ?? 0));
  }
  updateButton(text: string): void {
    this.q('.version button').textContent = text;
  }
  /** Cover the screen, do something behind it, uncover. */
  async wipe(during: () => void): Promise<void> {
    const w = this.q('.wipe');
    const frame = (): Promise<unknown> => new Promise((r) => requestAnimationFrame(r));
    this.covering = true;
    w.classList.add('on');
    await new Promise((r) => setTimeout(r, 250));
    during();
    this.covering = false;
    // Whatever takes a moment to appear for the first time does so behind the curtain.
    for (let i = 0; i < 3; i++) await frame();
    w.classList.remove('on');
  }
  /** The curtain is closing: nothing behind it needs to move. */
  covering = false;
  get settingsOpen(): boolean {
    return this.q<HTMLDialogElement>('dialog').open;
  }
  closeSettings(): void {
    this.q<HTMLDialogElement>('dialog').close();
  }
}

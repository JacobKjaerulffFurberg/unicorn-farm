/** What the farm remembers between visits. */
import { BREEDS, type Breed } from './horse/breeds';
import { DECOR, MAX_DECOR, type Pinned } from './horse/decor';

export interface Save {
  stars: number;
  owned: string[];
  /** Rainbows each horse has in its belly. */
  fuel: Record<string, number>;
  /** How muddy each horse is, 0–1. */
  mud: Record<string, number>;
  /** How tangled each mane is, 0–1. */
  tangle: Record<string, number>;
  /** What each horse wears in its hair. */
  style: Record<string, Pinned[]>;
  /** How far each tail is braided, 0–1. */
  braid: Record<string, number>;
  /** How much their teeth need brushing, 0–1. */
  teeth: Record<string, number>;
  /** Polish on each hoof: a colour number, or -1. */
  hooves: Record<string, number[]>;
  served: number;
  sound: boolean;
}
const KEY = 'unicorn-farm';
export const MAX_FUEL = 6;
export const PAINTS = ['#ff4f9a', '#ffc21f', '#35c8f0', '#8d5cf6', '#3fd487', '#ff6a3d'];
export const fresh = (): Save => ({ stars: 0, owned: BREEDS.filter((b) => b.cost === 0).map((b) => b.id), fuel: { rosa: 1 }, mud: {}, tangle: { havre: 0.7 }, style: {}, braid: {}, teeth: { havre: 0.8 }, hooves: {}, served: 0, sound: true });

export function parse(raw: string | null): Save {
  try {
    const s = JSON.parse(raw ?? '') as Partial<Save>;
    const base = fresh();
    const known = new Set(BREEDS.map((b) => b.id));
    return {
      stars: Number.isFinite(s.stars) ? Math.max(0, Math.floor(s.stars!)) : 0,
      owned: [...new Set([...base.owned, ...(s.owned ?? []).filter((id) => known.has(id))])],
      fuel: Object.fromEntries(Object.entries(s.fuel ?? {}).filter(([id, n]) => known.has(id) && Number.isFinite(n)).map(([id, n]) => [id, Math.min(MAX_FUEL, Math.max(0, n))])),
      mud: Object.fromEntries(Object.entries(s.mud ?? {}).filter(([id, n]) => known.has(id) && Number.isFinite(n)).map(([id, n]) => [id, Math.min(1, Math.max(0, n))])),
      tangle: Object.fromEntries(Object.entries(s.tangle ?? base.tangle).filter(([id, n]) => known.has(id) && Number.isFinite(n)).map(([id, n]) => [id, Math.min(1, Math.max(0, n))])),
      style: Object.fromEntries(Object.entries(s.style ?? {}).filter(([id, l]) => known.has(id) && Array.isArray(l)).map(([id, l]) => [id, l.filter((p) => Array.isArray(p) && DECOR.includes(p[0]) && Number.isInteger(p[1]) && p[1] >= 0 && Number.isInteger(p[2])).slice(0, MAX_DECOR)])),
      braid: Object.fromEntries(Object.entries(s.braid ?? {}).filter(([id, n]) => known.has(id) && Number.isFinite(n)).map(([id, n]) => [id, Math.min(1, Math.max(0, n))])),
      teeth: Object.fromEntries(Object.entries(s.teeth ?? base.teeth).filter(([id, n]) => known.has(id) && Number.isFinite(n)).map(([id, n]) => [id, Math.min(1, Math.max(0, n))])),
      hooves: Object.fromEntries(Object.entries(s.hooves ?? {}).filter(([id, l]) => known.has(id) && Array.isArray(l) && l.length === 4).map(([id, l]) => [id, l.map((n) => (Number.isInteger(n) && n >= 0 && n < PAINTS.length ? n : -1))])),
      served: s.served ?? 0,
      sound: s.sound ?? true,
    };
  } catch {
    return fresh();
  }
}
export function load(): Save {
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return fresh();
  }
}
export function store(s: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode: just not remembered.
  }
}

export interface Meal {
  coverage: number;
  toppings: number;
  /** Spoonfuls per spread. */
  used: Partial<Record<string, number>>;
}
/** How good a slice is, 1–3, and whether it's this horse's favourite. */
export function taste(m: Meal, b: Pick<Breed, 'loves'>): { points: 1 | 2 | 3; loved: boolean; fuel: number } {
  const points = (1 + (m.coverage > 0.82 ? 1 : 0) + (m.toppings >= 3 && m.coverage > 0.4 ? 1 : 0)) as 1 | 2 | 3;
  const most = Object.entries(m.used).sort((a, c) => (c[1] ?? 0) - (a[1] ?? 0))[0]?.[0];
  const loved = most === b.loves;
  return { points, loved, fuel: points + (loved ? 1 : 0) };
}
export const LOTS = 4;
/** An ice cream: a tall one and a few kinds of topping. With lots on it, it's anybody's favourite. */
export function tasteIce(poured: number, kinds: number): ReturnType<typeof taste> {
  const points = (1 + (poured > 0.8 ? 1 : 0) + (kinds >= 2 ? 1 : 0)) as 1 | 2 | 3, loved = kinds >= LOTS;
  return { points, loved, fuel: points + (loved ? 1 : 0) + (poured > 2 ? 1 : 0) };
}
export const nextFriend = (s: Save): Breed | undefined => BREEDS.find((b) => !s.owned.includes(b.id));

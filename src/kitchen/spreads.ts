export type SpreadId = 'hummus' | 'beet' | 'pea';
export interface Spread {
  id: SpreadId;
  name: string;
  color: string;
}
export const SPREADS: Spread[] = [
  { id: 'hummus', name: 'Hummus', color: '#e9c78b' },
  { id: 'beet', name: 'Beetroot hummus', color: '#d43f78' },
  { id: 'pea', name: 'Green pea hummus', color: '#9cc25a' },
];
export const spreadById = (id: SpreadId): Spread => SPREADS.find((s) => s.id === id)!;

/** Who lives on the farm: looks, taste and what it takes to make friends with them. */
import type { SpreadId } from '../kitchen/spreads';

export interface Breed {
  id: string;
  name: string;
  kind: string;
  about: string;
  loves: SpreadId;
  /** Stars it takes before this one moves in (0: here from the start). */
  cost: number;
  coat: string;
  belly: string;
  muzzle: string;
  socks: string;
  hoof: string;
  blush: string;
  mane: string[];
  /** Blended in towards the tips of the hair. */
  tips: string;
  eye: [string, string];
  horn?: [string, string];
  wings?: [string, string];
  /** Star speckles in the coat. */
  stars?: string;
  /** Light along the edges. */
  rim: string;
  hairGlow?: number;
  size: number;
}

export const BREEDS: Breed[] = [
  {
    id: 'rosa', name: 'Rosa', kind: 'Rainbow unicorn', about: 'Jumps first, thinks later.', loves: 'hummus', cost: 0,
    coat: '#fff6f3', belly: '#ffe3e6', muzzle: '#ffc4cf', socks: '#ffd3e0', hoof: '#e58bb0', blush: '#ff9fb5',
    mane: ['#ff7fa8', '#ffab7a', '#ffd86b', '#8fdcae', '#7cc4f2', '#b89bf0'], tips: '#fff3f7',
    eye: ['#7b3fa8', '#f08bd0'], horn: ['#ffd98a', '#ff9ec4'], rim: '#ffd0ea', size: 1,
  },
  {
    id: 'havre', name: 'Havre', kind: 'Pegasus', about: 'Soft as porridge, high as a lark.', loves: 'pea', cost: 0,
    coat: '#f3c583', belly: '#ffe6bd', muzzle: '#ffe9cf', socks: '#fff3dd', hoof: '#a8704a', blush: '#f59a72',
    mane: ['#fff4dc', '#ffe5b4', '#fffaf0', '#f8d596'], tips: '#ffffff',
    eye: ['#2f6b4f', '#8fd98a'], wings: ['#fff8ea', '#f6c987'], rim: '#fff0c4', size: 1.03,
  },
  {
    id: 'nat', name: 'Nat', kind: 'Night unicorn', about: 'Has the whole sky on its back.', loves: 'beet', cost: 10,
    coat: '#3d3a80', belly: '#5a56a8', muzzle: '#8c80cf', socks: '#25265c', hoof: '#c9d4ff', blush: '#c07be0',
    mane: ['#5fe0dc', '#7f8cff', '#c77dff', '#ff8fd0', '#4fb4ff'], tips: '#e6f7ff',
    eye: ['#1c6fb0', '#8ff4ff'], horn: ['#f1f4ff', '#a9b8ff'], stars: '#fff2c4', rim: '#8fa2ff', hairGlow: 0.28, size: 1.05,
  },
  {
    id: 'bolge', name: 'Bølge', kind: 'Sea unicorn', about: 'Smells of salt and licorice.', loves: 'pea', cost: 22,
    coat: '#8fdcd8', belly: '#dcfaf0', muzzle: '#c9f5ec', socks: '#4bb3c4', hoof: '#ff9c8a', blush: '#ff9f9a',
    mane: ['#ffffff', '#d6f6ff', '#5cc0e0', '#2f8fc4', '#b8efe6'], tips: '#ffffff',
    eye: ['#0e5a7a', '#67e0d0'], horn: ['#fff0e2', '#ff9c8a'], rim: '#e0fff8', size: 0.98,
  },
  {
    id: 'lyng', name: 'Lyng', kind: 'Winged unicorn', about: 'Blooms in August. Naps in September.', loves: 'beet', cost: 38,
    coat: '#cdb2ee', belly: '#f1e2ff', muzzle: '#f3d9f7', socks: '#9d78d0', hoof: '#6d4aa8', blush: '#f08cc8',
    mane: ['#8f4fc4', '#c45fc0', '#ee86c4', '#6a57c9', '#ffb5dc'], tips: '#ffe0f4',
    eye: ['#5a2a90', '#d89bff'], horn: ['#fff3c9', '#e9b4ff'], wings: ['#fbf1ff', '#a884e0'], rim: '#fbe0ff', size: 1.08,
  },
  {
    id: 'glod', name: 'Glød', kind: 'Ember unicorn', about: 'Toasts its own bread.', loves: 'hummus', cost: 60,
    coat: '#c8523c', belly: '#f08a58', muzzle: '#ffb98a', socks: '#6e2630', hoof: '#ffcf5a', blush: '#ffd06a',
    mane: ['#ffb02e', '#ff7a2a', '#ffd84f', '#ff4f3a'], tips: '#fff2a0',
    eye: ['#a8380e', '#ffd34f'], horn: ['#fff0a8', '#ff8a3a'], stars: '#ffcf6a', rim: '#ffb060', hairGlow: 0.35, size: 1.06,
  },
];

export const breedById = (id: string): Breed => BREEDS.find((b) => b.id === id) ?? BREEDS[0]!;

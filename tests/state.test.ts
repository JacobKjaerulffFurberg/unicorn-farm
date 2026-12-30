import { expect, it } from 'vitest';
import { fresh, nextFriend, parse, taste } from '../src/state';

it('starts over from a missing or broken save, and keeps a good one', () => {
  expect(parse(null)).toEqual(fresh());
  expect(parse('{oops')).toEqual(fresh());
  const s = { ...fresh(), stars: 7, owned: ['rosa', 'havre', 'nat', 'ghost'], fuel: { nat: 99 } };
  expect(parse(JSON.stringify(s))).toMatchObject({ stars: 7, owned: ['rosa', 'havre', 'nat'], fuel: { nat: 6 } });
});
it('rewards spreading to the edges, toppings and the favourite', () => {
  expect(taste({ coverage: 0.2, toppings: 0, used: { beet: 1 } }, { loves: 'hummus' })).toEqual({ points: 1, loved: false, fuel: 1 });
  expect(taste({ coverage: 0.95, toppings: 4, used: { hummus: 2, beet: 1 } }, { loves: 'hummus' })).toEqual({ points: 3, loved: true, fuel: 4 });
});
it('knows who is next', () => {
  expect(nextFriend(fresh())?.id).toBe('nat');
});

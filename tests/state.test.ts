import { expect, it } from 'vitest';
import { fresh, nextFriend, parse, taste, tasteIce } from '../src/state';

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
it('remembers hairdos, and drops ones that make no sense', () => {
  const s = parse(JSON.stringify({ ...fresh(), tangle: { rosa: 3 }, style: { rosa: [['bow', 4, 2], ['hat', 1, 1], ['star', -1, 2], 'x'], ghost: [['bow', 1, 1]] } }));
  expect(s.tangle).toEqual({ rosa: 1 });
  expect(s.style).toEqual({ rosa: [['bow', 4, 2]] });
  // A save from before there was a brush
  const { tangle: _t, style: _s, ...old } = fresh();
  expect(parse(JSON.stringify(old)).style).toEqual({});
});
it('remembers braids and polish, and ignores colours that do not exist', () => {
  const s = parse(JSON.stringify({ ...fresh(), braid: { rosa: 4, ghost: 1 }, hooves: { rosa: [0, 99, -1, 2], havre: [1] } }));
  expect(s.braid).toEqual({ rosa: 1 });
  expect(s.hooves).toEqual({ rosa: [0, -1, -1, 2] });
});
it('likes a tall ice cream with plenty on it', () => {
  expect(tasteIce(0.4, 0)).toEqual({ points: 1, loved: false, fuel: 1 });
  expect(tasteIce(1, 4)).toEqual({ points: 3, loved: true, fuel: 4 });
});

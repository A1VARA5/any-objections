// One look, one thing to say. A warning has to win from a result, and a false key has to hide the number.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { expect, it } from 'vitest';
import { pureCircuits, roomId, written, type Point } from '../../contract/index.js';
import { verdict } from '../../ui/src/guest.js';
import type { Link } from '../../ui/src/link.js';
import { numbers, see } from '../../ui/src/see.js';
import { rnd } from './lab.js';

const times = (n: number) => rt.ecMulGenerator(BigInt(n) as never) as Point, home = rnd(), room = roomId('Tom moves in', 3, rnd()), secret = rnd(), number = numbers(() => room, 3);
const link = { size: 3, seat: 0, ticket: '', salt: '', plan: 'Tom moves in' } as Link, own = rt.ecMulGenerator(pureCircuits.keyScalar(secret, room, home) as never) as Point;
const ledgerOf = (keys: Point[], cards: Point[], size = 3): any => { const map = (a: Point[]) => ({ member: (i: bigint) => Number(i) < a.length, lookup: (i: bigint) => a[Number(i)], size: () => BigInt(a.length) }), at = (v: unknown) => ({ member: () => true, lookup: () => v }); return { rooms: at({ size: BigInt(size), tickets: [] }), keys: at(map(keys)), answers: at(map(cards)) }; };
const say = (l: unknown, my: { secret?: Uint8Array; card?: string }) => { const seen = see(l as never, room, link, home, my, number); return { seen, says: verdict(link, seen, { ...(my.secret && { secret: 'x' }), ...(my.card !== undefined && { card: my.card }) } as never) }; };

it('a false key at my seat: a warning, and no number to read out', () => {
  expect(say(ledgerOf([own, times(2), times(3)], []), { secret })).toMatchObject({ says: 'answer', seen: { code: expect.any(String) } });
  const { seen, says } = say(ledgerOf([times(9), times(2), times(3)], []), { secret }); expect(says).toBe('false key'); expect(seen!.code).toBeUndefined();
  expect(say(ledgerOf([times(9), times(2), times(3)], [times(1), times(2), times(3)]), { secret }).says).toBe('false key'); // also when there would be a result
});
it('a false card at my seat: a warning, no result number, and never "nobody objects"', () => {
  const quiet = [times(5), times(6), rt.ecNeg(times(11) as never) as Point], keys = [own, times(2), times(3)];
  expect(say(ledgerOf(keys, quiet), { card: written(quiet[0]!) }).says).toBe('fine');
  const { seen, says } = say(ledgerOf(keys, quiet), { card: written(times(7)) }); expect(says).toBe('false card'); expect(seen!.result).toBeUndefined();
});
it('a table with another number of seats than the link: a warning, whatever is on it', () => {
  for (const size of [1, 2, 4, 8]) { const some = Array.from({ length: size }, (_, i) => i ? times(i + 1) : own); expect(say(ledgerOf(some, some, size), { secret }).says).toBe('false table'); }
});
it('another number than the first one: a warning before anything else', () => { expect(verdict(link, { size: 3, here: [0, 1, 2], answered: [0, 1, 2], fine: true, changed: true }, {})).toBe('changed'); });

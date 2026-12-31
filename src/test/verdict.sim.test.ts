// One look, one thing to say. A warning has to win from a result, and a false key has to hide the number.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { expect, it } from 'vitest';
import { baseOf, proveCard, pureCircuits, roomId, written, type Point } from '../../contract/index.js';
import { Guest, verdict } from '../../ui/src/guest.js';
import type { Link } from '../../ui/src/link.js';
import { numbers, see } from '../../ui/src/see.js';
import { END, hex, prove, rnd } from './lab.js';

const times = (n: number) => rt.ecMulGenerator(BigInt(n) as never) as Point, home = rnd(), room = roomId('Tom moves in', 3, END, rnd()), secret = rnd(), number = numbers(() => room, 3);
const ORDER = 6554484396890773809930967563523245729705921265872317281365359162392183254199n;
const link = { size: 3, seat: 0, ticket: '', salt: '', ends: Number(END), plan: 'Tom moves in' } as Link, x = pureCircuits.keyScalar(secret, room, home), own = rt.ecMulGenerator(x) as Point;
const ledgerOf = (keys: Point[], cards: Point[], size = 3, ends = END): any => { const map = (a: Point[]) => ({ member: (i: bigint) => Number(i) < a.length, lookup: (i: bigint) => a[Number(i)], size: () => BigInt(a.length) }), at = (v: unknown) => ({ member: () => true, lookup: () => v }); const D = 7n, H = pureCircuits.secondPoint(), lies = (i: number) => rt.ecAdd(rt.ecAdd(rt.ecMul(H as never, D as never), pureCircuits.thirdPoint() as never), (cards[i] ?? times(1)) as never) as Point, secretOf = (k: Point) => written(k) === written(own) ? x : [...Array(12).keys()].map(BigInt).find((n) => n && written(times(Number(n))) === written(k))!, real = { member: (i: bigint) => Number(i) < cards.length, lookup: (i: bigint) => { const s = Number(i), n = [...Array(12).keys()].flatMap((k) => k ? [BigInt(k), ORDER - BigInt(k)] : []).find((k) => written(rt.ecMulGenerator(k as never) as Point) === written(cards[s]!))!; return proveCard(true, room, home, i, keys[s]!, baseOf(keys, s), cards[s]!, lies(s), secretOf(keys[s]!), n, D); } }; return { real: at(real), hidden: at(map(keys.map((k, i) => !cards.length && written(k) === written(own) ? pureCircuits.faceDown(secret, room, home, true) : lies(i)))), rooms: at({ size: BigInt(size), ends, tickets: [] }), keys: at(map(keys)), proofs: at(map(keys.map((k, i) => prove(room, home, i, written(k) === written(own) ? x : [...Array(12).keys()].map(BigInt).find((n) => n && written(times(Number(n))) === written(k))!)) as never)), answers: at(map(cards)) }; };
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
it('a table that ends at another time than the link says: a warning, also when it looks finished', () => {
  const some = [own, times(2), times(3)]; for (const ends of [END - 600n, END + 1n, 0n]) expect(say(ledgerOf(some, some, 3, ends), { secret }).says).toBe('false table');
});
it('time is up: no result, unless all cards made it. And a warning still wins', () => {
  const late = (Number(END) + 600) * 1000, // ten minutes on top, for a phone that runs fast
    t = { size: 3, here: [0, 1, 2], answered: [0, 1] };
  expect(verdict(link, t, { secret: 'x' }, late - 1)).toBe('waiting'); expect(verdict(link, t, { secret: 'x' }, late)).toBe('closed'); expect(verdict(link, { ...t, here: [] }, {}, late)).toBe('closed');
  expect(verdict(link, { ...t, answered: [0, 1, 2], fine: false }, { card: 'x' }, late)).toBe('no'); expect(verdict(link, { ...t, myKey: false }, {}, late)).toBe('false key');
  expect(verdict(link, { ...t, answered: [1, 2] }, {}, late)).toBe('taken'); expect(verdict(link, { ...t, answered: [1, 2] }, { secret: 'x' }, late)).toBe('closed');
});
it('another number than the first one: a warning before anything else', () => { expect(verdict(link, { size: 3, here: [0, 1, 2], answered: [0, 1, 2], fine: true, changed: true }, {})).toBe('changed'); });
it('the first try did not work and they pick the other card now: the page says so, and never quietly sends the old one', async () => {
  for (const first of [true, false]) {
    const sent: unknown[] = [], g = new Guest({ ...link, salt: hex(rnd()) }, { work: async (job) => { sent.push([job.do, job.secret, job.objects]); return { tx: '' } as never; }, pay: async () => { throw new Error('Very busy'); } }), sit = (no: boolean) => g.act('sit', no, () => undefined);
    await g.start(); await expect(sit(first)).rejects.toThrow('Very busy'); await expect(sit(!first)).rejects.toThrow('You already picked the other card'); expect(sent).toHaveLength(1);
    await expect(sit(first)).rejects.toThrow('Very busy'); expect(sent[1]).toEqual(sent[0]); expect(sent[0]).toEqual(['sit', expect.stringMatching(/^[0-9a-f]{64}$/), first]);
  }
});

// What a server can do that shows everybody the SAME lie. Comparing numbers alone doesn't find it, every page has to look for its own key and its own card.
// Written after Beo Halfhand's peer review of Group Pass, 30 December 2026: let the server lie once, and play the finished call on the chain it showed.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { expect, it } from 'vitest';
import { cardOf, code, Contract, ledger, mine, pureCircuits, roomId, table, tickets, witnesses, written, type Me, type Point } from '../../contract/index.js';
import { END, caller, deploy, rnd } from './lab.js';

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y, add = (a: Point, b: Point) => rt.ecAdd(a as never, b as never) as Point, minus = (a: Point) => rt.ecNeg(a as never) as Point;
async function room(says: boolean[]) {
  const people: Me[] = says.map((objects) => ({ ticket: rnd(), secret: rnd(), objects })), id = roomId('Tom moves in', says.length, END, rnd()), sim = await deploy(Contract, ledger, witnesses, people[0]), call = caller(sim, 'any-objections');
  await call(people[0], 'open', id, BigInt(says.length), END, tickets(people.map((p) => p.ticket))); for (const [i, p] of people.entries()) await call(p, 'sit', id, BigInt(i));
  return { people, id, sim, call, home: Uint8Array.from(Buffer.from(sim.address, 'hex')), see: () => table(ledger(sim.state), id)! };
}

it('the attack: one real key and two made up ones, the same for everybody. All numbers agree and the server reads the answer of that one person', async () => {
  for (const objects of [true, false]) {
    const w = await room([objects, false, false]), me = w.people[0]!, a = 5n, b = 9n, lie = [w.see().keys[0]!, rt.ecMulGenerator(a as never) as Point, rt.ecMulGenerator(b as never) as Point];
    expect(new Set([0, 1, 2].map(() => code(w.id, lie, 50))).size).toBe(1);
    const x = pureCircuits.keyScalar(me.secret, w.id, w.home), sent = (objects ? rt.ecMulGenerator(pureCircuits.objectionScalar(me.secret, w.id, w.home)) : rt.ecMul(minus(add(lie[1]!, lie[2]!)) as never, x)) as Point;
    const read = !same(sent, rt.ecMul(minus(lie[0]!) as never, (a + b) as never) as Point); expect(read).toBe(objects);
  }
});
it('the attack: the server swaps one card, and an objection becomes "nobody objects" on the screen of whoever it likes', async () => {
  const w = await room([false, true, false]); for (const [i, p] of w.people.entries()) await w.call(p, 'answer', w.id, BigInt(i));
  expect(w.see().fine).toBe(false); const real = ledger(w.sim.state), cards = [0, 1, 2].map((i) => real.answers.lookup(w.id).lookup(BigInt(i)) as Point);
  const other = [cards[0]!, minus(add(cards[0]!, cards[2]!)), cards[2]!], lying = { ...real, rooms: real.rooms, keys: real.keys, hidden: real.hidden, answers: { lookup: () => ({ member: () => true, lookup: (i: bigint) => other[Number(i)] }) } } as never;
  expect(table(lying, w.id)!.fine).toBe(true);
});

const swap = (a: Point[], at: number, p: Point) => a.map((x, i) => i === at ? p : x);
const lie = (l: any, keys: Point[], cards: Point[]) => { const map = (a: Point[]) => ({ lookup: () => ({ member: (i: bigint) => Number(i) < a.length, lookup: (i: bigint) => a[Number(i)] }) }); return { rooms: l.rooms, hidden: l.hidden, keys: map(keys), answers: map(cards) } as never; };
it('own key: whoever got swapped notices it, wherever they sit, and honest tables never raise a false alarm', async () => {
  const w = await room([true, false, false, true]), l = ledger(w.sim.state), keys = w.see().keys, fake = rt.ecMulGenerator(7n as never) as Point;
  for (const [i, p] of w.people.entries()) {
    expect(mine(l, w.id, w.home, i, p)).toEqual({ key: true });
    expect(mine(lie(l, swap(keys, i, fake), []), w.id, w.home, i, p)).toEqual({ key: false });
    for (const j of [0, 1, 2, 3]) if (j !== i) expect(mine(lie(l, swap(keys, j, fake), []), w.id, w.home, i, p)).toEqual({ key: true }); // only their own. That's why everybody has to look
  }
});
it('own card: the page works out exactly what lands on the chain, and sees any other card in its place', async () => {
  const says = [false, true, false, false, true, false, true, false], w = await room(says), keys = w.see().keys, wrote = w.people.map((p, i) => written(cardOf(keys, i, p.secret, says[i]!, w.id, w.home)));
  for (const [i, p] of w.people.entries()) await w.call(p, 'answer', w.id, BigInt(i));
  const l = ledger(w.sim.state), cards = w.see().cards!;
  for (const i of says.keys()) { expect(mine(l, w.id, w.home, i, { card: wrote[i]! })).toEqual({ card: true }); expect(mine(lie(l, keys, swap(cards, i, cards[(i + 1) % 8]!)), w.id, w.home, i, { card: wrote[i]! })).toEqual({ card: false }); }
});
it('every way to fake a result changes a card, and shown to only some people it changes their number', async () => {
  for (const objector of [0, 1, 2]) {
    const says = [0, 1, 2].map((i) => i === objector), w = await room(says), keys = w.see().keys, wrote = w.people.map((p, i) => written(cardOf(keys, i, p.secret, says[i]!, w.id, w.home))); for (const [i, p] of w.people.entries()) await w.call(p, 'answer', w.id, BigInt(i));
    const l = ledger(w.sim.state), cards = w.see().cards!, number = (c: Point[]) => code(w.id, [...keys, ...c], 50, 'result');
    for (const j of [0, 1, 2]) {
      const c = swap(cards, j, minus(cards.filter((_, i) => i !== j).reduce(add))), lied = lie(l, keys, c); expect(table(lied, w.id)!.fine).toBe(true); expect(number(c)).not.toBe(number(cards));
      expect([0, 1, 2].map((i) => mine(lied, w.id, w.home, i, { card: wrote[i]! }).card)).toEqual([0, 1, 2].map((i) => i !== j));
    }
  }
});
it('changing your mind after a "did not work" gives it away: two different cards from one seat. The same card twice says nothing', async () => {
  const w = await room([true, false, false]), k = w.see().keys, s = w.people[0]!.secret, card = (no: boolean) => written(cardOf(k, 0, s, no, w.id, w.home)); expect(card(true)).not.toBe(card(false)); expect(card(true)).toBe(card(true));
});
it('a card at my seat that I never put down is a lie, and without a key of mine here the page says nothing about it', async () => {
  const w = await room([true, false, false]), l = ledger(w.sim.state), keys = w.see().keys, forged = lie(l, keys, [1n, 2n, 3n].map((n) => rt.ecMulGenerator(n as never) as Point)), me = w.people[0]!;
  expect(mine(forged, w.id, w.home, 0, { secret: me.secret })).toEqual({ key: true, card: false }); expect(mine(forged, w.id, w.home, 0, {})).toEqual({});
});

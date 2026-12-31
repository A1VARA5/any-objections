// A crooked server hands one person keys it made itself. The chain refuses the answer, but by then the server has read it.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { expect, it, vi } from 'vitest';
import { code, Contract, ledger, pureCircuits, roomId, table, tickets, witnesses, type Me, type Point } from '../../contract/index.js';
import { END, caller, deploy, rnd } from './lab.js';

async function room(seats: number, answers: boolean[]) {
  const people: Me[] = answers.map((objects) => ({ ticket: rnd(), secret: rnd(), objects })), id = roomId('Tom moves in', seats, END, rnd()), sim = await deploy(Contract, ledger, witnesses, people[0]), call = caller(sim, 'any-objections');
  await call(people[0], 'open', id, BigInt(seats), END, tickets(people.map((p) => p.ticket))); for (const [i, p] of people.entries()) await call(p, 'sit', id, BigInt(i));
  return { people, id, sim, call, at: Uint8Array.from(Buffer.from(sim.address, 'hex')), see: () => table(ledger(sim.state), id)! };
}
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

it('with made up keys the server reads the answer, right every time. So the number has to be another one', async () => {
  for (const objects of [false, true, true, false]) {
    const w = await room(3, [objects, false, false]), real = w.see().keys, x = pureCircuits.keyScalar(w.people[0]!.secret, w.id, w.at);
    const [a, b] = [5n, 9n], fake = [real[0]!, rt.ecMulGenerator(a as never) as Point, rt.ecMulGenerator(b as never) as Point];
    // What the page would send: worked out from the made up keys
    const sent = objects ? rt.ecMulGenerator(pureCircuits.objectionScalar(w.people[0]!.secret, w.id, w.at)) : rt.ecMul(rt.ecNeg(rt.ecAdd(fake[1] as never, fake[2] as never)), x);
    // What the server works out without the secret, only from the public key
    const quiet = rt.ecMul(rt.ecNeg(real[0] as never), (a + b) as never); expect(same(sent as Point, quiet as Point)).toBe(!objects);
    expect(code(w.id, fake, 50)).not.toBe(code(w.id, real, 50));
  }
});
it('the number: the same for the same keys, another one for any change, and it takes a moment to make', async () => {
  const w = await room(3, [false, false, false]), k = w.see().keys, n = code(w.id, k); expect(n).toMatch(/^\d{4}( \d{4}){5}$/); expect(code(w.id, k)).toBe(n);
  expect(code(w.id, [k[1]!, k[0]!, k[2]!])).not.toBe(n); expect(code(roomId('x', 3, END, rnd()), k)).not.toBe(n);
  const t = performance.now(); code(w.id, k); expect(performance.now() - t).toBeGreaterThan(5);
});
it('needs nothing a browser does not have', async () => {
  const w = await room(3, [false, false, false]), k = w.see().keys, n = code(w.id, k); vi.stubGlobal('Buffer', undefined); try { expect(code(w.id, k)).toBe(n); } finally { vi.unstubAllGlobals(); }
});
it('another plan, another size or another salt is another room', () => {
  const s = rnd(), ids = [roomId('Tom moves in', 3, END, s), roomId('Tom moves out', 3, END, s), roomId('Tom moves in', 4, END, s), roomId('Tom moves in', 3, END, rnd()), roomId('Tom moves in ', 3, END, s), roomId(`Tom moves in${'\0'}`, 3, END, s)].map((x) => Buffer.from(x).toString('hex')); expect(new Set(ids).size).toBe(6);
});
it('what the page shows: who is here, who answered, and the result only when everybody did', async () => {
  for (const no of [undefined, 1]) {
    const w = await room(3, [0, 1, 2].map((i) => i === no)); expect(w.see()).toMatchObject({ size: 3, here: [0, 1, 2], answered: [] });
    for (const [i, p] of w.people.entries()) { expect(w.see().fine).toBeUndefined(); await w.call(p, 'answer', w.id, BigInt(i)); }
    expect(w.see().fine).toBe(no === undefined);
  }
  expect(table(ledger((await room(3, [false, false, false])).sim.state), rnd())).toBeUndefined();
});

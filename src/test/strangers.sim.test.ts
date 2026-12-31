// Everything a stranger, a guest or the server can throw at the contract that isn't about reading answers.
import { expect, it } from 'vitest';
import { Contract, ledger, roomId, table, tickets, witnesses, type Me } from '../../contract/index.js';
import { END, caller, deploy, rnd } from './lab.js';

async function start(says: boolean[], seated = says.length) {
  const people: Me[] = says.map((objects) => ({ ticket: rnd(), secret: rnd(), objects })), id = roomId('Tom moves in', says.length, END, rnd()), sim = await deploy(Contract, ledger, witnesses, people[0]), call = caller(sim, 'any-objections');
  const seats = tickets(people.map((p) => p.ticket)); await call(people[0], 'open', id, BigInt(says.length), END, seats); for (let i = 0; i < seated; i++) await call(people[i], 'sit', id, BigInt(i));
  return { people, id, sim, call, seats, see: () => table(ledger(sim.state), id)! };
}
const nobody = (): Me => ({ ticket: rnd(), secret: rnd(), objects: true });

it('a room can\'t be opened again, not with other tickets either, and the people in it keep their seats', async () => {
  const w = await start([false, false, false]), before = w.see();
  await expect(w.call(nobody(), 'open', w.id, 3n, END, tickets([rnd(), rnd(), rnd()]))).rejects.toThrow('This room already exists'); expect(w.see()).toEqual(before);
});
it('nine people are too many, two are too few, and none at all is no room', async () => {
  const w = await start([false, false, false]); await expect(w.call(nobody(), 'open', rnd(), 9n, END, w.seats)).rejects.toThrow('Eight people at most'); await expect(w.call(nobody(), 'open', rnd(), 255n, END, w.seats)).rejects.toThrow('Eight people at most');
  for (const n of [0n, 1n, 2n]) await expect(w.call(nobody(), 'open', rnd(), n, END, w.seats)).rejects.toThrow('With two people everybody knows who it was');
});
it('nobody sits or answers in a room that doesn\'t exist', async () => {
  const w = await start([false, false, false]); for (const what of ['sit', 'answer']) await expect(w.call(w.people[0], what, rnd(), 0n)).rejects.toThrow('There is no such room');
});
it('a stranger gets no seat, a guest only their own, and a taken seat stays taken', async () => {
  const w = await start([false, false, false], 1); await expect(w.call(nobody(), 'sit', w.id, 1n)).rejects.toThrow('This ticket is for another seat'); await expect(w.call(w.people[2], 'sit', w.id, 1n)).rejects.toThrow('This ticket is for another seat');
  await expect(w.call({ ...w.people[0]!, secret: rnd() }, 'sit', w.id, 0n)).rejects.toThrow('Somebody already sits here'); await expect(w.call(w.people[0], 'sit', w.id, 3n)).rejects.toThrow('There is no such seat');
});
it('the empty tickets of the seats a small table doesn\'t have open nothing', async () => {
  const w = await start([false, false, false], 0); for (const seat of [3n, 7n, 8n]) await expect(w.call({ ...nobody(), ticket: new Uint8Array(32) }, 'sit', w.id, seat)).rejects.toThrow('There is no such seat');
});
it('nobody answers early, twice, or for somebody else, also not with the ticket in hand', async () => {
  const early = await start([true, false, false], 2); await expect(early.call(early.people[0], 'answer', early.id, 0n)).rejects.toThrow('Not everybody is here yet');
  const w = await start([true, false, false]); await expect(w.call({ ...w.people[0]!, secret: rnd() }, 'answer', w.id, 0n)).rejects.toThrow('This is not your seat'); await expect(w.call(w.people[1], 'answer', w.id, 0n)).rejects.toThrow('This is not your seat');
  await w.call(w.people[0], 'answer', w.id, 0n); await expect(w.call({ ...w.people[0]!, objects: false }, 'answer', w.id, 0n)).rejects.toThrow('You already answered');
});
it('an old picture of the table never looks like a result: as long as one card is missing there is none', async () => {
  const w = await start([true, false, false]), old = [w.see()]; for (const [i, p] of w.people.entries()) { await w.call(p, 'answer', w.id, BigInt(i)); old.push(w.see()); }
  expect(old.map((t) => t.fine)).toEqual([undefined, undefined, undefined, false]); expect(old.map((t) => t.cards?.length)).toEqual([undefined, undefined, undefined, 3]);
});
it('two tables at once don\'t touch each other, even with the same people, secrets and tickets', async () => {
  const w = await start([true, false, false]), other = roomId('Tom moves out', 3, END, rnd()); await w.call(w.people[0], 'open', other, 3n, END, w.seats); for (const [i, p] of w.people.entries()) await w.call({ ...p, objects: false }, 'sit', other, BigInt(i));
  const there = () => table(ledger(w.sim.state), other)!; expect(there().keys).not.toEqual(w.see().keys); for (const k of there().keys) expect(w.see().keys).not.toContainEqual(k);
  for (const [i, p] of w.people.entries()) await w.call({ ...p, objects: false }, 'answer', other, BigInt(i)); expect(there().fine).toBe(true); expect(w.see().answered).toEqual([]);
});

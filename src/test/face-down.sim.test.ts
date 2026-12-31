// The card goes face down in the same step as sitting down. What can somebody still do who waits, looks at the others first, or never comes back?
import { afterEach, expect, it, vi } from 'vitest';
import { Contract, ledger, pureCircuits, roomId, table, tickets, witnesses, written, type Me } from '../../contract/index.js';
import { caller, deploy, END, hex, rnd } from './lab.js';

afterEach(() => { vi.useRealTimers(); });
const at = (seconds: bigint) => vi.useFakeTimers({ now: Number(seconds) * 1000, toFake: ['Date'] });
async function start(says: boolean[], ends = END) {
  const people: Me[] = says.map((objects) => ({ ticket: rnd(), secret: rnd(), objects })), id = roomId('Tom moves in', says.length, ends, rnd()), sim = await deploy(Contract, ledger, witnesses, people[0]), call = caller(sim, 'any-objections'), seats = tickets(people.map((p) => p.ticket));
  return { people, id, sim, seats, call, open: () => call(people[0], 'open', id, BigInt(says.length), ends, seats), sit: (i: number, how = {}) => call({ ...people[i]!, ...how }, 'sit', id, BigInt(i)), put: (i: number, how = {}) => call({ ...people[i]!, ...how }, 'answer', id, BigInt(i)), see: () => table(ledger(sim.state), id)!, home: Uint8Array.from(Buffer.from(sim.address, 'hex')) };
}

it('the last one sees all the other cards and wants another answer now: too late, whichever way they want to switch', async () => {
  for (const objects of [true, false]) {
    const w = await start([false, false, objects]); await w.open(); for (const i of [0, 1, 2]) await w.sit(i); await w.put(0); await w.put(1);
    await expect(w.put(2, { objects: !objects })).rejects.toThrow('This is not the card you sat down with'); expect(w.see().answered).toEqual([0, 1]);
    await w.put(2); expect(w.see().fine).toBe(!objects);
  }
});
it('nobody can switch, also not the first one, and not by sitting down again', async () => {
  const w = await start([true, false, false]); await w.open(); for (const i of [0, 1, 2]) await w.sit(i);
  await expect(w.sit(0, { objects: false })).rejects.toThrow('Somebody already sits here'); await expect(w.put(0, { objects: false })).rejects.toThrow('This is not the card you sat down with');
});
it('what lies there face down says nothing: not the answer, not that two people picked the same, and trying both answers without the secret finds nothing', async () => {
  const w = await start([true, true, false]); await w.open(); const seen: string[] = []; for (const i of [0, 1, 2]) seen.push(await w.sit(i));
  const l = ledger(w.sim.state), down = [0n, 1n, 2n].map((i) => l.hidden.lookup(w.id).lookup(i)); expect(new Set(down.map(written)).size).toBe(3);
  for (const [i, p] of w.people.entries()) { expect(down[i]).toEqual(pureCircuits.faceDown(p.secret, w.id, w.home, p.objects)); expect(seen[i]).not.toContain(hex(p.secret)); for (const no of [true, false]) expect(down).not.toContainEqual(pureCircuits.faceDown(new Uint8Array(32), w.id, w.home, no)); }
  // The same person with the same answer looks different at every table and in every contract.
  const p = w.people[0]!; expect(new Set([[w.id, w.home], [rnd(), w.home], [w.id, rnd()]].map(([r, h]) => written(pureCircuits.faceDown(p.secret, r!, h!, true)))).size).toBe(3); expect(pureCircuits.faceDown(p.secret, w.id, w.home, true)).not.toEqual(pureCircuits.faceDown(p.secret, w.id, w.home, false));
});
it('sitting down does the same steps in the same sizes, whatever is on the card', async () => {
  const shape = async (objects: boolean) => { const w = await start([objects, false, false]); await w.open(); await w.sit(0); return JSON.stringify(w.sim.lastContext.callProofDataTrace.at(-1).publicTranscript, (_, v) => (v instanceof Uint8Array ? (v.length > 28 ? 'long' : 'short') : typeof v === 'bigint' ? 'n' : v)); };
  expect(await shape(true)).toBe(await shape(false));
});
it('after the end nobody sits down and no card goes in, and one second before it both still work', async () => {
  const now = BigInt(Math.floor(Date.now() / 1000)), w = await start([false, false, false], now + 600n); at(now); await w.open(); await w.sit(0); await w.sit(1);
  at(now + 600n); await expect(w.sit(2)).rejects.toThrow('Time is up'); at(now + 599n); await w.sit(2); await w.put(0); await w.put(1);
  at(now + 600n); await expect(w.put(2)).rejects.toThrow('Time is up'); at(now + 9_000n); await expect(w.put(2)).rejects.toThrow('Time is up'); expect(w.see().fine).toBeUndefined();
});
it('no table that is over already, and none that stays open for ever', async () => {
  const now = BigInt(Math.floor(Date.now() / 1000)); at(now);
  for (const ends of [0n, now - 1n, now]) await expect((await start([false, false, false], ends)).open()).rejects.toThrow('That end is in the past');
  for (const ends of [now + 691_201n, 2n ** 64n - 1n]) await expect((await start([false, false, false], ends)).open()).rejects.toThrow('Eight days at most'); await (await start([false, false, false], now + 691_200n)).open();
});
it('another end is another table, so nobody can be told a false one', async () => { const s = rnd(); expect(hex(roomId('x', 3, END, s))).not.toBe(hex(roomId('x', 3, END + 600n, s))); });

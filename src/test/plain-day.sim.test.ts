// No attack, just a normal day: a slow server, two tabs, a page that looks at the wrong moment. Found by a fresh attacker on 31 December 2026.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { expect, it } from 'vitest';
import { Contract, ledger, pureCircuits, roomId, tickets, witnesses, type Me, type Point } from '../../contract/index.js';
import { Guest, slot, verdict } from '../../ui/src/guest.js';
import type { Link } from '../../ui/src/link.js';
import { numbers, see, type Seen } from '../../ui/src/see.js';
import { change } from '../../ui/src/vault.js';
import { caller, deploy, END, hex, rnd } from './lab.js';

const link = (): Link => ({ size: 3, seat: 0, ends: Number(END), salt: hex(rnd()), ticket: '', plan: '' }), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const all: Seen = { size: 3, here: [0, 1, 2], answered: [] };
it('a server that needs longer than the page waits between two looks: the page still gets there', async () => {
  let looks = 0, draws = 0; const g = new Guest(link(), { work: async () => { looks++; await sleep(50); return { ...all } as never; }, pay: async () => undefined, draw: () => { draws++; } });
  const every = setInterval(() => { void g.peek(); }, 10); await sleep(400); clearInterval(every); await sleep(60); expect(draws).toBeGreaterThan(3); expect(looks).toBeLessThan(12); expect(g.seen).toBeTruthy();
});
it('one look that never comes back does not stop the next ones for ever, and one that fails does not stop them at all', async () => {
  let n = 0; const g = new Guest(link(), { work: () => (n++ ? Promise.resolve({ ...all }) : new Promise(() => undefined)) as never, pay: async () => undefined }, 30); void g.peek(); await sleep(5); await g.peek(); expect(n).toBe(1); await sleep(40); await g.peek(); expect(n).toBe(2); expect(g.seen).toBeTruthy();
  let m = 0; const f = new Guest(link(), { work: async () => { if (!m++) throw new Error('busy'); return { ...all } as never; }, pay: async () => undefined }); await expect(f.peek()).rejects.toThrow('busy'); await f.peek(); expect(f.seen).toBeTruthy();
});
it('two tabs put the same card in at the same time: the slow one hears that it is done, not that something is wrong', async () => {
  const l = link(); await change(slot(l), () => ({ secret: 'ab', said: 'no', number: '1' })); const g = new Guest(l, { work: async (job) => { if (job.do === 'look') return { ...all } as never; await change(slot(l), () => ({ card: '1,2', number: '1' })); return { tx: '', card: '1,2' } as never; }, pay: async () => undefined, patience: -1 });
  await g.start(); await expect(g.act('answer', true, () => undefined)).rejects.toThrow('You already answered in another tab');
});
it('the other tab gets its card in while this one is looking: no false alarm', async () => {
  const l = link(); let first = true; await change(slot(l), () => ({ secret: 'ab', said: 'no', number: '1' })); const seen: string[] = [];
  const g: Guest = new Guest(l, { work: async (job) => { if (first) { first = false; await change(slot(l), (old) => ({ ...old, card: '1,2' })); } return { ...all, answered: [0], myCard: job['card'] === '1,2' } as never; }, pay: async () => undefined, draw: () => { seen.push(g.verdict); } });
  await g.look(); await g.look(); expect(seen).toEqual(['waiting']);
});
it('my own face down card is checked like my own key, before anybody reads out a number', async () => {
  for (const objects of [true, false]) {
    const P: Me[] = [objects, false, false].map((o) => ({ ticket: rnd(), secret: rnd(), objects: o })), id = roomId('x', 3, END, rnd()), sim = await deploy(Contract, ledger, witnesses, P[0]), call = caller(sim, 'any-objections'), home = Uint8Array.from(Buffer.from(sim.address, 'hex'));
    await call(P[0], 'open', id, 3n, END, tickets(P.map((p) => p.ticket))); for (const [i, p] of P.entries()) await call(p, 'sit', id, BigInt(i));
    const l: any = ledger(sim.state), where = { size: 3, seat: 0, ends: Number(END) } as Link, look = (hidden: unknown) => { const s = see({ rooms: l.rooms, keys: l.keys, proofs: l.proofs, answers: l.answers, real: l.real, hidden } as never, id, where, home, { secret: P[0]!.secret }, numbers(() => id, 3)); return { s, says: verdict(where, s, { secret: 'x' }) }; };
    expect(look(l.hidden).says).toBe('answer'); const others = pureCircuits.faceDown(rnd(), id, home, objects), H = l.hidden.lookup(id);
    const { s, says } = look({ member: () => true, lookup: () => ({ member: () => true, lookup: (i: bigint) => i ? H.lookup(i) : others }) }); expect(says).toBe('false key'); expect(s!.code).toBeUndefined();
  }
});
it('a card at a seat where nobody sits is a false table, for everybody', async () => {
  const P: Me = { ticket: rnd(), secret: rnd(), objects: false }, id = roomId('x', 3, END, rnd()), sim = await deploy(Contract, ledger, witnesses, P); await caller(sim, 'any-objections')(P, 'open', id, 3n, END, tickets([P.ticket, rnd(), rnd()]));
  const l: any = ledger(sim.state), card = rt.ecMulGenerator(5n as never) as Point, where = { size: 3, seat: 0, ends: Number(END) } as Link, answers = { member: () => true, lookup: () => ({ member: (i: bigint) => i === 0n, lookup: () => card }) };
  for (const seat of [0, 1]) { const s = see({ rooms: l.rooms, keys: l.keys, proofs: l.proofs, hidden: l.hidden, real: l.real, answers } as never, id, { ...where, seat }, new Uint8Array(32), {}, numbers(() => id, 3)); expect(verdict({ ...where, seat }, s, {})).toBe('false table'); }
});

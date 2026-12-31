// Somebody at the table works for the server. They read out the right number, so nobody else notices, but their key is one that cancels out somebody else's.
// The real chain never takes such a key. The server shows it anyway, and everybody at the table reads the chain through the server.
// Found by a fresh attacker on 31 December 2026, after all our own tests were green.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { cardOf, code, Contract, fingerprint, ledger, pureCircuits, roomId, table, tickets, witnesses, type Me, type Point } from '../../contract/index.js';
import { verdict } from '../../ui/src/guest.js';
import type { Link } from '../../ui/src/link.js';
import { numbers, see } from '../../ui/src/see.js';
import { caller, deploy, END, rnd } from './lab.js';

const add = (a: Point, b: Point) => rt.ecAdd(a as never, b as never) as Point, minus = (a: Point) => rt.ecNeg(a as never) as Point, same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
async function room(objects = false) {
  const P: Me[] = [0, 1, 2].map((i) => ({ ticket: rnd(), secret: rnd(), objects: objects && i === 0 })), id = roomId('Tom moves in', 3, END, rnd()), sim = await deploy(Contract, ledger, witnesses, P[0]), call = caller(sim, 'any-objections'), home = Uint8Array.from(Buffer.from(sim.address, 'hex'));
  await call(P[0], 'open', id, 3n, END, tickets(P.map((p) => p.ticket))); for (const [i, p] of P.entries()) await call(p, 'sit', id, BigInt(i));
  const link = (seat: number) => ({ size: 3, seat, ends: Number(END) }) as Link, number = numbers(() => id, 3), look = (l: any, seat: number) => { const s = see(l, id, link(seat), home, { secret: P[seat]!.secret }, number); return { s, says: verdict(link(seat), s, { secret: 'x' }) }; };
  /** The table with other things at seat 3. */
  const shows = (change: { key?: Point; proof?: unknown }) => { const l: any = ledger(sim.state), put = (m: any, x: unknown) => ({ member: (r: any) => m.member(r), lookup: () => { const q = m.lookup(id); return x === undefined ? q : { member: (i: bigint) => q.member(i), size: () => q.size(), lookup: (i: bigint) => i === 2n ? x : q.lookup(i) }; } }); return { rooms: l.rooms, hidden: l.hidden, answers: l.answers, keys: put(l.keys, change.key), ...(l.proofs && { proofs: put(l.proofs, change.proof) }) }; };
  const l: any = ledger(sim.state), key = (i: number) => l.keys.lookup(id).lookup(BigInt(i)) as Point, proof = (i: number) => l.proofs.lookup(id).lookup(BigInt(i));
  return { P, id, home, look, shows, key, proof, l };
}
it('the attack: with that key the server can work out what a "fine by me" looks like, and so it reads the answer', async () => {
  for (const objects of [true, false]) {
    const w = await room(objects), r = 77n, bad = add(rt.ecMulGenerator(r as never) as Point, minus(w.key(1))), sent = cardOf([w.key(0), w.key(1), bad], 0, w.P[0]!.secret, objects, w.id, w.home);
    expect(!same(sent, minus(rt.ecMul(w.key(0) as never, r as never) as Point))).toBe(objects);
  }
});
it('everybody at an honest table can go on. With that key every page warns, shows no number, and makes no card', async () => {
  const w = await room(); for (const i of [0, 1, 2]) expect(w.look(w.l, i).says).toBe('answer');
  const bad = w.shows({ key: add(rt.ecMulGenerator(77n as never) as Point, minus(w.key(1))) });
  for (const i of [0, 1]) { const { s, says } = w.look(bad, i); expect(says).toBe('made up key'); expect(s!.code).toBeUndefined(); }
  const keys = [0, 1, 2].map((i) => (bad as any).keys.lookup(w.id).lookup(BigInt(i))); // and also when the page had believed the number
  expect(() => witnesses.secret({ privateState: { ...w.P[0]!, shown: { room: w.id, home: w.home, code: code(w.id, [...keys, ...table(w.l, w.id)!.down]) } }, ledger: bad as never })).toThrow('The number changed');
});
it('a proof borrowed from another seat, another table or another contract does not help, and neither does a broken one', async () => {
  const w = await room(), o = await room(), x = pureCircuits.keyScalar(w.P[2]!.secret, w.id, w.home), fits = (p: any, key = w.key(2), seat = 2n, r = w.id, h = w.home) => pureCircuits.knows(r, h, seat, key as never, p);
  expect(fits(w.proof(2))).toBe(true); expect(fits(w.proof(1), w.key(1))).toBe(false); expect(fits(w.proof(2), w.key(2), 1n)).toBe(false); expect(fits(w.proof(2), w.key(2), 2n, o.id)).toBe(false); expect(fits(w.proof(2), w.key(2), 2n, w.id, o.home)).toBe(false);
  expect(fits({ ...w.proof(2), response: w.proof(2).response + 1n })).toBe(false); expect(fits(w.proof(2), w.key(0))).toBe(false); expect(w.look(w.shows({ proof: w.proof(1) }), 0).says).toBe('made up key');
  expect(JSON.stringify([w.proof(2).response.toString(), w.proof(2).announcement.x.toString()])).not.toContain(x.toString());
});
it('the chain takes no key without a proof that fits', async () => {
  const P: Me = { ticket: rnd(), secret: rnd(), objects: false }, id = roomId('x', 3, END, rnd()), lazy = { ...witnesses, keyProof: ({ privateState: p }: any) => [p, { announcement: rt.ecMulGenerator(5n as never), response: 5n }] }, sim = await deploy(Contract, ledger, lazy, P), call = caller(sim, 'any-objections');
  await call(P, 'open', id, 3n, END, tickets([P.ticket, rnd(), rnd()])); await expect(call(P, 'sit', id, 0n)).rejects.toThrow('Nobody proved this key');
});
it('the page needs as long for a "no" as for a "fine by me". Else the server only has to watch the clock', () => {
  const keys = Array.from({ length: 8 }, () => rt.ecMulGenerator(pureCircuits.keyScalar(rnd(), rnd(), rnd()) as never) as Point), s = rnd(), r = rnd(), h = rnd(), took: Record<string, number[]> = { true: [], false: [] };
  for (let i = 0; i < 300; i++) for (const no of i % 2 ? [true, false] : [false, true]) { const t = performance.now(); cardOf(keys, 0, s, no, r, h); took[String(no)]!.push(performance.now() - t); }
  const mid = (a: number[]) => a.slice(60).sort((x, y) => x - y)[120]!, ratio = mid(took['true']!) / mid(took['false']!); expect(ratio).toBeGreaterThan(0.8); expect(ratio).toBeLessThan(1.25);
});
it('the fingerprint of a prover file is plain SHA-256, the same the build writes down, and one changed bit changes it', () => {
  for (const n of [1, 31, 32, 33, 4_209_188]) { const f = new Uint8Array(n).map((_, i) => i * 7 + 1), real = createHash('sha256').update(f).digest('hex'); expect(fingerprint(f)).toBe(real); f[n - 1]! ^= 1; expect(fingerprint(f)).not.toBe(real); }
});

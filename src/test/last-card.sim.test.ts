// The one who works for the server puts their card in last, and the server shows whatever makes everything cancel out. An objection becomes "Nobody objects" on every screen,
// and the only one who knows better would have to say that it was them. Found by a fresh attacker on 31 December 2026.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { expect, it } from 'vitest';
import { baseOf, cardOf, Contract, isReal, ledger, proveCard, pureCircuits, roomId, tickets, witnesses, written, type Me, type Point } from '../../contract/index.js';
import { Guest, slot, verdict } from '../../ui/src/guest.js';
import type { Link } from '../../ui/src/link.js';
import { numbers, see } from '../../ui/src/see.js';
import { change } from '../../ui/src/vault.js';
import { caller, deploy, END, hex, rnd } from './lab.js';

const add = (a: Point, b: Point) => rt.ecAdd(a as never, b as never) as Point, minus = (a: Point) => rt.ecNeg(a as never) as Point;
async function played(says: boolean[]) {
  const P: Me[] = says.map((objects) => ({ ticket: rnd(), secret: rnd(), objects })), n = says.length, id = roomId('Tom moves in', n, END, rnd()), sim = await deploy(Contract, ledger, witnesses, P[0]), call = caller(sim, 'any-objections'), home = Uint8Array.from(Buffer.from(sim.address, 'hex'));
  await call(P[0], 'open', id, BigInt(n), END, tickets(P.map((p) => p.ticket))); for (const what of ['sit', 'answer']) for (const [i, p] of P.entries()) await call(p, what, id, BigInt(i));
  const l: any = ledger(sim.state), seats = P.map((_, i) => BigInt(i)), keys = seats.map((i) => l.keys.lookup(id).lookup(i) as Point), cards = seats.map((i) => l.answers.lookup(id).lookup(i) as Point), down = seats.map((i) => l.hidden.lookup(id).lookup(i) as Point), proofs = seats.map((i) => l.real.lookup(id).lookup(i)), number = numbers(() => id, 3);
  const look = (seat: number, c = cards, p = proofs, d = down, k = keys, my: { card?: string } = { card: written(cards[seat]!) }) => { const map = (a: unknown[]) => ({ member: () => true, lookup: () => ({ member: (i: bigint) => Number(i) < n, size: () => BigInt(n), lookup: (i: bigint) => a[Number(i)] }) }), link = { size: n, seat, ends: Number(END) } as Link; const s = see({ rooms: l.rooms, hidden: map(d), keys: { member: () => true, lookup: () => ({ member: (i: bigint) => k[Number(i)] !== undefined, size: () => BigInt(k.filter(Boolean).length), lookup: (i: bigint) => k[Number(i)] }) }, proofs: l.proofs, answers: map(c), real: map(p) } as never, id, link, home, my, number); return { s, says: verdict(link, s, my) }; };
  /** What somebody needs who proves a card at a seat, and what they know. */
  const at = (i: number) => ({ key: keys[i]!, base: baseOf(keys, i), down: down[i]!, x: pureCircuits.keyScalar(P[i]!.secret, id, home), y: pureCircuits.objectionScalar(P[i]!.secret, id, home), d: pureCircuits.downScalar(P[i]!.secret, id, home) });
  return { P, id, home, keys, cards, down, proofs, look, at };
}
it('honest tables of every kind: the result is right on every screen', async () => {
  for (const says of [[false, false, false], [true, false, false], [false, true, true], [false, false, false, false, true]]) { const w = await played(says); for (const i of says.keys()) expect(w.look(i).says).toBe(says.includes(true) ? 'no' : 'fine'); }
});
it('the last card is made so that everything cancels out: every page warns, and nobody gets "Nobody objects"', async () => {
  const w = await played([false, true, false]), bad = [w.cards[0]!, w.cards[1]!, minus(add(w.cards[0]!, w.cards[1]!))];
  for (const p of [w.proofs, [w.proofs[0], w.proofs[1], w.proofs[0]], [w.proofs[0], w.proofs[1], { quietC: 0n, quietX: 0n, quietD: 0n, loudC: 0n, loudX: 0n, loudY: 0n, loudD: 0n }]]) for (const i of [0, 1]) { const { s, says } = w.look(i, bad, p); expect(says).toBe('made up card'); expect(s!.madeUpCards).toEqual([2]); expect(s!.result).toBeUndefined(); }
});
it('even with their own real secret they cannot prove such a card, claiming either answer', async () => {
  const w = await played([false, true, false]), card = minus(add(w.cards[0]!, w.cards[1]!)), { key, base, down, x, y, d } = w.at(2);
  for (const no of [true, false]) expect(isReal(w.id, w.home, 2n, key, base, card, down, proveCard(no, w.id, w.home, 2n, key, base, card, down, x, y, d))).toBe(false);
});
it('the guest and the server together: they see the others and want another card for the guest now, with everything the guest knows', async () => {
  for (const sat of [true, false]) {
    const w = await played([false, false, sat]), { key, base, down, x, y, d } = w.at(2), other = sat ? rt.ecMul(base as never, x as never) as Point : rt.ecMulGenerator(y as never) as Point, cards = [w.cards[0]!, w.cards[1]!, other];
    for (const claim of [true, false]) for (const i of [0, 1]) { const { s, says } = w.look(i, cards, [w.proofs[0], w.proofs[1], proveCard(claim, w.id, w.home, 2n, key, base, other, down, x, y, d)]); expect(says).toBe('made up card'); expect(s!.madeUpCards).toEqual([2]); }
    // With another card face down the proof fits, but then the number isn't the one they read out any more.
    const swapped = pureCircuits.faceDown(w.P[2]!.secret, w.id, w.home, !sat), all = [w.down[0]!, w.down[1]!, swapped], fits = proveCard(!sat, w.id, w.home, 2n, key, base, other, swapped, x, y, d);
    const honest = w.look(0).s!.code, lie = w.look(0, cards, [w.proofs[0], w.proofs[1], fits], all).s!; expect(lie.madeUpCards).toBeUndefined(); expect(lie.code).not.toBe(honest);
    const kept = new Map<string, any>(), page = new Guest({ size: 3, seat: 0, ends: Number(END), salt: 'ab'.repeat(32) + String(sat), ticket: '', plan: '' }, { work: async () => kept.get('look'), pay: async () => undefined });
    page.my = { secret: 'x' }; await change(slot(page.link), () => ({ secret: 'x', card: written(w.cards[0]!) }));
    kept.set('look', { size: 3, here: [0, 1, 2], answered: [], code: honest, myKey: true }); await page.look(); expect(page.verdict).toBe('answer');
    kept.set('look', { ...w.look(0).s }); await page.look(); expect(page.verdict).toBe(sat ? 'no' : 'fine'); kept.set('look', { ...lie }); await page.look(); expect(page.verdict).toBe('changed');
  }
});
it('the server alone swaps the card of somebody honest, to turn "Nobody objects" into "Somebody objects"', async () => {
  const w = await played([false, false, false]), { key, base, down } = w.at(1), z = 99n, card = rt.ecMulGenerator(z as never) as Point; expect(w.look(0).says).toBe('fine');
  for (const no of [true, false]) { const { s, says } = w.look(0, [w.cards[0]!, card, w.cards[2]!], [w.proofs[0], proveCard(no, w.id, w.home, 1n, key, base, card, down, 1n, z, 1n), w.proofs[2]]); expect(says).toBe('made up card'); expect(s!.madeUpCards).toEqual([1]); }
});
it('a browser that kept nothing shows no result: it could not tell a real table from a made up one', async () => {
  for (const no of [true, false]) { const w = await played([no, false, false]); expect(w.look(1, w.cards, w.proofs, w.down, w.keys, {}).says).toBe('taken'); }
});
it('the server hides one key and swaps that card: no result, because the page can check nothing at a table with a key missing', async () => {
  for (const says of [[true, false, false], [false, false, false]]) {
    const w = await played(says); for (const i of [0, 1, 2]) for (const gone of [0, 1, 2]) {
      const cards = [...w.cards], keys = [...w.keys] as (Point | undefined)[]; keys[gone] = undefined; cards[gone] = minus(cards.filter((_, j) => j !== gone).reduce(add));
      const { s, says: v } = w.look(i, cards, w.proofs, w.down, keys as Point[], i === gone ? {} : undefined); expect(['fine', 'no']).not.toContain(v); expect(s!.fine).toBeUndefined();
    }
  }
});
it('two guests with keys that cancel out, x and -x: they have to pick their objection when they sit down, not after they saw the others', async () => {
  const w = await played([false, false, true]), { base, x, y, d } = w.at(2), ORDER = 6554484396890773809930967563523245729705921265872317281365359162392183254199n, G = (n: bigint) => rt.ecMulGenerator(n as never) as Point;
  for (const [seat, own] of [[1n, x], [2n, ORDER - x]] as const) for (const late of [5n, ORDER - 5n, y + 1n]) for (const no of [true, false]) {
    const key = G(own), fits = (card: Point, number: bigint) => isReal(w.id, w.home, seat, key, base, card, w.down[2]!, proveCard(no, w.id, w.home, seat, key, base, card, w.down[2]!, own, number, d));
    expect(fits(G(late), late)).toBe(false); expect(fits(G(y), y)).toBe(no); // the one they sat down with fits, any other doesn't
  }
});
it('my card is in, and the server shows my seat empty: the page keeps what it has and sits down nowhere', async () => {
  let sent = 0; const page = new Guest({ size: 3, seat: 0, ends: Number(END), salt: hex(rnd()), ticket: '', plan: '' }, { work: async (job) => { if (job.do !== 'look') sent++; return { size: 3, here: [1, 2], answered: [] } as never; }, pay: async () => { sent++; }, patience: -1, wait: async () => undefined });
  for (const mine of [{ card: '1,2', number: '1' }, { secret: 'ab', said: 'fine' as const, card: '1,2', number: '1' }]) {
    await change(slot(page.link), () => mine); await page.look(); expect(page.verdict).toBe('waiting'); await expect(page.act('sit', true, () => undefined)).rejects.toThrow('Your card is in already'); expect(sent).toBe(0); expect(page.my).toEqual(mine);
  }
});
it('a proof says "it is one of the two", never which one: both fit, all seven numbers look random, and it takes as long', async () => {
  const w = await played([false, false, false]), took: Record<string, number[]> = { true: [], false: [] }, me = w.P[0]!, { key, base, x, y, d } = w.at(0);
  for (let i = 0; i < 160; i++) for (const no of i % 2 ? [true, false] : [false, true]) {
    const down = pureCircuits.faceDown(me.secret, w.id, w.home, no), card = cardOf(w.keys, 0, me.secret, no, w.id, w.home), t = performance.now(), p = proveCard(no, w.id, w.home, 0n, key, base, card, down, x, y, d); took[String(no)]!.push(performance.now() - t);
    if (i < 8) {
      const fits = (q = p, room = w.id, seat = 0n) => isReal(room, w.home, seat, key, base, card, down, q); expect(fits()).toBe(true); expect(Object.values(p).every((v) => v > 2n ** 200n)).toBe(true); expect(fits(p, w.id, 1n)).toBe(false); expect(fits(p, rnd())).toBe(false);
      for (const n of Object.keys(p) as (keyof typeof p)[]) expect(fits({ ...p, [n]: p[n] + 1n })).toBe(false);
    }
  }
  const mid = (a: number[]) => a.slice(30).sort((p, q) => p - q)[65]!, ratio = mid(took['true']!) / mid(took['false']!); expect(ratio).toBeGreaterThan(0.8); expect(ratio).toBeLessThan(1.25);
});

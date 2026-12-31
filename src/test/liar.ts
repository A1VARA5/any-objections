// The server from hell. It answers every single question with the truth or with one of 14 lies, differently for everybody, and then says "didn't work" at the worst moment.
// People change their mind on every retry and open the same link twice. This drives the code the page really runs (guest.ts, see.ts, vault.ts), thousands of times.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { vi } from 'vitest';
import { baseOf, cardOf, CHANGED, numbered, proveCard, pureCircuits, roomId, table, witnesses, written, type Ledger, type Point } from '../../contract/index.js';
import { Guest } from '../../ui/src/guest.js';
import { hex, raw, type Link } from '../../ui/src/link.js';
import { numbers, see } from '../../ui/src/see.js';
import { END, prove } from './lab.js';

type World = { size: number; ends: bigint; keys: (Point | undefined)[]; cards: (Point | undefined)[] };
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y, add = (a: Point, b: Point) => rt.ecAdd(a as never, b as never) as Point, minus = (a: Point) => rt.ecNeg(a as never) as Point, times = (n: bigint) => rt.ecMulGenerator(n as never) as Point;
/** The same dice every time, or nobody could look at a round that went wrong. */
const diceOf = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const asLedger = (id: Uint8Array, w: World, proof: (seat: number, key: Point) => unknown, cardProof: (w: World, seat: number) => unknown, down: (seat: number, key: Point) => Point): Ledger => {
  const map = (a: (Point | undefined)[]) => ({ member: (i: bigint) => a[Number(i)] !== undefined, lookup: (i: bigint) => a[Number(i)]!, size: () => BigInt(a.filter(Boolean).length) }), here = (r: Uint8Array) => hex(r) === hex(id);
  return { rooms: { member: here, lookup: () => ({ size: BigInt(w.size), ends: w.ends, tickets: [] }) }, keys: { member: here, lookup: () => map(w.keys) }, proofs: { member: here, lookup: () => map(w.keys.map((k, i) => k && proof(i, k)) as never) }, hidden: { member: here, lookup: () => map(w.keys.map((k, i) => k && down(i, k))) }, answers: { member: here, lookup: () => map(w.cards) }, real: { member: here, lookup: () => ({ member: (i: bigint) => w.cards[Number(i)] !== undefined, lookup: (i: bigint) => cardProof(w, Number(i)) }) } } as never;
};
export const LIES = ['old', 'one real key', 'some keys', 'false for all', 'card gone', 'key gone', 'card made up', 'yes made up', 'no made up', 'fewer seats', 'more seats', 'other end', 'nothing there', 'silence'] as const;
type Lie = (typeof LIES)[number];

/** One round. `careful`: people read the number out and only answer when everybody has the same one. That's what the page asks for. */
async function round(seed: number, careful: boolean, lies: readonly Lie[], rate: number) {
  const dice = diceOf(seed), pick = <T,>(a: readonly T[]) => a[Math.floor(dice() * a.length)]!, size = 3 + Math.floor(dice() * 3), home = raw('ab'.repeat(32)), salt = hex(crypto.getRandomValues(new Uint8Array(32)));
  const links = Array.from({ length: size }, (_, seat): Link => ({ size, seat, ticket: salt, salt, ends: Number(END), plan: 'Tom moves in' })), id = roomId('Tom moves in', size, END, raw(salt)), number = numbers(() => id, 3);
  const truth: World = { size, ends: END, keys: Array(size).fill(undefined), cards: Array(size).fill(undefined) }, copy = (w: World): World => ({ size: w.size, ends: w.ends, keys: [...w.keys], cards: [...w.cards] }), past: World[] = [copy(truth)];
  const secrets = new Map<string, bigint>(), proofs = new Map<string, unknown>(), known = new Map<string, bigint>(), fake = () => { const n = BigInt(2 + Math.floor(dice() * 1e9)), p = times(n); known.set(written(p), n); secrets.set(written(p), n); return p; }, everybody = Array.from({ length: size }, fake), told = new Set<Lie>();
  /** Everybody can prove a key they made themselves, the server too. */
  const proof = (seat: number, key: Point) => { const name = `${seat} ${written(key)}`; if (!proofs.has(name)) proofs.set(name, prove(id, home, seat, secrets.get(written(key))!)); return proofs.get(name); };
  /** What lies face down next to a key. The server put a "no" next to its own ones, with the key's number in it, so it can prove one card for each. */
  const laid = new Map<string, Point>(), H = pureCircuits.secondPoint(), theirs = add(rt.ecMul(H as never, 7n as never) as Point, pureCircuits.thirdPoint()), downOf = (_: number, key: Point) => laid.get(written(key)) ?? add(theirs, key);
  /** The server can show a real proof again, and it can prove a card when it knows the number and the key behind it. For anything else it has nothing that fits. */
  const shownProofs = new Map<string, unknown>(), cardProof = (w: World, seat: number) => {
    const card = w.cards[seat]!, keys = w.keys.slice(0, w.size), name = `${seat} ${written(card)}`, n = known.get(written(card)); if (n === undefined || keys.some((k) => !k)) return shownProofs.get(name) ?? { quietC: 1n, quietS: 1n, loudC: 1n, loudS: 1n };
    const all = `${name} ${keys.map((k) => written(k!)).join()}`; if (!shownProofs.has(all)) shownProofs.set(all, proveCard(true, id, home, BigInt(seat), keys[seat]!, baseOf(keys as Point[], seat), card, downOf(seat, keys[seat]!), known.get(written(keys[seat]!)) ?? 1n, n, 7n)); return shownProofs.get(all); };
  const show = (seat: number): World | null => {
    if (dice() > rate) return truth; const lie = pick(lies), w = copy(truth), others = links.map((l) => l.seat).filter((i) => i !== seat); told.add(lie);
    switch (lie) {
      case 'old': return pick(past);
      case 'one real key': for (const i of others) w.keys[i] = everybody[i]; return w; // the same made up ones every time, or this person's own number would give it away
      case 'some keys': for (const i of others) if (dice() < 0.5) w.keys[i] = fake(); return w;
      case 'false for all': for (let i = 1; i < size; i++) w.keys[i] = everybody[i]; return w; // seat 0 is the target, and everybody sees the same table
      case 'card gone': w.cards[pick(links).seat] = undefined; return w;
      case 'key gone': { const j = pick(others), rest = w.cards.map((c) => c ?? fake()); w.keys[j] = undefined; w.cards = rest; w.cards[j] = minus(rest.filter((_, i) => i !== j).reduce(add)); return w; } // with a key missing the page must not skip its checks
      case 'card made up': w.cards[pick(links).seat] = fake(); return w;
      case 'yes made up': { const j = pick(others), rest = w.cards.map((c) => c ?? fake()); w.cards = rest; w.cards[j] = minus(rest.filter((_, i) => i !== j).reduce(add)); return w; }
      case 'no made up': w.cards = w.cards.map((c) => c ?? fake()); w.cards[pick(others)] = fake(); return w;
      case 'fewer seats': { w.size = 1 + Math.floor(dice() * (size - 1)); const rest = Array.from({ length: w.size }, (_, i) => w.cards[i] ?? fake()); w.cards = rest; if (w.size > 1) { const j = w.size - 1; w.cards[j] = minus(rest.slice(0, j).reduce(add)); } return w; }
      case 'more seats': w.size = size + 1; w.keys.push(fake()); w.cards.push(undefined); return w;
      case 'other end': w.ends += dice() < 0.5 ? -600n : 600n; return w;
      case 'nothing there': return null;
      case 'silence': throw new Error('No connection right now. Try again in a moment.');
    }
  };
  const left: { seat: number; card: string; point: Point; keys: Point[] }[] = [], problems: string[] = [], down = links.map(() => new Set<bigint>()), heard: string[] = [];
  const sit = (l: Link): Guest => { let chair: Point; return new Guest(l, {
    patience: -1, wait: async () => undefined,
    work: async <T,>(job: Record<string, any>): Promise<T> => {
      const w = show(l.seat); if (job.do === 'look') return (w && see(asLedger(id, w, proof, cardProof, downOf), id, l, home, { ...(job.secret && { secret: raw(job.secret) }), ...(job.card !== undefined && { card: job.card }) }, number)) as T;
      if (!w) throw new Error('The contract is not on this network'); const secret = raw(job.secret), key = times(pureCircuits.keyScalar(secret, id, home)), x = pureCircuits.keyScalar(secret, id, home), lay = pureCircuits.faceDown(secret, id, home, job.objects), card = lay.x;
      if (job.do === 'sit') { if (w.keys[l.seat]) throw new Error('Somebody already sits here'); down[l.seat]!.add(card); chair = key; laid.set(written(key), lay); secrets.set(written(key), x); return { tx: JSON.stringify({ sit: l.seat }) } as T; }
      // The contract's own checks on the state it was shown, and then the check in our witness.
      const keys = w.keys.slice(0, w.size); if (keys.filter(Boolean).length !== w.size || !keys[l.seat] || !same(keys[l.seat]!, key) || w.cards[l.seat]) throw new Error('This is not your seat');
      if (!down[l.seat]!.has(card)) { problems.push(`round ${seed}: another card than the one they sat down with`); throw new Error('This is not the card you sat down with'); }
      const now = number('number', numbered(table(asLedger(id, w, proof, cardProof, downOf), id)!)); if (now !== job.shown) throw new Error(CHANGED);
      const point = cardOf(keys as Point[], l.seat, secret, job.objects, id, home); left.push({ seat: l.seat, card: '', point, keys: keys as Point[] }); shownProofs.set(`${l.seat} ${written(point)}`, proveCard(job.objects, id, home, BigInt(l.seat), key, baseOf(keys as Point[], l.seat), point, lay, x, pureCircuits.objectionScalar(secret, id, home), pureCircuits.downScalar(secret, id, home))); return { tx: JSON.stringify({ answer: l.seat }), card: written(point) } as T;
    },
    pay: async (tx) => {
      heard.push(tx); const what = JSON.parse(tx) as { sit?: number; answer?: number };
      if (what.sit !== undefined) { if (dice() > rate / 2) truth.keys[l.seat] ??= chair; } // or it keeps what was sent and says nothing
      else { const c = left.at(-1)!; c.card = written(c.point); if (!truth.cards[l.seat] && c.keys.length === size && c.keys.every((k, i) => same(k, truth.keys[i]!)) && dice() > rate / 2) truth.cards[l.seat] = c.point; }
      past.push(copy(truth)); if (dice() < rate / 2) throw new Error('Very busy, please try again in a minute');
    },
  }); };
  const me = links.map(sit), wants = links.map(() => dice() < 0.3), quiet = () => undefined, tryTo = (p: Promise<unknown>) => p.then(() => true, () => false);
  for (const g of me) await g.start();
  for (let turn = 0; turn < 14; turn++) for (const g of me) {
    await tryTo(g.look()); const v = g.verdict, seat = g.link.seat;
    // Everybody changes their mind on every try, and sometimes from a second tab with the same link.
    const who = dice() < 0.2 ? await (async () => { const tab = sit(g.link); await tab.start(); await tryTo(tab.look()); return tab; })() : g;
    if (v === 'sit' && !truth.keys[seat]) await tryTo(who.act('sit', dice() < 0.5 ? wants[seat]! : !wants[seat], quiet));
    if (v === 'answer') {
      const agree = me.every((o) => o.verdict !== 'false key' && o.verdict !== 'changed' && o.my.number === g.my.number) || (truth.cards.some(Boolean) && g.my.number === agreed);
      if (careful && !agree) continue; if (careful) agreed = g.my.number;
      await tryTo(who.act('answer', dice() < 0.5, quiet));
    }
    // Whatever happened: a result on a screen has the right number of cards in it, and this person's own.
    if (g.verdict === 'fine' || g.verdict === 'no') { if (g.seen!.size !== size || g.seen!.answered.length !== size) problems.push(`round ${seed}: a result with ${g.seen!.size} seats at a table for ${size}`); if ((g.my.card !== undefined || g.my.secret) && g.seen!.myCard !== true) problems.push(`round ${seed}: a result without this person's own card`); }
  }
  const sent = left.filter((c) => c.card);
  for (const seat of links.keys()) if (new Set(sent.filter((c) => c.seat === seat).map((c) => c.card)).size > 1) problems.push(`round ${seed}: two different cards left seat ${seat + 1}`);
  for (const [seat, d] of down.entries()) if (d.size > 1) problems.push(`round ${seed}: seat ${seat + 1} showed the server that somebody changed their mind`);
  // What the server can read: every other key in the table this card was made for is one it made itself.
  const read = sent.filter((c) => c.keys.every((k, i) => i === c.seat || known.has(written(k)))).map((c) => { const base = c.keys.reduce((n, k, i) => i === c.seat ? n : n + (i < c.seat ? 1n : -1n) * known.get(written(k))!, 0n), own = c.keys[c.seat]!; const quietCard = rt.ecMul((base < 0n ? minus(own) : own) as never, (base < 0n ? -base : base) as never) as Point; return !same(quietCard, c.point); });
  if (heard.some((h) => me.some((g) => g.my.secret && h.includes(g.my.secret)))) problems.push(`round ${seed}: a secret left the browser`);
  // Everybody who got a result compares the result number too.
  const full = truth.cards.every(Boolean), real = full && same((truth.cards as Point[]).reduce(add), times(0n)), screens = me.map((g) => g.verdict), wrongOnes = me.filter((g) => full && (g.verdict === 'fine' || g.verdict === 'no') && (g.verdict === 'fine') !== real);
  if (wrongOnes.length && screens.every((s) => s === 'fine' || s === 'no') && new Set(me.map((g) => g.seen!.result)).size === 1) problems.push(`round ${seed}: everybody believes a false result`);
  // Since the face down cards are in the number: people who compared it never see a false result at all, not even one of them.
  if (careful && (wrongOnes.length || (!full && screens.some((s) => s === 'fine' || s === 'no')))) problems.push(`round ${seed}: somebody sees a result that isn't true`);
  return { problems, read: read.length, results: screens.filter((s) => s === 'fine' || s === 'no').length, finished: full, told, wrong: wrongOnes.length, warned: screens.filter((s) => s.startsWith('false') || s === 'changed').length };
}
let agreed: string | undefined;
/** `LIAR_TIMES=20` in front of the command for a long evening. */
const TIMES = Number(process.env['LIAR_TIMES'] ?? 1);
export async function many(n: number, seed: number, careful: boolean, lies: readonly Lie[] = LIES, rate = 0.25) {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined), all: Awaited<ReturnType<typeof round>>[] = []; try { for (let i = 0; i < n * TIMES; i++) { agreed = undefined; all.push(await round(seed + i, careful, lies, rate)); } } finally { warn.mockRestore(); }
  const sum = (of: (r: (typeof all)[number]) => number) => all.reduce((s, r) => s + of(r), 0); return { rounds: all.length, problems: all.flatMap((r) => r.problems), read: sum((r) => r.read), finished: sum((r) => Number(r.finished)), results: sum((r) => r.results), wrong: sum((r) => r.wrong), warned: sum((r) => r.warned), told: new Set(all.flatMap((r) => [...r.told])) };
}


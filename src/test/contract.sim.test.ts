// The riskiest part: does one "no" always show, does "all fine" always show, and does nothing else show?
import { Sim } from '@midnightntwrk/mnkit-sim';
import { proofDataIntoSerializedPreimage } from '@midnightntwrk/onchain-runtime-v4';
import { check, jsonIrToBinary } from '@midnightntwrk/zkir-v3';
import * as rt from '@midnight-ntwrk/compact-runtime';
import { randomBytes } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { describe, expect, it } from 'vitest';
import { Contract, ledger, pureCircuits, witnesses } from '../../contract/index.js';
import { END } from './lab.js';
const r32 = () => new Uint8Array(randomBytes(32)), none = new Uint8Array(0), irs = new Map<string, Uint8Array>(), same = (a: any, b: any) => a.x === b.x && a.y === b.y;
type Person = { ticket: Uint8Array; secret: Uint8Array; objects: boolean };
const honest = { ticket: ({ privateState: p }: any) => [p, p.ticket], secret: ({ privateState: p }: any) => [p, p.secret], objects: ({ privateState: p }: any) => [p, p.objects], keyProof: witnesses.keyProof, cardProof: witnesses.cardProof };
async function circuit(name: string, p: any) {
  if (!irs.has(name)) irs.set(name, jsonIrToBinary(readFileSync(`contract/managed/any-objections/zkir/${name}.zkir`, 'utf8')));
  await check(proofDataIntoSerializedPreimage(p.input, p.output, p.publicTranscript, p.privateTranscriptOutputs, name), { lookupKey: async () => ({ proverKey: none, verifierKey: none, ir: irs.get(name)! }), getParams: async () => { throw new Error('not needed'); } });
}
async function world(ask: boolean[], { seats = ask.length, sit = true } = {}) {
  const room = r32(), people: Person[] = ask.map((objects) => ({ ticket: r32(), secret: r32(), objects }));
  const sim: any = await Sim.deploy({ contract: new Contract(honest as never), ledger, coinPublicKey: '01'.repeat(32), privateState: people[0] as never, args: [] } as never);
  const by = async (p: Person, name: string, ...args: unknown[]) => { const before = sim.state; sim.privateState = p; await sim.call(name, room, ...args); try { await circuit(name, sim.lastContext.callProofDataTrace.at(-1)); } catch (e) { sim.state = before; throw e; } };
  await by(people[0]!, 'open', BigInt(seats), END, Array.from({ length: 8 }, (_, i) => (people[i] ? pureCircuits.ticketHash(people[i]!.ticket) : 0n)));
  if (sit) for (const [i, p] of people.entries()) await by(p, 'sit', BigInt(i));
  const read = () => ledger(sim.state), bySeat = (m: any) => people.flatMap((_, i) => (m.member(BigInt(i)) ? [m.lookup(BigInt(i))] : [])), // a Map comes back in any order
    points = () => bySeat((read() as any).answers.lookup(room)), keys = () => bySeat((read() as any).keys.lookup(room));
  return { sim, room, people, by, read, points, keys, answer: async () => { for (const [i, p] of people.entries()) await by(p, 'answer', BigInt(i)); }, /** what the page shows once all are in */ fine: () => { const s = points().reduce((a: any, b: any) => rt.ecAdd(a, b)); return same(s, rt.ecMulGenerator(0n)); } };
}
const no = async (job: Promise<unknown>, why: RegExp | string) => expect(await job.then(() => 'IT WENT THROUGH', (e) => String(e.message ?? e))).toMatch(why);

describe('the answer', () => {
  for (let n = 0; n < 8; n++) it(`three people, pattern ${n.toString(2).padStart(3, '0')}`, async () => { const w = await world([4, 2, 1].map((b) => !!(n & b))); await w.answer(); expect(w.fine()).toBe(n === 0); });
  it('five people: nobody, one in each seat, and all', async () => {
    for (const ask of [[], [0], [1], [2], [3], [4], [0, 1, 2, 3, 4]]) { const w = await world([0, 1, 2, 3, 4].map((i) => ask.includes(i))); await w.answer(); expect(w.fine()).toBe(!ask.length); }
  });
  it('eight people', async () => { for (const last of [false, true]) { const w = await world([false, false, false, false, false, false, false, last]); await w.answer(); expect(w.fine()).toBe(!last); } });
});

describe('who can cheat', () => {
  it('a stranger with no ticket, or with somebody else\'s', async () => {
    const w = await world([false, false, false], { sit: false });
    await no(w.by({ ticket: r32(), secret: r32(), objects: false }, 'sit', 0n), 'ticket is for another seat');
    await no(w.by(w.people[1]!, 'sit', 0n), 'ticket is for another seat');
    await w.by(w.people[0]!, 'sit', 0n); await no(w.by(w.people[0]!, 'sit', 0n), 'already sits'); await no(w.by(w.people[0]!, 'sit', 3n), 'no such seat');
  });
  it('answering early, twice, or for somebody else', async () => {
    const w = await world([false, false, false], { sit: false }); await w.by(w.people[0]!, 'sit', 0n); await w.by(w.people[1]!, 'sit', 1n);
    await no(w.by(w.people[0]!, 'answer', 0n), 'Not everybody'); await w.by(w.people[2]!, 'sit', 2n);
    await no(w.by(w.people[0]!, 'answer', 1n), 'not your seat'); await w.by(w.people[0]!, 'answer', 0n); await no(w.by({ ...w.people[0]!, objects: true }, 'answer', 0n), 'already answered');
  });
  it('a room or a seat that is not there says so', async () => {
    const w = await world([false, false, false]), p = w.people[0]!; await no(w.by(p, 'answer', 5n), 'no such seat');
    for (const name of ['sit', 'answer']) { w.sim.privateState = p; await no(w.sim.call(name, r32(), 0n), 'no such room'); }
  });
  it('rooms: too small, too big, twice', async () => {
    await no(world([false, false]), 'two people'); await no(world([false, false, false], { seats: 9 }), 'Eight');
    const w = await world([false, false, false]); await no(w.by(w.people[0]!, 'open', 3n, END, Array(8).fill(1n)), 'already exists');
  });
  it('an answer that is neither quiet nor a real objection: every value in a finished call changed', async () => {
    const w = await world([false, false, true]); await w.by(w.people[0]!, 'answer', 0n); const p = w.sim.lastContext.callProofDataTrace.at(-1); let tried = 0;
    await circuit('answer', p);
    for (let i = 0; i < p.privateTranscriptOutputs.length; i++) for (let j = 0; j < p.privateTranscriptOutputs[i].value.length; j++) {
      if (!p.privateTranscriptOutputs[i].value[j].length) continue; // false is empty, that one is allowed to become true only with another answer
      const q = { ...p, privateTranscriptOutputs: structuredClone(p.privateTranscriptOutputs) }; q.privateTranscriptOutputs[i].value[j][0] ^= 1; tried++; await expect(circuit('answer', q)).rejects.toThrow();
    }
    expect(tried).toBeGreaterThan(0);
  });
});

describe('what shows', () => {
  it('the same steps in the same sizes, whatever you answer', async () => {
    const shape = async (objects: boolean) => { const w = await world([objects, false, false]); await w.by(w.people[0]!, 'answer', 0n); const p = w.sim.lastContext.callProofDataTrace.at(-1); return JSON.stringify(p.publicTranscript, (k, v) => (v instanceof Uint8Array ? (v.length > 28 ? 'long' : `len${v.length}`) : typeof v === 'bigint' ? 'n' : v)); };
    expect((await shape(true)).replaceAll(/len\d+/g, 'x')).toBe((await shape(false)).replaceAll(/len\d+/g, 'x'));
  });
  it('the only thing one objector learns: whether somebody else objected too. Known, has to be on the page', async () => {
    for (const other of [false, true]) {
      const w = await world([true, other, false]); await w.answer();
      const home = Uint8Array.from(Buffer.from(w.sim.address, 'hex')), x = pureCircuits.keyScalar(w.people[0]!.secret, w.room, home), k = w.keys(), quiet = rt.ecMul(rt.ecNeg(rt.ecAdd(k[1], k[2])), x), a = w.points();
      expect(same([quiet, a[1], a[2]].reduce((s: any, p: any) => rt.ecAdd(s, p)), rt.ecMulGenerator(0n))).toBe(!other);
    }
  });
  it('everybody but one together knows what that one said. No maths can stop this', async () => {
    const w = await world([false, false, true]); await w.answer(); expect(w.fine()).toBe(false); // the other two know they said fine
  });
  it('the same secret in two rooms: different keys, different answers', async () => {
    const s = r32(), h = r32(); expect(pureCircuits.keyScalar(s, r32(), h)).not.toBe(pureCircuits.keyScalar(s, r32(), h)); expect(pureCircuits.objectionScalar(s, r32(), h)).not.toBe(pureCircuits.objectionScalar(s, r32(), h)); expect(pureCircuits.objectionScalar(s, h, r32())).not.toBe(pureCircuits.objectionScalar(s, h, r32())); expect(pureCircuits.keyScalar(s, h, r32())).not.toBe(pureCircuits.keyScalar(s, h, r32())); expect(pureCircuits.keyScalar(s, h, h)).not.toBe(pureCircuits.objectionScalar(s, h, h));
  });
});

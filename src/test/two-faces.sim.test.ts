// The server shows the right keys while the page makes the number, and keys of its own a moment later, when the page makes the answer.
import * as rt from '@midnight-ntwrk/compact-runtime';
import { LedgerParameters, ZswapChainState } from '@midnightntwrk/midnight-js-protocol/v9';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cardOf, code, Contract, ledger, numbered, roomId, table, tickets, witnesses, written, type Me } from '../../contract/index.js';
import { makeCall, readRooms } from '../call.js';
import { END, deploy, rnd } from './lab.js';

// Any real key will do, nothing gets proven here. A file of its own, so this also runs after a quick build that makes no keys.
const key = new Uint8Array(readFileSync('src/test/any.verifier')), zk = Object.assign(new NodeZkConfigProvider<string>('contract/managed/any-objections'), { getVerifierKey: async () => key as never, getVerifierKeys: async (ids: string[]) => ids.map((id) => [id, key]) as never });
const box = (x: any) => { const b = x.serialize(); return { era: 'v9', serialize: () => b, deserialize: (d: any) => d.v9.deserialize(b) }; };
async function world(objects = false) {
  const P: Me[] = [0, 1, 2].map(() => ({ ticket: rnd(), secret: rnd(), objects })), id = roomId('Tom moves in', 3, END, rnd()), sim: any = await deploy(Contract, ledger, witnesses, P[0]);
  const by = async (p: Me, c: string, ...a: unknown[]) => { sim.privateState = p; await sim.call(c, id, ...a); };
  await by(P[0]!, 'open', 3n, END, tickets(P.map((p) => p.ticket))); await by(P[0]!, 'sit', 0n); const mid = sim.state;
  await by(P[1]!, 'sit', 1n); await by(P[2]!, 'sit', 2n); const real = sim.state; sim.state = mid;
  await by({ ...P[1]!, secret: rnd() }, 'sit', 1n); await by({ ...P[2]!, secret: rnd() }, 'sit', 2n); const fake = sim.state;
  const pack = async (data: any) => { const s = new ContractState(); for (const c of ['open', 'sit', 'answer']) { const op = new (rt as any).ContractOperation(); op.verifierKey = key; s.setOperation(c, op); } s.data = data; return box(s); };
  const [first, later] = [await pack(real), await pack(fake)], rest = { ledgerParameters: box(LedgerParameters.initialParameters()), protocolVersion: 1 };
  const server = (second: any) => ({ queryBlock: async () => ({ hash: '00'.repeat(32), blockHash: '00'.repeat(32), height: 1, author: null, timestamp: Date.now(), protocolVersion: 1 }), queryContractState: async () => ({ contractState: first, ...rest }), queryZSwapAndContractState: async () => ({ contractState: second, zswapChainState: box(new ZswapChainState()), ...rest }) });
  /** What leaves for the prover, or the reason why nothing did. */
  const answer = async (publicDataProvider: any) => {
    const shown = code(id, numbered(table(await readRooms({ publicDataProvider }, sim.address), id)!)); let made = false;
    const why = await makeCall({ networkId: 'undeployed', publicDataProvider, zkConfigProvider: zk, proofProvider: { proveTx: async () => { made = true; throw new Error('far enough'); } } }, sim.address, 'answer', [id, 0n], { ...P[0]!, shown: { room: id, home: Uint8Array.from(Buffer.from(sim.address, 'hex')), code: shown } }).catch((e) => { let all = ''; for (let x = e; x instanceof Error; x = x.cause as Error) all += x.message; return all; }); return { made, why };
  };
  /** Only the first look at the table is true, and the answer itself is made from the true one. Every other look is a lie. */
  const laterLooks = async () => {
    let looks = 0; const lying = { ...server(first), queryContractState: async () => ({ contractState: looks++ ? later : first, ...rest }) }, seen = table(await readRooms({ publicDataProvider: lying }, sim.address), id)!, me: Me = { ...P[0]!, shown: { room: id, home: Uint8Array.from(Buffer.from(sim.address, 'hex')), code: code(id, numbered(seen)) } }; let kept: string | undefined;
    await makeCall({ networkId: 'undeployed', publicDataProvider: lying, zkConfigProvider: zk, proofProvider: { proveTx: async () => { kept = me.shown!.card; throw new Error('far enough'); } } }, sim.address, 'answer', [id, 0n], me).catch(() => undefined);
    return { looks, kept, real: written(cardOf(seen.keys, 0, me.secret, objects, id, Uint8Array.from(Buffer.from(sim.address, 'hex')))) };
  };
  return { laterLooks, honest: () => answer(server(first)), crooked: () => answer(server(later)) };
}
it('an answer is only made from the very keys the number was made from', async () => {
  const w = await world(); expect(await w.honest()).toEqual({ made: true, why: 'far enough' });
  const bad = await w.crooked(); expect(bad.made).toBe(false); expect(bad.why).toContain('The number changed');
});
// Remember a wrong card for "fine by me" and the right one for "I object", and one "didn't work" is enough to read the answer: only one of the two sends again.
it('the card the page remembers is the one it made, whatever the server shows after that', async () => {
  for (const objects of [false, true]) { const { looks, kept, real } = await (await world(objects)).laterLooks(); expect(looks).toBeGreaterThan(1); expect(kept).toBe(real); }
});
it('the page itself never works out a card from another look at the table', () => { for (const f of ['ui/src/worker.ts', 'ui/src/guest.ts', 'ui/src/main.ts']) expect(readFileSync(f, 'utf8')).not.toContain('cardOf'); });

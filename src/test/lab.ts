import { readFileSync } from 'node:fs';
import { Sim } from '@midnightntwrk/mnkit-sim';
import { proofDataIntoSerializedPreimage } from '@midnightntwrk/onchain-runtime-v4';
import { check, jsonIrToBinary } from '@midnightntwrk/zkir-v3';
export const rnd = () => crypto.getRandomValues(new Uint8Array(32));
export const text = (s: string) => new TextEncoder().encode(s.padEnd(32, '\0'));
export const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const none = new Uint8Array(0), irs = new Map<string, Uint8Array>();
/** One call. Refused by the contract or by the compiled circuit: throws, and nothing changes. */
export const caller = (sim: any, app: string) => async (who: any, circuit: string, ...args: unknown[]) => {
  const before = sim.state; sim.privateState = who; await sim.call(circuit, ...args);
  const p = sim.lastContext.callProofDataTrace.at(-1);
  const ir = irs.get(app + circuit) ?? jsonIrToBinary(readFileSync(`contract/managed/${app}/zkir/${circuit}.zkir`, 'utf8')); irs.set(app + circuit, ir);
  try { await check(proofDataIntoSerializedPreimage(p.input, p.output, p.publicTranscript, p.privateTranscriptOutputs, circuit), { lookupKey: async () => ({ proverKey: none, verifierKey: none, ir }), getParams: async () => { throw new Error('no'); } }); }
  catch (cause) { sim.state = before; throw new Error('The circuit says no', { cause }); }
  return JSON.stringify(p.publicTranscript, (_, v) => v instanceof Uint8Array ? hex(v) : typeof v === 'bigint' ? `${v}n` : v);
};
export const deploy = (Contract: any, ledger: any, witnesses: any, privateState: any, args: any[] = []) =>
  Sim.deploy({ contract: new Contract(witnesses), ledger, coinPublicKey: '01'.repeat(32), privateState, args } as any) as any;

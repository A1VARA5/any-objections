// Everything secret happens in here, in the visitor's own browser: reading the room, and making the proofs.
import { FetchZkConfigProvider } from '@midnightntwrk/midnight-js-fetch-zk-config-provider';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { createLedger9ProofProvider } from '@midnightntwrk/midnight-js-types';
import { provingProvider } from '@midnightntwrk/zkir-v3';
import { cardOf, roomId, table, tickets, written } from '../../contract/index';
import { makeCall, readRooms } from '../../src/call';
import type { Made } from './guest';
import { hex, raw, type Link } from './link';
import { numbers, see, type Seen } from './see';

export type Settings = { networkId: string; contractAddress: string };
type Ask = { do: 'look'; link: Link; secret?: string; card?: string } | { do: 'open'; link: Link; codes: string[] } | { do: 'sit' | 'answer'; link: Link; secret: string; objects: boolean; shown?: string };
export type Job = Ask & { n: number; settings: Settings };
const zero = new Uint8Array(32), kept = new Map<string, ReturnType<typeof numbers>>();

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try { postMessage({ n: data.n, got: await run(data) }); } catch (e) {
    const all: string[] = []; for (let x: unknown = e; x instanceof Error; x = x.cause) all.push(x.message);
    postMessage({ n: data.n, error: all.join(' | ') || String(e) });
  }
};
async function run(job: Job): Promise<Seen | Made | null> {
  const here = self.location.origin, { link, settings } = job, room = roomId(link.plan, link.size, raw(link.salt)), home = raw(settings.contractAddress);
  const publicDataProvider = indexerPublicDataProvider(`${here}/api/indexer`, `${here.replace('http', 'ws')}/api/indexer/ws`, self.WebSocket as never);
  if (job.do === 'look') {
    const id = hex(room); if (!kept.has(id)) kept.set(id, numbers(() => room));
    return see(await readRooms({ publicDataProvider }, settings.contractAddress), room, link, home, { ...(job.secret && { secret: raw(job.secret) }), ...(job.card !== undefined && { card: job.card }) }, kept.get(id)!);
  }
  const zk = new FetchZkConfigProvider<string>(`${here}/managed/any-objections`, { fetchFunc: fetch.bind(self) });
  const keys = {
    getParams: async (k: number) => { const r = await fetch(`${here}/managed/maths/${k}`); if (!r.ok) throw new Error(`maths ${k}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); },
    lookupKey: async () => { const [proverKey, verifierKey, ir] = await Promise.all([zk.getProverKey(job.do), zk.getVerifierKey(job.do), zk.getZKIR(job.do)]); return { proverKey, verifierKey, ir }; },
  };
  const tools = { networkId: settings.networkId, zkConfigProvider: zk, publicDataProvider, proofProvider: createLedger9ProofProvider(provingProvider(keys as never) as never) };
  const me = job.do === 'open' ? { ticket: zero, secret: zero, objects: false } : { ticket: raw(link.ticket), secret: raw(job.secret), objects: job.objects, ...(job.do === 'answer' ? { shown: { room, code: job.shown ?? '' } } : {}) };
  const tx = hex(await makeCall(tools, settings.contractAddress, job.do, job.do === 'open' ? [room, BigInt(link.size), tickets(job.codes.map(raw))] : [room, BigInt(link.seat)], me));
  if (job.do !== 'answer') return { tx };
  return { tx, card: written(cardOf(table(await readRooms({ publicDataProvider }, settings.contractAddress), room)?.keys ?? [], link.seat, me.secret, me.objects, room, home)) };
}
// Loading the WebAssembly takes a moment. A job sent before this line is lost without a word, so the page waits for it.
postMessage({ ready: true });

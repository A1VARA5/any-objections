// One person at the table: what their page believes, keeps and sends. No buttons in here, so a test can sit a crooked server in front of it.
import { dice, type Link } from './link';
import type { Seen } from './see';
import { change, load, type Mine } from './vault';

export type Made = { tx: string; card?: string };
export type Outside = { work: <T>(job: Record<string, unknown>) => Promise<T>; pay: (tx: string) => Promise<unknown>; draw?: () => void; wait?: (ms: number) => Promise<unknown>; patience?: number };
export const slot = (l: Link) => `any-objections:${l.salt}:${l.seat}`;
export const why = (e: unknown) => e instanceof Error ? e.message : String(e);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Sends it and waits until the chain shows it. Paid is not done: a call can land and still be refused. */
export async function through({ pay, wait = pause, patience = 90_000 }: Outside, make: () => Promise<Made>, done: () => Promise<boolean>, say: (text: string) => void): Promise<void> {
  say('Your phone is locking it. This takes a moment.'); const { tx } = await make(); say('Sending it.'); await pay(tx);
  for (const until = Date.now() + patience; !(await done().catch((e: unknown) => { console.warn('could not look:', why(e)); return false; }));) { if (Date.now() > until) throw new Error('It was sent, but it is not there yet. This page keeps looking.'); await wait(1_500); }
}

export type Verdict = 'reading' | 'nothing' | 'false table' | 'false key' | 'false card' | 'changed' | 'fine' | 'no' | 'taken' | 'waiting' | 'sit' | 'answer' | 'sitting';
/** The one thing to tell this person. A warning always comes before a result. */
export function verdict(l: Link, t: Seen | null | undefined, my: Mine): Verdict {
  if (t === undefined) return 'reading'; if (t === null) return 'nothing';
  if (t.falseSize) return 'false table'; if (t.myKey === false) return 'false key'; if (t.myCard === false) return 'false card'; if (t.changed) return 'changed';
  if (typeof t.fine === 'boolean') return t.fine ? 'fine' : 'no'; if (t.answered.includes(l.seat)) return 'waiting';
  if (!t.here.includes(l.seat)) return 'sit'; if (!my.secret) return 'taken'; return t.here.length === l.size ? 'answer' : 'sitting';
}

export class Guest {
  my: Mine = {}; seen: Seen | null | undefined; gone = false; private at = 0;
  constructor(readonly link: Link, private readonly out: Outside) {}
  get verdict() { return verdict(this.link, this.seen, this.my); }
  async start() { this.my = await load(slot(this.link)) ?? {}; }
  async look(): Promise<Seen | null> {
    const l = this.link, now = ++this.at, stored = await load(slot(l)) ?? {}, got = await this.out.work<Seen | null>({ do: 'look', link: l, secret: stored.secret, card: stored.card }); if (this.gone || now < this.at) return got; this.my = stored; // another tab may have gone on
    // The first number this browser saw is the one people compared. Another one later means that somebody swapped keys.
    if (got?.code && this.my.secret && !got.answered.includes(l.seat)) { const { code } = got; this.my = await change(slot(l), (old) => old.secret && !old.number ? { ...old, number: code } : old); if (this.my.number && this.my.number !== code) got.changed = true; }
    // Our own card is on the chain, so the key goes. The card stays: everybody can see it, and we need it to check the result.
    if (got?.myCard && this.my.secret && this.my.card !== undefined) this.my = await change(slot(l), ({ card }) => ({ ...(card !== undefined && { card }) }));
    if (this.gone) return got; this.seen = got; this.out.draw?.(); return got;
  }
  async act(what: 'sit' | 'answer', objects: boolean, say: (text: string) => void): Promise<void> {
    const l = this.link; this.my = await change(slot(l), (old) => old.secret || what === 'answer' ? old : { ...old, secret: dice() }); const { secret, number } = this.my; if (!secret) throw new Error('You already answered in another tab.');
    await through(this.out, async () => {
      const made = await this.out.work<Made>({ do: what, link: l, secret, objects, shown: number ?? '' });
      // From here on it's this card. Sending the other one after a "didn't work" would show the server both, and that somebody changed their mind.
      if (what === 'answer') this.my = await change(slot(l), (old) => { if (!old.secret || (old.card !== undefined && old.card !== made.card)) throw new Error('You already picked the other card, maybe in another tab.'); return { ...old, said: objects ? 'no' : 'fine', card: made.card! }; }); return made;
    }, async () => { const t = await this.look(); return !!(what === 'sit' ? t?.here : t?.answered)?.includes(l.seat); }, say);
  }
}

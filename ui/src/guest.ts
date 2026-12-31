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

export type Verdict = 'reading' | 'nothing' | 'false table' | 'false key' | 'made up key' | 'false card' | 'made up card' | 'changed' | 'fine' | 'no' | 'taken' | 'waiting' | 'sit' | 'answer' | 'sitting' | 'closed';
/** The chain decides when time is up. A phone that runs a few minutes fast must not close the table for its owner. */
const FAST = 10 * 60_000;
/** The one thing to tell this person. A warning always comes before a result. */
export function verdict(l: Link, t: Seen | null | undefined, my: Mine, now = Date.now()): Verdict {
  if (t === undefined) return 'reading'; if (t === null) return 'nothing';
  if (t.falseTable) return 'false table'; if (t.myKey === false) return 'false key'; if (t.madeUp) return 'made up key'; if (t.myCard === false) return 'false card'; if (t.changed) return 'changed'; if (t.madeUpCards) return 'made up card';
  // With nothing of its own to look for, this browser can't tell a real table from one the server made up. So it shows no result.
  if (!my.secret && my.card === undefined && t.here.includes(l.seat)) return 'taken';
  if (typeof t.fine === 'boolean') return t.fine ? 'fine' : 'no'; if (t.here.includes(l.seat) && !t.answered.includes(l.seat) && !my.secret && my.card === undefined) return 'taken'; if (now >= l.ends * 1000 + FAST) return 'closed'; if (t.answered.includes(l.seat)) return 'waiting';
  // A card that was sent and didn't arrive can go again. But whoever shows an empty seat now wants a second one.
  if (my.card !== undefined && (!my.secret || !t.here.includes(l.seat))) return 'waiting';
  if (!t.here.includes(l.seat)) return 'sit'; return t.here.length === l.size ? 'answer' : 'sitting';
}

export class Guest {
  my: Mine = {}; seen: Seen | null | undefined; gone = false; private at = 0; private since = 0;
  constructor(readonly link: Link, private readonly out: Outside, private readonly tooLong = 30_000) {}
  get verdict() { return verdict(this.link, this.seen, this.my); }
  async start() { this.my = await load(slot(this.link)) ?? {}; }
  /** The look every few seconds. Never two at once, or a slow server's answers would all come too late. */
  async peek(): Promise<void> {
    const now = Date.now(); if (this.since && now - this.since < this.tooLong) return; this.since = now; try { await this.look(); } finally { if (this.since === now) this.since = 0; }
  }
  async look(): Promise<Seen | null> {
    const l = this.link, now = ++this.at, stored = await load(slot(l)) ?? {}, got = await this.out.work<Seen | null>({ do: 'look', link: l, secret: stored.secret, card: stored.card }); if (this.gone || now < this.at) return got;
    const fresh = await load(slot(l)) ?? {}; if (fresh.secret !== stored.secret || fresh.card !== stored.card) return got; this.my = fresh; // another tab went on meanwhile, so what we asked is old. The next look sorts it out
    // The first number this browser saw is the one people compared. Another one later means that somebody swapped keys.
    // It stays until the end: the face down cards are in it, so nobody can swap theirs after the numbers were read out.
    if (got?.code) { const { code } = got; if (this.my.secret && !got.answered.includes(l.seat)) this.my = await change(slot(l), (old) => old.secret && !old.number ? { ...old, number: code } : old); if (this.my.number && this.my.number !== code) got.changed = true; }
    // Our own card is on the chain, so the key goes. The card and the number stay: they're no secret, and we need them to check the result.
    if (got?.myCard && this.my.secret && this.my.card !== undefined) this.my = await change(slot(l), ({ card, number }) => ({ ...(card !== undefined && { card }), ...(number && { number }) }));
    if (this.gone) return got; this.seen = got; this.out.draw?.(); return got;
  }
  /** `objects` only counts the first time somebody sits down. After that it's always the card they picked then. */
  async act(what: 'sit' | 'answer', objects: boolean, say: (text: string) => void): Promise<void> {
    const l = this.link; const said = objects ? 'no' as const : 'fine' as const;
    // Written down before anything leaves. Sending the other one after a "didn't work" would show the server both, and that somebody changed their mind.
    this.my = await change(slot(l), (old) => { if (what === 'answer') return old; if (old.card !== undefined) throw new Error('Your card is in already.'); if (old.said && old.said !== said) throw new Error('You already picked the other card, maybe in another tab.'); return old.secret ? old : { ...old, secret: dice(), said }; });
    const { secret, number } = this.my; if (!secret) throw new Error('You already answered in another tab.');
    await through(this.out, async () => {
      const made = await this.out.work<Made>({ do: what, link: l, secret, objects: this.my.said === 'no', shown: number ?? '' });
      if (what === 'answer') this.my = await change(slot(l), (old) => { if (!old.secret) throw new Error('You already answered in another tab.'); if (old.card !== undefined && old.card !== made.card) throw new Error('This is not the card you sat down with.'); return { ...old, card: made.card! }; }); return made;
    }, async () => { const t = await this.look(); return !!(what === 'sit' ? t?.here : t?.answered)?.includes(l.seat); }, say);
  }
}

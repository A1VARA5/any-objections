// What one look at the table says. The worker runs this in the browser, and the tests run it against a server that lies.
import { code, mine, numbered, proven, unreal, table, written, type Ledger, type Point } from '../../contract/index';
import type { Link } from './link';

export type Seen = { size: number; here: number[]; answered: number[]; fine?: boolean; code?: string; result?: string; changed?: boolean; myKey?: boolean; myCard?: boolean; falseTable?: boolean; madeUp?: boolean; madeUpCards?: number[] };
export type Number = (what: 'number' | 'result', of: Point[]) => string;
/** Making a number takes a moment, so the same points are only done once. */
export function numbers(room: () => Uint8Array, stretch?: number): Number {
  const done = new Map<string, string>();
  return (what, of) => { const r = room(), id = `${r.join()}${what}${of.map(written).join()}`; if (!done.has(id)) done.set(id, code(r, of, stretch, what)); return done.get(id)!; };
}
export function see(l: Ledger, room: Uint8Array, { seat, size, ends }: Link, home: Uint8Array, my: { secret?: Uint8Array; card?: string }, number: Number): Seen | null {
  const t = table(l, room); if (!t) return null;
  // How many seats there are and when it ends comes from the link. A table with fewer could show a result that never had this person's card in it.
  // And a card without a person can't be real either.
  if (t.size !== size || t.ends !== BigInt(ends) || t.answered.some((i) => !t.here.includes(i))) return { size, here: [], answered: [], falseTable: true };
  const own = mine(l, room, home, seat, my), { keys, down, cards, fine, ends: _, ...rest } = t, seen: Seen = { ...rest, ...(own.key !== undefined && { myKey: own.key }), ...(own.card !== undefined && { myCard: own.card }) };
  if (own.key !== false && !proven(l, room, home)) return { ...seen, madeUp: true };
  if (t.here.length < t.size || own.key === false) return seen;
  // Only down here, after every check, there can be a result.
  const all = { ...seen, code: number('number', numbered(t)) }, bad = cards && own.card !== false ? unreal(l, room, home, t) : [];
  return bad.length ? { ...all, madeUpCards: bad } : { ...all, ...(cards && own.card !== false && { fine: fine!, result: number('result', [...keys, ...down, ...cards]) }) };
}

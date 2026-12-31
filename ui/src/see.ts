// What one look at the table says. The worker runs this in the browser, and the tests run it against a server that lies.
import { code, mine, table, written, type Ledger, type Point } from '../../contract/index';
import type { Link } from './link';

export type Seen = { size: number; here: number[]; answered: number[]; fine?: boolean; code?: string; result?: string; changed?: boolean; myKey?: boolean; myCard?: boolean; falseSize?: boolean };
export type Number = (what: 'number' | 'result', of: Point[]) => string;
/** Making a number takes a moment, so the same points are only done once. */
export function numbers(room: () => Uint8Array, stretch?: number): Number {
  const done = new Map<string, string>();
  return (what, of) => { const r = room(), id = `${r.join()}${what}${of.map(written).join()}`; if (!done.has(id)) done.set(id, code(r, of, stretch, what)); return done.get(id)!; };
}
export function see(l: Ledger, room: Uint8Array, { seat, size }: Link, home: Uint8Array, my: { secret?: Uint8Array; card?: string }, number: Number): Seen | null {
  const t = table(l, room); if (!t) return null;
  // How many seats there are comes from the link. A table with fewer could show a result that never had this person's card in it.
  if (t.size !== size) return { size, here: [], answered: [], falseSize: true };
  const own = mine(l, room, home, seat, my), { keys, cards, ...rest } = t, seen: Seen = { ...rest, ...(own.key !== undefined && { myKey: own.key }), ...(own.card !== undefined && { myCard: own.card }) };
  if (t.here.length < t.size || own.key === false) return seen;
  return { ...seen, code: number('number', keys), ...(cards && own.card !== false && { result: number('result', [...keys, ...cards]) }) };
}

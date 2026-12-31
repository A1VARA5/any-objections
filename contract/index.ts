// What the page and the tests need to know about a room.
import { CompactTypeBytes, ecAdd, ecMul, ecMulGenerator, ecNeg, persistentHash } from '@midnight-ntwrk/compact-runtime';
import { pureCircuits, type Ledger } from './managed/any-objections/contract/index.js';
export * from './managed/any-objections/contract/index.js';
/** `shown`: the number this person compared with the others, and the room it belongs to. Only needed for an answer. */
export type Me = { ticket: Uint8Array; secret: Uint8Array; objects: boolean; shown?: { room: Uint8Array; code: string } };
export type Point = { x: bigint; y: bigint };
type Context = { privateState: Me; ledger: Ledger };
export const CHANGED = 'The number changed. Don\'t answer, and tell your group.';
export const witnesses = {
  ticket: ({ privateState: p }: Context): [Me, Uint8Array] => [p, p.ticket],
  // This runs on the very keys the answer is made from. The server is asked again for every call, and could give other keys than the ones people compared.
  secret: ({ privateState: p, ledger: l }: Context): [Me, Uint8Array] => {
    if (p.shown && code(p.shown.room, table(l, p.shown.room)?.keys ?? []) !== p.shown.code) throw new Error(CHANGED);
    return [p, p.secret];
  },
  objects: ({ privateState: p }: Context): [Me, boolean] => [p, p.objects],
};
const B32 = new CompactTypeBytes(32);
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

/** Any length of bytes to 32, one block after the other, with the length in front. */
export function digest(what: string, data: Uint8Array): Uint8Array {
  const all = new Uint8Array(Math.ceil((data.length + 64) / 32) * 32); all.set(new TextEncoder().encode(what)); new DataView(all.buffer).setUint32(60, data.length); all.set(data, 64);
  let h = new Uint8Array(32); const two = { alignment: () => B32.alignment().concat(B32.alignment()), toValue: ([a, b]: Uint8Array[]) => B32.toValue(a!).concat(B32.toValue(b!)), fromValue: () => { throw new Error('only one way'); } };
  for (let i = 0; i < all.length; i += 32) h = persistentHash(two as never, [h, all.slice(i, i + 32)] as never) as Uint8Array<ArrayBuffer>;
  return h;
}
/** The plan is in the room's name. Two people in the same room have read the same words, or the names would differ. */
export const roomId = (plan: string, size: number, salt: Uint8Array): Uint8Array => digest('any-objections:room[v1]', new Uint8Array([size, ...salt, ...new TextEncoder().encode(plan)]));
export const tickets = (codes: Uint8Array[]): bigint[] => Array.from({ length: 8 }, (_, i) => (codes[i] ? pureCircuits.ticketHash(codes[i]!) : 0n));

/**
 * How often the number is mixed again, and how long it is. If everybody gets made up keys, a table of three needs about 10^(2/3 of the digits)
 * tries each until all numbers fit. With 16 digits that's 4 * 10^15 hashes. 12 digits and 20,000 rounds were too few.
 */
const STRETCH = 100_000, DIGITS = 16;
/** The same number for everybody who was given the same keys. Whoever runs the server could hand one person keys of their own, and then read that person's answer. */
export function code(room: Uint8Array, keys: Point[], stretch = STRETCH, what: 'number' | 'result' = 'number'): string {
  let h = digest(`any-objections:${what}[v1]`, new TextEncoder().encode([room.join(), ...keys.map((k) => `${k.x},${k.y}`)].join(';')));
  for (let i = 0; i < stretch; i++) h = persistentHash(B32, h) as Uint8Array<ArrayBuffer>;
  return (new DataView(h.buffer, h.byteOffset).getBigUint64(0) % 10n ** BigInt(DIGITS)).toString().padStart(DIGITS, '0').replace(/(....)(?=.)/g, '$1 ');
}

export type Table = { size: number; here: number[]; answered: number[]; keys: Point[]; fine?: boolean; cards?: Point[] };
/** What anybody can see about a room, or undefined when there is none. */
export function table(l: Ledger, room: Uint8Array): Table | undefined {
  if (!l.rooms.member(room)) return undefined;
  const size = Number(l.rooms.lookup(room).size), seats = Array.from({ length: size }, (_, i) => i), keys = l.keys.lookup(room), answers = l.answers.lookup(room);
  const here = seats.filter((i) => keys.member(BigInt(i))), answered = seats.filter((i) => answers.member(BigInt(i)));
  const t: Table = { size, here, answered, keys: here.map((i) => keys.lookup(BigInt(i))) };
  if (answered.length === size) t.cards = answered.map((i) => answers.lookup(BigInt(i)));
  if (t.cards) t.fine = same(t.cards.reduce((a, b) => ecAdd(a as never, b as never) as Point), ecMulGenerator(0n as never) as Point);
  return t;
}

/** The card this person puts down, worked out here. Everybody sees it on the chain, and only the secret says what's on it. */
export function cardOf(keys: Point[], seat: number, secret: Uint8Array, objects: boolean, room: Uint8Array, home: Uint8Array): Point {
  if (objects) return ecMulGenerator(pureCircuits.objectionScalar(secret, room, home)) as Point;
  const sum = keys.reduce((all, k, i) => i === seat ? all : ecAdd(all, (i < seat ? k : ecNeg(k as never)) as never), ecMulGenerator(0n as never));
  return ecMul(sum, pureCircuits.keyScalar(secret, room, home)) as Point;
}
export const written = (p: Point): string => `${p.x},${p.y}`;
/**
 * The server can show everybody the same lie, and then all numbers agree. So every page looks for its own key and its own card.
 * With one key swapped, that person's page speaks up before anybody reads out a number. Undefined: nothing to compare yet.
 */
export function mine(l: Ledger, room: Uint8Array, home: Uint8Array, seat: number, my: { secret?: Uint8Array; card?: string }): { key?: boolean; card?: boolean } {
  if (!l.rooms.member(room)) return {};
  const at = BigInt(seat), keys = l.keys.lookup(room), answers = l.answers.lookup(room);
  return {
    ...(my.secret && keys.member(at) && { key: same(keys.lookup(at), ecMulGenerator(pureCircuits.keyScalar(my.secret, room, home)) as Point) }),
    // The card is written down before it leaves. So with my key here and no card, somebody made this one up.
    ...((my.card !== undefined || my.secret) && answers.member(at) && { card: written(answers.lookup(at)) === my.card }),
  };
}

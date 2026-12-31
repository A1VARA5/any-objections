// What the page and the tests need to know about a room.
import { CompactTypeBytes, CompactTypeField, CompactTypeVector, ecAdd, ecMul, ecMulGenerator, ecNeg, jubjubSchnorrSign, persistentHash, type JubjubSchnorrSignature } from '@midnight-ntwrk/compact-runtime';
import { pureCircuits, type CardProof, type Ledger } from './managed/any-objections/contract/index.js';
export * from './managed/any-objections/contract/index.js';
/**
 * `shown`: the number this person compared with the others, and the room it belongs to. Only needed for an answer.
 * `keys` and `card` get filled in while the answer is made: the very keys it was made from, and the card that came out.
 */
export type Me = { ticket: Uint8Array; secret: Uint8Array; objects: boolean; shown?: { room: Uint8Array; home: Uint8Array; code: string; keys?: Point[]; card?: string } };
export type Point = { x: bigint; y: bigint };
type Context = { privateState: Me; ledger: Ledger };
export const CHANGED = 'The number changed. Don\'t answer, and tell your group.';
export const witnesses = {
  ticket: ({ privateState: p }: Context): [Me, Uint8Array] => [p, p.ticket],
  // This runs on the very keys the answer is made from. The server is asked again for every call, and could give other keys than the ones people compared.
  secret: ({ privateState: p, ledger: l }: Context): [Me, Uint8Array] => {
    if (p.shown) { const t = table(l, p.shown.room), keys = t?.keys ?? []; if (!t || code(p.shown.room, numbered(t)) !== p.shown.code || !proven(l, p.shown.room, p.shown.home)) throw new Error(CHANGED); p.shown.keys = keys; }
    return [p, p.secret];
  },
  objects: ({ privateState: p }: Context): [Me, boolean] => [p, p.objects],
  cardProof: ({ privateState: p }: Context, ...a: [Uint8Array, Uint8Array, bigint, Point, Point, Point, Point, bigint, bigint, bigint]): [Me, CardProof] => [p, proveCard(p.objects, ...a)],
  keyProof: ({ privateState: p }: Context, mark: bigint, x: bigint): [Me, JubjubSchnorrSignature] => [p, jubjubSchnorrSign(MARK, [mark], x)],
};
const B32 = new CompactTypeBytes(32), MARK = new CompactTypeVector(1, CompactTypeField);
const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

/** Any length of bytes to 32, one block after the other, with the length in front. */
export function digest(what: string, data: Uint8Array): Uint8Array {
  const all = new Uint8Array(Math.ceil((data.length + 64) / 32) * 32); all.set(new TextEncoder().encode(what)); new DataView(all.buffer).setUint32(60, data.length); all.set(data, 64);
  let h = new Uint8Array(32); const two = { alignment: () => B32.alignment().concat(B32.alignment()), toValue: ([a, b]: Uint8Array[]) => B32.toValue(a!).concat(B32.toValue(b!)), fromValue: () => { throw new Error('only one way'); } };
  for (let i = 0; i < all.length; i += 32) h = persistentHash(two as never, [h, all.slice(i, i + 32)] as never) as Uint8Array<ArrayBuffer>;
  return h;
}
/** SHA-256 of a whole file, also on a plain http address where browsers have none. */
export const fingerprint = (file: Uint8Array): string => Array.from(persistentHash(new CompactTypeBytes(file.length), file), (x) => x.toString(16).padStart(2, '0')).join('');
/** The plan and the end are in the room's name. Two people in the same room have read the same words, or the names would differ. */
export const roomId = (plan: string, size: number, ends: bigint, salt: Uint8Array): Uint8Array => digest('any-objections:room[v1]', new Uint8Array([size, ...new Uint8Array(new BigUint64Array([ends]).buffer), ...salt, ...new TextEncoder().encode(plan)]));
export const tickets = (codes: Uint8Array[]): bigint[] => Array.from({ length: 8 }, (_, i) => (codes[i] ? pureCircuits.ticketHash(codes[i]!) : 0n));

/**
 * How often the number is mixed again, and how long it is. The worst case is one guest who helps the server and reads out whatever is needed. Then only two
 * other numbers have to match, and that takes about 10^(half the digits) tries for each. With 24 digits that's 2 * 10^17 hashes, a few months on a fast graphics card,
 * and a table is open for eight days at most. 16 digits would have taken minutes. More than one card makes it faster, so this is not for things somebody would pay for.
 */
const STRETCH = 100_000, DIGITS = 24;
/** The same number for everybody who was given the same keys and face down cards. Whoever runs the server could hand one person keys of their own, and then read that person's answer. */
export function code(room: Uint8Array, keys: Point[], stretch = STRETCH, what: 'number' | 'result' = 'number'): string {
  let h = digest(`any-objections:${what}[v1]`, new TextEncoder().encode([room.join(), ...keys.map((k) => `${k.x},${k.y}`)].join(';')));
  for (let i = 0; i < stretch; i++) h = persistentHash(B32, h) as Uint8Array<ArrayBuffer>;
  const v = new DataView(h.buffer, h.byteOffset);
  return (((v.getBigUint64(0) << 64n) | v.getBigUint64(8)) % 10n ** BigInt(DIGITS)).toString().padStart(DIGITS, '0').replace(/(....)(?=.)/g, '$1 ');
}

export type Table = { size: number; ends: bigint; here: number[]; answered: number[]; keys: Point[]; down: Point[]; fine?: boolean; cards?: Point[] };
/** What the number is made from: every key and every card that lies face down. Once everybody has the same number, nobody can swap either of them without the page noticing. */
export const numbered = (t: Pick<Table, 'keys' | 'down'>): Point[] => [...t.keys, ...t.down];
/** What anybody can see about a room, or undefined when there is none. */
export function table(l: Ledger, room: Uint8Array): Table | undefined {
  if (!l.rooms.member(room)) return undefined;
  const { size: n, ends } = l.rooms.lookup(room), size = Number(n), seats = Array.from({ length: size }, (_, i) => i), keys = l.keys.lookup(room), answers = l.answers.lookup(room), hidden = l.hidden.lookup(room);
  const here = seats.filter((i) => keys.member(BigInt(i))), answered = seats.filter((i) => answers.member(BigInt(i)));
  const t: Table = { size, ends, here, answered, keys: here.map((i) => keys.lookup(BigInt(i))), down: here.map((i) => hidden.lookup(BigInt(i))) };
  if (answered.length === size && here.length === size) t.cards = answered.map((i) => answers.lookup(BigInt(i)));
  if (t.cards) t.fine = same(t.cards.reduce((a, b) => ecAdd(a as never, b as never) as Point), ecMulGenerator(0n as never) as Point);
  return t;
}

const checked = new Set<string>(); // a proof that was right stays right, and the page looks every few seconds
/** Did somebody prove every key at this table? The server could show one that nobody has the secret of, and use it to read a card. */
export function proven(l: Ledger, room: Uint8Array, home: Uint8Array): boolean {
  const keys = l.keys.lookup(room), proofs = l.proofs.lookup(room), seats = Array.from({ length: Number(l.rooms.lookup(room).size) }, (_, i) => BigInt(i)).filter((i) => keys.member(i));
  return seats.every((i) => {
    if (!proofs.member(i)) return false; const key = keys.lookup(i), proof = proofs.lookup(i), all = [room.join(), home.join(), i, key.x, key.y, proof.announcement.x, proof.announcement.y, proof.response].join();
    return checked.has(all) || (pureCircuits.knows(room, home, i, key, proof) && !!checked.add(all));
  });
}

export const baseOf = (keys: Point[], seat: number): Point => keys.reduce((all, k, i) => i === seat ? all : ecAdd(all as never, (i < seat ? k : ecNeg(k as never)) as never) as Point, ecMulGenerator(0n as never) as Point);
const ORDER = 6554484396890773809930967563523245729705921265872317281365359162392183254199n; // how many points the curve has
const random = () => crypto.getRandomValues(new Uint8Array(64)).reduce((n, b) => n * 256n + BigInt(b), 0n) % ORDER, mod = (n: bigint) => ((n % ORDER) + ORDER) % ORDER;
const times = (p: Point | undefined, n: bigint) => (p ? ecMul(p as never, n as never) : ecMulGenerator(n as never)) as Point, less = (a: Point, b: Point) => ecAdd(a as never, ecNeg(b as never)) as Point;
let second: Point | undefined, third: Point | undefined;
/** For both answers the points that have to come out of a proof: first the ones for "fine by me", then for "I object". */
function claims(key: Point, base: Point, card: Point, down: Point): [Point | undefined, Point][][] {
  second ??= pureCircuits.secondPoint(); third ??= pureCircuits.thirdPoint(); const against = less(less(down, third), card);
  return [[[undefined, key], [base, card], [second, down]], [[undefined, key], [undefined, card], [second, against]]];
}
/** Works them out from the numbers in a proof. `s` belongs to the three claims, `c` is that half's share of the hash. */
const back = (of: [Point | undefined, Point][], s: bigint[], c: bigint) => of.map(([from, to], i) => less(times(from, s[i]!), times(to, c)));
/**
 * "I know this key's secret, and either the card is that secret times the base and I put down a yes, or I know the card's number and I put down a no with that very card in it."
 * The usual way to prove one of two things (Cramer, Damgard and Schoenmakers, 1994): the true half is done properly, the other one is worked out backwards,
 * and together they have to fit one hash. All the points get worked out for both answers, so it takes the same time.
 */
export function proveCard(no: boolean, room: Uint8Array, home: Uint8Array, seat: bigint, key: Point, base: Point, card: Point, down: Point, x: bigint, y: bigint, d: bigint): CardProof {
  const both = claims(key, base, card, down), same = <T,>(a: T[]) => [[a[0]!, a[0]!, a[2]!], a], k = same([random(), random(), random()]), c = random(), s = same([random(), random(), random()]), real = both.map((of, h) => of.map(([from], i) => times(from, k[h]![i]!))), made = both.map((of, h) => back(of, s[h]!, c));
  const first = [[...real[0]!, ...made[1]!], [...made[0]!, ...real[1]!]][Number(no)]!, rest = mod(pureCircuits.cardMark(room, home, seat, [key, base, card, down, ...first] as never) - c), know = [[x, x, d], [x, y, d]][Number(no)]!, end = k[Number(no)]!.map((n, i) => mod(n + rest * know[i]!));
  const [q, l] = [[{ c: rest, s: end }, { c, s: s[1]! }], [{ c, s: s[0]! }, { c: rest, s: end }]][Number(no)]!;
  // A yes has the key's secret in its first two claims, so one number has to do for both.
  return { quietC: q!.c, quietX: q!.s[0]!, quietD: q!.s[2]!, loudC: l!.c, loudX: l!.s[0]!, loudY: l!.s[1]!, loudD: l!.s[2]! };
}
export function isReal(room: Uint8Array, home: Uint8Array, seat: bigint, key: Point, base: Point, card: Point, down: Point, p: CardProof): boolean {
  if (Object.values(p).some((n) => n < 0n || n >= ORDER)) return false;
  const [yes, no] = claims(key, base, card, down), first = [...back(yes!, [p.quietX, p.quietX, p.quietD], p.quietC), ...back(no!, [p.loudX, p.loudY, p.loudD], p.loudC)];
  return mod(p.quietC + p.loudC) === mod(pureCircuits.cardMark(room, home, seat, [key, base, card, down, ...first] as never));
}
/** The seats whose card isn't the one that was put face down there. Empty at an honest table. */
export function unreal(l: Ledger, room: Uint8Array, home: Uint8Array, { keys, down, cards = [] }: Table): number[] {
  const proofs = l.real.lookup(room);
  return cards.flatMap((card, i) => {
    if (!proofs.member(BigInt(i))) return [i]; const p = proofs.lookup(BigInt(i)), all = ['card', room.join(), home.join(), i, ...keys.map(written), written(card), written(down[i]!), ...Object.values(p)].join();
    return checked.has(all) || (isReal(room, home, BigInt(i), keys[i]!, baseOf(keys, i), card, down[i]!, p) && !!checked.add(all)) ? [] : [i];
  });
}
/** The card this person puts down, worked out here. Everybody sees it on the chain, and only the secret says what's on it. */
export function cardOf(keys: Point[], seat: number, secret: Uint8Array, objects: boolean, room: Uint8Array, home: Uint8Array): Point {
  // Both every time. With only the one that's needed a "no" took a tenth of the time, and the server could see that on the clock.
  const both = [ecMul(baseOf(keys, seat) as never, pureCircuits.keyScalar(secret, room, home)), ecMulGenerator(pureCircuits.objectionScalar(secret, room, home))];
  return both[Number(objects)] as Point;
}
const made = new Map<string, { key: string; down: string[] }>(); // the page looks every few seconds, always for the same person
export const written = (p: Point): string => `${p.x},${p.y}`;
/**
 * The server can show everybody the same lie, and then all numbers agree. So every page looks for its own key, its own face down card and its own answer.
 * With one key swapped, that person's page speaks up before anybody reads out a number. Undefined: nothing to compare yet.
 */
export function mine(l: Ledger, room: Uint8Array, home: Uint8Array, seat: number, my: { secret?: Uint8Array; card?: string }): { key?: boolean; card?: boolean } {
  if (!l.rooms.member(room)) return {};
  const at = BigInt(seat), keys = l.keys.lookup(room), answers = l.answers.lookup(room), hidden = l.hidden.lookup(room);
  // The card lying face down has to be one of the two this secret can make. Which one is checked while the answer is made.
  const own = (s: Uint8Array) => {
    const id = [room.join(), home.join(), s.join()].join(';'); let one = made.get(id); if (!one) made.set(id, one = { key: written(ecMulGenerator(pureCircuits.keyScalar(s, room, home)) as Point), down: [true, false].map((no) => written(pureCircuits.faceDown(s, room, home, no))) });
    return written(keys.lookup(at)) === one.key && hidden.member(at) && one.down.includes(written(hidden.lookup(at)));
  };
  return {
    ...(my.secret && keys.member(at) && { key: own(my.secret) }),
    // The card is written down before it leaves. So with my key here and no card, somebody made this one up.
    ...((my.card !== undefined || my.secret) && answers.member(at) && { card: written(answers.lookup(at)) === my.card }),
  };
}

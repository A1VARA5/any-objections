// A person's link: which seat, the code for it, and the plan. All of it sits after the #, and a browser never sends that part to a server.
export type Link = { size: number; seat: number; ticket: string; salt: string; plan: string };
export const LONGEST_PLAN = 140;
export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const raw = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
export const dice = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const write = (l: Link) => `#${l.size}.${l.seat + 1}.${l.ticket}.${l.salt}.${encodeURIComponent(l.plan)}`;
export function read(hash: string): Link | undefined {
  const m = /^#([3-8])\.([1-8])\.([0-9a-f]{64})\.([0-9a-f]{64})\.(.+)$/.exec(hash); if (!m) return undefined;
  let plan: string; try { plan = decodeURIComponent(m[5]!); } catch { return undefined; }
  const l = { size: Number(m[1]), seat: Number(m[2]) - 1, ticket: m[3]!, salt: m[4]!, plan }; return l.seat < l.size && [...plan].length <= LONGEST_PLAN ? l : undefined;
}

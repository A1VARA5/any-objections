// A person's link: which seat, the code for it, until when, and the plan. All of it sits after the #, and a browser never sends that part to a server.
export type Link = { size: number; seat: number; ticket: string; salt: string; ends: number; plan: string };
/** In seconds, and always a full ten minutes. To the second it would tell everybody how this phone's clock runs. */
export const endIn = (hours: number, now = Date.now()) => Math.ceil((now / 1000 + hours * 3600) / 600) * 600;
export const LONGEST_PLAN = 140;
export const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const raw = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
export const dice = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const write = (l: Link) => `#${l.size}.${l.seat + 1}.${l.ticket}.${l.salt}.${l.ends}.${encodeURIComponent(l.plan)}`;
export function read(hash: string): Link | undefined {
  const m = /^#([3-8])\.([1-8])\.([0-9a-f]{64})\.([0-9a-f]{64})\.(\d{10})\.(.+)$/.exec(hash); if (!m) return undefined;
  let plan: string; try { plan = decodeURIComponent(m[6]!); } catch { return undefined; }
  const l = { size: Number(m[1]), seat: Number(m[2]) - 1, ticket: m[3]!, salt: m[4]!, ends: Number(m[5]), plan }; return l.seat < l.size && [...plan].length <= LONGEST_PLAN ? l : undefined;
}

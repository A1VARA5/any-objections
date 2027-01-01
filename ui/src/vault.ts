// Where a card and the key to it wait between sitting down and the result. Never in plain text: it's locked with a key the browser won't hand out, not even to this page.
// That stops somebody who reads or copies what this page has stored. It doesn't stop somebody who can use this browser while the page is open.
// Without a safe connection (http on your own Wi-Fi) browsers can't lock things. Then it stays in memory, and closing the page loses the seat.
export type Mine = { secret?: string; number?: string; said?: 'fine' | 'no'; card?: string };
type Row = { key: CryptoKey; iv: Uint8Array<ArrayBuffer>; locked: ArrayBuffer; when: number };
const OLD = 9 * 86_400_000, memory = new Map<string, Mine>();
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let opened: Promise<IDBDatabase | undefined> | undefined;
const db = () => opened ??= (async () => {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) return undefined;
  try { const r = indexedDB.open('any-objections', 1); r.onupgradeneeded = () => { r.result.createObjectStore('mine'); }; return await done(r); }
  catch (e) { console.info('this browser stores nothing for us:', String(e)); return undefined; }
})();
const store = (d: IDBDatabase, mode: IDBTransactionMode) => d.transaction('mine', mode).objectStore('mine');
/** Does the seat survive closing the page? */
export const lasts = async () => !!await db();
export async function load(slot: string): Promise<Mine | undefined> {
  const d = await db(); if (!d) return memory.get(slot);
  const row = await done(store(d, 'readonly').get(slot)) as Row | undefined; if (!row) return undefined;
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv }, row.key, row.locked))) as Mine;
}
async function save(slot: string, mine: Mine): Promise<void> {
  const d = await db(); if (!d) { memory.set(slot, mine); return; }
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
  const row = { key, iv, locked: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(mine))), when: Date.now() } satisfies Row; // locked first: Firefox and Safari close a transaction that has to wait
  const s = store(d, 'readwrite'), t = s.transaction; s.put(row, slot);
  // Wait for the whole transaction. On a full disk the put itself works and is taken back a moment later, and then nothing may be sent.
  await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = () => no(new Error("This browser couldn't save it, so nothing was sent. Is the disk full?")); });
}
/** One tab at a time, and always from what is stored now. Two tabs with the same link must not make two keys, or send two different cards. */
export async function change(slot: string, how: (old: Mine) => Mine): Promise<Mine> {
  const job = async () => { const old = await load(slot) ?? {}, next = how(old); if (next !== old) await save(slot, next); return next; };
  return await db() ? navigator.locks.request(slot, job) : job(); // without a safe connection there are no locks, and nothing that two tabs share
}
/** Tables nobody finished. The longest one is open for eight days. */
export async function tidy(): Promise<void> {
  const d = await db(); if (!d) return; const s = store(d, 'readwrite'), [rows, names] = await Promise.all([done(s.getAll()), done(s.getAllKeys())]);
  await Promise.all(names.filter((_, i) => Date.now() - (rows[i] as Row).when > OLD).map((n) => done(store(d, 'readwrite').delete(n))));
}

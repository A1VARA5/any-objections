/// <reference lib="dom" />
// Five people, five browsers, one real chain. Nobody has a wallet, and every answer is locked inside the page.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { startWallet, type MidnightWalletProvider } from '@midnightntwrk/mnkit-wallet';
import { Transaction } from '@midnightntwrk/midnight-js-protocol/v9';
import pino from 'pino';
import { chromium, firefox, webkit, type Browser, type Page } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { getConfig } from '../config.js';
import { deployRooms } from '../deploy.js';
import { Limits } from '../server/rules.js';
import { createSite } from '../server/site.js';

// @ts-expect-error the indexer client looks for a browser WebSocket
globalThis.WebSocket = WebSocket;
/** Every browser has its own idea of what's allowed. SITE_BROWSER picks which one runs this: chromium, firefox or webkit, the engine in Safari. */
const NAME = (process.env['SITE_BROWSER'] ?? 'chromium') as 'chromium' | 'firefox' | 'webkit', ENGINE = { chromium, firefox, webkit }[NAME];
/** What these two say about every page, and nothing is wrong. Firefox straightens some letters of the font. WebKit explains why the page isn't "cross-origin isolated", which it doesn't need. */
const NOISE = { chromium: /^$/, firefox: /downloadable font: glyf: Glyph bbox was incorrect/, webkit: /not cross-origin isolated because/ }[NAME];
/** Pages that have their picture taken. Playwright adds a little stylesheet for that, and WebKit says it refused it. */
const posing = new Set<Page>(), pose = (p: Page, text: string) => NAME === 'webkit' && posing.has(p) && text.startsWith('Refused to apply a stylesheet because its hash');
const SHOTS = 'test-output', HAS = existsSync(process.env['PLAYWRIGHT_BROWSERS_PATH'] ?? ''), config = getConfig(), t0 = Date.now(), log = (s: string) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s  ${s}`);
/** The way a phone on the same Wi-Fi gets here. Browsers switch things off on such an address, for example the clipboard and parts of `crypto`. */
const lan = Object.values(networkInterfaces()).flat().find((a) => a?.family === 'IPv4' && !a.internal)?.address ?? '127.0.0.1';
describe.skipIf(!HAS && !process.env['REQUIRE_BROWSER'])('Any objections?', () => {
  let wallet: MidnightWalletProvider, server: Server, browser: Browser, url: string; const complaints: string[] = [], pages: Page[] = [], heard: string[] = [];
  async function person(phone: boolean): Promise<Page> {
    const c = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, reducedMotion: 'reduce' }), p = await c.newPage();
    // The page never shows its secret to anybody. The test listens to what goes to the page's own worker, to look for it everywhere else.
    await c.addInitScript(() => { const w = window as unknown as { heard: string[] }, post = Worker.prototype.postMessage; w.heard = []; Worker.prototype.postMessage = function (this: Worker, m: { secret?: string }) { if (m.secret) w.heard.push(m.secret); return post.call(this, m); } as never; });
    p.on('console', (m) => { // On a plain http address the browser says that this one header does nothing there, and Midnight.js that nothing is encrypted. Both true.
      if (['error', 'warning'].includes(m.type()) && !/^The Cross-Origin-Opener-Policy header has been ignored|^midnight-js: indexer .* uses unencrypted (http|ws):.*non-loopback/.test(m.text()) && !NOISE.test(m.text()) && !pose(p, m.text())) complaints.push(m.text()); });
    if (NAME === 'firefox') p.on('response', (r) => { if (r.status() >= 400) complaints.push(`status of ${r.status()}: ${r.url()}`); }); // the others write this in the console themselves
    p.on('pageerror', (e) => complaints.push(String(e))); p.on('request', (r) => heard.push(r.url() + (r.postData() ?? ''))); p.setDefaultTimeout(90_000); pages.push(p); return p;
  }
  /** What this browser has stored for the page, opened with the key that lies next to it. `change` puts another number in. Undefined on plain http, there's nothing. */
  const stored = (p: Page, change?: string) => p.evaluate(async (number) => {
    if (!isSecureContext) return undefined; const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const d = await done(indexedDB.open('any-objections')), s = () => d.transaction('mine', 'readwrite').objectStore('mine'), names = await done(s().getAllKeys()), row = await done(s().get(names[0]!)), how = { name: 'AES-GCM', iv: row.iv };
    const mine = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(how, row.key, row.locked))), plain = new TextDecoder('latin1').decode(row.locked), old = mine.number as string;
    if (number) { mine.number = number; row.locked = await crypto.subtle.encrypt(how, row.key, new TextEncoder().encode(JSON.stringify(mine))); await done(s().put(row, names[0]!)); }
    const out = await crypto.subtle.exportKey('raw', row.key).then(() => 'handed out', () => 'refused'); d.close(); return { mine, plain, old, out, rows: names.length };
  }, change);
  const shot = async (p: Page, name: string) => { expect(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(0); posing.add(p); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); await p.evaluate(() => 0); posing.delete(p); };
  beforeAll(async () => {
    mkdirSync(SHOTS, { recursive: true }); const logger = pino({ level: 'warn' });
    wallet = await startWallet(logger, { walletNetworkId: config.networkId, ...config }, { network: 'local', role: 'BOB', faucet: '', syncTimeoutMs: 600_000 });
    const contractAddress = await deployRooms(wallet, config); log('contract is up'); const many = () => new Limits(100_000, 100_000);
    server = createSite({ wallet, config, contractAddress, siteDir: 'ui/dist', logger, limits: { pay: many(), reads: many() } });
    await new Promise<void>((r) => server.listen(0, '0.0.0.0', r)); url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`; browser = await ENGINE.launch(); writeFileSync(`${SHOTS}/address.txt`, contractAddress);
  }, 600_000);
  afterAll(async () => { for (const [i, p] of pages.entries()) await p.screenshot({ path: `${SHOTS}/last-${i}.png` }).catch(() => undefined); if (complaints.length) console.log('The browser said:', complaints.slice(0, 20)); await browser?.close(); server?.close(); await wallet?.stop(); });

  async function round(name: string, plan: string, answers: ('Fine by me' | 'I object')[]) {
    const first = await person(false); await first.goto(url); if (name === 'fine') await shot(first, '1-home');
    await first.getByLabel("What's the plan?").fill(plan); await first.locator('#sizes label').filter({ hasText: String(answers.length) }).click(); await first.getByRole('button', { name: 'Make the links' }).click(); await first.getByText('The table is ready, and open until').waitFor(); log(`${name}: table made`); await shot(first, `${name}-2-links`);
    // The links are copied by hand here: no browser test may read the real clipboard.
    await first.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); });
    const links = [await first.getByRole('link', { name: 'Open your seat' }).getAttribute('href') as string]; for (let i = 2; i <= answers.length; i++) { await first.getByRole('button', { name: `Copy the link for person ${i}` }).click(); links.push(await first.getByLabel(`Link for person ${i}`).inputValue()); }
    const all = await Promise.all(links.map(async (l, i) => { const p = await person(i % 2 === 1); await p.goto(i === 1 ? l.replace('127.0.0.1', lan) : l); if (i === 1) expect(await p.evaluate(() => isSecureContext)).toBe(false); await p.getByText('Pick your card and sit down with it.').waitFor(); return p; })); if (name === 'fine') { await shot(all[1]!, '3-seat-phone'); await shot(all[0]!, '3-seat-desk'); }
    if (name === 'no') { // A full disk: the browser takes the seat and then drops it again. Nothing may leave, because the key to the card would be gone.
      const q = all[0]!, quiet = complaints.length, before = heard.length; await q.evaluate(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...a: [unknown]) { const r = put.apply(this, a); r.addEventListener('success', () => this.transaction.abort()); return r; }; });
      await q.locator('#answer label').filter({ hasText: answers[0]! }).click(); await q.getByRole('button', { name: 'Sit down with this card' }).click(); await q.getByText("couldn't save it, so nothing was sent").waitFor();
      expect(heard.slice(before).filter((h) => h.includes('/api/pay'))).toEqual([]); expect(complaints.splice(quiet)).toEqual([expect.stringContaining("couldn't save it")]); await q.reload(); await q.getByText('Pick your card and sit down with it.').waitFor(); }
    if (name === 'no') { // The server says "that didn't work" while it keeps what was sent. From then on it's this card or none, also after a reload.
      const q = all[0]!, quiet = complaints.length, tab = await q.context().newPage(); let left = 0; await tab.route('**/api/pay', (r) => { left++; return r.abort(); }); await tab.goto(q.url()); await tab.getByRole('button', { name: 'Sit down with this card' }).waitFor(); await q.route('**/api/pay', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Very busy, please try again in a minute"}' }));
      await q.locator('#answer label').filter({ hasText: answers[0]! }).click(); await q.getByRole('button', { name: 'Sit down with this card' }).click(); await q.getByText('Very busy').waitFor(); await q.unroute('**/api/pay');
      // A second tab with the same link that wants to send the other card. It's forced here, the page itself doesn't offer it any more.
      await tab.evaluate(() => { const no = document.querySelector<HTMLInputElement>('#answer input[value=no]')!; no.disabled = false; no.checked = true; document.querySelector<HTMLFormElement>('#answer')!.requestSubmit(); });
      await tab.getByText('You already picked the other card').waitFor(); expect(left).toBe(0); await tab.close();
      expect(complaints.splice(quiet)).toEqual([expect.stringContaining('status of 503'), expect.stringContaining('Very busy')]); // the lie we told, and nothing else.
      await q.reload(); await q.getByText('You already picked this card.').waitFor(); expect(await q.locator('#answer input[value=no]').isDisabled()).toBe(true); expect(await q.locator('#answer input[value=fine]').isChecked()).toBe(true); await shot(q, 'no-3-same-card'); }
    // Another prover file than the page was built with: nothing gets made, nothing gets sent. First only the file, then also the server's own list of what the files should be.
    if (name === 'fine') for (const listToo of [false, true]) {
      const q = all[0]!, quiet = complaints.length, before = heard.length, sha = (b: Buffer) => createHash('sha256').update(b).digest('hex'), was = Buffer.from(await (await fetch(new URL('/managed/any-objections/zkir/sit.bzkir', links[0]!))).arrayBuffer()), now = Buffer.from(was); now[now.length - 1]! ^= 1; let swapped = 0;
      await q.route('**/zkir/sit.bzkir', (r) => r.fulfill({ body: now })); await q.route('**/contract-manifest.json', async (r) => { const list = await (await r.fetch()).text(); if (listToo && list.includes(sha(was))) swapped++; await r.fulfill({ contentType: 'application/json', body: listToo ? list.replaceAll(sha(was), sha(now)) : list }); });
      await q.locator('#answer label').filter({ hasText: answers[0]! }).click(); await q.getByRole('button', { name: 'Sit down with this card' }).click(); await q.getByText('This website sent another file than it was built with').waitFor(); await q.unroute('**/zkir/sit.bzkir'); await q.unroute('**/contract-manifest.json');
      expect(swapped > 0).toBe(listToo); expect(heard.slice(before).filter((h) => h.includes('/api/pay'))).toEqual([]); expect(complaints.splice(quiet)).toEqual([expect.stringMatching(listToo ? /another file than it was built with/ : /IntegrityError/)]); await q.reload(); }
    let t = Date.now(); await Promise.all(all.map(async (p, i) => { await p.locator('#answer label').filter({ hasText: answers[i]! }).click(); await p.getByRole('button', { name: 'Sit down with this card' }).click(); await p.getByText('Read this number out').waitFor({ timeout: 180_000 }); })); log(`${name}: all sit after ${Math.round((Date.now() - t) / 1000)} s`);
    const numbers = await Promise.all(all.map((p) => p.locator('#code').textContent())); expect(new Set(numbers).size).toBe(1); expect(numbers[0]).toMatch(/^\d{4}( \d{4}){5}$/); if (name === 'fine') { await shot(all[1]!, '4-answer-phone'); await shot(all[0]!, '4-answer-desk'); }
    const keys = await Promise.all(all.map((p) => p.evaluate(() => (window as unknown as { heard: string[] }).heard[0]!))); for (const k of keys) expect(k).toMatch(/^[0-9a-f]{64}$/); expect(new Set(keys).size).toBe(answers.length);
    for (const [i, p] of all.entries()) { // The key to the answer lies nowhere in the open.
      expect(await p.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0); const s = await stored(p); if (i === 1) { expect(s).toBeUndefined(); continue; }
      expect(s!.mine.secret).toBe(keys[i]); expect(s!.plain).not.toContain(keys[i]); expect(s!.out).toBe('refused'); expect(s!.rows).toBe(1); }
    if (name === 'no') { // The number this browser saw first is another one: no answer leaves, and the page says why.
      const p = all[2]!, { old } = (await stored(p, '0000 0000 0000 0000'))!; await p.reload();
      await p.getByText("The number changed. Don't answer, and tell your group.").first().waitFor(); expect(await p.getByRole('button', { name: 'put my card in' }).isVisible()).toBe(false);
      await stored(p, old); await p.reload(); await p.getByRole('button', { name: 'put my card in' }).waitFor(); // and the seat is still theirs after two reloads
      // Two days later the table is closed. Whoever opens the link then hears that there's no result, and gets no buttons.
      const late = await all[2]!.context().newPage(); await late.addInitScript(() => { const now = Date.now; Date.now = () => now() + 2 * 86_400_000; }); await late.goto(links[2]!); await late.getByText("Time's up, and this page doesn't see all the cards").waitFor(); expect(await late.getByRole('button', { name: /card/ }).count()).toBe(0); await shot(late, 'no-4-time-is-up'); await late.close(); }
    t = Date.now(); await Promise.all(all.map(async (p) => { await p.getByRole('button', { name: 'put my card in' }).click(); await p.getByText(answers.includes('I object') ? 'Somebody objects' : 'Nobody objects').waitFor({ timeout: 240_000 }); })); log(`${name}: result on every screen after ${Math.round((Date.now() - t) / 1000)} s`);
    await shot(all[1]!, `${name}-5-result-phone`); await shot(all[0]!, `${name}-5-result-desk`);
    const results = await Promise.all(all.map((p) => p.locator('#result').textContent())); expect(new Set(results).size).toBe(1); expect(results[0]).toMatch(/^\d{4}( \d{4}){5}$/); expect(results[0]).not.toBe(numbers[0]);
    for (const [i, p] of all.entries()) if (i !== 1) expect(Object.keys((await stored(p))!.mine)).toEqual(['card', 'number']); // the key to the answer is gone, only what everybody at the table can see is left
    // Nothing the browsers sent has the plan, a ticket or the key to an answer in it.
    // On the wire: every call ends on a full ten minutes, so the time doesn't say whose phone it was.
    const paid = heard.filter((h) => h.includes('/api/pay')).map((h) => Transaction.deserialize('signature', 'proof', 'binding', Uint8Array.from(Buffer.from(JSON.parse(h.slice(h.indexOf('{'))).tx, 'hex')))); expect(paid.length).toBeGreaterThan(answers.length * 2); for (const t of paid) for (const i of t.intents!.values()) expect(i.ttl.getTime() % 600_000).toBe(0);
    const sent = heard.join('\n'); expect(sent).not.toContain(plan); expect(sent).not.toContain(encodeURIComponent(plan)); for (const k of keys) expect(sent).not.toContain(k); for (const l of links) expect(sent).not.toContain(new URL(l).hash.split('.')[2]!);
    await all[2]!.reload(); await all[2]!.getByText(answers.includes('I object') ? 'Somebody objects' : 'Nobody objects').waitFor();
    const again = all[1]!.getByRole('button', { name: 'Change the plan and ask again' });
    if (name === 'fine') expect(await again.isVisible()).toBe(false);
    else { // Somebody who objected can work out whether they were alone, so the page may not say that nobody can.
      await all[1]!.getByText('Somebody who objected can work out if they were the only one.').waitFor(); expect(await all[1]!.getByText('Nobody can see who').count()).toBe(0);
      await again.click(); expect(await all[1]!.getByLabel("What's the plan?").inputValue()).toBe(plan); expect(await all[1]!.locator('input[name=size]:checked').inputValue()).toBe(String(answers.length));
      await all[1]!.getByText('Change the plan, not the people.').waitFor(); expect(new URL(all[1]!.url()).hash).toBe(''); expect(await all[1]!.evaluate(() => document.activeElement?.id)).toBe('plan'); await shot(all[1]!, 'no-6-again-phone');
      await all[1]!.goBack(); await all[1]!.getByText('Somebody objects').waitFor(); }
    for (const p of [first, ...all]) await p.close();
  }
  it('five people, nobody objects', async () => { await round('fine', 'Sam joins the band', ['Fine by me', 'Fine by me', 'Fine by me', 'Fine by me', 'Fine by me']); }, 900_000);
  it('three people, one objects', async () => { await round('no', 'We move practice to 7 on Sunday mornings & skip the café', ['Fine by me', 'I object', 'Fine by me']); expect(complaints).toEqual([]); }, 900_000);
});

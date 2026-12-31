import { dice, endIn, LONGEST_PLAN, read, write, type Link } from './link';
import { Guest, through, why, type Made } from './guest';
import type { Seen } from './see';
import { lasts, tidy } from './vault';
import type { Job, Settings } from './worker';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const put = (id: string, text: string) => { if ($(id).textContent !== text) $(id).textContent = text; }; // the same text again would be read out again
const LOST = 'No connection right now. Try again in a moment.';
let me: Guest | undefined, keeps = true, busy = '';

async function ask<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch((cause: unknown) => { throw new Error(LOST, { cause }); });
  const got = await r.json().catch(() => ({})) as { error?: string }; if (!r.ok) throw new Error(got.error ?? LOST); return got as T;
}
// One worker for the whole visit, loading it is the slow part. It answers in any order, so every job has a number.
let settings: Promise<Settings> | undefined, worker: Promise<Worker> | undefined, n = 0;
const waiting = new Map<number, { ok: (x: any) => void; no: (e: Error) => void }>();
const drop = (e: Error) => { worker = undefined; for (const w of waiting.values()) w.no(e); waiting.clear(); };
const start = () => worker ??= new Promise<Worker>((ok, no) => {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }) => { if (data.ready) return ok(w); const x = waiting.get(data.n); waiting.delete(data.n); if ('error' in data) x?.no(new Error(data.error)); else x?.ok(data.got); };
  w.onerror = (e) => { const x = new Error(e.message || 'Your browser could not start the part that keeps your answer secret'); w.terminate(); no(x); drop(x); };
});
const LONGEST = 5 * 60_000;
async function work<T>(job: Record<string, unknown>): Promise<T> {
  settings ??= ask<Settings>('/api/settings').catch((e: unknown) => { settings = undefined; throw e; });
  const s = await settings, w = await start(), id = ++n;
  return new Promise<T>((ok, no) => {
    const t = setTimeout(() => { waiting.delete(id); no(new Error('This took too long on this device')); }, LONGEST);
    waiting.set(id, { ok: (x) => { clearTimeout(t); ok(x); }, no: (e) => { clearTimeout(t); no(e); } }); w.postMessage({ ...job, n: id, settings: s } as Job);
  });
}

/** In this person's own time. */
const when = (ends: number) => new Date(ends * 1000).toLocaleString(undefined, { weekday: 'long', hour: '2-digit', minute: '2-digit' });
const short = (e: unknown) => { const m = why(e); if (m.includes('The number changed')) return 'The number changed. Don\'t answer, and tell your group.'; if (/another file than it was built with|IntegrityError/.test(m)) return 'This website sent another file than it was built with. Don\'t go on, and tell your group.'; if (m.includes('Time is up')) return 'Time is up, this table is closed.'; if (/That end is in the past|Eight days at most/.test(m)) return 'The clock on this device is wrong. Set it right and try again.'; return m.includes(' | ') || m.length > 160 ? 'That did not work. Try again.' : m; };

const outside = { work, pay: (tx: string) => ask('/api/pay', { tx }), draw };

for (let i = 3; i <= 8; i++) { const l = document.createElement('label'), r = document.createElement('input'), s = document.createElement('span'); r.type = 'radio'; r.name = 'size'; r.value = String(i); r.checked = i === 5; s.textContent = String(i); l.append(r, s); $('sizes').append(l); }
$('ask').onsubmit = async (e) => {
  e.preventDefault(); const plan = $<HTMLTextAreaElement>('plan').value.trim(), size = Number(document.querySelector<HTMLInputElement>('input[name=size]:checked')!.value), b = $<HTMLButtonElement>('make');
  if (!plan) return put('made', 'Write down the plan first.'); if ([...plan].length > LONGEST_PLAN) return put('made', `Keep it under ${LONGEST_PLAN} letters.`);
  b.disabled = true; $('links').hidden = true; $('preview').hidden = false;
  try {
    const salt = dice(), ends = endIn(Number(document.querySelector<HTMLInputElement>('input[name=hours]:checked')!.value)), codes = Array.from({ length: size }, dice), links = codes.map((ticket, seat) => ({ size, seat, ticket, salt, ends, plan })), first = links[0]!;
    await through(outside, () => work<Made>({ do: 'open', link: first, codes }), async () => { const t = await work<Seen | null>({ do: 'look', link: first }); return !!t && !t.falseTable; }, (t) => put('made', t));
    $('list').replaceChildren(...links.map((l, i) => {
      const li = document.createElement('li'), who = document.createElement('b'), url = location.origin + location.pathname + write(l); who.textContent = i ? `Person ${i + 1}` : 'You'; li.append(who);
      if (!i) { const a = document.createElement('a'); a.href = url; a.textContent = 'Open your seat'; a.target = '_blank'; a.rel = 'noreferrer'; li.append(a); return li; }
      const c = document.createElement('button'); c.textContent = 'Copy link'; c.type = 'button'; c.setAttribute('aria-label', `Copy the link for person ${i + 1}`);
      c.onclick = async () => { try { await navigator.clipboard.writeText(url); c.textContent = 'Copied'; } catch { const box = document.createElement('input'); box.readOnly = true; box.value = url; box.setAttribute('aria-label', `Link for person ${i + 1}`); c.replaceWith(box); box.select(); } }; li.append(c); return li;
    })); $('links').hidden = false; $('preview').hidden = true; put('made', `The table is ready, and open until ${when(ends)}. Keep this page open until everybody has their link.`); $('links').scrollIntoView({ block: 'nearest' });
  } catch (x) { put('made', short(x)); console.warn('no room:', why(x)); }
  b.disabled = false;
};

// The same table on the home page and in the room. Seats and cards stay the same elements, so a card can really slide.
const tables = new Map<string, { size: number; seats: HTMLElement[]; cards: HTMLElement[] }>();
function paint(id: string, size: number, me: number, here: number[], down: number[], over: boolean) {
  let t = tables.get(id);
  if (t?.size !== size) {
    const many = (name: string) => Array.from({ length: size }, () => { const e = document.createElement('div'); e.className = name; return e; }); t?.seats.concat(t.cards).forEach((e) => e.remove());
    t = { size, seats: many('seat'), cards: many('card') }; tables.set(id, t); for (const s of t.seats) s.setAttribute('role', 'img'); for (const c of t.cards) c.setAttribute('aria-hidden', 'true'); $(id).append(...t.cards, ...t.seats);
  }
  const put = (e: HTMLElement, x: number, y: number, turn = 0) => { e.style.left = `${x}%`; e.style.top = `${y}%`; e.style.rotate = `${turn}deg`; };
  for (let i = 0; i < size; i++) {
    const s = t.seats[i]!, c = t.cards[i]!, way = (i - me) / size * 2 * Math.PI + Math.PI / 2, on = (r: number) => [50 + r * Math.cos(way), 50 + r * Math.sin(way)] as const, side = i - (size - 1) / 2;
    s.className = `seat${here.includes(i) ? ' here' : ''}${i === me ? ' me' : ''}`; s.textContent = i === me ? 'You' : String(i + 1); s.setAttribute('aria-label', `${i === me ? 'You' : `Person ${i + 1}`}: ${down.includes(i) ? 'card is in' : here.includes(i) ? 'here' : 'not here yet'}`); put(s, ...on(43));
    c.className = `card${here.includes(i) ? ' down' : ''}`; if (over) put(c, 50 + side * 5.5, 36 + side * side * 0.5, side * 7); else put(c, ...on(down.includes(i) ? 21 : here.includes(i) ? 30 : 43), way * 180 / Math.PI + 90 + (i * 37 % 11 - 5));
  }
}
const preview = () => { const size = Number(document.querySelector<HTMLInputElement>('input[name=size]:checked')!.value), all = Array.from({ length: size }, (_, i) => i); paint('preview', size, 0, all, [], false); };

const MIDDLE = { reading: '...', nothing: 'No table here', 'false table': 'Something is wrong', 'false key': 'Something is wrong', 'made up key': 'Something is wrong', 'false card': 'Something is wrong', 'made up card': 'Something is wrong', changed: 'Something is wrong', closed: 'No result', fine: 'Nobody objects', no: 'Somebody objects' } as Record<string, string>;
const SAY: Record<string, string> = {
  nothing: "This table doesn't exist, or it isn't there yet. Check that you have the whole link.",
  'false table': "This table doesn't fit your link: other seats, another end, or a card where nobody sits. Either the link was changed, or this website shows you a false table. Don't answer, and tell your group.",
  'false key': "The key or the card at your seat isn't the one this browser made. Somebody took your seat, or this website shows you a false table. Don't answer, and tell your group.",
  'made up key': "Somebody's key at this table is made up. With a key like that they could read your card. Don't put it in, and tell your group.",
  'false card': "The card at your seat isn't the one you put down. Don't trust the result, and tell your group.",
  changed: "The number changed. Don't answer, and tell your group.",
  fine: 'Everybody was fine with it. Go for it.', no: "It's off. The result doesn't say who, or how many. Somebody who objected can work out if they were the only one.",
  taken: "Somebody took your seat with this link, or you sat down in another browser. If that wasn't you, tell the group and start again.",
  waiting: 'Your card is in. The result shows up when all of them are.', sit: "Pick your card and sit down with it. The others see that you're here, and not what you picked.",
  closed: "Time's up, and this page doesn't see all the cards, so there's no result. If somebody in your group does have one, don't trust this website.",
};
const PEOPLE = $('people').textContent!;
function draw() {
  if (!me) return; const { link: l, seen: t, my, verdict: v } = me, here = t?.here ?? [], answered = t?.answered ?? [], over = v === 'fine' || v === 'no', bad = (t?.madeUpCards ?? []).map((i) => i === l.seat ? 'yours' : `the one from person ${i + 1}`).join(' and '), open = ['sit', 'sitting', 'answer', 'waiting'].includes(v);
  put('title', l.plan); document.body.className = over ? v : ''; paint('table', l.size, l.seat, here, answered, over);
  put('middle', MIDDLE[v] ?? (here.length === l.size ? `${answered.length} of ${l.size} cards are in` : `${here.length} of ${l.size} are here`));
  put('say', v === 'sitting' ? `Your card is on the table, face down. Come back when everybody is here.${keeps ? '' : ' Keep this page open until then, or you lose your seat.'}` : v === 'made up card' ? `Not every card is the one that was put face down. This page can't trust ${bad}, so there's no result. Ask again at a new table.` : SAY[v] ?? '');
  put('until', open ? `Open until ${when(l.ends)}` : ''); $('number').hidden = $('put').hidden = v !== 'answer'; put('code', t?.code ?? ''); $('answer').hidden = v !== 'sit'; $('check').hidden = !over; put('result', t?.result ?? ''); $('same').hidden = !my.said; $('again').hidden = v !== 'no' && v !== 'closed'; put('again', v === 'closed' ? 'Ask again at a new table' : 'Change the plan and ask again'); put('people', v === 'closed' ? 'Everybody needs a new link.' : PEOPLE);
  $<HTMLButtonElement>('sit').disabled = $<HTMLButtonElement>('put').disabled = !!busy; document.querySelectorAll<HTMLInputElement>('#answer input').forEach((i) => { i.disabled = !!busy || (!!my.said && i.value !== my.said); if (my.said) i.checked = i.value === my.said; });
}
let failed: string | undefined; // where somebody was when it didn't go through. Once they're further than that, the old message goes
async function act(what: 'sit' | 'answer', objects: boolean) {
  const g = me!; if (busy) return; busy = what; failed = undefined; draw();
  try { await g.act(what, objects, (t) => put('msg', t)); put('msg', ''); } catch (e) { failed = g.verdict; put('msg', short(e)); console.warn('did not go through:', why(e)); }
  busy = ''; if (!me?.my.said) document.querySelectorAll<HTMLInputElement>('#answer input').forEach((i) => { i.checked = false; }); draw();
}
$('put').onclick = () => act('answer', false);
// A new table with new links. Asking again at the same one would push people until the no is gone.
$('again').onclick = () => { const l = me!.link, plan = $<HTMLTextAreaElement>('plan'); plan.value = l.plan; document.querySelector<HTMLInputElement>(`input[name=size][value="${l.size}"]`)!.checked = true; $('people').hidden = false; $('links').hidden = true; $('preview').hidden = false; history.pushState(null, '', location.pathname); void open(); plan.focus(); };
$('answer').onsubmit = (e) => { e.preventDefault(); const a = document.querySelector<HTMLInputElement>('#answer input:checked'); if (!a) return put('msg', 'Pick an answer first.'); void act('sit', a.value === 'no'); };
const peek = () => { if (me && !busy && !document.hidden && me.seen?.fine === undefined) me.peek().then(() => { if ($('msg').textContent === LOST || (failed && me?.verdict !== failed)) { failed = undefined; put('msg', ''); } }, (e: unknown) => { console.warn('could not look:', why(e)); put('msg', LOST); }); };
async function open() {
  const link = read(location.hash), broken = !link && location.hash.length > 1; if (me) me.gone = true; me = undefined; document.body.className = ''; preview();
  $('home').hidden = !!link; $('room').hidden = !link; put('msg', ''); put('made', broken ? 'That link is not complete. Ask for it again.' : ''); if (!link) return;
  const g = me = new Guest(link, outside); document.title = 'Any objections?'; draw();
  try { keeps = await lasts(); await g.start(); } catch (e) { return put('msg', `This browser can't open what it stored: ${why(e)}`); }
  if (me === g) peek();
}
$('sizes').onchange = preview; setInterval(peek, 4_000); addEventListener('hashchange', open); addEventListener('popstate', open); void open(); tidy().catch((e: unknown) => console.info('could not tidy up:', why(e)));

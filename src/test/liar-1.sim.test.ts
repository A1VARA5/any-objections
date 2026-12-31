import { expect, it } from 'vitest';
import { LIES, many } from './liar.js';

it('an honest server: every table finishes, and nobody is warned about anything', async () => {
  const r = await many(40, 1, true, LIES, 0); expect(r).toMatchObject({ problems: [], warned: 0, wrong: 0, read: 0 }); expect(r.finished).toBe(r.rounds);
}, 3_600_000);

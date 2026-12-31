import { expect, it } from 'vitest';
import { LIES, many } from './liar.js';

it('people who read the number out: whatever the server says, it reads no answer, gets no second card, and never fools the whole table', async () => {
  const r = await many(150, 3_000_000, true); expect(r.problems).toEqual([]); expect(r.read).toBe(0); expect(r.told.size).toBe(LIES.length); expect(r.warned).toBeGreaterThan(20); expect(r.results).toBeGreaterThan(20);
}, 3_600_000);

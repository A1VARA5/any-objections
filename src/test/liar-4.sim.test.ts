import { expect, it } from 'vitest';
import { LIES, many } from './liar.js';

it.each(LIES)('only one kind of lie, told more than half the time: %s', async (lie) => {
  const r = await many(12, 5000 + LIES.indexOf(lie) * 1_000, true, [lie], 0.6); expect(r.problems).toEqual([]); expect(r.read).toBe(0);
}, 3_600_000);

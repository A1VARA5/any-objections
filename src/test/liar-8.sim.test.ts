import { expect, it } from 'vitest';
import { many } from './liar.js';

it('without reading the number out the attack works, so the other tests are looking at something real', async () => {
  expect((await many(30, 9030, false, ['one real key'], 0.9)).read).toBeGreaterThan(10);
}, 3_600_000);

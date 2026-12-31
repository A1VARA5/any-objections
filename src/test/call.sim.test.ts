import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { expiry } from '../../contract/roomy.js';
it('the end of a call is always a full ten minutes, never sooner than twenty minutes and never past what the chain takes', () => {
  for (let i = 0; i < 2_000; i++) { const now = 1_798_000_000_000 + i * 977_123, end = expiry(now).getTime(); expect(end % 600_000).toBe(0); expect(end - now).toBeGreaterThanOrEqual(1_200_000); expect(end - now).toBeLessThanOrEqual(1_800_000); }
});
it('is worked out where it is written down. Any sooner and the time in between shows', () => { expect(readFileSync('contract/roomy.ts', 'utf8')).toContain('Intent.new(expiry(Date.now()))'); expect(readFileSync('src/call.ts', 'utf8')).not.toMatch(/Date\.now/); });

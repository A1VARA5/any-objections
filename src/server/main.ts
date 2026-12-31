// Starts the website and the fee payer. Settings come from the environment or .env.<network>.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { startWallet } from '@midnightntwrk/mnkit-wallet';
import pino from 'pino';
import { loadEnv } from 'vite';
import { WebSocket } from 'ws';
import { Limits } from './rules.js';

// @ts-expect-error the indexer client looks for a browser WebSocket
globalThis.WebSocket = WebSocket;
const network = process.env['MIDNIGHT_NETWORK'] ?? 'local';
if (network !== 'local') for (const [k, v] of Object.entries(loadEnv(network, '.', ''))) process.env[k] ??= v;
const { getConfig } = await import('../config.js'); // reads the environment when it loads
const { createSite } = await import('./site.js');
const { deployRooms } = await import('../deploy.js');

const number = (name: string, fallback: number): number => {
  const n = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(n) || n < 1) throw new Error(`${name} must be a whole number above 0`);
  return n;
};
const logger = pino({ level: process.env['LOG_LEVEL'] ?? 'info', redact: ['*.seed', '*.mnemonic'] });
if (!existsSync('ui/dist/index.html')) throw new Error('Build the website first: npm run site');
const config = getConfig(), home = `.rooms/${network}`;
const wallet = await startWallet(logger, { walletNetworkId: config.networkId, ...config }, { network, role: 'BOB', faucet: config.faucet, syncTimeoutMs: network === 'local' ? 600_000 : 7_200_000 });
if (!existsSync(`${home}/address`)) { mkdirSync(home, { recursive: true, mode: 0o700 }); writeFileSync(`${home}/address`, await deployRooms(wallet, config)); }
const port = number('PORT', 8083), host = process.env['HOST'] ?? '127.0.0.1';
// A room of eight is 17 payments, and friends on the same Wi-Fi count as one visitor.
const server = createSite({ wallet, config, logger, contractAddress: readFileSync(`${home}/address`, 'utf8').trim(), siteDir: 'ui/dist', behindProxy: process.env['BEHIND_PROXY'] === 'true', limits: { pay: new Limits(number('PAY_PER_VISITOR_PER_HOUR', 60), number('PAY_PER_DAY', 500)), reads: new Limits(20_000, 200_000) } });
server.listen(port, host, () => logger.info(`Any objections? is on http://${host}:${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { server.close(); wallet.stop().then(() => process.exit(0), (err: unknown) => { logger.error({ err }, 'stopping the wallet failed'); process.exit(1); }); });

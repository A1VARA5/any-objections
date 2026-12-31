// Puts the parts together: chain, fee payer, website. main.ts and the browser test both start this.
import type { Server } from 'node:http';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import type { MidnightWalletProvider } from '@midnightntwrk/mnkit-wallet';
import type { Logger } from 'pino';
import type { Tools } from '../call.js';
import type { NetworkConfig } from '../config.js';
import { createApp } from './app.js';
import { createPayer } from './payer.js';
import { whyNot } from './tryout.js';
import { Limits, MAX_FEE, PLAYER } from './rules.js';

export const toolsFor = (config: NetworkConfig): Tools => {
  const zkConfigProvider = new NodeZkConfigProvider<string>('contract/managed/any-objections');
  return { networkId: config.networkId, zkConfigProvider, publicDataProvider: indexerPublicDataProvider(config.indexer, config.indexerWS), proofProvider: httpClientProofProvider(config.proofServer, zkConfigProvider) };
};
export function createSite(o: { wallet: MidnightWalletProvider; config: NetworkConfig; contractAddress: string; siteDir: string; logger: Logger; limits: { pay: Limits; reads: Limits }; behindProxy?: boolean }): Server {
  const { config, contractAddress } = o, pay = createPayer(o.wallet, contractAddress, MAX_FEE, (tx) => whyNot(toolsFor(config).publicDataProvider, config.networkId, contractAddress, tx));
  return createApp({ logger: o.logger, siteDir: o.siteDir, limits: o.limits.pay, reads: o.limits.reads, behindProxy: o.behindProxy ?? false, pay: (tx) => pay(tx, PLAYER), settings: { networkId: config.networkId, contractAddress }, indexer: { http: config.indexer, ws: config.indexerWS }, connect: [] });
}

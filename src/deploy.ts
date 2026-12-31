// Puts the contract on the chain. One contract holds every room, so this happens once.
import { randomBytes } from 'node:crypto';
import { deployContract } from '@midnightntwrk/midnight-js-contracts';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { createLedger9MidnightProvider, createLedger9WalletProvider } from '@midnightntwrk/midnight-js-types';
import type { MidnightWalletProvider } from '@midnightntwrk/mnkit-wallet';
import { compiled } from './call.js';
import type { NetworkConfig } from './config.js';
import { toolsFor } from './server/site.js';

export async function deployRooms(wallet: MidnightWalletProvider, config: NetworkConfig): Promise<string> {
  const { networkId, ...tools } = toolsFor(config), name = `any-objections-${Date.now()}`, password = `Aa1!${randomBytes(24).toString('base64url')}`;
  const providers = {
    ...tools, config: { networkId, ttlSeconds: 1800 }, walletProvider: createLedger9WalletProvider(wallet), midnightProvider: createLedger9MidnightProvider((tx) => wallet.submitTx(tx)),
    privateStateProvider: levelPrivateStateProvider({ midnightDbName: `midnight-level-db/${name}`, privateStateStoreName: name, privateStoragePasswordProvider: () => password, accountId: wallet.getCoinPublicKey() }),
  };
  // checked: the one key that could swap the rules later is locked with a random password that is never saved. Nobody can use it, not even us.
  const d: any = await deployContract(providers as any, { compiledContract: compiled, privateStateId: 'me', initialPrivateState: { ticket: new Uint8Array(32), secret: new Uint8Array(32), objects: false }, args: [] } as any);
  return d.deployTxData.public.contractAddress as string;
}

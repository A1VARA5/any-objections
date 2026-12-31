// Makes one finished call: run it, prove it, lock it. Only the page does this, in the visitor's own browser.
// The fee is missing on purpose, src/server/payer.ts adds it.
import { sampleCoinPublicKey, sampleEncryptionPublicKey, Transaction } from '@midnightntwrk/midnight-js-protocol/v9';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { Contract, ledger, witnesses, type Ledger, type Me } from '../contract/index.js';
import { roomyTx } from '../contract/roomy.js';

export const compiled = (CompiledContract.make as any)('any-objections', Contract).pipe((CompiledContract as any).withWitnesses(witnesses), (CompiledContract as any).withCompiledFileAssets('contract/managed/any-objections'));
export type Tools = { networkId: string; publicDataProvider: any; zkConfigProvider: any; proofProvider: any };

export async function readRooms(tools: Pick<Tools, 'publicDataProvider'>, address: string): Promise<Ledger> {
  const found = await tools.publicDataProvider.queryContractState(address);
  if (!found) throw new Error('The contract is not on this network');
  return ledger(found.contractState.deserialize({ v9: ContractState }).data);
}

/** Nobody's wallet is in here. The contract never asks who is calling, so throwaway keys do. */
export async function makeCall(tools: Tools, contractAddress: string, circuitId: 'open' | 'sit' | 'answer', args: unknown[], me: Me): Promise<Uint8Array> {
  const coin = sampleCoinPublicKey(), enc = sampleEncryptionPublicKey(), mine = { get: async () => me, set: async () => undefined };
  const providers = {
    ...tools, config: { networkId: tools.networkId, ttlSeconds: 1800 },
    walletProvider: { supportedEras: ['v9'], getCoinPublicKey: () => coin, getEncryptionPublicKey: () => enc },
    privateStateProvider: { forContract: () => mine },
  };
  const proven = await tools.proofProvider.proveTx(await roomyTx(providers, { compiledContract: compiled, contractAddress, privateStateId: 'me', circuitId, args }));
  return Transaction.deserialize('signature', 'proof', 'pre-binding', proven.serialize()).bind().serialize();
}

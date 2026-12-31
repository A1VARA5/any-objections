// Makes one finished call: run it, prove it, lock it. Only the page does this, in the visitor's own browser.
// The fee is missing on purpose, src/server/payer.ts adds it.
import { sampleCoinPublicKey, sampleEncryptionPublicKey, Transaction } from '@midnightntwrk/midnight-js-protocol/v9';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { cardOf, Contract, ledger, witnesses, written, type Ledger, type Me } from '../contract/index.js';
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
  const call = await roomyTx(providers, { compiledContract: compiled, contractAddress, privateStateId: 'me', circuitId, args });
  // The page remembers this card. It has to come from the keys the answer was made from: ask the server again, and it can lie in a way that shows it the answer.
  if (circuitId === 'answer') {
    if (!me.shown?.keys) throw new Error('No answer without a number that was compared');
    me.shown.card = written(cardOf(me.shown.keys, Number(args[1]), me.secret, me.objects, args[0] as Uint8Array, Uint8Array.from(contractAddress.match(/../g)!, (x) => parseInt(x, 16))));
  }
  const proven = await tools.proofProvider.proveTx(call);
  return Transaction.deserialize('signature', 'proof', 'pre-binding', proven.serialize()).bind().serialize();
}

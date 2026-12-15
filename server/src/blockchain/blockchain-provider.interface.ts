export type ChainTransferQuery = {
  transactionHash: string;
  tokenContractAddress: string;
  recipientAddress: string;
};

export type VerifiedChainTransfer = {
  transactionHash: string;
  tokenContractAddress: string;
  recipientAddress: string;
  amountBaseUnits: string;
  blockNumber: bigint;
  confirmations: number;
  finalized: boolean;
};

/** Provider implementations must verify canonical chain data and token events. */
export interface BlockchainProvider {
  readonly networkIdentifier: string;
  validateAddress(address: string): boolean;
  getIncomingTransfer(query: ChainTransferQuery): Promise<VerifiedChainTransfer | null>;
  getConfirmationCount(transactionHash: string): Promise<number>;
}

/** No TRON/BSC adapter is registered until provider credentials and network data are verified. */
export function getBlockchainProvider(): never {
  throw new Error("BLOCKCHAIN_PROVIDER_NOT_CONFIGURED");
}

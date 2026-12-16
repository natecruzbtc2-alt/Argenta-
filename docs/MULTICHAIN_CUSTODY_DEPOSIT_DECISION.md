# Multi-chain company-custody deposit decision

**Status:** Owner-selected architecture; implementation gated and mainnet deposits disabled.

## Decision

The product owner selected company-controlled receiving wallets/contracts for the following mainnets:

| Asset | Network | Standard |
| --- | --- | --- |
| BTC | Bitcoin mainnet | Native BTC |
| ETH | Ethereum mainnet | Native ETH |
| USDT | Ethereum mainnet | ERC-20 |
| SOL | Solana mainnet | Native SOL |

This decision supersedes the earlier non-custodial-only assumption in `CRYPTO_WALLET_ARCHITECTURE.md`. It does not mean InteNegra currently has operational custody, deployed contracts/programs, or verified receiving addresses.

## Required flow

1. Customer selects the asset/network and receives a company-controlled deposit destination assigned to that customer or uniquely attributable to their deposit.
2. Customer signs and broadcasts the transfer in their own wallet. The platform never requests seed phrases, private keys or wallet passwords.
3. A trusted chain observer independently verifies network, transaction, token mint/contract, destination, atomic amount, confirmations/finality and replay/duplicate status.
4. The deposit enters `pending_admin_review` only after verification.
5. An authenticated admin approves or rejects the verified deposit.
6. Approval creates one idempotent server-side ledger credit. It does not initiate a second blockchain transfer.

## Chain-specific implementation

- **BTC:** Bitcoin transaction/output monitoring and UTXO-aware attribution. No EVM contract approval mechanism exists for native BTC.
- **ETH:** native ETH transfer to the assigned Ethereum receiving address. Native ETH does not use ERC-20 `approve`.
- **USDT:** Ethereum ERC-20 transfer monitoring; if a contract-based pull flow is later selected, use exact-amount allowance only. Verify the official token contract and decimals against authoritative chain data before enabling.
- **SOL:** Solana native transfer monitoring and finalized transaction/signature verification. Solana uses its own transaction/program model, not EVM contracts.

## Security and launch gates

All network entries in `src/crypto/deposit-networks.js` remain disabled until each gate is signed off:

- Legal/compliance assessment for the operating jurisdictions and custody model.
- Company ownership and control of treasury wallets independently verified.
- Multisignature/HSM-backed key management, signer separation, recovery, access logging and withdrawal limits designed and tested.
- Unique deposit attribution and reconciliation tested; never reuse one shared address without a robust attribution method.
- Independent RPC/indexer sources, reorg handling, confirmation/finality thresholds, duplicate detection and monitoring implemented.
- Contract/program code reviewed and independently audited where applicable; no unaudited mainnet contract deployment.
- Firestore/Worker server-side authorization and idempotent ledger transactions tested against customer/admin privilege escalation.
- Incident response, treasury operations, customer disclosures and operational support ready.

## Important implementation boundary

Frontend validation is for user experience only. The trusted backend must independently verify every chain observation and enforce admin authorization, idempotency and ledger invariants. No browser-supplied balance, amount, transaction status or approval flag is authoritative.

The initial foundation adds immutable network metadata and pure verification/credit policy functions with tests. It does not monitor blockchains, control company wallets, deploy smart contracts, or move/credit real funds.

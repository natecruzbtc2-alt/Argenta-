# InteNegra crypto wallet integration decision

Status: approved product constraint from owner. Only MetaMask and Trust Wallet are supported wallet applications. No custodial wallet, exchange, on/off-ramp, or other crypto infrastructure provider is authorised for this build.

## Approved wallet applications

- MetaMask — customer-controlled self-custody wallet.
- Trust Wallet — customer-controlled self-custody wallet.

No Zero Hash, Bridge, Banxa, BVNK, Fireblocks, exchange, custody provider or third-party wallet is to be introduced unless the owner explicitly changes this instruction.

## Product architecture

InteNegra is a non-custodial wallet-connected application:

1. Customers create or import their wallet directly in MetaMask or Trust Wallet.
2. The customer explicitly connects the wallet to InteNegra.
3. InteNegra reads public account information and supported on-chain balances using the connected wallet's provider / configured public RPC.
4. Customers initiate transfers and approve/sign them in their own wallet application.
5. InteNegra displays transaction hashes and independently verified chain status.
6. Private keys, recovery phrases and signing credentials never enter InteNegra systems.

Wallet connection is not custody. A connected wallet is not an InteNegra deposit account. InteNegra administrators cannot freeze, reverse, recover or spend self-custody wallet funds.

## Buy and sell

MetaMask and Trust Wallet offer wallet-native purchase and swap functionality in their own apps, sometimes through third-party providers chosen by those wallet applications. InteNegra must not claim to execute fiat purchases, cash-outs or exchange orders itself. The InteNegra UI may direct customers to open the relevant wallet app's own feature, subject to its availability, terms, fees and eligibility. Do not embed or add a separate exchange/on-ramp provider.

## Transfers

- Sending: build a transaction request from explicit customer input and supported network configuration; display asset, network, recipient, amount and estimated network fee; ask the wallet to sign and submit. Never auto-submit.
- Receiving: show the connected wallet's public address and selected network with a clear copy action. Verify chain/network compatibility before presenting a receive instruction.
- Status: use the transaction hash and chain RPC to check confirmations. A submitted transaction is not described as completed until the relevant chain confirms it under the configured policy.
- Tokens: only display token contracts from a reviewed allowlist. Never trust a token symbol or contract supplied by an arbitrary customer input.

## Wallet connection requirements

- Explicit MetaMask and Trust Wallet choices.
- Detect the relevant EIP-1193 provider without confusing other injected wallets for approved providers.
- Handle account changes, chain changes, disconnects, rejected requests and unsupported networks.
- Support wallet in-app browsers and browser extensions. Add WalletConnect / QR connection only if it is configured solely for the approved MetaMask and Trust Wallet apps and the owner approves the project configuration.
- Never request or store a seed phrase, private key or wallet password.
- Never sign or send a transaction without a direct customer action and wallet confirmation.

## Operational and regulatory boundary

Self-custody does not automatically remove regulatory obligations. InteNegra's actual business model, marketing, transaction facilitation, fiat touchpoints, fees and customer jurisdictions require specialist UK/EEA legal review before commercial launch. Do not claim InteNegra is a bank, custodian, exchange or regulated crypto provider without verified authority.

## Primary developer references

- MetaMask Connect: https://docs.metamask.com/metamask-connect/
- MetaMask Connect EVM: https://docs.metamask.com/metamask-connect/evm/
- Trust Wallet dApp integration guidance: https://developer.trustwallet.com/developer/listing-guide/mobile-optimize

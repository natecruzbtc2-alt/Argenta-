# InteNegra digital financial platform

InteNegra is a multi-page digital financial platform concept and implementation workspace covering personal and business financial experiences, payments, cards and crypto services.

## Product structure

- Public website: Home, Personal Banking, Business Banking, Cards, Payments, Crypto, Security, About InteNegra, Contact & Support.
- Customer platform: Dashboard, Accounts, Payments & Transfers, Crypto Wallet, Buy & Sell Crypto, Crypto Transfers, Cards, Transactions, Profile & Settings, Security, Support.
- Admin platform: Customer management, account and application approvals, deposits, withdrawals, payment oversight, crypto oversight, support and audit controls.

The authoritative requirements and delivery checklist are in [docs/INTENEGRA_BUILD_SPEC.md](docs/INTENEGRA_BUILD_SPEC.md).

## Run locally

Requirements: Node.js 20+

```bash
npm install
npm run dev
npm test
npm run build
```

## Current implementation status

The public site has dedicated page paths and the customer portal has a dedicated `/app` entry route. Existing Firebase authentication, onboarding, customer portal and admin workflows are being preserved and extended.

Crypto is a first-class product area. The only approved wallet apps are MetaMask and Trust Wallet. InteNegra is being built as a non-custodial wallet-connected application: customers keep keys in their own wallet and approve transactions there. InteNegra does not custody crypto or operate an exchange/on-off-ramp. Initial EIP-1193 connection and native-balance reading are implemented for supported injected wallet providers; chain/token allowlists and mainnet send flows remain gated pending security review. Never share a recovery phrase or private key with InteNegra.

Existing bank account balances and manual admin credits are explicitly internal simulated test-ledger data, not real funds or bank deposits. Existing card and payment interfaces are not evidence of live card issuance or payment processing.

## Security and production readiness

Provider credentials and signing keys must remain in server-side secret storage. Private keys, seed phrases, card PAN/CVV and provider credentials must never be committed or stored in browser-accessible data. Live financial operations require verified providers, signed webhooks, idempotent processing, reconciliation, appropriate compliance controls, security testing and applicable regulatory approvals.

All rebuild work is isolated on `feature/intenegra-multipage-rebuild`. Do not merge or deploy until the full acceptance checklist is satisfied and the owner explicitly approves production release.

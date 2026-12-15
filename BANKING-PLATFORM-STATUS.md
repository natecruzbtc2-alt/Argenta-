# InteNegra platform implementation status

Updated: 15 December 2026.

## Current branch

The multi-page rebuild is isolated on `feature/intenegra-multipage-rebuild`. Production `main` is not being modified by this rebuild.

## Implemented in the rebuild branch so far

- Added the authoritative platform requirements and acceptance checklist in `docs/INTENEGRA_BUILD_SPEC.md`.
- Added dedicated public website page paths for Home, Personal Banking, Business Banking, Cards, Payments, Crypto, Security, About and Contact & Support.
- Added a dedicated `/app` entry route for the existing authenticated customer portal, retaining the prior `?portal=banking` entry for compatibility.
- Added customer workspace navigation and deep-link routes for dashboard, accounts, payments, cards, withdrawals, crypto wallet, buy/sell crypto, crypto transfers, transactions, profile/settings, security and support.
- Added admin operations sections for provider deposits, payment oversight and crypto transaction oversight, while relabelling the existing manual simulated account funding as a test ledger.
- Added the customer Crypto Zone for BTC / Bitcoin, ETH / Ethereum and USDT / TRON (TRC-20), with explicit network labels and customer visibility limited to approved active destinations.
- Added the admin crypto destination manager with the three owner-supplied public addresses prefilled, network-specific format checks, pending approval queue and two-administrator approval rules. Replacing a configured address immediately moves that network's single canonical destination back to pending approval, hiding it from customers until re-approved.
- Added Firestore rules for one canonical destination per network, admin-only submission, second-admin activation, customer read-only access to active destinations and atomic admin audit events.
- Added automated address-format tests for the supplied ETH, BTC and TRON addresses, including cross-network rejection.
- Added a provider-neutral crypto transaction domain module, strict status-transition guards, event-ID helper and automated tests.
- Added a MetaMask / Trust Wallet-only self-custody architecture and provider restriction assessment.
- Added responsive styling for the new public website and crypto workspace.
- Updated CI branch targeting for the rebuild branch.

## Existing functionality preserved

- Firebase Authentication sign-in and registration.
- Customer profile and onboarding application flow.
- Admin allowlist check and existing admin console.
- Customer account and payment-request reads.
- Existing test-ledger controls, deposit administration and withdrawal review components.
- Existing banking ledger module and tests.

## Confirmed limitations and blockers

- Firestore bank account balances are explicitly marked as simulated test-ledger values with `isRealFunds: false`; they are not customer funds.
- The wallet connector reads EVM public account information only; it is not a BTC or TRON wallet connector. No crypto custody, exchange, on-chain deposit monitor, withdrawal executor or blockchain transfer service is implemented.
- MetaMask and Trust Wallet EIP-1193 connection UI is implemented for EVM-compatible networks. The customer Crypto Zone explicitly marks BTC and TRON direct connection as not yet integrated; Trust Wallet support in its own app does not mean InteNegra has integrated those chains.
- The three supplied receiving addresses are prefilled in the admin submission form but are not seeded, approved or active. Customers see no destination until a second authorised administrator approves it.
- Destination records include a three-hour interval and the admin console shows a client-side countdown. Automatic scheduling, expiry enforcement, notifications and automatic payout pause are not active. The Spark plan does not provide deployed Firebase Functions in the current setup.
- Blockchain deposit detection, confirmation monitoring, EUR ledger crediting, crypto withdrawal execution, smart contracts and real crypto movement remain unimplemented. Firestore rules for crypto destination management are branch-only and have not been deployed.
- No live banking/payment/card issuer or processor is connected in the inspected implementation.
- The existing withdrawal worker contains legacy Argenta identity and a `vaultx-crypto.com` sender/support address. Verify ownership and replace with an authorised InteNegra sender configuration before customer notifications are enabled.
- Provider credentials, custody model, asset/network availability, supported jurisdictions and compliance responsibilities remain to be verified.
- Automated verification for the Crypto Zone and admin destination-management changes is running; do not treat these changes as tested until the latest branch-head workflow completes successfully.

## Release rule

No merge to `main`, production deployment, customer money movement or live crypto operation until the full product scope is complete, automated and manual tests pass, providers and controls are verified, and the owner explicitly approves release.

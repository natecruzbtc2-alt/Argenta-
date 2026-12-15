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
- Added a provider-neutral crypto transaction domain module, strict status-transition guards, event-ID helper and automated tests.
- Added a crypto provider adapter contract and a preliminary assessment of Zero Hash, Bridge, Banxa, BVNK and Fireblocks.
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
- No crypto wallet, custody, exchange, asset, deposit-address, buy/sell or on-chain transfer provider implementation was found in the repository.
- Initial MetaMask and Trust Wallet EIP-1193 connection UI is implemented in the public crypto page and customer portal. It reads the connected public address, chain ID and native balance from the wallet provider. It does not yet implement ERC-20 token indexing, mainnet send execution, QR pairing, fiat on/off-ramp or wallet-native deep-link handoff.
- No live banking/payment/card issuer or processor is connected in the inspected implementation.
- The existing withdrawal worker contains legacy Argenta identity and a `vaultx-crypto.com` sender/support address. Verify ownership and replace with an authorised InteNegra sender configuration before customer notifications are enabled.
- Provider credentials, custody model, asset/network availability, supported jurisdictions and compliance responsibilities remain to be verified.
- Automated banking and crypto domain tests plus the Vite build passed on commit `47d38b021f0f2a4567b6fe904588a868e7a11156`. Verification for the newest portal-route and mobile-navigation commits is still running.

## Release rule

No merge to `main`, production deployment, customer money movement or live crypto operation until the full product scope is complete, automated and manual tests pass, providers and controls are verified, and the owner explicitly approves release.

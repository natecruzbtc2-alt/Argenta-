# InteNegra platform build specification

Status: authoritative product and implementation scope for the InteNegra rebuild.
This document supersedes legacy Argenta / design-study descriptions in this repository.

## Non-negotiable product structure

InteNegra is a multi-page digital financial platform with a public website, a separate authenticated customer platform, and a separately authorised admin platform. Cryptocurrency is a core product line, not an optional marketing feature or a simulated balance.

### Public website
1. Home
2. Personal Banking
3. Business Banking
4. Cards
5. Payments
6. Crypto
7. Security
8. About InteNegra
9. Contact & Support

Each item is a dedicated navigable page with a shared responsive shell and forest-green, gold and ivory visual identity. Do not collapse these pages into a single scrolling landing page.

### Customer platform
1. Dashboard
2. Accounts
3. Payments & Transfers
4. Crypto Wallet
5. Buy & Sell Crypto
6. Crypto Transfers (deposits and withdrawals)
7. Cards
8. Transactions
9. Profile & Settings
10. Security
11. Support

This is a separate authenticated application, not a query-string-only variation of the public home page. Customer routes must enforce authentication and ownership on the server/database.

### Admin platform
- Customer management
- Account and application approvals
- Deposit management
- Withdrawal management
- Payment oversight
- Crypto transaction oversight
- Customer support
- Audit trail and security controls

Admin access must be independently authorised, least-privilege, auditable and protected by staff MFA before production use.

## Product and engineering requirements

- Deliver the complete public information architecture and the complete customer/admin platform.
- Cryptocurrency must have first-class navigation and dedicated wallet, buy/sell, deposit, withdrawal, transfer and transaction-history experiences.
- Preserve existing working authentication, onboarding, customer data, admin, deposit and withdrawal components. Refactor incrementally; do not replace blindly.
- Use real provider integrations for any capability labelled live. Wallet integration is limited to MetaMask and Trust Wallet self-custody; InteNegra must never hold customer private keys or seed phrases. Customer wallet transactions must be signed in the chosen wallet. Buy/sell/swap features remain wallet-native and must not imply InteNegra-operated exchange execution. Provider records, not client state, are authoritative for balances and transaction status.
- Never store seed phrases, private keys, card PAN/CVV or signing secrets in browser code, Firestore documents or source control.
- No fabricated prices, balances, transaction histories, confirmations, wallet addresses, provider status or successful transfers.
- Until a real provider is selected, contracted, configured and tested, crypto UI may be developed in a clearly labelled integration-pending state. Do not claim a testnet or mock integration is live money movement.
- Keep demo/test ledgers physically and visually separate from production money/crypto ledgers. Never relabel a simulated balance as real funds.
- Use secure backend services for provider credentials, transaction orchestration, reconciliation, compliance screening and webhook processing.
- Preserve forest-green, gold and ivory branding; responsive desktop/tablet/mobile layouts; clear accessible navigation.
- No production deployment until the complete scope is implemented, tested, reviewed and explicitly approved.

## Repository audit baseline (2026-12-15)

- Current public entry renders `src/App.jsx`, which is a single-page concept.
- `src/main.jsx` selects the existing customer portal only through `?portal=banking`; this is not the required separate route architecture.
- Existing customer portal and admin components are present under `src/portal/`; preserve and refactor them.
- Existing Firestore account records are explicitly marked `ledgerMode: simulated`, `isRealFunds: false`, and `accountType: demo_balance`. This is an internal test ledger, not live banking.
- Existing withdrawal worker contains legacy Argenta branding and a `vaultx-crypto.com` sender/support identity. Verify ownership/configuration and correct this before enabling customer communications.
- Repository search found no crypto wallet, asset, provider, buy/sell or crypto-transfer implementation.
- The repository README and roadmap contain legacy Argenta/design-study wording; replace with accurate InteNegra project documentation as part of the rebuild.
- No production changes are authorised by this specification. Work must remain on the feature branch and go through review.

## Delivery sequence

1. Inspect and map the complete existing application, data model, security rules, worker and tests. Record preserved functionality and risks.
2. Establish proper public-page routing and shared responsive navigation; implement all nine public pages.
3. Establish a separate authenticated customer application and implement all eleven customer sections.
4. Extend the admin platform for all required operational and crypto oversight workflows.
5. Design and implement the crypto domain model and provider adapter boundary; integrate a genuine provider only after credentials, product capability, supported jurisdictions/assets, custody model and compliance responsibilities are verified.
6. Implement secure transaction lifecycle, signed webhooks, idempotency, reconciliation, audit events and failure/reversal states.
7. Run tests, production build, route/accessibility checks, security-rule review and end-to-end integration tests. Document any blocked provider-dependent functions honestly.
8. Open a reviewable pull request. Do not merge or deploy without explicit approval.

## Acceptance checklist

- [ ] All nine public pages exist at distinct URLs and link correctly.
- [ ] Customer platform is separate from the public site and all eleven sections are navigable.
- [ ] Existing authentication, onboarding and customer data workflows still work.
- [ ] Admin platform retains customer, application, deposit and withdrawal operations and adds payment/crypto oversight.
- [ ] Crypto wallet, buy/sell, deposit, withdrawal, transfer and history areas are first-class customer features.
- [ ] Crypto operations are backed by a verified provider integration before any live status or success is shown.
- [ ] Demo/test data is never represented as real customer funds or crypto.
- [ ] Authorization, ownership, staff access, auditability, webhook verification and idempotency are tested.
- [ ] Responsive and accessibility checks pass.
- [ ] Build and tests pass; changes are reviewed in a PR.
- [ ] Production deployment occurs only after explicit approval.


## Crypto wallet provider restriction

Only MetaMask and Trust Wallet are approved. Do not add custodial providers, exchanges, ramps, or other wallet applications without explicit owner approval. See [CRYPTO_WALLET_ARCHITECTURE.md](./CRYPTO_WALLET_ARCHITECTURE.md) and [CRYPTO_PROVIDER_ASSESSMENT.md](./CRYPTO_PROVIDER_ASSESSMENT.md).

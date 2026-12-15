# Crypto provider adapter contract

No live provider has been selected or integrated. This document defines the server-side boundary that a provider adapter must implement.

## Required adapter capabilities

An adapter is server-only and must expose explicit capabilities rather than assuming every provider supports every feature:

- `getCapabilities()`: supported jurisdictions, assets, networks, custody model, deposit/withdrawal, buy/sell and transfer capabilities.
- `createCustomer()`: provider customer identity and KYC/onboarding state.
- `createDepositInstructions()`: provider-issued asset/network-specific deposit instructions.
- `quoteConversion()`: executable quote with asset pair, amount, fees, expiry and quote reference.
- `executeConversion()`: execute only against an unexpired quote and an authorised customer.
- `requestWithdrawal()`: create a provider withdrawal request after server-side policy and compliance checks.
- `getTransaction()`: fetch authoritative provider status for reconciliation.
- `verifyWebhook()`: verify provider signature against the raw request body and configured secret.
- `parseWebhook()`: normalize a verified provider event into the internal transaction event shape.

## Security and correctness requirements

1. Provider credentials and webhook secrets are server-side secrets only.
2. Never accept customer-supplied status, provider reference, transaction hash, balance or confirmation count as authoritative.
3. Verify webhook signatures before parsing or processing payloads.
4. Persist provider event IDs with a unique constraint and process the event, transaction update and audit record atomically. The pure idempotency helper in `domain.js` is not a substitute for a persistent database uniqueness constraint.
5. Validate provider, customer ownership, asset, network, amount, transaction reference and allowed status transition.
6. Reconcile provider balances and transaction states; webhooks alone are not a complete ledger.
7. Record immutable audit events for customer and administrator actions.
8. Require approval and risk controls for withdrawals; apply velocity limits, address allowlists where appropriate, sanctions/AML screening and Travel Rule obligations as applicable.
9. Use atomic integer strings in the smallest asset unit. Never use JavaScript floating-point numbers for crypto amounts.
10. Keep provider sandbox/test assets and production assets separate by credentials, database, environment and visual status.

## Internal transaction lifecycle

`created -> pending -> confirming -> completed`

Provider-dependent alternatives include `processing`, `failed`, `cancelled` and `reversed`. Only verified provider events and reconciliation jobs may advance the transaction. Terminal states cannot be reopened; a reversal is recorded as a separate state transition with its own provider evidence.

The `src/crypto/domain.js` module contains provider-neutral normalization and transition guards. It does not connect to a provider, create wallets, hold keys, move funds, verify webhook signatures or persist events.

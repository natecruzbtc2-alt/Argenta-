# InteNegra financial core and migration plan

## Non-negotiable data rule

Never convert an existing simulated/test balance into a real-money balance by changing labels or flags. Existing customer IDs, account references, account records, and ledger history must be preserved as immutable legacy records. No customer balance is migrated as settled/available funds unless it is matched to authoritative evidence from a contracted and authorised financial provider and reconciled to a settlement account.

## Target account model

A bank account record should describe the account, not hold an editable source-of-truth balance:

- `accountId`, `ownerUid`, `currency`, `accountReference`
- `productCode`, `status`, `openedAt`, `closedAt`
- `ledgerAccountId` (the ledger sub-account)
- `provider`, `providerAccountReference` (nullable until provisioned)
- `fundsClassification`: `internal_simulation`, `provider_pending`, `provider_settled`
- `createdAt`, `updatedAt`, schema version

Do not use a client-writable `balanceMinor` as the source of truth. Displayed balances must be derived from posted journal entries and separately reconciled against provider statements/settlement events.

## Target ledger model

Use immutable journal headers and entries:

- Journal header: `journalId`, `idempotencyKey`, `eventType`, `currency`, `status`, `sourceSystem`, `providerEventId`, `createdAt`, `postedAt`, `reversalOf`.
- Entry: `entryId`, `journalId`, `ledgerAccountId`, `side` (`debit`/`credit`), `amountMinor`, `currency`.
- Every posted journal balances debits and credits per currency.
- Posted entries are append-only. Corrections use compensating/reversal journals; never edit or delete posted entries.
- Enforce idempotency on provider event IDs and request keys.
- Pending authorisations, provider settlement, chargebacks, fees, refunds, and reversals are distinct event types.

## Safe migration phases

1. Inventory and export all current customer profiles, accounts, ledger rows, withdrawals, applications, and audit events. Preserve document IDs and timestamps.
2. Snapshot/export before writes. Calculate per-account legacy balances from existing history and compare to stored balance fields. Report discrepancies; do not silently repair them.
3. Tag existing records as legacy/simulated based on evidence, not display labels. Preserve their original values and record provenance.
4. Create new ledger-account mappings in a separate migration collection with deterministic IDs and a migration audit record.
5. Reconcile each candidate real-money opening balance against provider evidence and settlement records. Unmatched records remain legacy/non-settled.
6. Run read-only shadow calculations and compare displayed balances. Require zero unexplained differences before cutover.
7. Cut over reads to the posted-ledger projection only after independent review. Keep a rollback path and retain legacy collections read-only.

## Provider integration gates

No provider is assumed or fabricated. Each banking/payment/card/crypto integration requires a selected provider, approved account/contract, documented API and webhook verification, credential storage outside the browser, idempotent event processing, reconciliation, failure handling, and test evidence. Firebase client code must never hold provider secrets or decide that external funds have settled.

## Operations and withdrawal lifecycle

A withdrawal request is not a transfer. Separate request review from provider payout execution. A payout can be marked settled only from a verified provider event or statement match. Require role-based approval, immutable audit events, idempotency, limits, sanctions/AML and customer verification controls appropriate to the service, and reconciliation before enabling customer-facing completion claims.

## Current implementation boundary

The current Firebase client-side ledger adjustments and pure in-memory ledger module are not a production banking ledger. Firestore rules alone cannot securely perform multi-document financial posting or external settlement. A trusted backend/provider integration and independent operational controls are prerequisites. Do not enable real deposits, payouts, cards, or crypto monitoring merely because the UI or schema exists.

# InteNegra stages 1–6: delivery and readiness plan

## Scope and operating boundary

This repository currently implements customer-owned internal ledger accounts and atomic book transfers. These records are not evidence of bank deposits, safeguarded client money, blockchain settlement, or external payment execution. Do not present ledger balances as available real funds. Do not enable live deposits, withdrawals, card issuance, or custody without a properly authorised provider, contracts, reconciliation, risk controls, and legal review.

The implementation is constrained to Firebase Spark/free-tier compatible work. Firebase Functions deployment is currently blocked on Spark because the required Artifact Registry API requires the Blaze billing plan. Do not upgrade billing or enable paid services as part of this plan.

## 1. Customer transaction history

- Show the customer's own internal ledger journals, newest first.
- Display direction, amount, currency, date, reference, and the two account labels.
- Explain that entries are internal ledger movements, not bank statements or settlement evidence.
- Access is scoped by owner UID and existing Firestore rules.

## 2. Security and integrity testing

- Run Firestore Rules Unit Testing against the Firestore Emulator.
- Cover zero-balance account creation, rejection of fabricated opening balances, valid atomic transfers, insufficient funds, cross-customer reads, and immutable journals.
- Expand tests before production to cover duplicate idempotency keys, mismatched currencies, inactive accounts, unauthorised/unverified customers, forged entries, replay attempts, admin-only paths, and concurrent transfers.
- Emulator tests are a release gate; successful rules compilation alone is not sufficient.

## 3. Admin operations and auditability

- The existing admin console already has customer, onboarding, withdrawals, and administrator audit-log views.
- Keep audit events append-only and administrator-only.
- Next hardening: record every privileged state transition with actor UID, target record, before/after state, reason, timestamp, and correlation ID; never put secrets or full payment credentials in audit details.
- Reconcile admin UI actions with server-authoritative writes. Do not treat client-generated audit records as tamper-proof evidence.

## 4. Wallet integration

- The app already contains self-custody wallet connection/ownership verification UI and backend paths.
- Wallet signature verification proves control of an address at verification time; it does not prove token balance, ownership of funds held by another party, or transaction settlement.
- Next work should be read-only chain monitoring for supported networks and tokens, with chain ID, token contract, transaction hash, confirmations, block/reorg handling, and source timestamps.
- Never ask users for seed phrases or private keys. Never implement custodial key storage in this app.

## 5. External payment infrastructure

- Do not build direct deposit/withdrawal rails into the current simulated ledger.
- First identify a regulated banking/payment institution and a regulated crypto custody or exchange partner as appropriate to the intended service and jurisdictions.
- Require provider sandbox, signed webhooks, idempotent event ingestion, settlement/reconciliation reports, refunds/chargebacks, sanctions/AML/KYC allocation, safeguarding/client-money treatment, complaints, and operational support.
- Until those prerequisites are contractually and legally in place, all payment flows remain unavailable or clearly marked test-only.

## 6. Production readiness

Release gates:
- Firestore emulator security suite passes, including adversarial and concurrency cases.
- Frontend build and unit tests pass; Functions syntax and dependency checks pass.
- Rules, code, and deployment artifacts are reviewed and versioned; production rollback procedure is documented.
- Monitoring, alerting, backup/restore drills, incident response, access reviews, and key rotation are documented and tested.
- Independent security review and jurisdiction-specific legal/compliance review completed.
- Real-money capabilities remain disabled until partner, authorisation, reconciliation, and safeguarding requirements are satisfied.

## Current delivery status

- Stage 1: customer transaction history added on the feature branch; not yet merged or deployed.
- Stage 2: initial emulator test suite and CI workflow added; test results must be reviewed after CI runs.
- Stage 3: existing admin audit view confirmed; further server-authoritative audit hardening remains.
- Stage 4: existing wallet functionality confirmed by code review; read-only chain monitoring remains.
- Stage 5: architecture and regulatory/provider prerequisites documented; no external payment rails enabled.
- Stage 6: readiness gates documented; not certified production-ready.

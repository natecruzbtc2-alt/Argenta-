# InteNegra stages 1–6: delivery and readiness plan

## Scope and operating boundary

The deployed application currently includes customer-owned internal ledger accounts, atomic internal book transfers, customer ledger history, and an admin ledger activity view. These records are not evidence of bank deposits, safeguarded client money, blockchain settlement, or external payment execution. Never present ledger balances as available real funds.

Do not enable live deposits, withdrawals, card issuance, or custody without an appropriately authorised provider, contracts, reconciliation, risk controls, safeguarding/client-money arrangements, and jurisdiction-specific legal review.

The implementation is being kept within Firebase Spark/free-tier constraints. Firebase Cloud Functions deployment is blocked on Spark because the required Artifact Registry deployment infrastructure requires the Blaze billing plan. Do not upgrade billing or enable paid services as part of this plan.

## 1. Customer transaction history

- Implemented, merged into `feature/usdt-self-custody-wallets`, and included in the Firebase Hosting release on 15 December 2026.
- Customer history reads the signed-in customer's own ledger journals, newest first, with a bounded query.
- The UI discloses that entries are internal ledger movements, not bank statements or settlement evidence.
- Live authenticated customer journey still requires a real test-account smoke test.

## 2. Security and integrity testing

- Firestore rules restrict customer account creation to approved, email-verified users and require zero opening balances.
- Rules enforce same-owner, same-currency internal transfers, balanced journal/entry relationships, sufficient source balance, idempotency records, and immutable journals.
- The Firestore Emulator suite now contains 17 tests, including regression checks against customer self-approval, self-granting admin access, and customer-created bank accounts. The earlier local run passed 14/14 before these three additional tests; the expanded suite is awaiting CI verification.
- A CI workflow exists. Its push-branch filter is being corrected to follow the merged target branch, and the root unit-test script is being added as a CI gate.
- Additional hardening still required: explicit tests for customer self-approval, admin allowlist isolation, malformed journal fields, idempotency-key collision cases, read-query scoping, and security-rule access-call limits.

## 3. Admin operations and auditability

- The admin console includes customer, onboarding, withdrawals, ledger activity, and administrator audit-log views.
- Admin membership is read from the `adminUsers` allowlist; Firestore rules prohibit client writes to that collection.
- Audit records are append-only in Firestore rules.
- Remaining work: ensure every privileged state transition is captured with actor UID, target record, before/after state, reason, timestamp, and correlation ID. Client-originated audit events are not tamper-proof evidence.
- The Cloudflare withdrawal-email Worker source currently hard-codes a `support@vaultx-crypto.com` sender/contact address. Verify domain ownership and align the sender/support contact with the actual InteNegra/Argenta support domain before sending customer-facing emails.
- Live admin sign-in and least-privilege access review have not yet been verified.

## 4. Wallet integration

- Wallet connection and ownership-verification code exists for Ethereum and TRON.
- A successful signature check proves control of an address at verification time only. It does not prove token balance, custody, or transaction settlement.
- Cloud Functions hosting the challenge/signature verification paths are not confirmed deployed; current Spark deployment constraints prevent deploying the repository's Functions bundle.
- Next work: decide on a supported free-tier-compatible trusted execution path, then add read-only chain monitoring with chain ID, token contract, transaction hash, confirmations, block/reorg handling, and source timestamps.
- Never request seed phrases or private keys. Do not implement custodial key storage in this app.

## 5. External payment infrastructure

- No external deposit, withdrawal, bank settlement, or card-issuing rail is connected.
- Do not build direct payment execution into the simulated ledger.
- Before any real-money service, identify appropriately regulated banking/payment and custody/exchange partners for the intended jurisdictions.
- Require provider sandbox testing, signed webhooks, idempotent event ingestion, settlement/reconciliation reports, refunds/chargebacks, financial-crime controls, safeguarding/client-money treatment, complaints handling, and operational support.
- Until those prerequisites are contractually and legally in place, payment flows must remain unavailable or clearly test-only.

## 6. Production readiness

Release gates:
- Firestore emulator security suite and root unit tests pass in CI.
- Frontend build and Functions syntax/dependency checks pass.
- Authenticated customer and admin smoke tests pass in a controlled test environment.
- Rules, code, and deployment artifacts are reviewed and versioned; rollback is documented.
- Monitoring, alerting, backup/restore drills, incident response, access reviews, and key rotation are documented and tested.
- Independent security review and jurisdiction-specific legal/compliance review are complete.
- Real-money capabilities remain disabled until partner, authorisation, reconciliation, and safeguarding requirements are satisfied.

## Current delivery status (15 December 2026)

- Hosting: production build completed and Firebase Hosting release succeeded at `https://integra-58639.web.app`.
- Firestore: ledger history composite index deployed and verified. Firestore rules had been deployed previously; the PR did not change the rules file.
- Stage 1: ledger history and admin ledger visibility merged and deployed.
- Stage 2: 14/14 original Firestore Emulator tests passed locally; three additional privilege-escalation tests have been added and are awaiting CI verification.
- Stage 3: admin views and append-only audit-log rules exist; stronger server-authoritative audit coverage and live admin verification remain.
- Stage 4: wallet ownership-verification source exists; Functions deployment and live verification are blocked/pending.
- Stage 5: no external payment rails, safeguarding, or custody arrangements are connected.
- Stage 6: build and Hosting deployment succeeded, but authenticated smoke tests, monitoring/restore drills, independent security review, and legal/compliance sign-off remain. The application is not certified production-ready.

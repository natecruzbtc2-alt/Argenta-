# Legacy-to-Hetzer migration matrix

**Branch:** `staging/hetzner-api-migration`  
**Target architecture:** React/Vite + Node.js/Express API + self-hosted PostgreSQL on Hetzner.  
**Evidence sources:** legacy source branches and the current Hetzner API/schema checkpoint described in the migration notes.  
**Scope guard:** this is an implementation-readiness matrix, not a claim that the listed features are deployed or production-ready. Firebase, Supabase and Cloudflare are legacy evidence only and are not target services.

## Status definitions

- **Present (staging API):** route exists in the Hetzner Node API checkpoint; still requires regression/security tests.
- **Partial:** read path or underlying schema exists, but the complete workflow is missing.
- **Not implemented:** no target API workflow exists in the current checkpoint.
- **Blocked by external dependency:** implementation depends on an unconfigured provider or independently verified operational control.

## Feature-by-feature matrix

| Legacy capability | Legacy behavior worth preserving | Hetzner target | Current checkpoint | Remaining work / acceptance criteria |
|---|---|---|---|---|
| Email/password registration and login | Secure password verification, session lifecycle, suspended-user rejection | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`; `users`, `user_sessions` | **Present (staging API)** | Add automated tests for password policy, session expiry/revocation, cookie flags, rate limits, origin checks and suspension. Email verification is separate and not configured. |
| Customer profile | Owner-scoped read/update; allowlisted fields | `GET/PATCH /api/profile`; `users`, `customer_profiles` | **Present (staging API)** | Test field allowlist and cross-user denial; add audit policy for sensitive changes if required. |
| Onboarding submission | Validated application; avoid duplicate open applications; keep profile status in sync | `GET/POST /api/onboarding`; `onboarding_applications`, `customer_profiles` | **Present (staging API)** | Add server-side admin review routes; make application status + profile status + audit a single transaction; test concurrent duplicate submissions. |
| Admin authorization | Re-check enabled admin membership on every privileged operation | `admin_users` + server middleware/helper | **Schema present; routes absent** | Implement `requireAdmin` using a fresh DB query to `admin_users.enabled`; never trust client flags or supplied actor IDs. Add negative tests for disabled/non-admin users. |
| Customer account list | Return only accounts belonging to authenticated customer | `GET /api/accounts`; `bank_accounts` | **Present (read path)** | Provisioning route and admin account controls still missing. Continue to expose only demo/simulated accounts until a separately approved real banking integration exists. |
| Admin account creation / demo funding | Create zero-balance simulated account; legacy manual adjustments were atomic with ledger/audit | `bank_accounts`, `ledger_journals`, `ledger_entries`, restricted DB posting function | **Partial** | Add admin-only account creation. Implement controlled ledger-posting DB function with balanced entries, idempotency, account/currency checks and audit. Do not grant the app DB role direct balance or ledger write privileges. |
| Ledger history | Owner-scoped journal history; balanced debit/credit entries | `GET /api/transactions`; `account_ledger` view over `ledger_journals` and `ledger_entries` | **Present (read path)** | Add pagination/cursor tests, verify ownership scoping and stable ordering. Reconcile the older `ledgerAccounts` model with the current `bank_accounts` model; do not create a competing ledger schema. |
| Customer internal transfers | Positive integer minor units; same-currency active accounts; source/destination owner checks; sufficient funds; balanced journal; idempotency | Proposed `POST /api/transfers/internal`; PostgreSQL transaction or narrowly scoped SECURITY DEFINER function; journal, entries and idempotency record | **Not implemented** | Port the invariants from historical `functions/ledger.js`, not its Firebase implementation. Validate idempotency key is bound to request parameters; lock accounts consistently; reject cross-owner/currency/inactive/insufficient-funds transfers; post both entries atomically; test replay and concurrent debits. This is an internal simulated ledger movement, not external settlement. |
| Payment requests | Legacy UI only reads owner requests; Firestore rules denied client writes | `GET /api/payments` may be added over `payment_requests` | **Schema present; API incomplete** | Do not invent customer create behavior. Define product workflow and admin lifecycle before adding write routes. |
| Customer withdrawal request | Owner creates pending request; positive integer minor units; supported currency; destination label | Proposed `GET/POST /api/withdrawals`; `withdrawal_requests` | **Schema present; API absent** | Derive owner from session; validate amount/currency/destination server-side; idempotency; status read scope; audit on admin review. A request is not a payout. |
| Admin withdrawal approval/rejection | Admin-only state transition; record reviewer/time; email notification state separate from approval | Proposed `POST /api/admin/withdrawals/:id/approve` and `/reject`; `withdrawal_requests`, `admin_audit_log` | **Not implemented** | Transactional compare-and-set from pending; re-check admin; append audit; never imply funds were sent. No email provider is configured, so notification must remain `not_sent`. |
| Email verification / password reset | Legacy Firebase Auth sent verification and offered reset flow | `email_verification_tokens`, `password_reset_tokens` | **Schema only; blocked by provider** | Build hashed, expiring, single-use tokens and rate-limited endpoints; configure a real email provider and sender domain before enabling. Do not claim email sent before provider success. |
| Customer support tickets | Customer create/list; admin list/reply/status change; audit reply | Proposed `GET/POST /api/support-requests`; admin list/reply routes; new `support_requests` table | **Not implemented; schema gap** | Decide ticket statuses/categories, customer pagination, admin authorization, reply history, audit and retention. Do not store admin replies as unstructured client-writable fields. |
| Crypto destination registry | Pending submission; separate-admin approval; active-only customer read; audit | `crypto_wallet_destinations`; proposed customer read/admin submit/approve routes | **Schema present; API absent** | Server-side address validation; creator cannot approve; active state requires distinct approver; immutable audit; no preset address activation without independently verified control. Three-hour countdown in old UI was not automatic rotation. |
| Wallet connection / public balance | EIP-1193 browser connection; public Ethereum balance display; no transaction signing | Frontend-only wallet connector, optional API metadata | **Not ported to current migration UI** | Only reintroduce with explicit non-custodial explanation. Public balance is not proof of ownership, custody, deposit, or available InteNegra funds. |
| Wallet ownership verification | Five-minute, single-use origin-bound challenge; EIP-191 Ethereum and TIP-191 TRON signature verification; unique address claim per owner/network; replay protection | Proposed `POST /api/wallet/challenges` and `POST /api/wallet/verify`; new wallet challenge, link and unique address-claim tables | **Not implemented; schema gap** | Port cryptographic verification to Node, validate exact configured HTTPS origin, rate-limit challenge issuance, consume challenge atomically, bind signature to exact message/address/network, enforce unique normalized address claim and audit. Never trust browser `verified:true`. |
| Multichain deposit observations | Pure policy checks for asset/network/TXID/amount/confirmations/finality/destination match/duplicates | Proposed chain-observation ingestion and review service; no live chain RPC assumed | **Not implemented; deliberately disabled** | No deposit credit until independent chain verifier, finality policy, destination ownership, replay/duplicate protection and atomic ledger posting exist. Mainnets remain disabled. |
| BTC manual deposit review | Customer-submitted TXID; admin queue; reviewed/rejected status; UI explicitly says review does not credit balance | Proposed `btc_deposit_requests` and admin review API | **Not implemented; schema gap** | If retained, implement as manual review only. Validate TXID format and audit review. Marking reviewed must never credit ledger automatically. |
| Treasury wallet registry | Proposed addresses remain pending activation; transfers disabled | New treasury registry only if approved | **Not implemented; blocked by verified custody/control** | No address activation or deposit routing until company control, independent verification, multisig/custody policy, monitoring and approval are documented. |
| Issued/test cards | Legacy internal test-card references only; not evidence of real card issuance | `issued_cards` | **Schema present; API incomplete** | Decide whether this is a non-payment test reference or a future issuer integration. Do not display as a live payment card or invent PAN/IBAN details. |
| Admin audit | Actor-scoped append-only audit history | `admin_audit_log` | **Schema present; admin APIs absent** | Write audit rows in the same DB transaction as each privileged state change; actor from session; immutable to app role; add paginated admin read route. |
| Admin customer/account overview | Legacy admin console aggregates profiles, onboarding, accounts, deposits, withdrawals, payments, crypto, cards and audit | Admin-only paginated API endpoints | **Not implemented** | Implement only after each underlying workflow is ready; pagination and least-data exposure; server-side admin check on every endpoint. |

## Current PostgreSQL security baseline

The staging database has been hardened so the `intenegra_app` role cannot directly update account balances, write ledger journals/entries, change admin access, or modify password hashes. Ledger tables and audit history are append-only. Balanced-journal and account-balance triggers exist. This is intentional: new money-like state transitions must go through a narrow, tested database operation rather than broad table grants.

The current schema includes users, admin users, sessions, verification/reset token tables, customer profiles, onboarding applications, bank accounts, ledger journals/entries, an account-ledger view, payment requests, withdrawal requests, crypto destination records, issued cards and admin audit. It does **not** yet include the additional support-ticket, wallet-challenge/claim, BTC deposit-review or chain-observation tables described above.

## Priority order

1. **Finish admin authorization and audit-backed onboarding review.** This unlocks safe administration without enabling money movement.
2. **Reconcile account/ledger models and implement controlled demo ledger posting.** Preserve the existing DB privilege boundary.
3. **Implement internal transfers only as simulated ledger movements**, with idempotency, row locking, double-entry and integration tests.
4. **Implement withdrawals as request/review workflow only**, with no payout claim and no email claim.
5. **Decide support-ticket scope** and add schema/API if retained.
6. **Implement wallet ownership verification** only after challenge/claim schema, crypto-library review and adversarial tests.
7. **Keep external deposits, treasury activation, custody, card issuance and real payment rails disabled** until their separate operational controls and approvals exist.
8. **Remove all Firebase/Supabase/Cloudflare references and deployment workflows** only after source scans, build/tests and staging regression confirm the replacements are complete.

## Explicit non-goals at this checkpoint

- No Firebase, Supabase or Cloudflare service is part of the target.
- No public production deployment, DNS change or public database exposure.
- No live bank account, IBAN, card issuance, external payout, crypto deposit credit, custody or blockchain transfer.
- No claim that email verification or notifications are working.
- No activation of preset treasury or deposit addresses.

## Evidence and caveats

Historical callable ledger and wallet-verification code was inspected on `security/hardening-before-public-pentest` in `functions/index.js`, `functions/ledger.js`, `src/portal/LedgerTransfers.jsx`, `src/portal/LedgerHistory.jsx` and `src/portal/SelfCustodyWallets.jsx`. Those files depend on Firebase Admin/Functions/Firestore and must not be deployed or copied as-is. Their validation and transaction invariants are the useful migration evidence.

The Hetzner API implementation and live PostgreSQL schema are currently on the server; the API source was not found in the GitHub migration branch at the time this matrix was prepared. Therefore route names marked “proposed” are design targets, not existing endpoints. Reconcile this document against the exact server source and migration files before the next implementation commit.


## Additional source audit: support, EUR practice accounts and BTC review

A further pass inspected the following historical branch files: `src/portal/SupportPanel.jsx`, `src/portal/SupportAdmin.jsx`, `src/crypto/AdminBtcDeposits.jsx`, `src/crypto/deposit-networks.js`, `src/crypto/deposit-policy.js`, and the EUR account provisioning helper in `src/portal/Portal.jsx`.

### Support ticket workflow

The legacy customer component creates a `supportRequests` record with owner UID/email, subject (max 120), category, message (15–4,000 characters), open status and timestamps; customer history is capped at 50. It explicitly warns customers not to submit passwords, recovery phrases or private keys.

The admin component lists up to 200 tickets, saves a reply (max 4,000), status, responder UID and reply timestamp, then writes a separate `adminAuditLog` event named `support_reply_sent`. These are two independent Firestore writes, so a reply can persist while its audit write fails. The Hetzner implementation should combine reply/status update and audit insert in one PostgreSQL transaction, with the actor derived from the authenticated server session. Prefer a reply-history table over a single mutable `adminReply` field if multiple replies are needed. This remains a schema/API gap.

### Automatic EUR account provisioning

The historical helper `ensureDefaultEurAccount(uid)` checks that the user is not an enabled admin, then creates a zero-balance EUR account with `demo_balance`, `simulated`, `isRealFunds:false`, and a deterministic reference. It is invoked during signup and login. This is a convenience provisioning feature, not a real bank account or IBAN.

In Hetzner, implement provisioning only on the server after successful account creation or authenticated login, using the authenticated user ID from the session—not a client-supplied UID. Make it idempotent with a unique owner/currency constraint and a database transaction. Exclude administrators. Keep the account explicitly demo-only and do not represent its reference as an IBAN or external payment destination. The current schema supports bank accounts, but the API checkpoint does not yet implement this provisioning behavior.

### BTC manual deposit queue

The historical admin queue reads BTC deposit submissions, displays amount in satoshis, TXID, destination and customer UID, and links to a public block explorer. Admin actions change status from `pending_review` to `reviewed` or `rejected`, record reviewer/time and a review note. The UI explicitly states that marking a TXID reviewed does not credit the customer's balance.

The Hetzner version, if retained, must remain a manual evidence/review workflow. Add a dedicated `btc_deposit_requests` table and owner-scoped submission/list routes plus admin-only review routes. Validate TXID syntax and amount representation; store review actor/time and append audit in the same transaction. Do not create a ledger entry or change any balance from the manual review action.

### Multichain deposit policy boundary

The historical policy lists BTC, ETH, ERC-20 USDT and SOL mainnets but sets every network `enabled:false`, receiving address null/unconfigured and confirmation policy null. Its pure policy helper checks network/asset/hash/positive atomic amount/confirmation count/configured threshold/destination verification/destination match/finality/duplicate status. A separate helper emits a *credit instruction* only after a verified observation and admin approval; it does not itself verify a chain, persist a deposit or post a ledger entry.

This confirms the correct target boundary: no mainnet deposits or credits until a trusted chain-observation service, custody destination verification, confirmation/finality policy, duplicate/idempotency enforcement, admin review and atomic ledger posting are independently implemented and tested. Keep all networks disabled in the target configuration.

### New explicit schema gaps

- `support_requests` plus preferably `support_replies` (or equivalent append-only reply history).
- `btc_deposit_requests` for manual TXID review only.
- Unique constraint or equivalent invariant for one default EUR demo account per customer/currency.
- If wallet ownership verification is retained: wallet challenge, wallet link and unique address-claim tables as described above.

These are not yet present in the current Hetzner PostgreSQL schema checkpoint. Do not treat their existence in historical Firestore branches as proof they exist in PostgreSQL.

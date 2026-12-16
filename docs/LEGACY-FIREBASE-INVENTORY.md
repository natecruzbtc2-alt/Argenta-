# InteNegra legacy implementation inventory

**Status:** first source-backed inventory; migration planning artifact  
**Legacy evidence branch:** `feature/intenegra-multipage-rebuild`  
**Legacy evidence commit:** `4b050e5f45b65c1d39d94f69d29e20446afa4687`  
**Migration branch:** `staging/hetzner-api-migration`  
**Migration target:** self-hosted Hetzner Ubuntu, Node.js API, PostgreSQL, React/Vite frontend.  
**Policy:** legacy Firebase and Cloudflare code is evidence only. Do not reconnect, deploy, or use Firebase, Supabase, or Cloudflare as the replacement backend.

This document records repository evidence. It does not claim to describe Firebase Console state, production data, or deployed secrets. The inventory is not complete until the remaining source, Git history, workflow settings, and external Worker deployment configuration are checked.

## 1. Repository-level inventory

The legacy tree at the evidence commit contains:

- React/Vite app: `src/App.jsx`, `src/main.jsx`, `src/public/*`, `src/portal/*`.
- Firebase initialization: `src/lib/firebase.js`.
- Firebase project/hosting/rules: `.firebaserc`, `firebase.json`, `firestore.rules`.
- Cloudflare Worker: `worker/index.js`, configured by `wrangler.toml`.
- GitHub workflows: `.github/workflows/firebase-hosting-deploy.yml`, `pages.yml`, `verify.yml`.
- Legacy Supabase client/schema reference: `src/lib/supabase.js`, `supabase/migrations/202612140001_intenegra_customer_platform.sql`.
- Domain logic/tests: `src/banking/ledger.js`, `src/banking/ledger.test.js`, `src/crypto/domain.js`, `domain.test.js`, `address-validation.js`, `address-validation.test.js`.
- Product and operations docs: `README.md`, `BANKING-PLATFORM-STATUS.md`, `REVERSE-ENGINEERING-NOTES.md`, `docs/*`, `src/crypto/provider-contract.md`.

The recursive Git tree was not truncated. It lists the files above and no `server/index.js` in the legacy tree. The Hetzner API source currently exists on the server, but is not present in this migration branch tree at this checkpoint.

## 2. Firebase project configuration and deployment

| File | Observed behavior | Migration action |
|---|---|---|
| `.firebaserc` | Selects default Firebase project `integra-58639`. | Remove after Firebase deployment is retired. |
| `firebase.json` | Hosting publishes `dist`, ignores dotfiles/node_modules, rewrites all paths to `/index.html`; points Firestore deployment at `firestore.rules`. | Replace SPA hosting/rewrite behavior with Hetzner Nginx config; remove Firebase config only after cutover. |
| `src/lib/firebase.js` | Initializes Firebase App, Auth and Firestore; uses six `VITE_FIREBASE_*` overrides with hard-coded fallback web config. | Remove Firebase initializer and all imports; no fallback or Firebase connection in target. |
| `.env.example` | Lists six `VITE_FIREBASE_*` variables. | Replace with documented non-secret Vite/API settings; never put server secrets in Vite variables. |
| `package.json` | Declares `firebase: latest`; scripts include Vite dev/build/preview and Node tests for banking/crypto domain modules. | Remove Firebase package after all imports are gone; pin versions and keep tests/build. |
| `.github/workflows/firebase-hosting-deploy.yml` | On push to `main` or manual dispatch: Node 20, npm install, tests, build, requires `FIREBASE_SERVICE_ACCOUNT`, authenticates to Google, deploys Firestore rules and Firebase Hosting live. | Disable/remove as part of cutover; replace with a deliberate Hetzner staging workflow. |
| `.github/workflows/pages.yml` | Also triggers on `main`/manual dispatch; installs/tests/builds, injects Firebase web config into build, authenticates to Google and deploys Firebase Hosting + Firestore rules. | Duplicate Firebase deployment path; retire. Do not retain an accidental second production deploy. |
| `.github/workflows/verify.yml` | PRs to `main` and pushes to legacy feature branch run Node 20, npm install, `npm test`, `npm run build`. | Preserve CI intent but remove Firebase-specific assumptions and target supported Node/runtime. |
| `wrangler.toml` | Cloudflare Worker named `argenta`, entrypoint `worker/index.js`, compatibility date `2026-12-14`. | Retire Worker deployment after its functions are replaced by Hetzner API. |
| `worker/index.js` | Cloudflare Worker implementation detailed in §7. | Port required behavior into own API; no Worker dependency. |

The Firebase web configuration includes a browser API key and project identifiers. These are client configuration values, not server credentials; nevertheless, this record intentionally does not reproduce them. Actual GitHub Actions secret values and Cloudflare secret values were not available from repository source inspection.

## 3. Firestore collections and document operations

Collection names observed in rules and/or frontend source:

| Collection | Legacy reads/writes and policy evidence | Target mapping |
|---|---|---|
| `adminUsers/{uid}` | Signed-in user may read own allowlist doc; clients cannot write. Worker also reads admin doc and requires `enabled === true`. | `admin_users`; server re-checks enabled status on every admin request. |
| `customerProfiles/{uid}` | Customer create/read/update; admin read and limited onboarding status update. Fields include userId, email, preferredName, legalName, countryCode, onboardingStatus, createdAt. | `users` + `customer_profiles`; authenticated session scopes owner. |
| `onboardingApplications/{id}` | Customer creates own submitted application; owner/admin read; admin can change status/review metadata. | `onboarding_applications`; transactionally update profile status; admin audit. |
| `bankAccounts/{id}` | Owner/admin read; admin creates zero-balance active simulated demo accounts; old rules permit admin-only constrained simulated balance adjustments. | `bank_accounts` + double-entry ledger; never directly update balance. |
| `paymentRequests/{id}` | Owner/admin read; Firestore rule denies all writes. Portal reads up to 8 owner requests. | `payment_requests`; define explicit server create/submit and admin lifecycle only if product scope requires it. |
| `accountLedger/{id}` | Owner/admin read; admin creates constrained manual_credit/manual_debit entries in same atomic transaction as simulated account update; no update/delete. | `ledger_journals`, `ledger_entries`, read view; balanced journal function, idempotency, append-only. |
| `withdrawalRequests/{id}` | Owner creates pending request; owner/admin read; Worker handles admin approval/rejection and email. | `withdrawal_requests`; owner-scoped create/list; admin-only review; approval is not payout. |
| `internalTestCards/{id}` | Owner/admin read; admin creates internal test references only; limited status update; no delete. | Not yet mapped in current PostgreSQL schema. Decide whether to implement a clearly non-payment test-reference table or remove this feature from scope with explicit sign-off. Never treat as issued payment card. |
| `cryptoWalletDestinations/{destinationId}` | Admin reads/writes; authenticated customers can read active destinations only; pending submit and separate-admin approval. | `crypto_wallet_destinations`; pending submission, different-admin approval, audit, active-only customer read. |
| `adminAuditLog/{id}` | Admin creates and reads; actor UID must match caller; no update/delete. | `admin_audit_log`; server-derived actor, append-only. |

### Important Firestore rule discrepancy: withdrawals

The `withdrawalRequests` update rule has a top-level `keys().hasOnly([...])` list containing crypto destination fields (`asset`, `network`, `address`, `approvedBy`, etc.), while the nested conditions and Worker attempt to update withdrawal fields such as `reviewedBy`, `reviewedAt`, and `emailStatus`. This is internally inconsistent and appears to deny the Worker update. Treat as a legacy rules defect; do not reproduce.

### Firestore rule helpers and protections

The six named helpers are:

- `signedIn()`: request auth exists.
- `owns(uid)`: signed-in UID matches document owner.
- `isAdmin()`: signed in and corresponding `adminUsers/{uid}` exists with `enabled == true`.
- `isSupportedCurrency(currency)`: EUR, GBP, USD only.
- `isDemoAccount(account)`: `ledgerMode == simulated`, `isRealFunds == false`, `accountType == demo_balance`.
- `validCryptoDestinationAddress(networkCode, address)`: format checks for Ethereum, Bitcoin bech32 and TRON.

Other rule behavior: admin membership client writes denied; profile create/update field allowlists; onboarding owner checks and admin review; bank account creation admin-only, active, zero balance and demo-only; ledger creation requires matching account owner/currency and demo account; ledger update/delete denied; withdrawal create positive integer minor units up to 100,000,000, supported currency and destination label max 100; crypto destination canonical network IDs and separate-admin approval; audit create actor match and immutable; unmatched paths default deny.

**Rule design issue:** the old bank account rules allow admins to change a simulated balance and create matching ledger entries in a client batch. The new design intentionally strengthens this: application DB role cannot update balances or write ledger tables directly; controlled database ledger operation must post a balanced journal.

## 4. Frontend source inventory

| File | Observed responsibilities / behavior | Replacement |
|---|---|---|
| `src/portal/Portal.jsx` | Firebase auth-state listener; email/password register/login; Google popup sign-in with select-account prompt; profile create/read; email verification; sign out after registration; admin allowlist lookup; profile/accounts/payment reads; onboarding create + profile update; customer dashboard, card placeholder, navigation and status disclosures. | `src/lib/api.js` + Node session API; server-side role checks; customer endpoints; preserve honest unavailable states. Google OAuth and email verification require deliberate self-hosted identity/email design. |
| `src/portal/AdminPanel.jsx` | Admin overview/navigation; reads up to 300 profiles, 300 applications and 100 audit records; application approve/reject updates application + profile and records audit; navigation to deposits, test ledger, withdrawals, payments, crypto, cards and audit. | Admin API with server-side `admin_users.enabled` check; paginated endpoints, atomic review + audit. |
| `src/portal/AdminDeposits.jsx` | Reads up to 300 accounts and 300 ledger entries; creates zero-balance simulated accounts; manual credit/debit updates simulated balance, ledger record and audit in Firestore transaction. | Account provisioning + restricted balanced-ledger posting function; idempotency and audit. |
| `src/portal/WithdrawalPanel.jsx` | Customer amount/currency/destination form; positive minor-unit amount, max 100,000,000; destination max 100 chars; pending request/emailStatus not_sent; list up to 25. | Session-scoped `POST/GET /api/withdrawals`; server validation; no owner UID accepted from browser. |
| `src/portal/WithdrawalAdmin.jsx` | Loads up to 200 recent requests; approve/reject calls Worker with Firebase ID token bearer auth; displays email status. | Admin-only Node endpoints; audit; separate email delivery result; approval must not imply funds transfer. |
| `src/crypto/AdminCryptoWallets.jsx` | BTC/ETH/USDT-TRON presets; network format validation; canonical document per network; submission pending approval; separate admin approval; audit; 3-hour timer display but manual replacement only. | Admin API, pending/approve routes, server-enforced two-person approval, audit. Never auto-seed or activate preset addresses without verified control/ownership. |
| `src/crypto/CryptoZone.jsx` | Reads active destinations only; displays BTC/ETH/USDT-TRON network guidance, copy address, self-custody warnings; says monitoring, confirmations, ledger credit, withdrawals and rotation are not operational. | Authenticated active-only destination API; preserve warnings and disabled transfer flows until custody/monitoring is implemented. |
| `src/crypto/WalletConnect.jsx` | Injected EIP-1193 MetaMask/Trust Wallet discovery; requests accounts; reads chain ID and ETH native balance; handles account/chain changes; no transaction signing or transfer; public address only. | May remain browser-side non-custodial connector after review; never collect seed phrases/private keys. |
| `src/crypto/address-validation.js` | Ethereum `0x` + 40 hex, Bitcoin bech32 prefix pattern, TRON base58 pattern. | Keep shared validation with server-side duplicate validation and tests; format validation does not prove control. |
| `src/crypto/domain.js` | Crypto transaction type/status constants; transition graph; transaction factory; provider/reference matching; status event application; duplicate event ID helper. | Preserve as domain logic; add durable DB event idempotency and provider signature verification before any live provider. |
| `src/banking/ledger.js` | In-memory deterministic double-entry ledger, account creation, balance, transfer, currency validation and idempotency. Not durable or settlement integration. | Port business rules to PostgreSQL; retain unit tests and add DB integration tests. |
| `src/lib/supabase.js` | Optional Supabase client using Vite URL/publishable key; separate legacy integration, not target. | Remove; do not use Supabase. |
| `src/lib/firebase.js` | Firebase initializer described in §2. | Remove after import scan is clean. |
| `src/public/PublicSite.jsx`, `src/public/public.css` | Public marketing site and styles. | Preserve public pages; no Firebase backend required. |
| `src/portal/*.css`, `src/brand-system.css`, `src/styles.css` | Portal/admin/withdrawal and design styles. | Preserve and regression-test visual behavior. |

## 5. Legacy withdrawal Cloudflare Worker: actual source behavior

Source: `worker/index.js`. `wrangler.toml` sets Worker name `argenta` and entrypoint.

### Routes and request flow

- Accepts POST only; OPTIONS returns CORS preflight; other methods return 405.
- Matches `/withdrawals/{id}/approve` or `/withdrawals/{id}/reject`; ID regex allows 1–150 alphanumeric, underscore or hyphen characters.
- Requires bearer Firebase ID token.
- Verifies token via Firebase Identity Toolkit `accounts:lookup` using `FIREBASE_API_KEY`.
- Reads `adminUsers/{uid}` via Firestore REST using same token and requires `enabled === true`.
- Reads `withdrawalRequests/{id}`; requires current status pending (otherwise 409).
- Reject updates status rejected, reviewedBy, reviewedAt and returns `emailSent:false`.
- Approve first updates status approved, reviewedBy, reviewedAt, emailStatus sending.
- Approval then looks up customer by Firebase UID and requires verified email.
- Sends Resend email with amount/currency/destination/reference and explicit disclaimer that approval is not transfer/receipt.
- On successful send, updates emailStatus sent, emailSentAt and emailProviderId.
- On email failure, attempts to set emailStatus failed; returns HTTP 200 with approved true, emailSent false and error detail.
- A later approval attempt is blocked when emailStatus is not not_sent. Therefore failed email has no implemented retry path.
- Firestore writes use updateTime precondition (optimistic concurrency) and field masks.

### Worker configuration names found in source

- `ALLOWED_ORIGIN` (fallback origin is Firebase Hosting domain).
- `FIREBASE_API_KEY`.
- `FIREBASE_PROJECT_ID`.
- `RESEND_API_KEY`.
- `INTENEGRA_FROM_EMAIL`.
- `INTENEGRA_SUPPORT_EMAIL`.

These are names only; actual Cloudflare secret values and deployed Worker settings were not inspected. Worker checks RESEND_API_KEY, FIREBASE_API_KEY and FIREBASE_PROJECT_ID before route handling. Sender/support configuration is checked at send time. CORS returns a configured/fallback allowed origin and rejects a supplied disallowed Origin. No independent rate limiter is present in this source.

### Replacement requirements

Use Node session cookie, server-side admin DB check, request state compare-and-set/transaction, separate review and notification state, real configured email provider, provider idempotency, retryable delivery, generic customer-safe errors and immutable audit. Do not mark notification sent without provider success. Approval is not payout. The new target currently has no email provider configured; email status must remain not_sent.

## 6. Crypto behavior and constraints

- Wallet connection is EIP-1193 injected-provider access; ETH chain ID `0x1` is labelled Ethereum Mainnet; native balance is read with `eth_getBalance`.
- Wallet connector does not send transactions. It stores provider reference in page global for event listeners and responds to account/chain changes.
- Crypto asset destinations: BTC/Bitcoin (bech32 format), ETH/Ethereum, USDT/TRON TRC-20.
- Admin preset addresses exist in source, but their ownership/control has not been verified. Do not seed them into PostgreSQL or expose as active.
- One canonical destination ID per network; submissions pending; a different admin approves; customer query returns active only.
- Rotation interval is stored as 3 hours and a UI countdown is derived from activation time. Source explicitly states automatic rotation, expiry enforcement, payout pause and notifications are not enabled.
- Domain helpers model provider transaction states and event de-duplication but no actual provider adapter, chain watcher, confirmation/finality service, custody/signing, reconciliation or ledger credit service is established by those helpers.

## 7. Supabase SQL is not the target schema

`supabase/migrations/202612140001_intenegra_customer_platform.sql` references Supabase-specific `auth.users`, `auth.uid()`, `anon`/`authenticated` roles, RLS, `private` schema and Supabase auth triggers. It describes profiles, onboarding, bank accounts, ledger, cards, payments and audit. It does not cover the full legacy collections (including admin allowlist, withdrawals, crypto destinations and internal test cards). Do not execute this migration against Hetzner PostgreSQL. Use only as a historical design reference where appropriate.

## 8. Mapping to current Hetzner replacement

Previously recorded Hetzner implementation includes PostgreSQL schema tables: `users`, `admin_users`, `user_sessions`, `email_verification_tokens`, `password_reset_tokens`, `customer_profiles`, `onboarding_applications`, `bank_accounts`, `ledger_journals`, `ledger_entries`, `account_ledger` view, `payment_requests`, `withdrawal_requests`, `crypto_wallet_destinations`, `issued_cards`, `admin_audit_log`.

Existing API routes reported implemented: health; register/login/logout/me; profile GET/PATCH; onboarding GET/POST; accounts GET; transactions GET. The Hetzner API source is running on loopback behind staging Nginx; this inventory document does not assert that the migration branch contains that server source or that current staging frontend is deployed from this branch.

Existing database safeguards reported: application DB role cannot directly update account balances, ledger journals/entries, admin access or password hashes; ledger/audit tables append-only; balanced-journal triggers; app role narrow column grants; PostgreSQL bound to localhost. Re-test after schema/API changes.

| Legacy capability | Current replacement state | Remaining work |
|---|---|---|
| Email/password registration/login/logout/session | API routes exist and were previously tested | Retest on migration branch/deployment; account recovery and verification. |
| Google OAuth | Not migrated | Decide whether required; implement self-hosted-compatible OAuth flow without Firebase. |
| Email verification | Schema token table exists; no email provider configured | Token lifecycle, delivery provider, expiry, resend, verification enforcement. |
| Password reset | Schema token table exists; no provider/routes | Secure reset flow, provider, rate limits and tests. |
| Customer profile | GET/PATCH exists | Full validation, profile fields and regression tests. |
| Onboarding | GET/POST exists | Admin review endpoints, audit, state transition and integration tests. |
| Customer accounts | GET exists | Admin account provisioning; controlled ledger funding operation. |
| Transactions | GET exists | Durable transaction/ledger integration and pagination. |
| Payment requests | Table exists; API not implemented | Customer create/list, admin review/state machine; no real payment rail assumed. |
| Simulated deposits/manual ledger | DB protections exist | Restricted balanced posting function, admin endpoint, idempotency and audit tests. |
| Withdrawals | Table exists; API not implemented | Customer create/list; admin review/reject; email state; no payout. |
| Crypto destination admin | Table exists; API/UI replacement incomplete | Server-side admin endpoints, two-person approval, verified addresses only. |
| Crypto wallet connector | Legacy browser connector exists | Review/preserve non-custodial connector; keep transfers disabled. |
| Internal test cards | Not represented in current schema | Decide explicit replacement or signed-off retirement. |
| Cards | Schema table exists; no issuer | Admin/customer endpoints only for honest non-issued state; no PAN/CVV storage. |
| Admin dashboard and RBAC | Admin table exists; full admin API not implemented | Server-side role check on every route, pagination, audit. |
| Admin audit | Table exists | Server-generated actor and immutable audit for every privileged mutation. |
| Cloudflare withdrawal Worker | Legacy source inventoried; replacement is Node API | Port required workflow, remove Worker dependency after parity tests. |
| Firebase Hosting/Firestore deploy | Still present in legacy config/workflows | Replace with Hetzner build/deploy process and remove Firebase deploy workflows. |

## 9. Required migration test matrix

Before marking each feature migrated, add tests for:

1. Unauthenticated requests receive 401; authenticated customers cannot access another customer's records by changing IDs.
2. Admin endpoints reject ordinary users and disabled admins; role is re-read server-side from `admin_users`.
3. Customer profile/onboarding validation, duplicate submissions, status transitions and transactional consistency.
4. Account creation is demo-only; balance cannot be directly updated by application role.
5. Ledger journals are balanced, idempotent, append-only, currency-consistent and reject overdrafts/invalid account ownership.
6. Payment request owner scoping, field validation, status transition rules and no false settlement.
7. Withdrawal amount/currency/destination validation, owner scoping, pending-only review, concurrent approval/rejection, audit and notification retry semantics.
8. Email provider failure never reports sent; approval is clearly separate from payout.
9. Crypto destination format, pending-only submission, different-admin approval, active-only customer visibility, immutable audit; no preset address active without verification.
10. Wallet connector account/chain changes and unsupported chain display; no transaction sent by connect.
11. Internal test-card records remain non-payment references or are explicitly retired.
12. Production build, unit tests, API integration tests, DB permission tests, staging smoke tests and visual regression of public/customer/admin pages.

## 10. Evidence gaps and next inventory pass

Not inspected / not established yet:

- GitHub commit history and all branches/tags for removed or historical Firebase code.
- GitHub Actions current workflow enablement, secrets names/values and deployment history.
- Firebase Console Auth providers, authorized domains, email templates, Firestore indexes, deployed rule version, project billing/plan, user accounts and actual collection documents.
- Cloudflare dashboard Worker secrets, routes/custom domains, deployed version, logs and runtime bindings.
- Resend account/domain verification, delivery logs and API key status.
- Exact complete source-level field usage in every CSS/UI branch and all imported dependencies.
- Current deployed Hetzner branch and server-side working tree compared to GitHub migration branch.
- Whether `internalTestCards` is used by any source outside the visible collection rule.
- Whether any additional Firebase APIs occur in Git history, generated bundles, scripts, or files absent from the current tree.

### Next actions (ordered)

1. Inspect full legacy Git history and branches for Firebase/Cloudflare additions/removals.
2. Inspect full AdminPanel, AdminDeposits, WithdrawalPanel and WithdrawalAdmin source line-by-line and record exact field/status contracts.
3. Search every tracked source file for Firebase SDK imports, Firestore collection/document names, Firebase REST URLs, Worker URLs, `VITE_FIREBASE_`, `FIREBASE_`, `RESEND_`, Supabase imports and deployment references.
4. Compare all files on `staging/hetzner-api-migration` with legacy evidence branch; identify any remaining Firebase references and files not yet wired to the API.
5. Update this document with exact API routes, SQL objects, auth scopes, audit events, validation and tests as each replacement is implemented.
6. Only after feature parity and tests, remove Firebase/Cloudflare/Supabase legacy files and deployment workflows from the migration branch. Do not touch production or change public DNS without explicit approval.


## 11. Expanded audit: divergent legacy branches

A second pass examined the repository branch list and compared selected branches against `feature/intenegra-multipage-rebuild`. This revealed substantial additional work outside the baseline branch. These branches are **divergent historical evidence**, not automatically safe/current features. The comparison results showed them ahead by 6–76 commits and behind by 75–76 commits; do not merge them wholesale. Review the relevant commits and tests individually before porting any behavior.

### Branches requiring targeted review

| Branch | Additional evidence found | Migration decision |
|---|---|---|
| `security/hardening-before-public-pentest` | Firebase Functions v2 callable backend; server-side wallet ownership signature verification; Firestore-backed internal ledger; extended Firestore rules and tests; Firestore indexes; customer ledger history/transfers; self-custody wallet UI; support for wallet verification. | Important additional scope. Port only required behavior to Hetzner Node/PostgreSQL after security review; never deploy Firebase Functions. |
| `feature/ledger-history-security-readiness` | Similar callable ledger functions, customer ledger accounts/journals/entries/idempotency, ledger history/transfers, self-custody wallet verification, rules tests and indexes. | Historical implementation evidence; compare to the security branch and avoid duplicating work. |
| `feature/approved-treasury-wallet-registry` | `src/config/treasuryWallets.js` contains proposed ETH/BTC/TRON USDT treasury addresses, all explicitly pending activation with transfers disabled. | Do not import/activate addresses until independent control/ownership verification and separate-admin approval. |
| `feat/multichain-deposit-foundation` | BTC, ETH, ERC-20 USDT and SOL network metadata; deposit observation policy; confirmation/finality/destination/duplicate checks; admin credit-instruction builder; tests. All networks disabled and receiving addresses unconfigured. | Preserve as policy/test evidence only; requires trusted chain watcher, finality policy, ownership verification, custody and DB idempotency before any live deposit. |
| `feat/bitcoin-deposit-requests` | Admin BTC manual review queue reads `btcDepositRequests`, displays TXID and explorer link, marks reviewed/rejected, explicitly does not credit balance. | Collection/API/UI not in baseline schema. Decide whether manual evidence submission remains in scope; never credit from manual review alone. |
| `fix/retry-failed-approval-notification` | Later Worker/email retry work and additional support UI/modules. | Inspect notification state machine and retry semantics; do not copy Firebase Worker. |
| `fix/firestore-reviewed-at-timestamp` | Additional Worker/rules timestamp changes. | Historical fix evidence; use database-native timestamps and atomic state transitions on target. |
| `fix/firestore-crypto-rules-compilation` | Additional crypto rules, deposit policy files/tests, BTC admin deposits, multichain support. | Preserve security test intent; reimplement as API/DB tests. |
| `fix/firebase-customer-email-lookup`, `fix/customer-email-verification-delivery`, `fix/customer-email-notifications` | Later changes to Firebase email lookup/verification and Worker notifications. | Inspect source diffs before defining target email parity; email provider is not currently configured on Hetzner. |
| `fix/admin-customer-ledger-sync` | Later Firestore ledger, admin adjustment, ledger history and transfer UI. | Review server/client split and permission tests; never allow browser balance writes in target. |
| `feat/automatic-customer-eur-account`, `fix/ensure-eur-account-before-dashboard`, `fix/customer-eur-account-read-permission` | Automatic customer EUR account provisioning and related read/access fixes. | Determine if this behavior is desired; target account provisioning must be transactional, server-owned and explicitly demo-only until real banking rails exist. |

## 12. Additional Firebase Functions discovered outside the baseline branch

On `security/hardening-before-public-pentest`, source files `functions/index.js` and `functions/ledger.js` implement a second backend layer using Firebase Admin SDK and Firebase Functions v2. These are separate from the Cloudflare Worker.

### Callable function exports

- `createLedgerAccount`: requires authenticated, email-verified administrator; checks `adminUsers/{uid}.enabled`; creates a zero-balance `ledgerAccounts` document for a specified owner UID, currency and account name.
- `postInternalTransfer`: requires authenticated, email-verified customer; validates distinct source/destination account IDs, positive integer minor units (maximum 1,000,000,000), supported currency, 16–128 character idempotency key and reference max 120; transaction checks account ownership, active status, same currency, sufficient source balance and safe destination balance; updates both account balances, creates posted journal, debit/credit entries and idempotency record atomically.
- `createWalletVerificationChallenge`: authenticated user; Ethereum or TRON address normalization; exact configured application-origin check; per-user/network 15-second challenge rate limit; random 48-hex challenge ID and nonce; five-minute expiry; challenge explicitly says signature does not authorize transfers.
- `verifyWalletOwnership`: authenticated owner-only challenge; single-use challenge consumed transactionally; verifies Ethereum EIP-191 personal-sign or TRON TIP-191 signature; enforces one owner per address/network; replaces prior wallet claim atomically; stores verified wallet link.

Functions are configured for region `europe-west2`, max instances 10. The wallet challenge callable requires `APP_ORIGIN` to be configured to an exact HTTPS origin (localhost HTTP allowed for local development). The source README says the Firebase Functions deployment requires the Blaze plan. This was a Firebase deployment dependency, not a requirement for Hetzner.

### Additional Firestore collections discovered

The expanded Firestore rules at the security branch include these additional paths:

| Collection | Purpose evidenced by source | Target decision |
|---|---|---|
| `walletLinks` | Server-created verified wallet links; owner read-only. | Add a PostgreSQL wallet-link record only if ownership verification is implemented; unique owner/network/address constraints. |
| `walletChallenges` | Single-use, expiring wallet-signature challenge; browser access denied. | Server-only challenge table with expiry, consumed timestamp and replay protection. |
| `walletChallengeLimits` | Per-user/network challenge rate limiting. | API rate limit or DB-backed per-user/network throttle. |
| `walletAddressClaims` | Unique ownership claim for chain/address. | Unique normalized chain/address constraint; atomic relink policy. |
| `ledgerAccounts` | Customer-owned internal accounts with currency, status, balances and available balance. | Map to `bank_accounts` only after reconciling field/status semantics; keep demo/simulated markers. |
| `ledgerJournals` | Posted internal transfer journals, source/destination, owner, currency, amount and balanced totals. | Map to `ledger_journals`; use DB transaction/function. |
| `ledgerEntries` | Debit/credit entries linked to journal and account. | Map to `ledger_entries`; append-only. |
| `ledgerIdempotency` | Unique transfer retry key and original request binding. | Map to unique idempotency key in PostgreSQL; reject reuse with different parameters. |
| `adminLedgerAdjustments` | Admin adjustment request/workflow records. | Not in baseline schema; decide whether to add as a separate adjustment request/audit model. |
| `supportRequests` | Customer support tickets; customer creates/lists own tickets; admins list/reply/update status and write audit. | Not in baseline schema; add customer-scoped support API and admin response/audit API if retained. |
| `btcDepositRequests` | Appears on `feat/bitcoin-deposit-requests`; manual TXID review queue only. | Not in baseline schema; separate evidence-submission table if retained, no automatic credit. |

The expanded rule file also includes `internalTestCards` and the original collections. A complete path inventory from this branch is: `adminUsers`, `customerProfiles`, `onboardingApplications`, `bankAccounts`, `walletLinks`, `walletChallenges`, `walletChallengeLimits`, `walletAddressClaims`, `paymentRequests`, `accountLedger`, `withdrawalRequests`, `internalTestCards`, `adminAuditLog`, `ledgerAccounts`, `adminLedgerAdjustments`, `ledgerJournals`, `ledgerEntries`, `ledgerIdempotency`, and the catch-all default-deny rule. Other feature branches add `supportRequests` and `btcDepositRequests`.

### Ledger implementation caveat

The historical Functions implementation records internal book transfers only and explicitly disclaims external settlement. It directly updates two `ledgerAccounts.balanceMinor` fields within a Firestore transaction and creates matching debit/credit entries. This is safer than client-side writes but remains a Firestore-specific implementation. The Hetzner replacement must implement the same business invariants using PostgreSQL transactions and the restricted ledger posting function; do not copy the old Firebase Functions SDK or data model blindly.

### Wallet ownership verification caveat

The old `SelfCustodyWallets.jsx` branch reads USDT balance from a public Ethereum JSON-RPC endpoint, uses MetaMask/Trust Wallet EIP-1193, and contains a UI gate `VITE_WALLET_VERIFICATION_ENABLED`. It calls the Firebase callable verification functions only when enabled. The Functions README says the UI must not be deployed before Functions and Firestore rules, while the component itself fails closed if verification is not configured. This feature is distinct from the simpler wallet-connect-only component in the baseline branch. If retained, port the challenge/signature verification to Node and PostgreSQL; do not accept a browser-supplied `verified: true` flag.

## 13. Additional historical source behavior to inventory

- `supportRequests`: customer creates ticket with subject max 120, category, message 15–4,000 chars, status open, owner UID/email, created/updated timestamps; customer list capped at 50. Admin list capped at 200; admin response max 4,000 chars, status and repliedBy/repliedAt fields updated; audit action `support_reply_sent`.
- `btcDepositRequests`: admin reads latest records ordered by creation; shows BTC amount in satoshis converted to BTC, owner UID, submitted TXID, destination and timestamp; links to mempool.space; review states `reviewed` or `rejected`; UI explicitly states marking reviewed does not credit customer balance.
- `CRYPTO_DEPOSIT_NETWORKS` in the multichain branch defines disabled mainnet metadata for BTC, native ETH, USDT ERC-20 and SOL; receivingAddress null, requiredConfirmations null, enabled false. Network metadata includes chain family, decimals, wallet provider names and transaction hash regex.
- `evaluateDepositObservation` checks network/asset/hash/amount, integer confirmation count, configured confirmation policy, destination verification/match, chain finality and duplicate flag. It is a pure policy check, not an RPC verifier.
- `createAdminDepositCreditInstruction` requires pending_admin_review, verified/eligible chain observation, owner, network, asset, atomic-unit amount, TXID, authenticated admin identity and idempotency key; emits a ready-for-server-ledger instruction only. Persistence/chain verification are explicitly external requirements.
- `TREASURY_DESTINATIONS` in the treasury registry branch defines proposed ETH/BTC/TRON USDT addresses as `pending_admin_activation`, `transfersEnabled:false`; configuration itself states it is not active and must not be used until trusted backend, validation, approval and monitoring exist. Do not expose or activate these values without independent verification.

## 14. Commit-history audit

The legacy feature branch contains at least 200 commits across the two history pages inspected. The commit subjects show a substantial number of small implementation and repair steps that are not visible from the final source alone. The history includes, among others:

- Initial React/Vite app and branding; GitHub Pages path/workflow and Firebase Hosting setup.
- Supabase schema/client introduction followed by replacement with Firebase SDK and Firebase client initialization.
- Firestore customer security rules; Firebase Hosting and Firestore rules deployment; Firebase web config fallback and API-key casing fixes.
- Customer authentication/dashboard; Google sign-in; admin allowlist diagnostics and admin console.
- Withdrawal UI, security rules, Cloudflare Worker deployment config, verified-email approval email, email-status updates, and Firestore query/index workarounds.
- Admin demo account creation and funding ledger; simulated-account restrictions; customer balance disclosures; audited balance adjustment rules.
- Branding, responsive design, mobile navigation and accessibility fixes; explicit non-issued card status and removal of internal card-number generator.
- Crypto provider-neutral transaction state machine, event idempotency, MetaMask/Trust Wallet-only connector, EIP-1193 handling, ETH mainnet-only initial display.
- Crypto destination validation, per-network address formats, canonical destination, second-admin approval, atomic audit, server timestamps, Firestore rule compilation/consolidation fixes.
- Three-hour manual wallet rotation countdown and explicit documentation that automatic rotation is not implemented.
- Multiple documentation and test updates.

The commit list inspected is not a complete all-branch Git history. In particular, later feature branches contain additional Cloud Functions, ledger history, support, BTC deposit and multichain work. Continue inspecting the branch-specific commit diffs before deciding feature parity.

## 15. Updated target migration gaps

The original PostgreSQL schema/API does **not yet** cover all additional branch evidence. Add these explicit decisions to the backlog:

1. Support ticket/customer support workflow (`supportRequests`) — missing PostgreSQL table/API/UI replacement.
2. Verified wallet ownership challenge, single-use nonce, signature verification and unique wallet claims — missing from Hetzner target.
3. Internal ledger accounts/journals/entries/idempotency parity — reconcile historical Functions model with current schema; don't maintain two conflicting ledger models.
4. Admin ledger adjustment request workflow — missing explicit table/API.
5. BTC deposit submission/manual review queue — decide whether to implement; never imply review equals credit.
6. Multichain deposit observation policy — retain pure tests if desired, but mainnet disabled until trusted RPC/indexer, finality, verified treasury custody and admin controls.
7. Internal test-card references — still not mapped to PostgreSQL.
8. Email verification/password reset/customer notification — multiple later Firebase branches contain work beyond baseline; inspect exact diffs and port using a configured email provider.
9. Automatic EUR account provisioning — review related branches and desired semantics; no real IBAN/payment rail implied.
10. GitHub Actions deploy paths — baseline has Firebase Hosting workflows; divergent branches include Cloudflare Worker deploy and Firestore rules tests workflows. All legacy deployment paths must be retired in favor of explicit Hetzner deployment after cutover.


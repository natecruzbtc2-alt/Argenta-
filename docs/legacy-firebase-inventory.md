# InteNegra legacy Firebase source inventory

**Status:** preserved first-pass field-level notes; superseded by the expanded canonical inventory.  
**Evidence branch:** `feature/intenegra-multipage-rebuild`  
**Migration branch receiving this document:** `staging/hetzner-api-migration`  
**Target architecture:** React frontend + self-hosted Node.js API + PostgreSQL on Hetzner. Firebase, Supabase and Cloudflare are legacy evidence only and are not approved target services.

> **Current canonical record:** [docs/LEGACY-FIREBASE-INVENTORY.md](./LEGACY-FIREBASE-INVENTORY.md). This file retains the earlier detailed field-level notes; use the canonical document for the expanded branch, Functions, support, ledger, crypto-deposit and Git-history audit.

## Audit rules

- Record behavior only when it is evidenced by source or configuration.
- Distinguish UI affordances, client-side Firestore operations, Firestore Rules authorization, and Cloudflare Worker behavior. A button or tab is not proof that a backend operation succeeds.
- Never migrate client-supplied owner/admin identifiers as authority. Derive customer identity from the authenticated server session; re-check administrator membership server-side.
- Keep demo balances explicitly simulated. No old workflow establishes real-money settlement.
- Do not activate preset crypto destinations without independent proof of ownership/control and a separate-admin approval.
- Worker implementation, Firebase Console state, deployed Firestore indexes/data and historical deployment state remain unverified.

## 1. Files inspected

| File | Evidence captured |
|---|---|
| `src/portal/Portal.jsx` | Firebase auth state, email/password signup/login, Google popup, profile creation/read, admin allowlist read, customer account/payment reads, onboarding writes, customer navigation and unavailable-service messaging |
| `src/portal/AdminPanel.jsx` | Admin data reads, list limits, onboarding review writes, audit writes, navigation and explicit unavailable-provider/card states |
| `src/portal/AdminDeposits.jsx` | Test-account creation, transactional simulated credit, ledger/audit writes, input constraints and account/ledger list reads |
| `src/portal/WithdrawalPanel.jsx` | Customer request validation, creation and recent-request read |
| `src/portal/WithdrawalAdmin.jsx` | Recent-request read and Cloudflare Worker approval/rejection calls with Firebase ID token |
| `src/crypto/AdminCryptoWallets.jsx` | Destination presets, validation, pending submission, two-person approval, audit writes and draft rotation display |
| `src/crypto/CryptoZone.jsx` | Active-destination read, customer display, copy action and explicit non-operational warnings |
| `src/crypto/WalletConnect.jsx` | EIP-1193 provider detection, wallet connect, chain/balance reads, account/chain events, disconnect |
| `src/crypto/address-validation.js` | ETH, BTC bech32 and TRON address-format regexes |
| `src/crypto/domain.js` | Crypto transaction type/status vocabulary, transition rules, provider-reference matching and processed-event helper |
| `src/crypto/provider-contract.md` | Allowed wallet providers and non-custodial connection/transaction safety contract |
| `src/banking/ledger.js` | In-memory deterministic double-entry ledger; not durable or production settlement |
| `src/lib/firebase.js` | Firebase App/Auth/Firestore initialization and Vite environment fallbacks |
| `firestore.rules` | Firestore authorization helpers, collection rules, field restrictions and default deny |
| `firebase.json` | Hosting dist directory, SPA rewrite and Firestore rules path |
| `.firebaserc` | Default Firebase project identifier (not reproduced here) |
| `package.json` | Firebase dependency declaration |
| `src/lib/supabase.js` | Separate legacy Supabase client; not part of target architecture |

## 2. Firestore collections and exact observed access intent

| Collection | Observed client operation | Rules behavior observed | Target mapping / notes |
|---|---|---|---|
| `adminUsers/{uid}` | Portal reads signed-in UID document | Owner may read own record; all client writes denied | `admin_users`; API must query enabled status on every admin request; app DB role has SELECT only |
| `customerProfiles/{uid}` | Signup/Google first sign-in create; customer read/update; admin list/review | Owner/admin read; owner create constrained keys and `not_started`; owner updates limited to legal name/country/status; admin may update onboarding status; delete denied | `customer_profiles` + `users`; session-scoped profile endpoints; admin review transaction and audit |
| `onboardingApplications/{id}` | Customer create; admin list/update review | Customer creates own submitted record with allowlisted fields; owner/admin read; enabled admin updates status/review fields only; delete denied | `onboarding_applications`; unique active-application check; server-side review route; atomic profile/application update + audit |
| `bankAccounts/{id}` | Customer owner-filtered read; admin list/create; test-credit transaction updates balance | Owner/admin read; admin create only zero-balance active simulated demo account; admin update constrained to balance/timestamps and demo invariants; delete denied | `bank_accounts`; API creates zero-balance demo account; no direct balance updates; controlled ledger posting only |
| `paymentRequests/{id}` | Customer owner-filtered read (limit 8) | Owner/admin read; all writes denied | `payment_requests`; no legacy Firestore create flow was observed in inspected portal; implement only after intended request semantics are specified |
| `accountLedger/{id}` | Admin reads; test-credit transaction creates manual-credit row | Owner/admin read; admin create with allowlisted fields, amount/currency/type/direction checks and atomic same-owner simulated-account checks; update/delete denied | `ledger_journals`, `ledger_entries`, `account_ledger`; balanced server-controlled journal posting, idempotency, audit |
| `withdrawalRequests/{id}` | Customer creates and reads own latest 25; admin reads latest 200; admin actions go to Worker | Owner creates constrained pending request; owner/admin read; update rule has an apparent schema mismatch described below; delete denied | `withdrawal_requests`; authenticated customer create/list; admin review API; approval is not payout; email remains not_sent without configured provider |
| `internalTestCards/{id}` | No client usage identified in inspected files | Owner/admin read; admin create only internal test reference, not payment card; admin status-only updates; delete denied | Not yet mapped to a PostgreSQL table or API. Clarify whether this is still required; do not conflate with issued cards |
| `cryptoWalletDestinations/{networkCode}` | Admin list/get/set/update; customer active-only list | Admin reads; authenticated customer may read active records; create/update validates canonical network, address format and pending state; different admin must approve; delete denied | `crypto_wallet_destinations`; server-side format/allowlist and two-person approval; audit every change; no preset activation absent verification |
| `adminAuditLog/{id}` | Admin create/read; events ordered newest-first, limit 100 | Enabled admin create with actor UID match and allowed keys; admin read; update/delete denied | `admin_audit_log`; append-only; actor derived from session, not request body |

The rules define helpers `signedIn`, `owns`, `isAdmin`, `isSupportedCurrency`, `isDemoAccount` and `validCryptoDestinationAddress`. Supported currencies in these rules are EUR, GBP and USD. Demo accounts require `ledgerMode == simulated`, `isRealFunds == false`, and `accountType == demo_balance`. Unmatched paths default to deny.

## 3. Source-level workflow record

### Customer authentication and portal

- `onAuthStateChanged` restores Firebase Auth session.
- Email/password registration creates Firebase Auth user, creates `customerProfiles/{uid}` with email, preferred name, `not_started` status and server timestamp, sends email verification, switches to sign-in mode, then signs the user out.
- Email/password sign-in uses Firebase Auth.
- Google sign-in uses `GoogleAuthProvider` and popup with account selection; first sign-in creates a customer profile if absent.
- Portal independently reads `adminUsers/{uid}` and checks `enabled === true`; failure is surfaced as a message.
- Portal reads own customer profile, own bank accounts and up to 8 own payment requests.
- Navigation includes overview, accounts, payments, cards, withdrawals, crypto wallet, buy/sell crypto, crypto transfers, transactions, profile/settings, security and support.
- UI explicitly states card issuance and live payment services are unavailable; card details are not issued and controls are disabled.
- Security panel states additional session management, MFA and security-event history remain part of implementation.

### Onboarding and admin review

- Customer submission includes legal name, country code and customer type (individual/business); application starts as submitted.
- Client writes onboarding application and profile status as separate writes (not atomic in the old client).
- Admin page loads up to 300 customer profiles, 300 applications and 100 newest audit events.
- Customer search is client-side against loaded name/email values.
- Admin approval/rejection updates application status/reviewer/timestamp, updates customer profile onboarding status, then creates audit event. These are separate writes in the old client and can partially succeed.
- Replacement should perform review, profile update and audit in one database transaction.

### Test accounts and simulated ledger

- Admin test-ledger page loads up to 300 bank accounts and 300 ledger rows.
- Account reference is generated from random bytes; account is created active with zero balance, `demo_balance`, `simulated`, `isRealFunds:false`.
- Credit input is converted to integer minor units; must be a positive safe integer and at most 100,000,000 minor units (1,000,000.00 in the UI).
- Credit transaction re-reads account and requires active, simulated, non-real-funds account and unchanged currency; calculates next balance; updates account balance; inserts `manual_credit` credit ledger row; inserts audit event in one Firestore transaction.
- Description is trimmed and truncated to 120 characters; default is Manual admin credit.
- UI says no money was transferred/deposited. New design must use balanced journal entries and a protected DB posting function, never direct app-role balance writes.

### Withdrawals

- Customer form accepts EUR/GBP/USD; positive amount, at most 100,000,000 minor units; destination label trimmed and truncated to 100 characters.
- Creates pending request with `emailStatus:not_sent`; customer list is latest 25 (the old query filters owner and limits 25, then sorts locally).
- Admin list is newest 200.
- Admin action obtains Firebase ID token and POSTs to `https://argenta.natecruzbtc2.workers.dev/withdrawals/{requestId}/{approve|reject}`, JSON body `{}`.
- Frontend expects JSON and checks `emailSent` to display email-sent/not-sent message. Worker implementation and actual delivery are not inspected; do not assume email delivery or payout.
- New admin action must use cookie session + server-side admin check; never trust Firebase bearer tokens or client-supplied reviewer IDs.

### Crypto destination administration and customer view

- Admin presets exist for BTC/Bitcoin, ETH/Ethereum and USDT/TRON. They are literal address suggestions in source, not evidence of ownership, custody or safety. Do not copy these values into live configuration.
- Client validates ETH `0x` 40-hex format, BTC `bc1` format and TRON `T` base58 format.
- Destination document ID is canonical network code. Submission resets status to `pending_approval`, stores submitter and timestamps, sets three-hour rotation metadata and clears approval metadata; an audit row records old/new address.
- Separate admin approval sets active and approval metadata and adds audit row; creator cannot approve own submission.
- Customer Crypto Zone reads only active destinations and displays copy controls.
- Three-hour rotation is only a displayed/calculated draft interval. Source explicitly says no automatic scheduling, payout pause, expiry enforcement or notifications.
- Source explicitly says no blockchain monitoring, confirmations, EUR ledger crediting, signing, withdrawals or payouts are active.

### Wallet connection and crypto domain helpers

- WalletConnect detects MetaMask by `isMetaMask`; Trust Wallet via `window.trustwallet.ethereum` or provider flags.
- Calls `eth_requestAccounts`, `eth_chainId`, `eth_getBalance`; displays native balance; handles `accountsChanged` and `chainChanged`; exposes disconnect. It does not submit a transaction.
- Only Ethereum Mainnet chain ID `0x1` is named. BTC and TRON are not connected through this EIP-1193 component.
- `domain.js` defines deposit/withdrawal/buy/sell/transfer types; created/pending/confirming/processing/completed/failed/cancelled/reversed statuses; allowed transitions; provider and provider-reference matching; event ID validation; duplicate-event helper. These are pure domain helpers, not a live provider integration.
- Provider contract forbids custodial keys, recovery phrases, external QR pairing, wallet aggregators and unapproved wallet providers. Wallet-native swaps are not InteNegra exchange services.

## 4. Firestore Rules discrepancies and migration decisions

1. **Payment requests:** client reads own records, but rules deny all writes. Inspected Portal has no Firestore create/update operation for payment requests. Do not infer a working customer payment submission workflow.
2. **Withdrawal update rule mismatch:** `withdrawalRequests` update rule has an allowlist of crypto destination fields (`asset`, `network`, `address`, `approvedBy`, etc.), while its subsequent conditions refer to `reviewedBy`, `reviewedAt` and `emailStatus`. This is internally inconsistent. The inspected admin UI calls the Worker instead of updating Firestore. Do not port the malformed rule as a valid withdrawal authorization policy.
3. **Internal test cards:** collection is defined in rules but no usage was found in inspected UI files. Clarify intended workflow before implementing.
4. **Client-side multi-write admin workflows:** onboarding review uses sequential writes; deposit credit and crypto destination actions use Firestore transactions/batches. New server APIs should make related state + audit writes atomic.
5. **Crypto rotation:** interval metadata and UI countdown do not implement actual rotation.
6. **Preset addresses:** hard-coded presets are not verified destination ownership. Never seed/activate automatically.

## 5. Configuration/deployment evidence

- `src/lib/firebase.js` imports Firebase App, Auth and Firestore SDKs; reads `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`; each has a hard-coded fallback. Do not copy these settings to Hetzner.
- `package.json` declares `firebase: latest`.
- `.firebaserc` specifies a default project.
- `firebase.json` publishes `dist`, ignores hidden files and node_modules, rewrites all routes to `/index.html`, and points Firestore rules to `firestore.rules`.
- `firestore.rules` is the repository rules source.
- `src/lib/supabase.js` separately reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`; it is not an approved target dependency.
- Cloudflare Worker URL is hard-coded in WithdrawalAdmin. Worker source/configuration was not located in the files inspected.
- No claim is made here about Firebase Console OAuth allowlists, email templates, indexes, billing plan, deployed rules version, Auth users, Firestore data or historical deploy commands.

## 6. Replacement contract matrix (initial)

| Legacy capability | Replacement API / service contract | PostgreSQL records | Authorization / validation | Audit and tests required |
|---|---|---|---|---|
| Register/login/logout/session | `POST /api/auth/register`, `/login`, `/logout`; `GET /api/auth/me` | `users`, `user_sessions`, `customer_profiles` | scrypt password hash; random opaque session; hash stored server-side; HttpOnly cookie; no client owner ID | registration/login/logout/session expiry, suspended user, cookie/origin/rate-limit tests |
| Customer profile | `GET/PATCH /api/profile` | `users`, `customer_profiles` | session-derived user; allowlisted fields | owner isolation, field validation, DB privilege tests |
| Onboarding | `GET/POST /api/onboarding`; admin review endpoint pending | `onboarding_applications`, `customer_profiles`, `admin_audit_log` | session owner; legal name 2–160; 2-letter country; individual/business; reject duplicate active application; admin DB re-check | transaction atomicity, owner isolation, duplicate and status transition tests |
| Customer accounts | `GET /api/accounts`; admin create route pending | `bank_accounts` | session-derived owner; only demo/simulated records until separately approved product | cross-user access, account creation constraints |
| Account ledger | `GET /api/transactions`; protected posting function + admin credit/debit route pending | `ledger_journals`, `ledger_entries`, `bank_accounts`, `admin_audit_log` | balanced double-entry, positive integer minor units, currency/account match, idempotency, no direct balance updates | balanced/unbalanced, insufficient funds, duplicate key, concurrent posting, append-only, privilege tests |
| Payment requests | route not yet specified; old Firestore rules deny writes | `payment_requests` | define actual product semantics first; session owner; admin review as required | explicitly test that unsupported creation is denied until designed |
| Withdrawals | customer create/list + admin list/review routes pending | `withdrawal_requests`, `admin_audit_log` | session owner; amount <= 100,000,000 minor units; label <= 100; admin re-check; review is not payout | owner isolation, status transitions, duplicate review, no payout claim, email remains not_sent |
| Crypto destinations | admin list/submit/approve + customer active-list routes pending | `crypto_wallet_destinations`, `admin_audit_log` | network allowlist/address format; creator != approver; ownership verification is a separate prerequisite | invalid network/address, self-approval denial, audit atomicity, no auto-activation |
| Internal test cards | API/table not yet designed | not currently mapped | clarify if collection remains required; explicitly not payment cards | create/update ownership and status tests if retained |
| Admin audit | admin read endpoint + server-only audit writes | `admin_audit_log` | actor derived from session; append-only | actor spoofing denied, update/delete denied, audit atomicity |
| Wallet connection | client-only EIP-1193 public read | no server secret/key storage | approved wallet providers only; no seed phrase/private key | provider detection, account/chain changes, rejection, disconnect, no transaction broadcast |

## 7. Evidence gaps / remaining inventory work

This first-pass audit is not yet exhaustive. Still required:

- Enumerate the complete Git tree and inspect every source, test, script, config and workflow file for Firebase SDK imports, collection paths, callable functions, Storage, Messaging, Analytics, Remote Config, App Check, Functions, Hosting and environment variables.
- Search all branches and Git history for older/deleted Firebase and Cloudflare implementations; the current audit is limited to the named feature branch and listed files.
- Locate Worker source, deployment config, secrets references, route handlers and tests; if outside this repository, request its repository/export. Frontend source alone cannot establish Worker internals.
- Inspect all Vite/build/test configuration, lockfiles, CI workflows, hosting headers/rewrites, Firestore index files and any emulator configuration.
- Inspect all other portal modules and shared components, including cards, payments, customer support, security, profile/settings and route-specific screens.
- Inspect test files for intended edge cases and compare source behavior against the PostgreSQL migration schema/API.
- Firebase Console and deployed project configuration/data are outside repository evidence and have not been inspected.

## 8. Audit completion criteria

Do not mark the inventory complete until every repository file and relevant historical deployment artifact has been classified, every backend call has an identified replacement or an explicit "not implemented / not authorized" disposition, every Firestore rule has a server-side equivalent or documented removal decision, and every migrated workflow has positive, negative, authorization, audit and concurrency tests.

**No Firebase service is to be reconnected. No production DNS, public ports, payment rails, blockchain mainnets or real-funds operations are authorized by this inventory.**

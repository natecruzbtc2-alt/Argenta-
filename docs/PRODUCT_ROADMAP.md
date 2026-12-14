# Argenta product roadmap

Status: planning baseline only. No live banking or card-issuing capability is claimed.

## Objective
Build a polished customer financial-services portal and a separate secure operations console. Provider systems remain authoritative for money and card credentials.

## Phase 0 — verify programme and providers
Identify the banking API provider, card issuer/processor/programme manager, card network and BIN sponsorship; obtain API documentation and sandbox access; document supported countries/currencies, KYC/AML responsibilities, webhook signatures, PCI DSS scope, secure card-data display, 3-D Secure, settlement and disputes. Confirm legal authority and rights to use the product brand. Keep live money movement and live issuance disabled until verified.

## Phase 1 — product foundation
Redesign the customer portal with a professional responsive banking design system. Separate public site, customer portal and staff console. Add accessible loading, empty, error and verification states; domain models; tests; and clearly labelled demo data.

## Phase 2 — identity and onboarding
Harden email/Google authentication, verification, recovery and sessions. Add staff MFA. Build onboarding review workflows and integrate KYC/AML only with verified providers. Customers must never set their own approval status, role, account, balance or card.

## Phase 3 — administrator console
Implement server-enforced role-based permissions (support, onboarding, operations, compliance, finance, super-admin), customer search, application review, account/card status, transaction investigation, maker-checker approvals and append-only audit events. No silent balance edits or audit deletion.

## Phase 4 — banking integration
Build a server-side adapter using managed secrets. Verify webhook signatures; implement idempotency, replay protection, retries, reconciliation and monitoring. Read authoritative accounts, balances and transactions. Execute only provider-supported payments through server-side risk checks, limits and approval workflows. Any correction must be a documented provider-reconciled adjustment, never a client-side balance edit.

## Phase 5 — card issuing
Integrate the verified processor API server-side. Issue virtual/physical cards only for eligible approved customers and within programme rules. PAN, expiry and CVV/CVC must be generated and controlled by the issuer/processor. Reveal credentials only through processor-hosted secure components or approved tokenised flows. Never generate arbitrary usable-looking credentials in the app, store CVV, or log full PAN/CVV. Add activate, freeze, replace, terminate, limits, events and 3-D Secure where supported.

## Phase 6 — launch readiness
Complete threat modelling, penetration testing, dependency/secret scans, access reviews, backup/restore tests, incident runbooks, monitoring, privacy/retention policies, complaints handling, legal/compliance review, rollout and rollback plans. Production requires provider, security, compliance and operations sign-off.

## Inputs needed to begin provider integration
1. Banking provider legal/product name.
2. Card issuing processor or programme manager name and card network(s).
3. API documentation URL or non-secret integration guide.
4. Confirmation of sandbox/test programme access.
5. Approved countries and currencies.

Never share API keys, private keys, passwords, service-account JSON, full PANs or CVVs in chat or source control. Use managed secrets and least-privilege credentials.

## Repository baseline — reviewed 14 December 2026
The repository is a React/Vite frontend with Firebase Authentication and Firestore. The customer portal supports authentication and a basic onboarding application. Firestore rules deny client writes to bank accounts and payment requests. There is no admin console, provider adapter, card issuance integration or verified live-money workflow. This roadmap is a plan, not evidence of those capabilities.

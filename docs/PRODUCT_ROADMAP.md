# Argenta product roadmap

Status: initial administrator console and internal test-reference workflow implemented on the feature branch. No live banking, payment processing or card-issuing capability is claimed.

## Objective
Build a polished customer financial-services portal and a separately authorised operations console. Provider systems remain authoritative for money and genuine payment-card credentials.

## Phase 0 — verify programme and providers
Identify any banking API provider, card issuer/processor/programme manager, card network and BIN sponsorship before considering live services. Obtain API documentation and sandbox access; document supported countries/currencies, KYC/AML responsibilities, webhook signatures, PCI DSS scope, secure card-data display, 3-D Secure, settlement and disputes. Confirm legal authority and rights to use the product brand. Keep live money movement and live issuance disabled until verified.

## Phase 1 — product foundation
Redesign the customer portal with a professional responsive design system. Separate public site, customer portal and staff console. Add accessible loading, empty, error and verification states; domain models; tests; and clearly labelled demo data.

## Phase 2 — identity and onboarding
Harden email/Google authentication, verification, recovery and sessions. Require staff MFA. Build onboarding review workflows and integrate KYC/AML only with verified providers. Customers must never set their own approval status, role, account, balance or card.

## Phase 3 — administrator console (first pass implemented)
The feature branch adds an allowlisted Operations Console with customer directory/search, onboarding approve/reject, internal test-reference creation and status management, summary metrics, and an append-only administrator audit log. Firestore rules enforce access using an adminUsers/{uid} record with enabled: true; clients cannot grant themselves admin access or write audit events. See docs/ADMIN_SETUP.md for first-admin provisioning and rules deployment.

The 16-digit numeric reference is deliberately generated to fail the payment-card Luhn check. It is a TEST/INTERNAL identifier only, cannot be used for payments, has no CVV, and is not a payment card. Its activate/freeze/cancel status changes only the internal record.

This is a first pass, not a production-grade staff IAM system: it currently uses a single admin allowlist rather than role granularity, staff MFA enforcement, maker-checker approvals, or a server-side audit writer. Those are required before production.

## Phase 4 — banking integration
If authorised providers are selected, build a server-side adapter using managed secrets. Verify webhook signatures; implement idempotency, replay protection, retries, reconciliation and monitoring. Read authoritative accounts, balances and transactions. Execute only provider-supported payments through server-side risk checks, limits and approval workflows. Any correction must be a documented provider-reconciled adjustment, never a client-side balance edit.

## Phase 5 — genuine card issuing
Only a verified issuer/processor may generate genuine payment-card credentials. Reveal credentials only through processor-hosted secure components or approved tokenised flows. Never generate arbitrary payment credentials in the app, store CVV, or log full PAN/CVV. Add activate, freeze, replace, terminate, limits, events and 3-D Secure where supported.

## Phase 6 — launch readiness
Complete threat modelling, penetration testing, dependency/secret scans, access reviews, backup/restore tests, incident runbooks, monitoring, privacy/retention policies, complaints handling, legal/compliance review, rollout and rollback plans. Production requires provider, security, compliance and operations sign-off.

## Repository limitations
This is a React/Vite frontend with Firebase Authentication and Firestore. A UI and ruleset are not a regulated banking service. No live accounts, balances, deposits, payment execution or genuine card issuance are implemented. Verify rights to the Argenta name/branding and do not imply official affiliation unless authorised.

Never share API keys, private keys, passwords, service-account JSON, full PANs or CVVs in chat or source control. Use managed secrets and least-privilege credentials.

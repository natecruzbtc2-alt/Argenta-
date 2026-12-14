# InteNegra / Argenta — platform build status

## Implemented in GitHub

- Added a customer portal route at ?portal=banking, linked from the main site.
- Added Supabase Auth sign-up, sign-in, session persistence and sign-out integration.
- Added customer onboarding submission and customer-only views for profiles, accounts and payment requests.
- Added a dedicated Supabase migration for customer profiles, onboarding applications, bank accounts, card metadata, payment requests, private ledger journals/entries and audit events.
- Enabled row-level security and restricted customer-facing writes. Customers cannot create accounts, change balances, issue cards, post ledger entries or settle payments.
- Card schema excludes PAN, CVV, PIN and authentication data.
- Added .env.example. Only a Supabase URL and publishable key are intended for the browser.
- Kept the standalone customer portal reachable through a query route to work with GitHub Pages static hosting.

## Infrastructure blocker

The connected Supabase organization has two active free projects and cannot create a third. The existing deposit-board project contains unrelated records. The other existing project contains legacy financial/crypto tables, including password-like columns, floating-point balances and tables without row-level security. Neither existing project was modified or selected.

A dedicated Supabase project must be provisioned before customer registration or data storage can operate. The organization owner must upgrade the organization or free an existing project only after confirming it is safe to remove. Then apply the SQL migration and configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.

## Not production-ready

This is not a live bank. It has no core banking provider, SEPA/payment scheme connectivity, card issuer, KYC/AML or sanctions vendor, settlement system, safeguarding arrangement or production operations environment. No live money movement, live account balances, card issuance or deposit-taking is enabled. Independent legal, regulatory, security and operational review is required before production use.

## Legal and naming

InteNegra is the proposed company/brand name supplied for the project. Argenta is the proposed banking product brand. This repository does not establish company registration, trademark ownership, regulatory permissions or affiliation with any existing Argenta group.

# InteNegra / Argenta — banking platform status

## Current repository state

The existing application is an investor-relations website built with React and Vite. It is not a banking system and has no customer identity service, persistent database, core ledger, payment rail, card issuer, compliance case management, or production operations environment.

## Work started

- Added a deterministic, immutable double-entry ledger domain module.
- Amounts use integer minor units, not floating-point currency values.
- Internal transfers validate account status, currency, positive amount, available balance, balanced debit/credit entries, and idempotency keys.
- Added Node.js unit tests for balanced posting, idempotency, insufficient funds, and currency mismatch.

This ledger module is a development exercise only. It is in-memory, has no database transaction guarantees or durable audit trail, and must not be used for real customer balances or payments.

## Production architecture required

1. **Legal entity and permissions:** independently verify each entity, regulator, licence number, permitted activities, passporting/branch permissions, and the countries in scope.
2. **Identity and access:** managed authentication, MFA/passkeys, session controls, customer and staff roles, recovery, and privileged-access monitoring.
3. **Core ledger:** durable double-entry journal in a transactional database; immutable audit events; concurrency controls; reconciliation; reversals; maker-checker approvals; end-of-day controls.
4. **Payments:** authorised payment institution/bank connectivity, SEPA scheme access through an eligible participant, sanctions and fraud screening, payment state machine, reconciliation, returns and exception handling.
5. **Cards:** contracted issuer/processor, scheme sponsorship, tokenisation, card lifecycle controls, 3-D Secure, dispute handling and PCI DSS scope management. Never store CVV or raw PAN in this application.
6. **Financial crime and compliance:** risk-based onboarding, KYC/KYB, beneficial ownership, sanctions/PEP screening, transaction monitoring, suspicious activity escalation, retention and regulatory reporting.
7. **Security and resilience:** threat modelling, secure SDLC, secrets management, encryption, key management, vulnerability management, penetration testing, incident response, backups, disaster recovery and operational resilience.
8. **Governance:** data protection impact assessment, GDPR controls, outsourcing/vendor oversight, complaints, customer disclosures and independent assurance.

## Release gates

No live deposits, withdrawals, transfers, cards, or claims that the service is a licensed bank until the legal permissions, contracts, production controls, independent testing, and operational readiness have been verified. Use sandbox/test credentials for integration development.

## Naming

InteNegra is the proposed company/brand name supplied for this project. Argenta is the proposed banking product brand. Neither this repository nor this document establishes company registration, trademark ownership, regulatory authorisation, or affiliation with any existing Argenta entity.

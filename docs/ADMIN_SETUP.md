# Admin console setup

The admin console is protected by Firestore rules. A normal customer cannot promote themselves. The first administrator must be allowlisted by a trusted Firebase project owner using the Firebase Console.

## 1. Create the first admin allowlist record

1. Sign in once through the deployed customer portal using the intended staff email.
2. In Firebase Console, open Authentication and copy that account's UID.
3. Open Firestore Database and create a collection named adminUsers if it does not exist.
4. Create a document whose document ID is exactly that Firebase Auth UID.
5. Add this field: enabled (boolean) = true.

Do not create this document from the browser app. The deployed rules deny all client writes to adminUsers.

## 2. Deploy Firestore rules

From the repository root, after checking the Firebase CLI is pointed at project integra-58639:

```bash
firebase use integra-58639
firebase deploy --only firestore:rules
```

Deploy the code branch separately through the normal hosting workflow.

## 3. Open the console

Sign in using the allowlisted staff account. The app checks adminUsers/{uid}; when enabled == true, it opens the Operations Console.

## 4. Current features

- Customer directory and search.
- Review submitted onboarding applications as approved or rejected.
- Create internal 16-digit test references with an expiry month.
- Activate, freeze, reactivate and cancel internal test-reference records.
- Append-only administrator activity log.

## Withdrawal notification configuration

The worker no longer contains a hard-coded Argenta or third-party sender address. Before enabling approval notifications, configure these Cloudflare Worker variables/secrets with an email identity and support address owned and verified by InteNegra:

- `INTENEGRA_FROM_EMAIL` — verified Resend sender identity, for example a sender on an InteNegra-owned domain.
- `INTENEGRA_SUPPORT_EMAIL` — monitored InteNegra support mailbox.
- `RESEND_API_KEY` — Resend API key (secret).
- `FIREBASE_API_KEY` and `FIREBASE_PROJECT_ID` — Firebase project configuration used by the worker.

Do not copy the former `vaultx-crypto.com` address. The sender and support mailbox must be verified and controlled by the InteNegra business. If sender/support configuration is absent, approval notification sending fails closed and the worker records the email failure; it does not silently fall back to a third-party identity.

The current Wrangler worker name is still the legacy `argenta` identifier. Verify its deployed routes and ownership before renaming or deploying a replacement worker.

## Important limits

The generated 16-digit reference is deliberately made to fail the Luhn payment-card check. It is an internal test identifier only, not a PAN or payment credential. No CVV is generated or stored. Changing its status affects only the internal Firestore record.

The console does not create bank accounts, change balances, accept deposits, execute payments, or issue genuine cards. Genuine payment cards and money movement require authorised provider infrastructure and server-side controls.

The current rules use a single enabled-admin allowlist, not a complete multi-role permissions model or MFA enforcement. Add those controls and independent review before any production financial-services use.

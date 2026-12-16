# Security hardening and pre-penetration-test checklist

## Changes in this branch

- Firebase Hosting sends baseline browser security headers (HSTS, nosniff, frame denial, referrer policy, permissions policy, and cross-origin opener policy).
- Firestore administrator authorization now requires both an enabled server-provisioned `adminUsers/{uid}` entry and a verified Firebase email.
- The web app initializes Firebase App Check with the reCAPTCHA Enterprise provider and a public site key supplied as `VITE_FIREBASE_APPCHECK_SITE_KEY` (with the production site key configured as a fallback).
- Firestore rules tests cover cross-customer profile reads, audit-log confidentiality, unverified administrator access, and forged audit-log writes.

## Required console work (not performed by this code change)

These steps require an authorized project administrator in Google/Firebase Console. Do not paste keys or credentials into source control or chat.

### 1. Firebase App Check

1. Open Firebase Console for project `integra-58639` and select App Check.
2. Create a **Web**, score-based reCAPTCHA Enterprise key in Google Cloud Fraud Defense for `integra-58639.web.app`; leave checkbox challenge off. Do not add `localhost` to the production key.
3. Register the Firebase web app with the reCAPTCHA Enterprise provider and that same site key. The production public site key is configured in the app; an environment variable `VITE_FIREBASE_APPCHECK_SITE_KEY` can override it for another environment.
4. Build and deploy the web app.
5. Confirm valid App Check traffic in metrics before enforcing App Check for Cloud Firestore.
6. Enforce only after legitimate production traffic is verified and a rollback plan exists.

The code does not enable enforcement by itself. Do not enforce a product until its legitimate clients have been confirmed to send valid App Check tokens.

### 2. Administrator MFA

1. Review the Firebase Authentication / Identity Platform multi-factor authentication options available to this project.
2. Enrol every administrator using a supported second factor before changing enforcement.
3. Test administrator sign-in and recovery with a separate test administrator.
4. Apply the strongest administrator-specific enforcement the configured identity product supports. Do not unexpectedly enforce a global policy that locks out customers or administrators.
5. Keep at least two separately controlled, named administrators; do not share administrator accounts.

MFA availability and enforcement options depend on the project's Authentication/Identity Platform configuration and may require a paid upgrade. This repository change does not claim MFA is enabled.

### 3. Firebase API key and Authentication settings

1. In Google Cloud Console > APIs & Services > Credentials, review the Firebase web API key.
2. Restrict HTTP referrers to the production site `https://integra-58639.web.app/*` and only required development origins.
3. Restrict API usage to the Firebase APIs the app actually needs; verify sign-in, Firestore and any required services after applying restrictions.
4. In Firebase Authentication > Settings > Authorized domains, remove domains that are not required.
5. Review enabled sign-in providers, password policy, email verification and account-recovery settings.

The Firebase web API key is public client configuration, not a private credential. API-key restrictions are defence-in-depth; Firestore Security Rules and Authentication remain essential.

### 4. Administrator allowlist

- Admin access is granted only by an out-of-band `adminUsers/{uid}` document with `enabled: true`.
- Client writes to `adminUsers` are denied.
- Confirm every allowlisted UID belongs to a current, trusted administrator. Disable stale or unknown entries.
- Require verified email for administrator Firestore access (implemented in this branch).
- Review admin audit-log access and account recovery procedures.

### 5. Security headers and Content Security Policy

Baseline response headers are configured in `firebase.json`. A strict Content-Security-Policy is intentionally not enabled yet because the app uses Google sign-in, Firebase and injected wallet providers; a guessed policy could break sign-in or wallet connections. Develop and test a CSP in report-only mode against the real app before enforcing it.

### 6. Validation before deployment

- Run `npm ci`, `npm test`, and `npm run build`.
- Run Firestore rules tests in the Firebase Emulator.
- Inspect production response headers after deployment.
- Re-test sign-in, Google popup, customer data access and admin access.
- Do not deploy this branch or start real-money processing until checks pass.

## Scope and limitations

This checklist and code review are not a penetration test, independent audit, or security certification. No Firebase Console settings, API key restrictions, MFA policy, App Check enforcement, or production deployment are changed by this repository branch.

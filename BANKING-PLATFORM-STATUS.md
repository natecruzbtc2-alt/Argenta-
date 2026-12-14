# InteNegra / Argenta — platform build status

## Firebase integration committed

- Firebase project selected: `integra-58639`.
- Replaced the customer portal's Supabase authentication and data calls with Firebase Authentication and Cloud Firestore.
- Added Google popup sign-in with `GoogleAuthProvider`, account selection prompt, and first-login customer profile creation.
- The supplied Firebase config contains a `web` app ID (`1:...:web:...`), which confirms the Firebase web app is already registered in project `integra-58639`; no duplicate web app was created.
- Added Firebase web SDK initialisation and environment variable documentation.
- Added restrictive Firestore rules: customers can read their own profile, create their own onboarding application, and read only records explicitly assigned to their UID. Customers cannot create bank accounts, write payment records, alter ledger data or issue cards.
- Added Firebase Hosting configuration and project alias.
- Changed Vite output to the root path for Firebase Hosting.
- Updated GitHub Actions to build/test and deploy Firebase Hosting plus Firestore rules.
- The public Firebase web configuration is supplied to the build workflow. It is not an admin credential.

## One-time Firebase setup still required

1. In Firebase Console for `integra-58639`, enable **Authentication → Sign-in method → Google** (choose a support email) and **Email/Password** if retaining password login.
2. Under **Authentication → Settings → Authorized domains**, add the final app hostname (and `localhost` for local development).
3. Create the **Cloud Firestore** database in the required region. Do not choose test mode; the repository's restrictive rules are intended to be deployed.
4. In GitHub repository Settings → Secrets and variables → Actions, add repository secret `FIREBASE_SERVICE_ACCOUNT` containing a service-account JSON with the necessary Firebase Hosting and Firestore Rules deployment permissions.
5. Push to `main` or manually run the workflow. The workflow deploys the site and `firestore.rules`.

Do not paste a service-account JSON, private key, or other admin credential into chat or commit it to the repository. Use the GitHub Actions secret.

## Not production-ready / not a bank

This is a customer-portal software foundation only. It does not create genuine deposit accounts, hold customer funds, calculate available balances, issue payment cards, move money, or settle payments. No live money movement, deposit-taking, or card issuance is enabled. A regulated core banking/issuer partner, KYC/AML and sanctions controls, safeguarding arrangements, operational controls, penetration testing and independent legal/regulatory review are still required before any real financial service is offered.

## Naming

InteNegra is the proposed company/brand name supplied for the project. Argenta is the proposed product brand. This repository does not establish company registration, trademark ownership, regulatory permissions or affiliation with any existing Argenta group.

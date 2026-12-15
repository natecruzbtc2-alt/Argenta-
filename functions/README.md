# Wallet ownership verification deployment

The wallet verification callable functions run in Firebase Functions (2nd gen) in `europe-west2`. They verify signatures server-side and write the resulting wallet link using the Admin SDK. The browser cannot write verified-wallet records.

## Configure the app origin

Set the exact public origin used by customers (scheme + hostname, no path). For automated GitHub deployment, add a repository Actions variable named `APP_ORIGIN` with this value in Settings → Secrets and variables → Actions → Variables. The deployment workflow writes it to the Functions environment file and deploys Functions before Hosting. For a manual deployment, create the local Functions environment file. For this Firebase project:

```bash
cp functions/.env.example functions/.env.integra-58639
```

Edit `functions/.env.integra-58639` and set `APP_ORIGIN` to the real deployed site origin, for example `https://app.yourdomain.com`. Do not use the example value in production. The function fails closed until this is configured.

## Install and deploy

Firebase Functions deployment requires the Firebase project to be on the Blaze (pay-as-you-go) plan and the deployer to have the required Firebase / Google Cloud permissions.

```bash
cd functions
npm install
cd ..
npx --yes firebase-tools deploy --only functions,firestore:rules --project integra-58639
```

Deploy the Hosting app separately through the existing deployment workflow. Do not merge or deploy the wallet UI before the callable functions and Firestore rules are deployed; otherwise verification requests will fail.

## What the flow does

- Requires a signed-in Firebase customer.
- Issues a random, five-minute, single-use challenge bound to the Firebase UID, network, wallet address, and configured application origin. The callable endpoint rejects browser requests whose `Origin` does not exactly match `APP_ORIGIN`.
- Ethereum uses EIP-191 `personal_sign`; TRON uses TIP-191 `signMessageV2`.
- The server verifies the signature against the exact challenge stored in Firestore.
- A wallet address can be linked to only one InteNegra customer account per network.
- Challenge records and address claims are not readable or writable from the browser. Verified wallet links are read-only to their owning customer.
- Rejected or invalid signatures do not create a verified wallet link. Challenges are consumed on verification attempts to prevent replay.

A message signature does not send a transaction or grant token permissions. This feature proves address control only; it does not make wallet assets available to InteNegra, create deposit addresses, or credit an internal balance.

## Production checks before launch

1. Confirm `APP_ORIGIN` is the exact production origin.
2. Deploy Functions and Firestore rules, then deploy the frontend.
3. Test Ethereum Mainnet with a wallet that can sign EIP-191 messages.
4. Test TRON Mainnet with a current TronLink version that supports `signMessageV2`; confirm Shasta, Nile, and other testnet endpoints are rejected by the UI.
5. Test rejected signatures, expired challenges, replay attempts, wrong-network wallets, and attempts to link one address to two customer accounts.
6. Review Firebase Functions billing, quotas, logs, and alerting.

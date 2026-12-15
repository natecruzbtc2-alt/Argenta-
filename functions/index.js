import { createHash, randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineString } from 'firebase-functions/params';
import { setGlobalOptions } from 'firebase-functions/v2';
import { getAddress, isAddress, verifyMessage } from 'ethers';
import { TronWeb, Trx } from 'tronweb';
import { createLedgerFunctions } from './ledger.js';

initializeApp();
const db = getFirestore();
setGlobalOptions({ region: 'europe-west2', maxInstances: 10 });

const ledgerFunctions = createLedgerFunctions({ db, onCall, HttpsError, Timestamp });
export const createLedgerAccount = ledgerFunctions.createLedgerAccount;
export const postInternalTransfer = ledgerFunctions.postInternalTransfer;
const appOrigin = defineString('APP_ORIGIN', { description: 'Exact public origin of the InteNegra app, e.g. https://app.example.com' });
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function requireUser(request) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Sign in before verifying a wallet.');
  return request.auth.uid;
}
function normalizeAddress(chain, address) {
  if (typeof address !== 'string' || address.length > 128) throw new HttpsError('invalid-argument', 'Invalid wallet address.');
  if (chain === 'ethereum') {
    if (!isAddress(address)) throw new HttpsError('invalid-argument', 'Invalid Ethereum address.');
    return getAddress(address);
  }
  if (chain === 'tron') {
    if (!TronWeb.isAddress(address)) throw new HttpsError('invalid-argument', 'Invalid TRON address.');
    return TronWeb.address.fromHex(TronWeb.address.toHex(address));
  }
  throw new HttpsError('invalid-argument', 'Unsupported wallet network.');
}
function claimId(chain, address) {
  return createHash('sha256').update(`${chain}:${address.toLowerCase()}`).digest('hex');
}

export const createWalletVerificationChallenge = onCall(async (request) => {
  const uid = requireUser(request);
  const { chain } = request.data || {};
  const address = normalizeAddress(chain, request.data?.address);
  const origin = appOrigin.value();
  let parsed;
  try { parsed = new URL(origin); } catch { throw new HttpsError('failed-precondition', 'APP_ORIGIN must be configured before wallet verification can be used.'); }
  if (!['https:', 'http:'].includes(parsed.protocol) || (parsed.protocol === 'http:' && parsed.hostname !== 'localhost')) {
    throw new HttpsError('failed-precondition', 'APP_ORIGIN must be a secure HTTPS origin.');
  }
  const requestOrigin = request.rawRequest?.headers?.origin;
  if (typeof requestOrigin !== 'string' || requestOrigin !== parsed.origin) {
    throw new HttpsError('permission-denied', 'Wallet verification requests must come from the configured InteNegra app origin.');
  }
  const rateRef = db.collection('walletChallengeLimits').doc(`${uid}_${chain}`);
  await db.runTransaction(async (tx) => {
    const prior = await tx.get(rateRef);
    const lastIssuedAt = prior.exists ? prior.data().lastIssuedAt?.toMillis?.() : 0;
    if (lastIssuedAt && Date.now() - lastIssuedAt < 15000) {
      throw new HttpsError('resource-exhausted', 'Please wait a few seconds before requesting another wallet verification message.');
    }
    tx.set(rateRef, { ownerUid: uid, chain, lastIssuedAt: Timestamp.now() });
  });
  const challengeId = randomBytes(24).toString('hex');
  const nonce = randomBytes(32).toString('hex');
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + CHALLENGE_TTL_MS);
  const chainLabel = chain === 'ethereum' ? 'Ethereum Mainnet (chain ID 1)' : 'TRON Mainnet';
  const message = [
    'InteNegra wallet ownership verification',
    '',
    'This message proves control of the wallet address below.',
    'It does not authorise token transfers or spend funds.',
    '',
    `Origin: ${parsed.host}`,
    `URI: ${parsed.origin}`,
    `Network: ${chainLabel}`,
    `Address: ${address}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt.toISOString()}`,
    `Expiration Time: ${expiresAt.toISOString()}`
  ].join('\n');
  await db.collection('walletChallenges').doc(challengeId).create({
    ownerUid: uid, chain, address, nonce, message,
    expiresAt: Timestamp.fromDate(expiresAt),
    consumed: false,
    createdAt: Timestamp.fromDate(issuedAt)
  });
  return { challengeId, message, expiresAt: expiresAt.toISOString() };
});

export const verifyWalletOwnership = onCall(async (request) => {
  const uid = requireUser(request);
  const { challengeId, signature } = request.data || {};
  if (typeof challengeId !== 'string' || !/^[a-f0-9]{48}$/.test(challengeId) ||
      typeof signature !== 'string' || signature.length < 128 || signature.length > 512 || !/^0x[0-9a-f]+$/i.test(signature)) {
    throw new HttpsError('invalid-argument', 'Invalid verification response.');
  }
  const challengeRef = db.collection('walletChallenges').doc(challengeId);
  let challenge;
  let expired = false;
  await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(challengeRef);
    if (!snapshot.exists) throw new HttpsError('not-found', 'Verification challenge not found or already used.');
    const data = snapshot.data();
    if (data.ownerUid !== uid) throw new HttpsError('permission-denied', 'This challenge belongs to another account.');
    if (data.consumed) throw new HttpsError('failed-precondition', 'This verification challenge has already been used.');
    challenge = data;
    expired = data.expiresAt.toMillis() < Date.now();
    tx.update(challengeRef, { consumed: true, consumedAt: Timestamp.now() });
  });
  if (expired) throw new HttpsError('deadline-exceeded', 'Verification challenge expired. Start again.');

  let recovered;
  try {
    if (challenge.chain === 'ethereum') {
      recovered = getAddress(verifyMessage(challenge.message, signature));
      if (recovered !== getAddress(challenge.address)) throw new Error('Signer mismatch');
    } else if (challenge.chain === 'tron') {
      recovered = Trx.verifyMessageV2(challenge.message, signature);
      if (TronWeb.address.toHex(recovered).toLowerCase() !== TronWeb.address.toHex(challenge.address).toLowerCase()) {
        throw new Error('Signer mismatch');
      }
    } else {
      throw new Error('Unsupported chain');
    }
  } catch {
    throw new HttpsError('permission-denied', 'The signature did not prove control of the connected address. Please try again.');
  }

  const walletRef = db.collection('walletLinks').doc(`${uid}_${challenge.chain}`);
  const claimRef = db.collection('walletAddressClaims').doc(claimId(challenge.chain, challenge.address));
  await db.runTransaction(async (tx) => {
    const [claim, current] = await Promise.all([tx.get(claimRef), tx.get(walletRef)]);
    if (claim.exists && claim.data().ownerUid !== uid) {
      throw new HttpsError('already-exists', 'This wallet address is already linked to another InteNegra account.');
    }
    if (current.exists && current.data().claimId !== claimRef.id) {
      tx.delete(db.collection('walletAddressClaims').doc(current.data().claimId));
    }
    tx.set(claimRef, { ownerUid: uid, chain: challenge.chain, address: challenge.address, claimedAt: Timestamp.now() });
    tx.set(walletRef, {
      ownerUid: uid, chain: challenge.chain, address: challenge.address,
      claimId: claimRef.id, verified: true, verificationMethod: challenge.chain === 'ethereum' ? 'eip191_personal_sign' : 'tron_tip191_sign_message_v2',
      verifiedAt: Timestamp.now()
    });
  });
  return { verified: true, wallet: { chain: challenge.chain, address: challenge.address, verified: true } };
});

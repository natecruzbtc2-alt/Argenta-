import { randomUUID } from 'node:crypto';

/**
 * Firestore-backed ledger operations.
 *
 * This module records internal book transfers only. It never creates a deposit,
 * claims external settlement, or moves money through a bank/payment network.
 * All monetary values are integer minor units (e.g. EUR cents).
 */
const SUPPORTED_CURRENCIES = new Set(['EUR', 'GBP', 'USD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK']);
const MAX_TRANSFER_MINOR = 1_000_000_000;

export function createLedgerFunctions({ db, onCall, HttpsError, Timestamp }) {
  function requireVerifiedUser(request) {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Sign in to continue.');
    if (request.auth.token.email_verified !== true) {
      throw new HttpsError('failed-precondition', 'Verify your email address before using account transfers.');
    }
    return uid;
  }

  async function requireAdmin(uid) {
    const snapshot = await db.collection('adminUsers').doc(uid).get();
    if (!snapshot.exists || snapshot.data()?.enabled !== true) {
      throw new HttpsError('permission-denied', 'Enabled administrator access is required.');
    }
  }

  function validateCurrency(currency) {
    if (typeof currency !== 'string' || !SUPPORTED_CURRENCIES.has(currency)) {
      throw new HttpsError('invalid-argument', 'Unsupported currency.');
    }
  }

  const createLedgerAccount = onCall(async (request) => {
    const uid = requireVerifiedUser(request);
    await requireAdmin(uid);

    const { ownerUid, currency, accountName = 'Current account' } = request.data || {};
    if (typeof ownerUid !== 'string' || ownerUid.length < 1 || ownerUid.length > 128) {
      throw new HttpsError('invalid-argument', 'A valid customer UID is required.');
    }
    if (typeof accountName !== 'string' || accountName.trim().length < 1 || accountName.length > 60) {
      throw new HttpsError('invalid-argument', 'Account name must be 1–60 characters.');
    }
    validateCurrency(currency);

    const accountRef = db.collection('ledgerAccounts').doc();
    const now = Timestamp.now();
    await accountRef.create({
      ownerUid,
      currency,
      accountName: accountName.trim(),
      status: 'active',
      balanceMinor: 0,
      availableBalanceMinor: 0,
      createdAt: now,
      createdBy: uid,
      accountType: 'customer_current'
    });

    return { accountId: accountRef.id, ownerUid, currency, balanceMinor: 0 };
  });

  const postInternalTransfer = onCall(async (request) => {
    const uid = requireVerifiedUser(request);
    const {
      sourceAccountId,
      destinationAccountId,
      amountMinor,
      currency,
      idempotencyKey,
      reference = ''
    } = request.data || {};

    if (typeof sourceAccountId !== 'string' || typeof destinationAccountId !== 'string' ||
        sourceAccountId.length < 1 || sourceAccountId.length > 128 ||
        destinationAccountId.length < 1 || destinationAccountId.length > 128 ||
        sourceAccountId === destinationAccountId) {
      throw new HttpsError('invalid-argument', 'Select two different valid accounts.');
    }
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > MAX_TRANSFER_MINOR) {
      throw new HttpsError('invalid-argument', 'Transfer amount must be a positive integer in minor units within the permitted limit.');
    }
    validateCurrency(currency);
    if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey)) {
      throw new HttpsError('invalid-argument', 'A unique idempotency key of 16–128 safe characters is required.');
    }
    if (typeof reference !== 'string' || reference.length > 120) {
      throw new HttpsError('invalid-argument', 'Reference must be 120 characters or fewer.');
    }

    const sourceRef = db.collection('ledgerAccounts').doc(sourceAccountId);
    const destinationRef = db.collection('ledgerAccounts').doc(destinationAccountId);
    const idempotencyRef = db.collection('ledgerIdempotency').doc(idempotencyKey);
    const journalRef = db.collection('ledgerJournals').doc(randomUUID());

    const result = await db.runTransaction(async (tx) => {
      const prior = await tx.get(idempotencyRef);
      if (prior.exists) {
        const priorData = prior.data();
        if (priorData.ownerUid !== uid ||
            priorData.sourceAccountId !== sourceAccountId ||
            priorData.destinationAccountId !== destinationAccountId ||
            priorData.amountMinor !== amountMinor ||
            priorData.currency !== currency) {
          throw new HttpsError('already-exists', 'This idempotency key was already used for a different request.');
        }
        return { journalId: priorData.journalId, duplicate: true };
      }

      const [sourceSnap, destinationSnap] = await Promise.all([
        tx.get(sourceRef),
        tx.get(destinationRef)
      ]);
      if (!sourceSnap.exists || !destinationSnap.exists) {
        throw new HttpsError('not-found', 'One or both accounts could not be found.');
      }
      const source = sourceSnap.data();
      const destination = destinationSnap.data();

      if (source.ownerUid !== uid || destination.ownerUid !== uid) {
        throw new HttpsError('permission-denied', 'You can only transfer between accounts you own.');
      }
      if (source.status !== 'active' || destination.status !== 'active') {
        throw new HttpsError('failed-precondition', 'Both accounts must be active.');
      }
      if (source.currency !== currency || destination.currency !== currency) {
        throw new HttpsError('failed-precondition', 'Both accounts must use the transfer currency.');
      }
      if (!Number.isSafeInteger(source.balanceMinor) || source.balanceMinor < amountMinor) {
        throw new HttpsError('failed-precondition', 'Insufficient available balance.');
      }
      if (!Number.isSafeInteger(destination.balanceMinor) ||
          destination.balanceMinor > Number.MAX_SAFE_INTEGER - amountMinor) {
        throw new HttpsError('failed-precondition', 'Destination balance is outside the supported range.');
      }

      const now = Timestamp.now();
      const journal = {
        journalId: journalRef.id,
        type: 'internal_transfer',
        status: 'posted',
        ownerUid: uid,
        currency,
        amountMinor,
        reference: reference.trim(),
        sourceAccountId,
        destinationAccountId,
        totalDebitsMinor: amountMinor,
        totalCreditsMinor: amountMinor,
        createdAt: now,
        createdBy: uid,
        schemaVersion: 1
      };

      tx.update(sourceRef, {
        balanceMinor: source.balanceMinor - amountMinor,
        availableBalanceMinor: source.balanceMinor - amountMinor,
        updatedAt: now
      });
      tx.update(destinationRef, {
        balanceMinor: destination.balanceMinor + amountMinor,
        availableBalanceMinor: destination.balanceMinor + amountMinor,
        updatedAt: now
      });
      tx.create(journalRef, journal);
      tx.create(db.collection('ledgerEntries').doc(), {
        journalId: journalRef.id,
        accountId: sourceAccountId,
        ownerUid: uid,
        currency,
        side: 'debit',
        amountMinor,
        createdAt: now
      });
      tx.create(db.collection('ledgerEntries').doc(), {
        journalId: journalRef.id,
        accountId: destinationAccountId,
        ownerUid: uid,
        currency,
        side: 'credit',
        amountMinor,
        createdAt: now
      });
      tx.create(idempotencyRef, {
        ownerUid: uid,
        journalId: journalRef.id,
        sourceAccountId,
        destinationAccountId,
        amountMinor,
        currency,
        createdAt: now
      });

      return { journalId: journalRef.id, duplicate: false };
    });

    return { ...result, status: 'posted' };
  });

  return { createLedgerAccount, postInternalTransfer };
}

import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

const CURRENCIES = new Set(['EUR', 'GBP', 'USD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK']);
const MAX_TRANSFER_MINOR = 1_000_000_000;

export async function createCustomerLedgerAccount(currency = 'EUR', accountName = 'Current account') {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to create an account.');
  const token = await user.getIdTokenResult(true);
  if (token.claims.email_verified !== true) throw new Error('Verify your email address first.');
  if (!CURRENCIES.has(currency)) throw new Error('Unsupported currency.');
  const name = String(accountName).trim();
  if (!name || name.length > 60) throw new Error('Account name must be 1–60 characters.');

  const accountRef = doc(collection(db, 'ledgerAccounts'));
  await runTransaction(db, async (transaction) => {
    transaction.set(accountRef, {
      ownerUid: user.uid,
      currency,
      accountName: name,
      status: 'active',
      accountType: 'customer_current',
      balanceMinor: 0,
      availableBalanceMinor: 0,
      createdAt: serverTimestamp()
    });
  });
  return accountRef.id;
}

export async function postCustomerInternalTransfer({
  sourceAccountId,
  destinationAccountId,
  amountMinor,
  currency,
  reference = '',
  idempotencyKey
}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to transfer.');
  const token = await user.getIdTokenResult(true);
  if (token.claims.email_verified !== true) throw new Error('Verify your email address before transferring.');
  if (typeof sourceAccountId !== 'string' || typeof destinationAccountId !== 'string' ||
      !sourceAccountId || !destinationAccountId || sourceAccountId === destinationAccountId) {
    throw new Error('Choose two different accounts.');
  }
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > MAX_TRANSFER_MINOR) {
    throw new Error('Enter a valid transfer amount.');
  }
  if (!CURRENCIES.has(currency)) throw new Error('Unsupported currency.');
  if (typeof reference !== 'string' || reference.length > 120) throw new Error('Reference is too long.');

  if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey)) throw new Error('A valid transfer retry key is required.');
  const journalRef = doc(collection(db, 'ledgerJournals'));
  const debitEntryRef = doc(collection(db, 'ledgerEntries'));
  const creditEntryRef = doc(collection(db, 'ledgerEntries'));
  const sourceRef = doc(db, 'ledgerAccounts', sourceAccountId);
  const destinationRef = doc(db, 'ledgerAccounts', destinationAccountId);
  const idempotencyRef = doc(db, 'ledgerIdempotency', idempotencyKey);

  return runTransaction(db, async (transaction) => {
    const [prior, sourceSnap, destinationSnap] = await Promise.all([
      transaction.get(idempotencyRef),
      transaction.get(sourceRef),
      transaction.get(destinationRef)
    ]);
    if (prior.exists()) {
      const previous = prior.data();
      if (previous.ownerUid !== user.uid || previous.sourceAccountId !== sourceAccountId ||
          previous.destinationAccountId !== destinationAccountId || previous.amountMinor !== amountMinor ||
          previous.currency !== currency) throw new Error('This retry key was already used for a different transfer.');
      return { journalId: previous.journalId, duplicate: true };
    }
    if (!sourceSnap.exists() || !destinationSnap.exists()) throw new Error('One or both accounts were not found.');

    const source = sourceSnap.data();
    const destination = destinationSnap.data();
    if (source.ownerUid !== user.uid || destination.ownerUid !== user.uid) throw new Error('You can only transfer between accounts you own.');
    if (source.status !== 'active' || destination.status !== 'active') throw new Error('Both accounts must be active.');
    if (source.currency !== currency || destination.currency !== currency) throw new Error('Both accounts must use the selected currency.');
    if (!Number.isSafeInteger(source.balanceMinor) || source.balanceMinor < amountMinor) throw new Error('Insufficient available balance.');
    if (!Number.isSafeInteger(destination.balanceMinor) || destination.balanceMinor > Number.MAX_SAFE_INTEGER - amountMinor) {
      throw new Error('Destination balance is outside the supported range.');
    }

    const journal = {
      journalId: journalRef.id,
      type: 'internal_transfer',
      status: 'posted',
      ownerUid: user.uid,
      currency,
      amountMinor,
      reference: reference.trim(),
      sourceAccountId,
      destinationAccountId,
      sourceEntryId: debitEntryRef.id,
      destinationEntryId: creditEntryRef.id,
      idempotencyKey,
      totalDebitsMinor: amountMinor,
      totalCreditsMinor: amountMinor,
      createdAt: serverTimestamp(),
      createdBy: user.uid,
      schemaVersion: 1
    };

    transaction.update(sourceRef, {
      balanceMinor: source.balanceMinor - amountMinor,
      availableBalanceMinor: source.balanceMinor - amountMinor,
      updatedAt: serverTimestamp(),
      lastJournalId: journalRef.id
    });
    transaction.update(destinationRef, {
      balanceMinor: destination.balanceMinor + amountMinor,
      availableBalanceMinor: destination.balanceMinor + amountMinor,
      updatedAt: serverTimestamp(),
      lastJournalId: journalRef.id
    });
    transaction.set(journalRef, journal);
    transaction.set(debitEntryRef, {
      journalId: journalRef.id, accountId: sourceAccountId, ownerUid: user.uid,
      currency, side: 'debit', amountMinor, createdAt: serverTimestamp()
    });
    transaction.set(creditEntryRef, {
      journalId: journalRef.id, accountId: destinationAccountId, ownerUid: user.uid,
      currency, side: 'credit', amountMinor, createdAt: serverTimestamp()
    });
    transaction.set(idempotencyRef, {
      ownerUid: user.uid, journalId: journalRef.id, sourceAccountId,
      destinationAccountId, amountMinor, currency, createdAt: serverTimestamp()
    });
    return { journalId: journalRef.id, duplicate: false };
  });
}

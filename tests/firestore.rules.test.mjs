import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertFails, assertSucceeds, initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import {
  collection, doc, getDoc, runTransaction, serverTimestamp, setDoc
} from 'firebase/firestore';

const projectId = 'demo-intenegra-rules';
const [host, portText] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const port = Number(portText);
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      host,
      port,
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
    }
  });
});

after(async () => {
  await testEnv?.cleanup();
});

async function seed() {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'customerProfiles/alice'), { onboardingStatus: 'approved' });
    await setDoc(doc(db, 'customerProfiles/bob'), { onboardingStatus: 'approved' });
    for (const [id, ownerUid, balanceMinor, currency] of [
      ['alice-source', 'alice', 5000, 'EUR'],
      ['alice-destination', 'alice', 1000, 'EUR'],
      ['bob-account', 'bob', 5000, 'EUR'],
      ['alice-gbp', 'alice', 2500, 'GBP']
    ]) {
      await setDoc(doc(db, 'ledgerAccounts', id), {
        ownerUid, currency, accountName: id, status: 'active',
        accountType: 'customer_current', balanceMinor,
        availableBalanceMinor: balanceMinor
      });
    }
  });
}

function customer(uid = 'alice', emailVerified = true) {
  return testEnv.authenticatedContext(uid, { email_verified: emailVerified }).firestore();
}

async function postTransfer(db, amountMinor = 500, sourceAccountId = 'alice-source', destinationAccountId = 'alice-destination', retryKey) {
  const journalId = 'journal-' + Math.random().toString(36).slice(2, 12);
  const debitEntryId = journalId + '-debit';
  const creditEntryId = journalId + '-credit';
  const idempotencyKey = retryKey || 'retry-key-' + journalId;
  const sourceRef = doc(db, 'ledgerAccounts', sourceAccountId);
  const destinationRef = doc(db, 'ledgerAccounts', destinationAccountId);
  const journalRef = doc(db, 'ledgerJournals', journalId);

  return runTransaction(db, async tx => {
    const [sourceSnap, destinationSnap] = await Promise.all([tx.get(sourceRef), tx.get(destinationRef)]);
    const source = sourceSnap.data();
    const destination = destinationSnap.data();
    tx.update(sourceRef, {
      balanceMinor: source.balanceMinor - amountMinor,
      availableBalanceMinor: source.balanceMinor - amountMinor,
      updatedAt: serverTimestamp(), lastJournalId: journalId
    });
    tx.update(destinationRef, {
      balanceMinor: destination.balanceMinor + amountMinor,
      availableBalanceMinor: destination.balanceMinor + amountMinor,
      updatedAt: serverTimestamp(), lastJournalId: journalId
    });
    tx.set(journalRef, {
      journalId, type: 'internal_transfer', status: 'posted', ownerUid: 'alice',
      currency: 'EUR', amountMinor, reference: 'rules test',
      sourceAccountId, destinationAccountId, sourceEntryId: debitEntryId,
      destinationEntryId: creditEntryId, idempotencyKey,
      totalDebitsMinor: amountMinor, totalCreditsMinor: amountMinor,
      createdAt: serverTimestamp(), createdBy: 'alice', schemaVersion: 1
    });
    tx.set(doc(db, 'ledgerEntries', debitEntryId), {
      journalId, accountId: sourceAccountId, ownerUid: 'alice',
      currency: 'EUR', side: 'debit', amountMinor, createdAt: serverTimestamp()
    });
    tx.set(doc(db, 'ledgerEntries', creditEntryId), {
      journalId, accountId: destinationAccountId, ownerUid: 'alice',
      currency: 'EUR', side: 'credit', amountMinor, createdAt: serverTimestamp()
    });
    tx.set(doc(db, 'ledgerIdempotency', idempotencyKey), {
      ownerUid: 'alice', journalId, sourceAccountId, destinationAccountId,
      amountMinor, currency: 'EUR', createdAt: serverTimestamp()
    });
  });
}

test('approved verified customer can create a zero-balance ledger account', async () => {
  await seed();
  const db = customer();
  await assertSucceeds(setDoc(doc(db, 'ledgerAccounts/new-zero-account'), {
    ownerUid: 'alice', currency: 'EUR', accountName: 'Test account',
    status: 'active', accountType: 'customer_current',
    balanceMinor: 0, availableBalanceMinor: 0, createdAt: serverTimestamp()
  }));
});

test('customer cannot create an account with a fabricated opening balance', async () => {
  await seed();
  const db = customer();
  await assertFails(setDoc(doc(db, 'ledgerAccounts/fabricated-balance'), {
    ownerUid: 'alice', currency: 'EUR', accountName: 'Fake funds',
    status: 'active', accountType: 'customer_current',
    balanceMinor: 100000, availableBalanceMinor: 100000, createdAt: serverTimestamp()
  }));
});

test('atomic, balanced internal transfer is accepted', async () => {
  await seed();
  const db = customer();
  await assertSucceeds(postTransfer(db));
  const source = await getDoc(doc(db, 'ledgerAccounts/alice-source'));
  const destination = await getDoc(doc(db, 'ledgerAccounts/alice-destination'));
  assert.equal(source.data().balanceMinor, 4500);
  assert.equal(destination.data().balanceMinor, 1500);
});

test('transfer cannot debit more than the source balance', async () => {
  await seed();
  await assertFails(postTransfer(customer(), 6000));
});

test('customer cannot read another customer account', async () => {
  await seed();
  await assertFails(getDoc(doc(customer(), 'ledgerAccounts/bob-account')));
});

test('customer cannot directly overwrite an immutable journal', async () => {
  await seed();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'ledgerJournals/seeded-journal'), {
      ownerUid: 'alice', status: 'posted'
    });
  });
  await assertFails(setDoc(doc(customer(), 'ledgerJournals/seeded-journal'), {
    ownerUid: 'alice', status: 'tampered'
  }));
});

test('same idempotency key cannot post a second journal', async () => {
  await seed();
  const db = customer();
  const retryKey = 'replay-protection-key-001';
  await assertSucceeds(postTransfer(db, 500, 'alice-source', 'alice-destination', retryKey));
  await assertFails(postTransfer(db, 500, 'alice-source', 'alice-destination', retryKey));
});

test('transfer between different currencies is rejected', async () => {
  await seed();
  await assertFails(postTransfer(customer(), 500, 'alice-source', 'alice-gbp'));
});

test('unverified customer cannot create a ledger account', async () => {
  await seed();
  const db = customer('alice', false);
  await assertFails(setDoc(doc(db, 'ledgerAccounts/unverified-account'), {
    ownerUid: 'alice', currency: 'EUR', accountName: 'Unverified',
    status: 'active', accountType: 'customer_current',
    balanceMinor: 0, availableBalanceMinor: 0, createdAt: serverTimestamp()
  }));
});

test('inactive account cannot participate in a transfer', async () => {
  await seed();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'ledgerAccounts/alice-source'), {
      ownerUid: 'alice', currency: 'EUR', accountName: 'alice-source',
      status: 'inactive', accountType: 'customer_current',
      balanceMinor: 5000, availableBalanceMinor: 5000
    });
  });
  await assertFails(postTransfer(customer()));
});

test('customer cannot create a ledger entry without its matching journal', async () => {
  await seed();
  await assertFails(setDoc(doc(customer(), 'ledgerEntries/forged-entry-001'), {
    journalId: 'missing-journal', accountId: 'alice-source', ownerUid: 'alice',
    currency: 'EUR', side: 'debit', amountMinor: 500, createdAt: serverTimestamp()
  }));
});

test('concurrent transfers cannot overdraw the same source account', async () => {
  await seed();
  const db = customer();
  const outcomes = await Promise.allSettled([
    postTransfer(db, 4000),
    postTransfer(db, 4000)
  ]);
  assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter(result => result.status === 'rejected').length, 1);
  const source = await getDoc(doc(db, 'ledgerAccounts/alice-source'));
  assert.equal(source.data().balanceMinor, 1000);
});

test('unapproved customer cannot create a ledger account', async () => {
  await seed();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'customerProfiles/alice'), { onboardingStatus: 'submitted' });
  });
  await assertFails(setDoc(doc(customer(), 'ledgerAccounts/unapproved-account'), {
    ownerUid: 'alice', currency: 'EUR', accountName: 'Not approved',
    status: 'active', accountType: 'customer_current',
    balanceMinor: 0, availableBalanceMinor: 0, createdAt: serverTimestamp()
  }));
});

test('customer cannot directly change a ledger balance', async () => {
  await seed();
  await assertFails((async () => {
    const db = customer();
    const source = await getDoc(doc(db, 'ledgerAccounts/alice-source'));
    return setDoc(doc(db, 'ledgerAccounts/alice-source'), {
      ...source.data(), balanceMinor: 1, availableBalanceMinor: 1,
      lastJournalId: 'fabricated-journal'
    });
  })());
});

test('customer cannot approve their own onboarding profile', async () => {
  await seed();
  await assertFails(setDoc(doc(customer(), 'customerProfiles/alice'), {
    onboardingStatus: 'approved'
  }, { merge: true }));
});

test('customer cannot grant themselves administrator access', async () => {
  await seed();
  await assertFails(setDoc(doc(customer(), 'adminUsers/alice'), {
    enabled: true
  }));
});

test('customer cannot create a bank account or opening balance', async () => {
  await seed();
  await assertFails(setDoc(doc(customer(), 'bankAccounts/fabricated-bank-account'), {
    ownerUid: 'alice',
    currency: 'EUR',
    accountReference: 'TEST-001',
    accountType: 'demo_balance',
    status: 'active',
    balanceMinor: 0,
    ledgerMode: 'simulated',
    isRealFunds: false,
    createdBy: 'alice',
    createdAt: serverTimestamp()
  }));
});


test('customer cannot read another customer profile', async () => {
  await seed();
  await assertFails(getDoc(doc(customer('alice'), 'customerProfiles/bob')));
});

test('customer cannot read administrator audit records', async () => {
  await seed();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'adminAuditLog/private-event'), {
      actorUid: 'admin', action: 'test'
    });
  });
  await assertFails(getDoc(doc(customer('alice'), 'adminAuditLog/private-event')));
});

test('unverified account cannot use an enabled administrator allowlist entry', async () => {
  await seed();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'adminUsers/admin-one'), { enabled: true });
  });
  const unverifiedAdmin = testEnv.authenticatedContext('admin-one', { email_verified: false }).firestore();
  await assertFails(getDoc(doc(unverifiedAdmin, 'adminAuditLog/private-event')));
});

test('customer cannot write administrator audit records', async () => {
  await seed();
  await assertFails(setDoc(doc(customer('alice'), 'adminAuditLog/fake-event'), {
    actorUid: 'alice', action: 'forged'
  }));
});

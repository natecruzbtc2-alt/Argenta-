import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

const projectId = 'demo-intenegra-crypto-rules';
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
    }
  });
});

after(async () => {
  await testEnv?.cleanup();
});

async function seedAdmins() {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'adminUsers/submitter'), { enabled: true });
    await setDoc(doc(db, 'adminUsers/approver'), { enabled: true });
  });
}

const networks = [
  { id: 'btc-bitcoin', asset: 'BTC', network: 'Bitcoin', standard: 'Native BTC', address: 'bc1qwtlzcy24t2xe3k7q607k4myttanspdwlmsvhes' },
  { id: 'eth-ethereum', asset: 'ETH', network: 'Ethereum', standard: 'Native ETH', address: '0x1111111111111111111111111111111111111111' },
  { id: 'usdt-ethereum', asset: 'USDT', network: 'Ethereum', standard: 'ERC-20', address: '0x2222222222222222222222222222222222222222' },
  { id: 'sol-solana', asset: 'SOL', network: 'Solana', standard: 'Native SOL', address: '11111111111111111111111111111111' }
];

function pendingDestination(network) {
  const { id, ...fields } = network;
  return {
    ...fields,
    networkCode: id,
    label: 'Test treasury',
    status: 'pending_approval',
    createdBy: 'submitter',
    createdByEmail: 'submitter@example.test',
    createdAt: serverTimestamp(),
    rotationHours: 3,
    approvedBy: null,
    approvedByEmail: null,
    approvedAt: null,
    activatedAt: null,
    depositEnabled: false,
    custodyVerified: false
  };
}

test('admins can configure all four mainnet destination formats but they remain disabled', async () => {
  await seedAdmins();
  const submitterDb = testEnv.authenticatedContext('submitter').firestore();
  for (const network of networks) {
    await assertSucceeds(setDoc(doc(submitterDb, 'cryptoWalletDestinations', network.id), pendingDestination(network)));
  }
  const customerDb = testEnv.authenticatedContext('customer').firestore();
  for (const network of networks) {
    await assertFails(getDoc(doc(customerDb, 'cryptoWalletDestinations', network.id)));
  }
});

test('a second admin can approve an address configuration without enabling customer access', async () => {
  await seedAdmins();
  const submitterDb = testEnv.authenticatedContext('submitter').firestore();
  const network = networks[0];
  await assertSucceeds(setDoc(doc(submitterDb, 'cryptoWalletDestinations', network.id), pendingDestination(network)));

  const approverDb = testEnv.authenticatedContext('approver').firestore();
  await assertSucceeds(updateDoc(doc(approverDb, 'cryptoWalletDestinations', network.id), {
    status: 'active',
    approvedBy: 'approver',
    approvedByEmail: 'approver@example.test',
    approvedAt: serverTimestamp(),
    activatedAt: serverTimestamp(),
    depositEnabled: false,
    custodyVerified: false
  }));

  const customerDb = testEnv.authenticatedContext('customer').firestore();
  await assertFails(getDoc(doc(customerDb, 'cryptoWalletDestinations', network.id)));
});

test('customers cannot create or activate treasury destinations', async () => {
  await seedAdmins();
  const customerDb = testEnv.authenticatedContext('customer').firestore();
  await assertFails(setDoc(doc(customerDb, 'cryptoWalletDestinations/sol-solana'), pendingDestination(networks[3])));
});

test('USDT on Ethereum rejects a TRON-style destination', async () => {
  await seedAdmins();
  const submitterDb = testEnv.authenticatedContext('submitter').firestore();
  await assertFails(setDoc(doc(submitterDb, 'cryptoWalletDestinations/usdt-ethereum'), {
    ...pendingDestination(networks[2]),
    address: 'TEp4wYZcYtyGCMyr28f9bYovNYpcpWX9cU'
  }));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { CRYPTO_DEPOSIT_NETWORKS, getCryptoDepositNetwork } from './deposit-networks.js';
import { createAdminDepositCreditInstruction, evaluateDepositObservation } from './deposit-policy.js';

const btc = getCryptoDepositNetwork('btc-bitcoin');
const eth = getCryptoDepositNetwork('eth-ethereum');
const sol = getCryptoDepositNetwork('sol-solana');

test('defines exactly the four requested mainnet deposit assets, disabled by default', () => {
  assert.deepEqual(CRYPTO_DEPOSIT_NETWORKS.map(item => item.asset), ['BTC', 'ETH', 'USDT', 'SOL']);
  assert.ok(CRYPTO_DEPOSIT_NETWORKS.every(item => item.mainnet && item.enabled === false));
  assert.ok(CRYPTO_DEPOSIT_NETWORKS.every(item => item.receivingAddress === null));
  assert.equal(getCryptoDepositNetwork('usdt-tron'), null);
});

test('accepts a fully verified Bitcoin observation with sufficient confirmations', () => {
  const result = evaluateDepositObservation({
    networkCode: 'btc-bitcoin', asset: 'BTC', txHash: 'a'.repeat(64),
    amountAtomic: '125000000', confirmations: 6, requiredConfirmations: 6,
    destination: 'bc1qcompanywallet', expectedDestination: 'bc1qcompanywallet',
    destinationVerified: true, chainFinalized: true, duplicate: false
  }, btc);
  assert.equal(result.eligible, true);
  assert.deepEqual(result.reasons, []);
});

test('rejects mismatched destination, insufficient confirmations and duplicate transactions', () => {
  const result = evaluateDepositObservation({
    networkCode: 'btc-bitcoin', asset: 'BTC', txHash: 'a'.repeat(64),
    amountAtomic: '1000', confirmations: 1, requiredConfirmations: 6,
    destination: 'bc1qattacker', expectedDestination: 'bc1qcompanywallet',
    destinationVerified: true, chainFinalized: true, duplicate: true
  }, btc);
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.includes('destination_mismatch'));
  assert.ok(result.reasons.includes('insufficient_confirmations'));
  assert.ok(result.reasons.includes('duplicate_transaction'));
});

test('normalizes EVM address casing when comparing a verified destination', () => {
  const result = evaluateDepositObservation({
    networkCode: 'eth-ethereum', asset: 'ETH', txHash: '0x' + 'b'.repeat(64),
    amountAtomic: '1000000000000000000', confirmations: 12, requiredConfirmations: 12,
    destination: '0xAbCd', expectedDestination: '0xabcd',
    destinationVerified: true, chainFinalized: true, duplicate: false
  }, eth);
  assert.equal(result.eligible, true);
});

test('rejects malformed Solana signatures and unfinalized observations', () => {
  const result = evaluateDepositObservation({
    networkCode: 'sol-solana', asset: 'SOL', txHash: 'not-a-signature',
    amountAtomic: '1000000000', confirmations: 32, requiredConfirmations: 32,
    destination: 'company-sol-address', expectedDestination: 'company-sol-address',
    destinationVerified: true, chainFinalized: false, duplicate: false
  }, sol);
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.includes('invalid_transaction_hash'));
  assert.ok(result.reasons.includes('chain_not_finalized'));
});

test('does not create a customer credit before chain verification and admin approval', () => {
  const deposit = {
    id: 'dep_001', ownerUid: 'customer_001', status: 'pending_admin_review',
    networkCode: 'eth-ethereum', asset: 'ETH', amountAtomic: '1000000000000000000',
    txHash: '0x' + 'c'.repeat(64),
    chainVerification: { status: 'verified', eligible: true }
  };
  const instruction = createAdminDepositCreditInstruction(deposit, {
    adminUid: 'admin_001', idempotencyKey: 'crypto-deposit:dep_001'
  });
  assert.equal(instruction.status, 'ready_for_server_ledger_transaction');
  assert.equal(instruction.amountAtomic, deposit.amountAtomic);
  assert.equal(instruction.approvedBy, 'admin_001');
  assert.throws(() => createAdminDepositCreditInstruction({
    ...deposit, chainVerification: { status: 'pending', eligible: false }
  }, { adminUid: 'admin_001', idempotencyKey: 'crypto-deposit:dep_001' }), /on-chain verification/);
  assert.throws(() => createAdminDepositCreditInstruction({
    ...deposit, status: 'pending_review'
  }, { adminUid: 'admin_001', idempotencyKey: 'crypto-deposit:dep_001' }), /awaiting admin review/);
});

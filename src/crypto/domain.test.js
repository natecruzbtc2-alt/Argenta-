import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCryptoStatusEvent, createCryptoTransaction, isProviderEventAlreadyProcessed } from './domain.js';

const base = () => createCryptoTransaction({
  id: 'txn_001',
  userId: 'user_001',
  provider: 'provider_pending',
  providerReference: 'provider_ref_001',
  asset: 'btc',
  network: 'bitcoin',
  type: 'deposit',
  amountAtomic: '125000000',
  createdAt: '2026-12-15T10:00:00.000Z'
});

test('creates a normalized crypto transaction without inventing a balance', () => {
  const tx = base();
  assert.equal(tx.asset, 'BTC');
  assert.equal(tx.network, 'BITCOIN');
  assert.equal(tx.status, 'created');
  assert.equal(tx.amountAtomic, '125000000');
  assert.equal(tx.txHash, null);
});

test('rejects decimal or zero atomic amounts', () => {
  assert.throws(() => createCryptoTransaction({
    id: 'txn', userId: 'u', provider: 'p', providerReference: 'r',
    asset: 'BTC', network: 'BITCOIN', type: 'deposit', amountAtomic: '0.1'
  }), /positive integer string/);
  assert.throws(() => createCryptoTransaction({
    id: 'txn', userId: 'u', provider: 'p', providerReference: 'r',
    asset: 'BTC', network: 'BITCOIN', type: 'deposit', amountAtomic: '0'
  }), /positive integer string/);
});

test('applies a matching provider status event', () => {
  const result = applyCryptoStatusEvent(base(), {
    eventId: 'evt_001', provider: 'provider_pending', providerReference: 'provider_ref_001',
    status: 'pending', occurredAt: '2026-12-15T10:01:00.000Z'
  });
  assert.equal(result.duplicate, false);
  assert.equal(result.transaction.status, 'pending');
});

test('rejects a provider or reference mismatch', () => {
  assert.throws(() => applyCryptoStatusEvent(base(), {
    eventId: 'evt_002', provider: 'other', providerReference: 'provider_ref_001', status: 'pending'
  }), /Provider does not match/);
  assert.throws(() => applyCryptoStatusEvent(base(), {
    eventId: 'evt_003', provider: 'provider_pending', providerReference: 'other', status: 'pending'
  }), /reference does not match/);
});

test('rejects impossible state transitions', () => {
  const pending = applyCryptoStatusEvent(base(), {
    eventId: 'evt_004', provider: 'provider_pending', providerReference: 'provider_ref_001', status: 'pending'
  }).transaction;
  const completed = applyCryptoStatusEvent(pending, {
    eventId: 'evt_005', provider: 'provider_pending', providerReference: 'provider_ref_001',
    status: 'completed', txHash: '0xabc'
  }).transaction;
  assert.equal(completed.status, 'completed');
  assert.equal(completed.txHash, '0xabc');
  assert.throws(() => applyCryptoStatusEvent(completed, {
    eventId: 'evt_006', provider: 'provider_pending', providerReference: 'provider_ref_001', status: 'pending'
  }), /Invalid crypto transaction transition/);
});

test('detects provider event IDs already persisted by the caller', () => {
  assert.equal(isProviderEventAlreadyProcessed('evt_001', ['evt_001']), true);
  assert.equal(isProviderEventAlreadyProcessed('evt_002', ['evt_001']), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidCryptoDestinationAddress } from './address-validation.js';

const addresses = {
  ethereum: '0xa2686D0a1D9E03d180fd9569cc8577A5d9dEfda6',
  bitcoin: 'bc1qwtlzcy24t2xe3k7q607k4myttanspdwlmsvhes',
  tron: 'TEp4wYZcYtyGCMyr28f9bYovNYpcpWX9cU'
};

test('accepts the supplied ETH address only as Ethereum', () => {
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', addresses.ethereum), true);
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', addresses.ethereum), false);
  assert.equal(isValidCryptoDestinationAddress('usdt-tron', addresses.ethereum), false);
});

test('accepts the supplied native BTC address only as Bitcoin', () => {
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', addresses.bitcoin), true);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', addresses.bitcoin), false);
  assert.equal(isValidCryptoDestinationAddress('usdt-tron', addresses.bitcoin), false);
});

test('accepts the supplied TRON address only as TRON', () => {
  assert.equal(isValidCryptoDestinationAddress('usdt-tron', addresses.tron), true);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', addresses.tron), false);
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', addresses.tron), false);
});

test('rejects unknown networks, empty values and malformed addresses', () => {
  assert.equal(isValidCryptoDestinationAddress('unknown', addresses.ethereum), false);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', ''), false);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', '0x1234'), false);
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', 'bc1-not-an-address'), false);
  assert.equal(isValidCryptoDestinationAddress('usdt-tron', 'T0invalid'), false);
});

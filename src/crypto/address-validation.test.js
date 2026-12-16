import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidCryptoDestinationAddress } from './address-validation.js';

const addresses = {
  ethereum: '0x1111111111111111111111111111111111111111',
  bitcoin: 'bc1qwtlzcy24t2xe3k7q607k4myttanspdwlmsvhes',
  solana: '11111111111111111111111111111111'
};

test('accepts Ethereum addresses for native ETH and Ethereum ERC-20 USDT', () => {
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', addresses.ethereum), true);
  assert.equal(isValidCryptoDestinationAddress('usdt-ethereum', addresses.ethereum), true);
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', addresses.ethereum), false);
  assert.equal(isValidCryptoDestinationAddress('sol-solana', addresses.ethereum), false);
});

test('accepts native Bitcoin bech32 addresses only for Bitcoin', () => {
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', addresses.bitcoin), true);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', addresses.bitcoin), false);
  assert.equal(isValidCryptoDestinationAddress('usdt-ethereum', addresses.bitcoin), false);
});

test('accepts base58 Solana addresses only for Solana', () => {
  assert.equal(isValidCryptoDestinationAddress('sol-solana', addresses.solana), true);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', addresses.solana), false);
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', addresses.solana), false);
});

test('rejects unknown networks, empty values and malformed addresses', () => {
  assert.equal(isValidCryptoDestinationAddress('unknown', addresses.ethereum), false);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', ''), false);
  assert.equal(isValidCryptoDestinationAddress('eth-ethereum', '0x1234'), false);
  assert.equal(isValidCryptoDestinationAddress('btc-bitcoin', 'bc1-not-an-address'), false);
  assert.equal(isValidCryptoDestinationAddress('sol-solana', '0invalid'), false);
});

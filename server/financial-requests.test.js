import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseRequestAmount, REQUEST_CURRENCIES } from './financial-request-validation.js';

const migration = await readFile(new URL('./migrations/003_financial_requests.sql', import.meta.url), 'utf8');
const server = await readFile(new URL('./index.js', import.meta.url), 'utf8');

test('financial request migration adds review metadata and least-privilege grants', () => {
  assert.match(migration, /ADD COLUMN reviewed_by UUID REFERENCES users\(id\)/i);
  assert.match(migration, /ADD COLUMN reviewed_at TIMESTAMPTZ/i);
  assert.match(migration, /GRANT SELECT ON payment_requests/i);
  assert.match(migration, /GRANT INSERT \(owner_user_id, beneficiary_name, amount_minor, currency\)[\s\S]*ON payment_requests/i);
  assert.match(migration, /GRANT UPDATE \(status, review_note, reviewed_by, reviewed_at, updated_at\)[\s\S]*ON payment_requests/i);
  assert.match(migration, /GRANT SELECT ON withdrawal_requests/i);
  assert.match(migration, /GRANT INSERT \(owner_user_id, amount_minor, currency, destination_label\)[\s\S]*ON withdrawal_requests/i);
  assert.match(migration, /GRANT UPDATE \(status, review_note, reviewed_by, reviewed_at, updated_at\)[\s\S]*ON withdrawal_requests/i);
  assert.doesNotMatch(migration, /GRANT[^;]*\bDELETE\b[^;]*ON (payment_requests|withdrawal_requests)/i);
});

test('customer payment and withdrawal routes require authenticated ownership', () => {
  assert.match(server, /app\.get\('\/api\/payment-requests',\s*requireAuth/);
  assert.match(server, /app\.post\('\/api\/payment-requests',\s*requireAuth/);
  assert.match(server, /WHERE owner_user_id = \$1/);
  assert.match(server, /app\.get\('\/api\/withdrawal-requests',\s*requireAuth/);
  assert.match(server, /app\.post\('\/api\/withdrawal-requests',\s*requireAuth/);
});

test('admin review routes require server-side admin authorization and audit decisions', () => {
  assert.match(server, /app\.get\('\/api\/admin\/payment-requests',\s*requireAuth,\s*requireAdmin/);
  assert.match(server, /app\.patch\('\/api\/admin\/payment-requests\/\:id',\s*requireAuth,\s*requireAdmin/);
  assert.match(server, /app\.get\('\/api\/admin\/withdrawal-requests',\s*requireAuth,\s*requireAdmin/);
  assert.match(server, /app\.patch\('\/api\/admin\/withdrawal-requests\/\:id',\s*requireAuth,\s*requireAdmin/);
  assert.match(server, /payment_request_reviewed/);
  assert.match(server, /withdrawal_request_reviewed/);
});

test('request review records do not invoke ledger or payout operations', () => {
  assert.match(server, /moneyMoved: false/);
  assert.match(server, /emailSent: false/);
  assert.match(server, /No funds have been transferred/);
  assert.match(server, /No payment has been sent/);
});

test('financial request amounts are converted exactly to minor units', () => {
  assert.equal(parseRequestAmount('0.01'), 1);
  assert.equal(parseRequestAmount('12'), 1200);
  assert.equal(parseRequestAmount('12.3'), 1230);
  assert.equal(parseRequestAmount('12.34'), 1234);
  assert.equal(parseRequestAmount(5), 500);
  assert.equal(parseRequestAmount('0.00'), null);
  assert.equal(parseRequestAmount('-1.00'), null);
  assert.equal(parseRequestAmount('1.234'), null);
  assert.equal(parseRequestAmount('1e3'), null);
  assert.equal(parseRequestAmount('1000000.01'), null);
});

test('financial request currencies are explicitly allowlisted', () => {
  assert.deepEqual(REQUEST_CURRENCIES, ['EUR', 'GBP', 'USD']);
});

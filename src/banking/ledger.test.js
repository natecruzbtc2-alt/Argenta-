import test from "node:test";
import assert from "node:assert/strict";
import { createLedger, openAccount, postTransfer, getBalance } from "./ledger.js";

function fundedLedger() {
  let ledger = createLedger();
  ledger = openAccount(ledger, { accountId: "customer-1", customerId: "user-1" });
  ledger = openAccount(ledger, { accountId: "customer-2", customerId: "user-2" });
  ledger = openAccount(ledger, { accountId: "treasury", customerId: "system" });
  // Test-only fixture: two customer liabilities balanced by a treasury debit.
  ledger = {
    ...ledger,
    journals: [{
      journalId: "opening-1",
      type: "test_fixture",
      currency: "EUR",
      entries: [
        { accountId: "customer-1", side: "credit", amountMinor: 25000 },
        { accountId: "customer-2", side: "credit", amountMinor: 25000 },
        { accountId: "treasury", side: "debit", amountMinor: 50000 },
      ],
    }],
  };
  return ledger;
}

test("internal transfer posts equal debit and credit entries", () => {
  const ledger = fundedLedger();
  const next = postTransfer(ledger, {
    transferId: "transfer-1",
    idempotencyKey: "request-1",
    fromAccountId: "customer-1",
    toAccountId: "customer-2",
    amountMinor: 5000,
    currency: "EUR",
    reference: "Invoice 42",
  });
  assert.equal(getBalance(next, "customer-1"), 20000);
  assert.equal(getBalance(next, "customer-2"), 30000);
  const posted = next.journals.at(-1);
  assert.equal(posted.entries[0].amountMinor, posted.entries[1].amountMinor);
});

test("repeated idempotency key does not post twice", () => {
  const ledger = fundedLedger();
  const request = {
    transferId: "transfer-2",
    idempotencyKey: "same-request",
    fromAccountId: "customer-1",
    toAccountId: "customer-2",
    amountMinor: 1000,
    currency: "EUR",
  };
  const once = postTransfer(ledger, request);
  const twice = postTransfer(once, { ...request, transferId: "different-id" });
  assert.equal(twice.journals.length, once.journals.length);
});

test("insufficient funds are rejected without mutating original ledger", () => {
  const ledger = fundedLedger();
  assert.throws(() => postTransfer(ledger, {
    transferId: "transfer-3",
    idempotencyKey: "too-large",
    fromAccountId: "customer-1",
    toAccountId: "customer-2",
    amountMinor: 999999,
    currency: "EUR",
  }), /Insufficient funds/);
  assert.equal(ledger.journals.length, 1);
});

test("currency mismatch is rejected", () => {
  let ledger = createLedger();
  ledger = openAccount(ledger, { accountId: "a", customerId: "u1", currency: "EUR" });
  ledger = openAccount(ledger, { accountId: "b", customerId: "u2", currency: "GBP" });
  assert.throws(() => postTransfer(ledger, {
    transferId: "transfer-4",
    idempotencyKey: "currency-mismatch",
    fromAccountId: "a",
    toAccountId: "b",
    amountMinor: 100,
    currency: "EUR",
  }), /currency/);
});

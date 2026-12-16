import test from "node:test";
import assert from "node:assert/strict";
import { createLedger, openAccount, postTransfer, postJournal, reverseJournal, getBalance } from "./ledger.js";

function fundedLedger() {
  let ledger = createLedger();
  ledger = openAccount(ledger, { accountId: "customer-1", customerId: "user-1" });
  ledger = openAccount(ledger, { accountId: "customer-2", customerId: "user-2" });
  ledger = openAccount(ledger, { accountId: "treasury", customerId: "system" });
  ledger = postJournal(ledger, {
    journalId: "opening-1", idempotencyKey: "opening-request", type: "test_fixture", currency: "EUR",
    entries: [
      { accountId: "customer-1", side: "credit", amountMinor: 25000 },
      { accountId: "customer-2", side: "credit", amountMinor: 25000 },
      { accountId: "treasury", side: "debit", amountMinor: 50000 },
    ],
  });
  return ledger;
}

test("internal transfer posts equal debit and credit entries", () => {
  const ledger = fundedLedger();
  const next = postTransfer(ledger, {
    transferId: "transfer-1", idempotencyKey: "request-1",
    fromAccountId: "customer-1", toAccountId: "customer-2",
    amountMinor: 5000, currency: "EUR", reference: "Invoice 42",
  });
  assert.equal(getBalance(next, "customer-1"), 20000);
  assert.equal(getBalance(next, "customer-2"), 30000);
  assert.equal(next.journals.at(-1).entries[0].amountMinor, next.journals.at(-1).entries[1].amountMinor);
});

test("repeated idempotency key is a no-op for the same journal request", () => {
  const ledger = fundedLedger();
  const request = {
    transferId: "transfer-2", idempotencyKey: "same-request",
    fromAccountId: "customer-1", toAccountId: "customer-2",
    amountMinor: 1000, currency: "EUR",
  };
  const once = postTransfer(ledger, request);
  const twice = postTransfer(once, { ...request, transferId: "different-id" });
  assert.equal(twice.journals.length, once.journals.length);
});

test("reusing an idempotency key for a different request is rejected", () => {
  const ledger = fundedLedger();
  const once = postTransfer(ledger, {
    transferId: "transfer-3", idempotencyKey: "reused",
    fromAccountId: "customer-1", toAccountId: "customer-2", amountMinor: 1000, currency: "EUR",
  });
  assert.throws(() => postTransfer(once, {
    transferId: "transfer-4", idempotencyKey: "reused",
    fromAccountId: "customer-1", toAccountId: "customer-2", amountMinor: 2000, currency: "EUR",
  }), /different journal/);
});

test("unbalanced journals are rejected", () => {
  const ledger = fundedLedger();
  assert.throws(() => postJournal(ledger, {
    journalId: "unbalanced", idempotencyKey: "unbalanced-key", currency: "EUR",
    entries: [
      { accountId: "customer-1", side: "debit", amountMinor: 1000 },
      { accountId: "customer-2", side: "credit", amountMinor: 999 },
    ],
  }), /balance exactly/);
});

test("reversal appends an opposite journal and preserves the original", () => {
  const ledger = postTransfer(fundedLedger(), {
    transferId: "transfer-5", idempotencyKey: "transfer-5-key",
    fromAccountId: "customer-1", toAccountId: "customer-2", amountMinor: 5000, currency: "EUR",
  });
  const reversed = reverseJournal(ledger, {
    journalId: "reversal-5", idempotencyKey: "reversal-5-key", originalJournalId: "transfer-5",
  });
  assert.equal(getBalance(reversed, "customer-1"), 25000);
  assert.equal(getBalance(reversed, "customer-2"), 25000);
  assert.equal(reversed.journals.find(x => x.journalId === "transfer-5").status, "posted");
  assert.equal(reversed.journals.find(x => x.journalId === "reversal-5").reversalOf, "transfer-5");
  assert.throws(() => reverseJournal(reversed, {
    journalId: "reversal-6", idempotencyKey: "reversal-6-key", originalJournalId: "transfer-5",
  }), /already been reversed/);
});

test("insufficient funds are rejected without mutating original ledger", () => {
  const ledger = fundedLedger();
  assert.throws(() => postTransfer(ledger, {
    transferId: "transfer-7", idempotencyKey: "too-large",
    fromAccountId: "customer-1", toAccountId: "customer-2", amountMinor: 999999, currency: "EUR",
  }), /Insufficient funds/);
  assert.equal(ledger.journals.length, 1);
});

test("currency mismatch is rejected", () => {
  let ledger = createLedger();
  ledger = openAccount(ledger, { accountId: "a", customerId: "u1", currency: "EUR" });
  ledger = openAccount(ledger, { accountId: "b", customerId: "u2", currency: "GBP" });
  assert.throws(() => postTransfer(ledger, {
    transferId: "transfer-8", idempotencyKey: "currency-mismatch",
    fromAccountId: "a", toAccountId: "b", amountMinor: 100, currency: "EUR",
  }), /currency/);
});

test("ledger state and posted journals are immutable", () => {
  const ledger = fundedLedger();
  assert.equal(Object.isFrozen(ledger), true);
  assert.equal(Object.isFrozen(ledger.journals), true);
  assert.equal(Object.isFrozen(ledger.journals[0]), true);
  assert.equal(Object.isFrozen(ledger.journals[0].entries), true);
  assert.throws(() => ledger.journals.push({ journalId: "tamper" }), TypeError);
});

test("reversal journal must exactly offset the original", () => {
  const ledger = postTransfer(fundedLedger(), {
    transferId: "transfer-9", idempotencyKey: "transfer-9-key",
    fromAccountId: "customer-1", toAccountId: "customer-2", amountMinor: 1000, currency: "EUR",
  });
  assert.throws(() => postJournal(ledger, {
    journalId: "bad-reversal", idempotencyKey: "bad-reversal-key", type: "reversal",
    currency: "EUR", reversalOf: "transfer-9",
    entries: [
      { accountId: "customer-1", side: "credit", amountMinor: 999 },
      { accountId: "customer-2", side: "debit", amountMinor: 999 },
    ],
  }), /exactly offset/);
});

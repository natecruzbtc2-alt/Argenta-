/**
 * InteNegra double-entry ledger domain core.
 *
 * This is deterministic application-domain logic only. It has no durable database,
 * trusted execution boundary, authentication, settlement, reconciliation or
 * external provider integration. Never use this in-memory module to hold or move
 * customer funds. Amounts are integer minor units.
 */
const CURRENCIES = new Set(["EUR", "GBP", "USD", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK"]);
const sides = new Set(["debit", "credit"]);

export function createLedger() {
  return Object.freeze({ accounts: Object.freeze({}), journals: Object.freeze([]), idempotencyKeys: Object.freeze({}) });
}

export function openAccount(ledger, { accountId, customerId, currency = "EUR" }) {
  if (!accountId || !customerId) throw new Error("accountId and customerId are required");
  if (!CURRENCIES.has(currency)) throw new Error("Unsupported currency");
  if (ledger.accounts[accountId]) throw new Error("Account already exists");
  return Object.freeze({
    ...ledger,
    accounts: Object.freeze({
      ...ledger.accounts,
      [accountId]: Object.freeze({ accountId, customerId, currency, status: "active" }),
    }),
  });
}

export function getBalance(ledger, accountId) {
  if (!ledger.accounts[accountId]) throw new Error("Account not found");
  return ledger.journals.reduce((balance, journal) => balance + journal.entries.reduce((sum, entry) => {
    if (entry.accountId !== accountId) return sum;
    return sum + (entry.side === "credit" ? entry.amountMinor : -entry.amountMinor);
  }, 0), 0);
}

function fingerprint({ type, currency, entries, reference, reversalOf }) {
  return JSON.stringify({ type, currency, entries, reference: reference || "", reversalOf: reversalOf || null });
}

/**
 * Appends one balanced journal to immutable application state. Every entry must
 * reference an active account in the journal currency. Repeated idempotency
 * keys are safe no-ops only when the original request fingerprint matches.
 */
export function postJournal(ledger, {
  journalId, idempotencyKey, type = "adjustment", currency,
  entries, reference = "", reversalOf = null, createdAt = new Date().toISOString(),
}) {
  if (!journalId || !idempotencyKey) throw new Error("journalId and idempotencyKey are required");
  if (!CURRENCIES.has(currency)) throw new Error("Unsupported journal currency");
  if (!Array.isArray(entries) || entries.length < 2) throw new Error("A journal requires at least two entries");
  const normalized = entries.map((entry) => {
    const account = ledger.accounts[entry.accountId];
    if (!account) throw new Error("Ledger account not found");
    if (account.status !== "active") throw new Error("Ledger account is not active");
    if (account.currency !== currency) throw new Error("Journal currency must match every account");
    if (!sides.has(entry.side)) throw new Error("Entry side must be debit or credit");
    if (!Number.isSafeInteger(entry.amountMinor) || entry.amountMinor <= 0) {
      throw new Error("Entry amount must be a positive integer minor-unit value");
    }
    return Object.freeze({ accountId: entry.accountId, side: entry.side, amountMinor: entry.amountMinor });
  });
  const debitTotal = normalized.filter(x => x.side === "debit").reduce((sum, x) => sum + x.amountMinor, 0);
  const creditTotal = normalized.filter(x => x.side === "credit").reduce((sum, x) => sum + x.amountMinor, 0);
  if (!Number.isSafeInteger(debitTotal) || !Number.isSafeInteger(creditTotal) || debitTotal !== creditTotal) {
    throw new Error("Journal debits and credits must balance exactly");
  }
  const requestFingerprint = fingerprint({ type, currency, entries: normalized, reference, reversalOf });
  const existingKey = ledger.idempotencyKeys[idempotencyKey];
  if (existingKey) {
    if (existingKey.fingerprint !== requestFingerprint) throw new Error("Idempotency key was already used for a different journal");
    return ledger;
  }
  if (ledger.journals.some(x => x.journalId === journalId)) throw new Error("Journal ID already exists");
  if (reversalOf) {
    const original = ledger.journals.find(x => x.journalId === reversalOf);
    if (!original) throw new Error("Original journal to reverse was not found");
    if (original.currency !== currency) throw new Error("Reversal currency must match the original journal");
    if (ledger.journals.some(x => x.reversalOf === reversalOf)) throw new Error("Journal has already been reversed");
    const expected = original.entries.map(entry => ({
      accountId: entry.accountId,
      side: entry.side === "debit" ? "credit" : "debit",
      amountMinor: entry.amountMinor,
    }));
    if (JSON.stringify(normalized) !== JSON.stringify(expected)) {
      throw new Error("Reversal entries must exactly offset the original journal");
    }
  }
  const journal = Object.freeze({
    journalId, type, currency, reference, reversalOf,
    createdAt, status: "posted", entries: Object.freeze(normalized),
  });
  return Object.freeze({
    ...ledger,
    journals: Object.freeze([...ledger.journals, journal]),
    idempotencyKeys: Object.freeze({
      ...ledger.idempotencyKeys,
      [idempotencyKey]: Object.freeze({ journalId, fingerprint: requestFingerprint }),
    }),
  });
}

export function postTransfer(ledger, {
  transferId, idempotencyKey, fromAccountId, toAccountId,
  amountMinor, currency, reference = "",
}) {
  if (fromAccountId === toAccountId) throw new Error("Source and destination must differ");
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new Error("Amount must be positive integer minor units");
  }
  const from = ledger.accounts[fromAccountId];
  const to = ledger.accounts[toAccountId];
  if (!from || !to) throw new Error("Both accounts must exist");
  if (from.currency !== currency || to.currency !== currency) {
    throw new Error("Transfer currency must match both accounts");
  }
  if (getBalance(ledger, fromAccountId) < amountMinor) throw new Error("Insufficient funds");
  return postJournal(ledger, {
    journalId: transferId,
    idempotencyKey,
    type: "internal_transfer",
    currency,
    reference,
    entries: [
      { accountId: fromAccountId, side: "debit", amountMinor },
      { accountId: toAccountId, side: "credit", amountMinor },
    ],
  });
}

/** Append a compensating journal; never edit or delete the original journal. */
export function reverseJournal(ledger, { journalId, idempotencyKey, originalJournalId, reference = "" }) {
  const original = ledger.journals.find(x => x.journalId === originalJournalId);
  if (!original) throw new Error("Original journal not found");
  return postJournal(ledger, {
    journalId,
    idempotencyKey,
    type: "reversal",
    currency: original.currency,
    reference,
    reversalOf: originalJournalId,
    entries: original.entries.map(entry => ({
      accountId: entry.accountId,
      side: entry.side === "debit" ? "credit" : "debit",
      amountMinor: entry.amountMinor,
    })),
  });
}

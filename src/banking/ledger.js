/**
 * InteNegra / Argenta — deterministic double-entry ledger core.
 *
 * This is an application-domain module, not a production banking ledger:
 * it has no database transactions, durable storage, authentication, settlement,
 * regulatory controls, or external payment rails. Do not use it to hold or move
 * customer funds. Amounts are integer minor units (for EUR, cents).
 */

const CURRENCIES = new Set(["EUR", "GBP", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK"]);

export function createLedger() {
  return { accounts: {}, journals: [], idempotencyKeys: {} };
}

export function openAccount(ledger, { accountId, customerId, currency = "EUR" }) {
  if (!accountId || !customerId) throw new Error("accountId and customerId are required");
  if (!CURRENCIES.has(currency)) throw new Error("Unsupported currency");
  if (ledger.accounts[accountId]) throw new Error("Account already exists");

  return {
    ...ledger,
    accounts: {
      ...ledger.accounts,
      [accountId]: { accountId, customerId, currency, status: "active" },
    },
  };
}

export function getBalance(ledger, accountId) {
  const account = ledger.accounts[accountId];
  if (!account) throw new Error("Account not found");

  return ledger.journals.reduce((balance, journal) => {
    return balance + journal.entries.reduce((sum, entry) => {
      if (entry.accountId !== accountId) return sum;
      return sum + (entry.side === "credit" ? entry.amountMinor : -entry.amountMinor);
    }, 0);
  }, 0);
}

/**
 * Records a balanced internal transfer. Both entries are committed together
 * in the returned immutable state. A repeated idempotency key is a no-op.
 */
export function postTransfer(ledger, {
  transferId,
  idempotencyKey,
  fromAccountId,
  toAccountId,
  amountMinor,
  currency,
  reference = "",
}) {
  if (!transferId || !idempotencyKey) throw new Error("transferId and idempotencyKey are required");
  if (ledger.idempotencyKeys[idempotencyKey]) return ledger;
  if (fromAccountId === toAccountId) throw new Error("Source and destination must differ");
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error("Amount must be positive integer minor units");

  const from = ledger.accounts[fromAccountId];
  const to = ledger.accounts[toAccountId];
  if (!from || !to) throw new Error("Both accounts must exist");
  if (from.status !== "active" || to.status !== "active") throw new Error("Both accounts must be active");
  if (!CURRENCIES.has(currency) || from.currency !== currency || to.currency !== currency) {
    throw new Error("Transfer currency must match both accounts");
  }
  if (getBalance(ledger, fromAccountId) < amountMinor) throw new Error("Insufficient funds");

  const journal = {
    journalId: transferId,
    type: "internal_transfer",
    currency,
    reference,
    createdAt: new Date().toISOString(),
    entries: [
      { accountId: fromAccountId, side: "debit", amountMinor },
      { accountId: toAccountId, side: "credit", amountMinor },
    ],
  };

  const debits = journal.entries.filter(entry => entry.side === "debit")
    .reduce((sum, entry) => sum + entry.amountMinor, 0);
  const credits = journal.entries.filter(entry => entry.side === "credit")
    .reduce((sum, entry) => sum + entry.amountMinor, 0);
  if (debits !== credits) throw new Error("Journal is not balanced");

  return {
    ...ledger,
    journals: [...ledger.journals, journal],
    idempotencyKeys: { ...ledger.idempotencyKeys, [idempotencyKey]: transferId },
  };
}

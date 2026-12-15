export const CRYPTO_TRANSACTION_TYPES = Object.freeze([
  'deposit',
  'withdrawal',
  'buy',
  'sell',
  'transfer'
]);

export const CRYPTO_TRANSACTION_STATUSES = Object.freeze([
  'created',
  'pending',
  'confirming',
  'processing',
  'completed',
  'failed',
  'cancelled',
  'reversed'
]);

const transitions = Object.freeze({
  created: new Set(['pending', 'processing', 'failed', 'cancelled']),
  pending: new Set(['confirming', 'processing', 'completed', 'failed', 'cancelled']),
  confirming: new Set(['completed', 'failed', 'reversed']),
  processing: new Set(['completed', 'failed', 'cancelled', 'reversed']),
  completed: new Set(['reversed']),
  failed: new Set(),
  cancelled: new Set(),
  reversed: new Set()
});

const requiredText = (value, field) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${field} is required.`);
  }
  return value.trim();
};

export function createCryptoTransaction(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Transaction input is required.');
  const userId = requiredText(input?.userId, 'userId');
  const provider = requiredText(input?.provider, 'provider');
  const providerReference = requiredText(input?.providerReference, 'providerReference');
  const asset = requiredText(input?.asset, 'asset').toUpperCase();
  const network = requiredText(input?.network, 'network').toUpperCase();
  const type = requiredText(input?.type, 'type').toLowerCase();
  const amountAtomic = requiredText(input?.amountAtomic, 'amountAtomic');

  if (!CRYPTO_TRANSACTION_TYPES.includes(type)) throw new TypeError('Unsupported crypto transaction type.');
  if (!/^[A-Z0-9]{2,12}$/.test(asset)) throw new TypeError('Invalid crypto asset code.');
  if (!/^[A-Z0-9._-]{2,32}$/.test(network)) throw new TypeError('Invalid blockchain network code.');
  if (!/^[0-9]+$/.test(amountAtomic) || /^0+$/.test(amountAtomic)) {
    throw new TypeError('amountAtomic must be a positive integer string.');
  }

  return Object.freeze({
    id: requiredText(input.id, 'id'),
    userId,
    provider,
    providerReference,
    asset,
    network,
    type,
    amountAtomic,
    status: 'created',
    txHash: null,
    failureCode: null,
    createdAt: input.createdAt || null,
    updatedAt: input.createdAt || null
  });
}

export function applyCryptoStatusEvent(transaction, event) {
  if (!transaction || !event) throw new TypeError('Transaction and provider event are required.');
  const eventId = requiredText(event.eventId, 'eventId');
  const provider = requiredText(event.provider, 'provider');
  const providerReference = requiredText(event.providerReference, 'providerReference');
  const nextStatus = requiredText(event.status, 'status').toLowerCase();

  if (provider !== transaction.provider) throw new Error('Provider does not match the transaction.');
  if (providerReference !== transaction.providerReference) throw new Error('Provider reference does not match the transaction.');
  if (!CRYPTO_TRANSACTION_STATUSES.includes(nextStatus)) throw new TypeError('Unknown crypto transaction status.');
  if (nextStatus === transaction.status) {
    return { duplicate: false, eventId, transaction };
  }
  if (!transitions[transaction.status]?.has(nextStatus)) {
    throw new Error(`Invalid crypto transaction transition: ${transaction.status} -> ${nextStatus}.`);
  }

  const txHash = event.txHash == null ? transaction.txHash : requiredText(event.txHash, 'txHash');
  const failureCode = event.failureCode == null ? null : requiredText(event.failureCode, 'failureCode');

  return {
    duplicate: false,
    eventId,
    transaction: Object.freeze({
      ...transaction,
      status: nextStatus,
      txHash,
      failureCode,
      updatedAt: event.occurredAt || transaction.updatedAt
    })
  };
}

export function isProviderEventAlreadyProcessed(eventId, processedEventIds) {
  const id = requiredText(eventId, 'eventId');
  if (!Array.isArray(processedEventIds)) throw new TypeError('processedEventIds must be an array.');
  return processedEventIds.includes(id);
}

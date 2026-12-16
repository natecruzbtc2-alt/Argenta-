const text = value => typeof value === 'string' ? value.trim() : '';
const positiveIntegerString = value => typeof value === 'string' && /^[0-9]+$/.test(value) && !/^0+$/.test(value);

function normalizeDestination(networkCode, value) {
  const destination = text(value);
  return networkCode === 'eth-ethereum' || networkCode === 'usdt-ethereum'
    ? destination.toLowerCase()
    : destination;
}

/**
 * Pure policy check for a server-verified chain observation.
 * This is not a blockchain verifier: callers must obtain every observation
 * from a trusted RPC/indexer and verify the configured custody destination.
 */
export function evaluateDepositObservation(input, network) {
  const reasons = [];
  if (!input || typeof input !== 'object' || !network) {
    return { eligible: false, reasons: ['invalid_input'] };
  }

  if (text(input.networkCode) !== network.networkCode) reasons.push('network_mismatch');
  if (text(input.asset).toUpperCase() !== network.asset) reasons.push('asset_mismatch');

  const txHash = text(input.txHash);
  if (!network.transactionHashPattern?.test(txHash)) reasons.push('invalid_transaction_hash');

  if (!positiveIntegerString(input.amountAtomic)) reasons.push('invalid_amount');
  if (typeof input.confirmations !== 'number' || !Number.isSafeInteger(input.confirmations) || input.confirmations < 0) {
    reasons.push('invalid_confirmation_count');
  }
  if (typeof input.requiredConfirmations !== 'number' || !Number.isSafeInteger(input.requiredConfirmations) || input.requiredConfirmations < 1) {
    reasons.push('confirmation_policy_missing');
  } else if (Number.isSafeInteger(input.confirmations) && input.confirmations < input.requiredConfirmations) {
    reasons.push('insufficient_confirmations');
  }

  if (input.destinationVerified !== true) reasons.push('destination_not_verified');
  const actualDestination = normalizeDestination(network.networkCode, input.destination);
  const expectedDestination = normalizeDestination(network.networkCode, input.expectedDestination);
  if (!actualDestination || !expectedDestination || actualDestination !== expectedDestination) {
    reasons.push('destination_mismatch');
  }
  if (input.chainFinalized !== true) reasons.push('chain_not_finalized');
  if (input.duplicate === true) reasons.push('duplicate_transaction');

  return Object.freeze({ eligible: reasons.length === 0, reasons: Object.freeze(reasons) });
}

/**
 * Creates a credit instruction only after chain verification and a separate
 * admin approval. Persistence and idempotency must be enforced server-side.
 */
export function createAdminDepositCreditInstruction(deposit, approval) {
  if (!deposit || typeof deposit !== 'object') throw new TypeError('Deposit record is required.');
  const adminUid = text(approval?.adminUid);
  const idempotencyKey = text(approval?.idempotencyKey);
  if (!adminUid) throw new TypeError('An authenticated administrator is required.');
  if (!idempotencyKey) throw new TypeError('A stable idempotency key is required.');
  if (deposit.status !== 'pending_admin_review') throw new Error('Deposit is not awaiting admin review.');
  if (deposit.chainVerification?.status !== 'verified' || deposit.chainVerification?.eligible !== true) {
    throw new Error('Deposit has not passed on-chain verification.');
  }
  if (!text(deposit.ownerUid)) throw new Error('Deposit owner is missing.');
  if (!text(deposit.networkCode) || !text(deposit.asset)) throw new Error('Deposit asset and network are required.');
  if (!positiveIntegerString(deposit.amountAtomic)) throw new Error('Deposit amount must be a positive atomic-unit integer string.');
  if (!text(deposit.txHash)) throw new Error('Verified transaction hash is required.');

  return Object.freeze({
    type: 'crypto_deposit_credit',
    depositId: text(deposit.id),
    ownerUid: text(deposit.ownerUid),
    networkCode: text(deposit.networkCode),
    asset: text(deposit.asset).toUpperCase(),
    amountAtomic: deposit.amountAtomic,
    txHash: text(deposit.txHash),
    approvedBy: adminUid,
    idempotencyKey,
    status: 'ready_for_server_ledger_transaction'
  });
}

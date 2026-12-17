import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

const currencies = ['EUR', 'GBP', 'USD'];

function formatAmount(request) {
  return (Number(request.amountMinor || 0) / 100).toLocaleString(undefined, {
    style: 'currency',
    currency: request.currency || 'EUR'
  });
}

export default function CustomerFinancialRequests({ type }) {
  const isPayment = type === 'payment';
  const [requests, setRequests] = useState([]);
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const result = isPayment
        ? await api.paymentRequests()
        : await api.withdrawalRequests();
      setRequests(result.requests || []);
    } catch (err) {
      setError(err.message || 'Could not load your requests.');
    } finally {
      setLoading(false);
    }
  }, [isPayment]);

  useEffect(() => { refresh(); }, [refresh]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setError('');
    try {
      if (isPayment) {
        await api.createPaymentRequest({ beneficiaryName, amount, currency });
        setBeneficiaryName('');
      } else {
        await api.createWithdrawalRequest({ destinationLabel, amount, currency });
        setDestinationLabel('');
      }
      setAmount('');
      setMessage(isPayment
        ? 'Payment request submitted. No payment has been sent.'
        : 'Withdrawal request submitted. No funds have been transferred.');
      await refresh();
    } catch (err) {
      setError(err.message || 'Your request could not be submitted.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id) {
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await api.cancelPaymentRequest(id);
      setMessage('Your pending payment request was cancelled.');
      await refresh();
    } catch (err) {
      setError(err.message || 'The request could not be cancelled.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="data-panel financial-request-panel">
      <form className="onboarding-panel" onSubmit={submit}>
        <small className="eyebrow">{isPayment ? 'PAYMENT INSTRUCTION' : 'WITHDRAWAL INSTRUCTION'}</small>
        <p className="form-disclaimer">
          {isPayment
            ? 'Submit a payment instruction for administrator review. This does not send money or debit your account.'
            : 'Submit a withdrawal instruction for administrator review. Approval does not execute a payout or move funds.'}
        </p>
        <div className="onboarding-fields">
          <label>
            {isPayment ? 'Beneficiary name' : 'Destination label'}
            <input
              required
              minLength={isPayment ? 2 : 1}
              maxLength={100}
              value={isPayment ? beneficiaryName : destinationLabel}
              onChange={event => isPayment
                ? setBeneficiaryName(event.target.value)
                : setDestinationLabel(event.target.value)}
              placeholder={isPayment ? 'Person or business' : 'Describe your saved destination'}
            />
          </label>
          <label>
            Amount
            <input
              required
              inputMode="decimal"
              pattern="[0-9]+([.][0-9]{1,2})?"
              value={amount}
              onChange={event => setAmount(event.target.value)}
              placeholder="0.00"
            />
          </label>
          <label>
            Currency
            <select value={currency} onChange={event => setCurrency(event.target.value)}>
              {currencies.map(code => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
        </div>
        {message && <p className="bank-message" role="status">{message}</p>}
        {error && <p className="bank-message" role="alert">{error}</p>}
        <button className="primary-action" type="submit" disabled={busy}>
          {busy ? 'Submitting…' : isPayment ? 'Submit payment request' : 'Submit withdrawal request'}
        </button>
      </form>

      <div className="financial-request-list">
        <div className="section-heading">
          <div><small className="eyebrow">REQUEST HISTORY</small><h3>Your requests</h3></div>
          <button type="button" className="card-manage-secondary" onClick={refresh} disabled={loading || busy}>Refresh</button>
        </div>
        {loading ? <p>Loading requests…</p> : requests.length === 0 ? (
          <div className="empty-state"><b>No requests yet</b><p>Requests you submit will appear here with their review status.</p></div>
        ) : requests.map(request => (
          <article className="data-row" key={request.id}>
            <span className="data-icon">{isPayment ? '↗' : '↘'}</span>
            <div className="data-main">
              <b>{isPayment ? request.beneficiaryName : request.destinationLabel}</b>
              <small>{new Date(request.createdAt).toLocaleString()}</small>
              {request.reviewNote && <small>Review note: {request.reviewNote}</small>}
              {!isPayment && <small>Email status: {request.emailStatus || 'not_sent'}</small>}
            </div>
            <span className="data-meta">{formatAmount(request)}</span>
            <span className="status-tag">{request.status}</span>
            {isPayment && request.status === 'pending' && (
              <button type="button" className="card-manage-secondary" disabled={busy} onClick={() => cancel(request.id)}>Cancel</button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

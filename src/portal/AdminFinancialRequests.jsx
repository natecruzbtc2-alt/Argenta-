import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

function money(request) {
  return (Number(request.amountMinor || 0) / 100).toLocaleString(undefined, {
    style: 'currency',
    currency: request.currency || 'EUR'
  });
}

export default function AdminFinancialRequests() {
  const [payments, setPayments] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [paymentResult, withdrawalResult] = await Promise.all([
        api.adminPaymentRequests(),
        api.adminWithdrawalRequests()
      ]);
      setPayments(paymentResult.requests || []);
      setWithdrawals(withdrawalResult.requests || []);
    } catch (err) {
      setError(err.message || 'Could not load financial requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  async function review(type, request, status) {
    const label = status === 'approved'
      ? 'approve this request for manual processing (no funds will be transferred)'
      : status === 'rejected' ? 'reject this request' : 'move this request into review';
    if (!window.confirm(`Are you sure you want to ${label}?`)) return;
    setBusyId(request.id);
    setError('');
    setMessage('');
    try {
      const update = type === 'payment'
        ? api.reviewPaymentRequest(request.id, status)
        : api.reviewWithdrawalRequest(request.id, status);
      await update;
      setMessage(`Request status updated to ${status}. No money was moved and no email was sent.`);
      await refresh();
    } catch (err) {
      setError(err.message || 'The review decision could not be saved.');
    } finally {
      setBusyId('');
    }
  }

  function list(title, type, items) {
    return (
      <section style={{ marginTop: 28 }}>
        <h2 style={{ fontSize: 20 }}>{title}</h2>
        {items.length === 0 ? <p style={{ color: '#66756c' }}>No requests in this queue.</p> : items.map(request => (
          <article key={request.id} style={{ background: '#fff', border: '1px solid #e0e7e1', borderRadius: 10, padding: 16, marginBottom: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <strong>{type === 'payment' ? request.beneficiaryName : request.destinationLabel}</strong>
                <div style={{ color: '#66756c', fontSize: 13 }}>{request.customerName || request.customerEmail} · {request.customerEmail}</div>
                <div style={{ color: '#66756c', fontSize: 13 }}>{money(request)} · {new Date(request.createdAt).toLocaleString()} · {request.status}</div>
                {request.reviewNote && <div style={{ color: '#66756c', fontSize: 13 }}>Note: {request.reviewNote}</div>}
                {type === 'withdrawal' && <div style={{ color: '#66756c', fontSize: 12 }}>Email: {request.emailStatus || 'not_sent'}</div>}
              </div>
              {['pending', 'review'].includes(request.status) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  {request.status === 'pending' && <button type="button" style={buttonStyle} disabled={!!busyId} onClick={() => review(type, request, 'review')}>Start review</button>}
                  <button type="button" style={buttonStyle} disabled={!!busyId} onClick={() => review(type, request, 'rejected')}>Reject</button>
                  <button type="button" style={{ ...buttonStyle, background: '#173b2b', color: '#fff', borderColor: '#173b2b' }} disabled={!!busyId} onClick={() => review(type, request, 'approved')}>Approve for manual processing</button>
                </div>
              )}
            </div>
          </article>
        ))}
      </section>
    );
  }

  return (
    <section style={{ maxWidth: 1050, margin: '30px auto', color: '#183326' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div><p style={{ color: '#55705f', fontSize: 12, letterSpacing: 1.5, fontWeight: 700 }}>OPERATIONS</p><h1 style={{ margin: '6px 0', fontSize: 28 }}>Payment & withdrawal requests</h1></div>
        <button type="button" style={buttonStyle} onClick={refresh} disabled={loading}>Refresh</button>
      </div>
      <p style={{ color: '#66756c' }}>Review decisions are recorded in the audit log. Approval is not payment execution, payout, email notification or a ledger balance change.</p>
      {message && <p role="status" style={{ padding: 12, background: '#e9f4ec', borderRadius: 8 }}>{message}</p>}
      {error && <p role="alert" style={{ padding: 12, background: '#fff0ed', color: '#8b2e20', borderRadius: 8 }}>{error}</p>}
      {loading ? <p>Loading requests…</p> : <>
        {list('Payment requests', 'payment', payments)}
        {list('Withdrawal requests', 'withdrawal', withdrawals)}
      </>}
    </section>
  );
}

const buttonStyle = {
  border: '1px solid #cbd5cf',
  borderRadius: 8,
  padding: '9px 13px',
  background: '#fff',
  color: '#173b2b',
  cursor: 'pointer',
  fontWeight: 600
};

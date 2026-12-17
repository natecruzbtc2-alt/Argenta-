import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import AdminSupportQueue from './AdminSupportQueue';
import AdminFinancialRequests from './AdminFinancialRequests';

const buttonStyle = {
  border: '1px solid #cbd5cf',
  borderRadius: 8,
  padding: '9px 13px',
  background: '#fff',
  color: '#173b2b',
  cursor: 'pointer',
  fontWeight: 600,
};

export default function AdminConsole({ onExit }) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.adminOnboarding();
      setApplications(result.applications || []);
    } catch (err) {
      setError(err.message || 'Could not load onboarding applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  async function decide(application, decision) {
    const verb = decision === 'approve' ? 'approve' : 'reject';
    if (!window.confirm(`Are you sure you want to ${verb} this onboarding application?`)) return;
    setBusyId(application.id);
    setMessage('');
    setError('');
    try {
      await api.reviewOnboarding(application.id, decision);
      setMessage(`Application ${decision === 'approve' ? 'approved' : 'rejected'}. The customer profile and audit log were updated in the same database transaction.`);
      await refresh();
    } catch (err) {
      setError(err.message || 'The review could not be saved.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <main style={{ minHeight: '100vh', background: '#f5f7f5', color: '#183326', padding: '24px clamp(16px, 4vw, 56px)' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 28 }}>
        <div><strong style={{ letterSpacing: 2 }}>INTENEGRA</strong><div style={{ color: '#66756c', fontSize: 13, marginTop: 4 }}>OPERATIONS · HETZNER API</div></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={buttonStyle} onClick={refresh} disabled={loading}>Refresh</button>
          <button type="button" style={buttonStyle} onClick={onExit}>Sign out</button>
        </div>
      </header>
      <section style={{ maxWidth: 1050, margin: '0 auto' }}>
        <p style={{ color: '#55705f', fontSize: 12, letterSpacing: 1.5, fontWeight: 700 }}>CUSTOMER VERIFICATION</p>
        <h1 style={{ margin: '6px 0 8px', fontSize: 'clamp(26px, 4vw, 38px)' }}>Onboarding applications</h1>
        <p style={{ color: '#66756c', marginBottom: 22 }}>Review submitted applications. Each decision, profile update and audit record is committed atomically.</p>
        {message && <p role="status" style={{ padding: 12, background: '#e9f4ec', borderRadius: 8 }}>{message}</p>}
        {error && <p role="alert" style={{ padding: 12, background: '#fff0ed', color: '#8b2e20', borderRadius: 8 }}>{error}</p>}
        {loading ? <p>Loading applications…</p> : applications.length === 0 ? (
          <div style={{ background: '#fff', border: '1px solid #e0e7e1', borderRadius: 12, padding: 24 }}>There are no submitted or in-review applications.</div>
        ) : applications.map(application => (
          <article key={application.id} style={{ background: '#fff', border: '1px solid #e0e7e1', borderRadius: 12, padding: 20, marginBottom: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h2 style={{ margin: '0 0 5px', fontSize: 19 }}>{application.legalName}</h2>
                <div style={{ color: '#66756c' }}>{application.email} · {application.customerType} · {application.countryCode}</div>
                <div style={{ color: '#66756c', fontSize: 12, marginTop: 6 }}>Submitted: {new Date(application.createdAt).toLocaleString()} · Status: {application.status}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" style={buttonStyle} disabled={!!busyId} onClick={() => decide(application, 'reject')}>{busyId === application.id ? 'Saving…' : 'Reject'}</button>
                <button type="button" style={{ ...buttonStyle, background: '#173b2b', color: '#fff', borderColor: '#173b2b' }} disabled={!!busyId} onClick={() => decide(application, 'approve')}>{busyId === application.id ? 'Saving…' : 'Approve'}</button>
              </div>
            </div>
          </article>
        ))}
        <p style={{ color: '#77857c', fontSize: 12, marginTop: 24 }}>This console currently handles onboarding review only. It does not activate accounts, transfer funds, send email, or enable crypto operations.</p>
      </section>
      <section style={{ maxWidth: 1050, margin: '0 auto' }}><AdminSupportQueue /></section>
      <AdminFinancialRequests />
    </main>
  );
}

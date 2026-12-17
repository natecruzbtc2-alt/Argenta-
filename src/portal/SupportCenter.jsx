import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

const panel = { background: '#fff', border: '1px solid #e1e8e2', borderRadius: 12, padding: 18 };
const field = { width: '100%', boxSizing: 'border-box', border: '1px solid #cfd9d1', borderRadius: 8, padding: '11px 12px', font: 'inherit', marginTop: 6 };
const button = { border: 0, borderRadius: 8, padding: '10px 15px', background: '#173b2b', color: '#fff', fontWeight: 650, cursor: 'pointer' };
const statusLabel = value => String(value || 'open').replaceAll('_', ' ');

export default function SupportCenter() {
  const [tickets, setTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showNew, setShowNew] = useState(false);

  const refresh = useCallback(async (ticketId) => {
    setError('');
    try {
      const list = await api.supportTickets();
      setTickets(list.tickets || []);
      const id = ticketId || selected?.id;
      if (id) {
        const detail = await api.supportTicket(id);
        setSelected(detail.ticket);
        setMessages(detail.messages || []);
      } else if (list.tickets?.length) {
        const detail = await api.supportTicket(list.tickets[0].id);
        setSelected(detail.ticket);
        setMessages(detail.messages || []);
      } else {
        setSelected(null);
        setMessages([]);
      }
    } catch (err) { setError(err.message || 'Could not load support tickets.'); }
    finally { setLoading(false); }
  }, [selected?.id]);

  useEffect(() => { refresh(); }, []);

  async function createTicket(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.createSupportTicket({
        subject: form.get('subject'),
        category: form.get('category'),
        message: form.get('message')
      });
      formElement.reset();
      setShowNew(false);
      setNotice('Your support request has been created.');
      await refresh(result.ticket.id);
    } catch (err) { setError(err.message || 'Could not create the support request.'); }
    finally { setBusy(false); }
  }

  async function sendReply(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const message = String(form.get('message') || '').trim();
    if (!selected || !message) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.replySupportTicket(selected.id, message);
      formElement.reset();
      setNotice('Your reply has been added.');
      await refresh(selected.id);
    } catch (err) { setError(err.message || 'Could not send your reply.'); }
    finally { setBusy(false); }
  }

  async function openTicket(ticket) {
    setBusy(true); setError('');
    try {
      const detail = await api.supportTicket(ticket.id);
      setSelected(detail.ticket);
      setMessages(detail.messages || []);
      setShowNew(false);
    } catch (err) { setError(err.message || 'Could not open this ticket.'); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 16, alignItems: 'start' }}>
      <section style={panel}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>Your requests</h3>
          <button type="button" style={button} onClick={() => { setShowNew(true); setSelected(null); setMessages([]); }}>New request</button>
        </div>
        {loading ? <p>Loading your requests…</p> : tickets.length === 0 ? <p style={{ color: '#66756c' }}>You have not opened a support request yet.</p> : (
          <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
            {tickets.map(ticket => (
              <button key={ticket.id} type="button" onClick={() => openTicket(ticket)}
                style={{ textAlign: 'left', padding: 12, borderRadius: 8, border: selected?.id === ticket.id ? '2px solid #315f45' : '1px solid #dce4dd', background: selected?.id === ticket.id ? '#f1f7f2' : '#fff', cursor: 'pointer', color: '#183326' }}>
                <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{ticket.subject}</strong>
                <small style={{ display: 'block', color: '#66756c', marginTop: 5 }}>{statusLabel(ticket.status)} · {new Date(ticket.updated_at).toLocaleDateString()}</small>
              </button>
            ))}
          </div>
        )}
      </section>

      <section style={panel}>
        {error && <p role="alert" style={{ color: '#9b3024', background: '#fff1ee', padding: 10, borderRadius: 8 }}>{error}</p>}
        {notice && <p role="status" style={{ color: '#245b38', background: '#edf7ef', padding: 10, borderRadius: 8 }}>{notice}</p>}
        {showNew ? (
          <>
            <h3 style={{ marginTop: 0 }}>Open a support request</h3>
            <form onSubmit={createTicket} style={{ display: 'grid', gap: 12 }}>
              <label>Subject<input name="subject" required minLength={3} maxLength={120} style={field} placeholder="Briefly describe what you need"/></label>
              <label>Category<select name="category" required defaultValue="account" style={field}><option value="account">Account</option><option value="payments">Payments</option><option value="cards">Cards</option><option value="crypto">Crypto</option><option value="security">Security</option><option value="other">Other</option></select></label>
              <label>Message<textarea name="message" required minLength={10} maxLength={5000} rows={6} style={field} placeholder="Tell our support team how we can help."/></label>
              <button type="submit" style={button} disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button>
            </form>
          </>
        ) : selected ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
              <div><small style={{ color: '#66756c', textTransform: 'uppercase', letterSpacing: 1 }}>{selected.category} support</small><h3 style={{ margin: '5px 0' }}>{selected.subject}</h3></div>
              <span style={{ alignSelf: 'center', borderRadius: 20, background: '#edf3ee', padding: '6px 10px', fontSize: 12 }}>{statusLabel(selected.status)}</span>
            </div>
            <div style={{ display: 'grid', gap: 10, margin: '18px 0' }}>
              {messages.map(message => <article key={message.id} style={{ padding: 12, borderRadius: 9, background: message.senderType === 'admin' ? '#f0f5f1' : '#f7f8f7', border: '1px solid #e4e9e5' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: '#66756c', marginBottom: 7 }}><strong>{message.senderType === 'admin' ? 'InteNegra Support' : 'You'}</strong><time>{new Date(message.createdAt).toLocaleString()}</time></div>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.body}</p>
              </article>)}
            </div>
            {selected.status === 'closed' ? <p style={{ color: '#66756c' }}>This request is closed. Open a new request if you need further assistance.</p> : (
              <form onSubmit={sendReply} style={{ display: 'grid', gap: 10 }}>
                <label>Reply<textarea name="message" required maxLength={5000} rows={3} style={field} placeholder="Add information or respond to our team…"/></label>
                <button type="submit" style={button} disabled={busy}>{busy ? 'Sending…' : 'Send reply'}</button>
              </form>
            )}
          </>
        ) : <div style={{ padding: '26px 8px', color: '#66756c' }}><h3 style={{ color: '#183326', marginTop: 0 }}>Customer support</h3><p>Choose a request to view its conversation, or open a new request to contact the support team.</p></div>}
      </section>
    </div>
  );
}

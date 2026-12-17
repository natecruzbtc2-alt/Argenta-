import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

const panel = { background: '#fff', border: '1px solid #e0e7e1', borderRadius: 12, padding: 18, marginBottom: 12 };
const button = { border: '1px solid #cbd5cf', borderRadius: 8, padding: '9px 13px', background: '#fff', color: '#173b2b', cursor: 'pointer', fontWeight: 600 };
const field = { width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5cf', borderRadius: 8, padding: 10, font: 'inherit' };
const label = value => String(value || '').replaceAll('_', ' ');

export default function AdminSupportQueue() {
  const [tickets, setTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [filter, setFilter] = useState('active');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async (ticketId) => {
    setLoading(true); setError('');
    try {
      const result = await api.adminSupportTickets();
      const all = result.tickets || [];
      const rows = filter === 'active' ? all.filter(t => !['resolved', 'closed'].includes(t.status))
        : filter === 'completed' ? all.filter(t => ['resolved', 'closed'].includes(t.status)) : all;
      setTickets(rows);
      const id = ticketId || selected?.id;
      if (id && rows.some(t => t.id === id)) {
        const detail = await api.adminSupportTicket(id);
        setSelected(detail.ticket); setMessages(detail.messages || []);
      } else if (rows.length) {
        const detail = await api.adminSupportTicket(rows[0].id);
        setSelected(detail.ticket); setMessages(detail.messages || []);
      } else { setSelected(null); setMessages([]); }
    } catch (err) { setError(err.message || 'Could not load the support queue.'); }
    finally { setLoading(false); }
  }, [filter, selected?.id]);

  useEffect(() => { refresh(); }, [filter]);

  async function openTicket(ticket) {
    setBusy(true); setError('');
    try {
      const detail = await api.adminSupportTicket(ticket.id);
      setSelected(detail.ticket); setMessages(detail.messages || []);
    } catch (err) { setError(err.message || 'Could not open this ticket.'); }
    finally { setBusy(false); }
  }

  async function sendReply(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const message = String(new FormData(formElement).get('message') || '').trim();
    if (!selected || !message) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.adminReplySupportTicket(selected.id, message);
      formElement.reset();
      setNotice('Reply sent. The customer ticket is now waiting for the customer.');
      await refresh(selected.id);
    } catch (err) { setError(err.message || 'Could not send the reply.'); }
    finally { setBusy(false); }
  }

  async function updateStatus(status) {
    if (!selected) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.adminUpdateSupportTicket(selected.id, status);
      setNotice(`Ticket status changed to ${label(status)}.`);
      await refresh(selected.id);
    } catch (err) { setError(err.message || 'Could not update ticket status.'); }
    finally { setBusy(false); }
  }

  return (
    <section style={{ marginTop: 30 }}>
      <p style={{ color: '#55705f', fontSize: 12, letterSpacing: 1.5, fontWeight: 700 }}>CUSTOMER CARE</p>
      <h2 style={{ margin: '6px 0 8px', fontSize: 28 }}>Support inbox</h2>
      <p style={{ color: '#66756c', marginBottom: 18 }}>Read customer requests, reply from the administrator console, and update ticket status. Administrator access is checked by the API on every request.</p>
      {error && <p role="alert" style={{ padding: 12, background: '#fff0ed', color: '#8b2e20', borderRadius: 8 }}>{error}</p>}
      {notice && <p role="status" style={{ padding: 12, background: '#e9f4ec', borderRadius: 8 }}>{notice}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 14, alignItems: 'start' }}>
        <div style={panel}>
          <label style={{ display: 'grid', gap: 7, fontSize: 13, color: '#52645a' }}>Queue
            <select value={filter} onChange={e => setFilter(e.target.value)} style={field}>
              <option value="active">Active requests</option><option value="completed">Resolved / closed</option><option value="all">All requests</option>
            </select>
          </label>
          {loading ? <p>Loading queue…</p> : tickets.length === 0 ? <p style={{ color: '#66756c' }}>No tickets in this queue.</p> : (
            <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
              {tickets.map(ticket => <button type="button" key={ticket.id} onClick={() => openTicket(ticket)}
                style={{ textAlign: 'left', padding: 12, borderRadius: 8, border: selected?.id === ticket.id ? '2px solid #315f45' : '1px solid #dce4dd', background: selected?.id === ticket.id ? '#f1f7f2' : '#fff', cursor: 'pointer', color: '#183326' }}>
                <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{ticket.subject}</strong>
                <small style={{ display: 'block', marginTop: 5, color: '#66756c' }}>{ticket.email} · {label(ticket.status)}</small>
                <small style={{ display: 'block', marginTop: 3, color: '#77857c' }}>{new Date(ticket.last_message_at).toLocaleString()}</small>
              </button>)}
            </div>
          )}
          <button type="button" style={{ ...button, marginTop: 14 }} disabled={loading} onClick={() => refresh()}>Refresh queue</button>
        </div>
        <div style={panel}>
          {!selected ? <p style={{ color: '#66756c' }}>Select a support request to review its conversation.</p> : <>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div><small style={{ color: '#66756c', textTransform: 'uppercase' }}>{selected.category} · {label(selected.status)}</small><h3 style={{ margin: '5px 0' }}>{selected.subject}</h3><p style={{ margin: 0, color: '#66756c' }}>{selected.email} {selected.preferred_name ? `· ${selected.preferred_name}` : ''}</p></div>
              <select aria-label="Ticket status" value={selected.status} disabled={busy} onChange={e => updateStatus(e.target.value)} style={{ ...field, width: 'auto', alignSelf: 'start' }}>
                <option value="open">Open</option><option value="in_progress">In progress</option><option value="waiting_customer">Waiting customer</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
              </select>
            </div>
            <div style={{ display: 'grid', gap: 10, margin: '18px 0' }}>
              {messages.map(message => <article key={message.id} style={{ padding: 12, borderRadius: 9, background: message.senderType === 'admin' ? '#f0f5f1' : '#f7f8f7', border: '1px solid #e4e9e5' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, color: '#66756c', marginBottom: 7 }}><strong>{message.senderType === 'admin' ? 'InteNegra Support' : (message.senderName || 'Customer')}</strong><time>{new Date(message.createdAt).toLocaleString()}</time></div>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.body}</p>
              </article>)}
            </div>
            {selected.status === 'closed' ? <p style={{ color: '#66756c' }}>This ticket is closed. Change its status to reopen the conversation.</p> : <form onSubmit={sendReply} style={{ display: 'grid', gap: 10 }}>
              <label>Administrator reply<textarea name="message" required maxLength={5000} rows={4} style={{ ...field, resize: 'vertical' }} placeholder="Write a response to the customer…"/></label>
              <button type="submit" style={{ ...button, background: '#173b2b', color: '#fff' }} disabled={busy}>{busy ? 'Sending…' : 'Send response'}</button>
            </form>}
          </>}
        </div>
      </div>
    </section>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { ArrowLeftRight, History, RefreshCw } from 'lucide-react';
import { auth, db } from '../lib/firebase';

const money = (minor, currency) => new Intl.NumberFormat('en-GB', {
  style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2
}).format(Number(minor || 0) / 100);

const dateLabel = value => {
  if (!value) return 'Date unavailable';
  const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
};

export default function LedgerHistory() {
  const [journals, setJournals] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function refresh() {
    const user = auth.currentUser;
    if (!user) {
      setJournals([]);
      setAccounts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [journalSnap, accountSnap] = await Promise.all([
        getDocs(query(collection(db, 'ledgerJournals'), where('ownerUid', '==', user.uid), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'ledgerAccounts'), where('ownerUid', '==', user.uid), limit(100)))
      ]);
      const rows = journalSnap.docs.map(item => ({ id: item.id, ...item.data() }));
      rows.sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() ?? 0;
        const bTime = b.createdAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
      setJournals(rows);
      setAccounts(accountSnap.docs.map(item => ({ id: item.id, ...item.data() })));
    } catch (loadError) {
      setError(loadError.message || 'Transaction history could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  const accountNames = useMemo(
    () => new Map(accounts.map(account => [account.id, account.accountName || 'Ledger account'])),
    [accounts]
  );

  return <section className="dashboard-section" id="ledger-history">
    <div className="section-heading">
      <div><small className="eyebrow">ACCOUNT ACTIVITY</small><h2>Internal transaction history</h2></div>
      <button type="button" onClick={refresh} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    <p className="account-ledger-note">This history records internal ledger movements only. It is not a bank statement and does not confirm external settlement.</p>
    <div className="data-panel">
      {loading ? <div className="empty-state"><History size={22}/><b>Loading transaction history</b></div>
        : error ? <div className="empty-state" role="alert"><b>History unavailable</b><p>{error}</p></div>
        : journals.length ? journals.map(journal => {
          return <div className="data-row" key={journal.id}>
            <span className="data-icon"><ArrowLeftRight size={17}/></span>
            <div className="data-main">
              <b>Internal transfer</b>
              <small>From: {accountNames.get(journal.sourceAccountId) || 'Your account'} → To: {accountNames.get(journal.destinationAccountId) || 'Your account'}</small>
              <small>{dateLabel(journal.createdAt)} · Ref: {journal.reference || '—'}</small>
            </div>
            <span className="data-meta">{money(journal.amountMinor, journal.currency)}</span>
            <span className="status-tag">{journal.status || 'Recorded'}</span>
          </div>;
        }) : <div className="empty-state"><History size={22}/><b>No internal transfers yet</b><p>Completed internal ledger transfers will appear here.</p></div>}
    </div>
  </section>;
}

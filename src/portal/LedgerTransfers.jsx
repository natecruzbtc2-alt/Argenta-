import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { createCustomerLedgerAccount, postCustomerInternalTransfer } from '../banking/firebaseLedger';
import { ArrowLeftRight, Plus, RefreshCw, ShieldCheck } from 'lucide-react';

const money = (minor, currency) => new Intl.NumberFormat('en-GB', {
  style: 'currency', currency, minimumFractionDigits: 2
}).format(Number(minor || 0) / 100);

export default function LedgerTransfers() {
  const [accounts, setAccounts] = useState([]);
  const [currency, setCurrency] = useState('EUR');
  const [accountName, setAccountName] = useState('Current account');
  const [sourceId, setSourceId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [transferKey, setTransferKey] = useState('');
  const [message, setMessage] = useState('');

  async function refresh() {
    const user = auth.currentUser;
    if (!user) return;
    const snap = await getDocs(query(collection(db, 'ledgerAccounts'), where('ownerUid', '==', user.uid)));
    const rows = snap.docs.map(item => ({ id: item.id, ...item.data() }));
    setAccounts(rows);
    setSourceId(current => rows.some(row => row.id === current) ? current : (rows[0]?.id || ''));
    setDestinationId(current => rows.some(row => row.id === current) ? current : (rows[1]?.id || ''));
  }

  useEffect(() => { refresh().catch(error => setMessage(error.message)); }, []);

  async function createAccount(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await createCustomerLedgerAccount(currency, accountName);
      await refresh();
      setMessage('Zero-balance ledger account created. It has not been funded.');
    } catch (error) {
      setMessage(error.message || 'Account could not be created.');
    } finally {
      setBusy(false);
    }
  }

  async function transfer(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const selected = accounts.find(item => item.id === sourceId);
      if (!selected) throw new Error('Choose a source account.');
      const normalized = amount.trim();
      if (!/^\\d+(?:\\.\\d{1,2})?$/.test(normalized)) throw new Error('Enter an amount with up to two decimal places.');
      const amountMinor = Math.round(Number(normalized) * 100);
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('Enter a valid amount.');
      const retryKey = transferKey || crypto.randomUUID().replaceAll('-', '');
      if (!transferKey) setTransferKey(retryKey);
      const result = await postCustomerInternalTransfer({
        sourceAccountId: sourceId,
        destinationAccountId: destinationId,
        amountMinor,
        currency: selected.currency,
        reference,
        idempotencyKey: retryKey
      });
      setAmount('');
      setReference('');
      setTransferKey('');
      await refresh();
      setMessage(result.duplicate ? 'This transfer was already recorded; no duplicate was posted.' : 'Internal ledger transfer posted successfully.');
    } catch (error) {
      setMessage(error.message || 'Transfer could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  const source = accounts.find(item => item.id === sourceId);
  const compatibleDestinations = accounts.filter(item => item.id !== sourceId && item.currency === source?.currency);

  return <section className="dashboard-section" id="internal-transfers">
    <div className="section-heading">
      <div><small className="eyebrow">ACCOUNT SERVICES</small><h2>Internal transfers</h2></div>
      <button type="button" onClick={() => refresh().catch(error => setMessage(error.message))}><RefreshCw size={14}/> Refresh</button>
    </div>
    <p className="account-ledger-note">Transfers move ledger entries only between your own accounts. They do not send money to a bank or external wallet.</p>
    <div className="data-panel" style={{ padding: 18, display: 'grid', gap: 18 }}>
      <form onSubmit={createAccount} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end' }}>
        <label style={{ display: 'grid', gap: 5, flex: '1 1 180px' }}>Account name
          <input value={accountName} maxLength={60} onChange={event => setAccountName(event.target.value)} required />
        </label>
        <label style={{ display: 'grid', gap: 5, flex: '0 1 120px' }}>Currency
          <select value={currency} onChange={event => setCurrency(event.target.value)}>
            {['EUR','GBP','USD','CHF','SEK','NOK','DKK','PLN','CZK'].map(code => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <button type="submit" disabled={busy}><Plus size={14}/> Create zero-balance account</button>
      </form>
      <div style={{ display: 'grid', gap: 8 }}>
        <b>Your ledger accounts ({accounts.length})</b>
        {accounts.length ? accounts.map(item => <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid #e5e9e4' }}>
          <span>{item.accountName || 'Current account'} <small style={{ display: 'block', opacity: .65 }}>{item.currency} · {item.status}</small></span>
          <b>{money(item.balanceMinor, item.currency)}</b>
        </div>) : <p>No ledger accounts yet. Create a zero-balance account above.</p>}
      </div>
      <form onSubmit={transfer} style={{ display: 'grid', gap: 10 }}>
        <b><ArrowLeftRight size={15} style={{ verticalAlign: 'middle' }}/> Transfer between your accounts</b>
        <label style={{ display: 'grid', gap: 5 }}>From
          <select value={sourceId} onChange={event => { setSourceId(event.target.value); setDestinationId(''); setTransferKey(''); }} required>
            <option value="">Select source account</option>
            {accounts.map(item => <option key={item.id} value={item.id}>{item.accountName} · {item.currency} · {money(item.balanceMinor, item.currency)}</option>)}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 5 }}>To
          <select value={destinationId} onChange={event => { setDestinationId(event.target.value); setTransferKey(''); }} required>
            <option value="">Select destination account</option>
            {compatibleDestinations.map(item => <option key={item.id} value={item.id}>{item.accountName} · {item.currency}</option>)}
          </select>
        </label>
        <label style={{ display: 'grid', gap: 5 }}>Amount ({source?.currency || 'select an account'})
          <input inputMode="decimal" value={amount} onChange={event => { setAmount(event.target.value); setTransferKey(''); }} placeholder="0.00" required />
        </label>
        <label style={{ display: 'grid', gap: 5 }}>Reference (optional)
          <input value={reference} maxLength={120} onChange={event => { setReference(event.target.value); setTransferKey(''); }} placeholder="Transfer reference" />
        </label>
        <button type="submit" disabled={busy || !sourceId || !destinationId || !compatibleDestinations.length}>{busy ? 'Processing…' : 'Post internal transfer'}</button>
      </form>
      {message && <p className="bank-message" role="status">{message}</p>}
      <small style={{ display: 'flex', gap: 6, alignItems: 'center', opacity: .75 }}><ShieldCheck size={14}/> Firestore rules enforce ownership, matching entries, atomic balance changes and duplicate protection.</small>
    </div>
  </section>;
}

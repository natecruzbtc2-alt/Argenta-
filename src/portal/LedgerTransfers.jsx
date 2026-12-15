import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { createCustomerLedgerAccount, postCustomerInternalTransfer } from '../banking/firebaseLedger';
import { ArrowLeftRight, Plus, RefreshCw, ShieldCheck, Wallet, Info } from 'lucide-react';

const money = (minor, currency) => new Intl.NumberFormat('en-GB', {
  style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2
}).format(Number(minor || 0) / 100);

export default function LedgerTransfers({ approved = false, onAccountsChanged }) {
  const [accounts, setAccounts] = useState([]);
  const [currency, setCurrency] = useState('GBP');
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
    await onAccountsChanged?.();
  }

  useEffect(() => { refresh().catch(error => setMessage(error.message)); }, []);

  async function createAccount(event) {
    event.preventDefault();
    if (!approved) {
      setMessage('Your application must be approved before an internal ledger account can be created.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await createCustomerLedgerAccount(currency, accountName.trim());
      await refresh();
      setMessage('Your internal ledger account has been created with a zero balance. It is not a live bank account and cannot receive deposits.');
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
      if (!selected) throw new Error('Please choose the account to transfer from.');
      if (!destinationId || destinationId === sourceId) throw new Error('Please choose a different account to transfer to.');
      const normalized = amount.trim();
      if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Enter an amount with up to two decimal places.');
      const amountMinor = Math.round(Number(normalized) * 100);
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('Enter an amount greater than zero.');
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
      setMessage(result.duplicate ? 'This transfer was already recorded. No duplicate was made.' : 'Your internal transfer has been recorded.');
    } catch (error) {
      setMessage(error.message || 'Transfer could not be completed.');
    } finally {
      setBusy(false);
    }
  }

  const source = accounts.find(item => item.id === sourceId);
  const compatibleDestinations = accounts.filter(item => item.id !== sourceId && item.currency === source?.currency);

  return <>
    <section className="dashboard-section customer-accounts-page" id="customer-ledger-accounts">
      <div className="section-heading">
        <div><small className="eyebrow">YOUR ACCOUNTS</small><h2>Accounts in your workspace</h2></div>
        <button type="button" onClick={() => refresh().catch(error => setMessage(error.message))} disabled={busy}><RefreshCw size={16}/> Refresh</button>
      </div>
      <div className="account-opening-intro">
        <div className="account-opening-icon"><Wallet size={23}/></div>
        <div><h3>Open an account</h3><p>Create an account record for your InteNegra workspace.</p></div>
      </div>
      <div className="account-funding-warning" role="note">
        <Info size={19}/>
        <div><b>Please read before continuing</b><p>This creates an internal test ledger account only. It does not open a real bank account, provide an IBAN or account number, or accept money. Deposits and bank connections are not available yet.</p></div>
      </div>
      {approved ? <form className="account-opening-form" onSubmit={createAccount}>
        <label>What would you like to call this account?
          <input value={accountName} maxLength={60} onChange={event => setAccountName(event.target.value)} required placeholder="For example, Everyday account"/>
        </label>
        <label>Account currency
          <select value={currency} onChange={event => setCurrency(event.target.value)}>
            {['GBP','EUR','USD','CHF','SEK','NOK','DKK','PLN','CZK'].map(code => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <button className="account-open-button" type="submit" disabled={busy || !accountName.trim()}><Plus size={17}/>{busy ? 'Please wait…' : 'Create account'}</button>
      </form> : <div className="account-pending-note"><ShieldCheck size={19}/><span><b>Your application is being reviewed</b><small>You can create an internal account after your application is approved.</small></span></div>}
      <div className="customer-account-list">
        <div className="customer-account-list-heading"><h3>Your accounts</h3><span>{accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}</span></div>
        {accounts.length ? accounts.map(item => <article className="customer-account-card" key={item.id}>
          <div className="customer-account-icon"><Wallet size={20}/></div>
          <div className="customer-account-info"><b>{item.accountName || 'Current account'}</b><span>{item.currency} · Internal ledger account</span><small>{item.accountReference ? `Reference: ${item.accountReference}` : 'No bank account number or IBAN is assigned'}</small></div>
          <div className="customer-account-balance"><small>LEDGER BALANCE</small><strong>{money(item.balanceMinor, item.currency)}</strong><span>{item.status || 'Active'}</span></div>
        </article>) : <div className="customer-account-empty"><Wallet size={25}/><b>No accounts have been created</b><p>{approved ? 'When you create an account, it will appear here with its currency and current ledger balance.' : 'Your account area will become available after your application is approved.'}</p></div>}
      </div>
      {message && <p className="bank-message" role="status">{message}</p>}
    </section>
    <section className="dashboard-section customer-transfers-page" id="internal-transfers">
      <div className="section-heading">
        <div><small className="eyebrow">MOVE BETWEEN YOUR ACCOUNTS</small><h2>Make an internal transfer</h2></div>
      </div>
      <p className="account-ledger-note">This only moves entries between your own internal ledger accounts. It does not send money to a bank or external wallet.</p>
      {!approved ? <div className="customer-account-empty"><ShieldCheck size={24}/><b>Transfers are not available yet</b><p>They will become available after your application is approved.</p></div>
        : accounts.length < 2 ? <div className="customer-account-empty"><ArrowLeftRight size={24}/><b>You need two accounts to make a transfer</b><p>Create another internal ledger account first. A transfer cannot add money to an account or move funds in from outside.</p></div>
        : <form className="customer-transfer-form" onSubmit={transfer}>
          <label>From which account?
            <select value={sourceId} onChange={event => { setSourceId(event.target.value); setDestinationId(''); setTransferKey(''); }} required>
              <option value="">Choose the account to transfer from</option>
              {accounts.map(item => <option key={item.id} value={item.id}>{item.accountName} · {item.currency} · {money(item.balanceMinor, item.currency)}</option>)}
            </select>
          </label>
          <label>Which account should receive it?
            <select value={destinationId} onChange={event => { setDestinationId(event.target.value); setTransferKey(''); }} required>
              <option value="">Choose the receiving account</option>
              {compatibleDestinations.map(item => <option key={item.id} value={item.id}>{item.accountName} · {item.currency}</option>)}
            </select>
          </label>
          <label>How much would you like to move? ({source?.currency || 'choose an account'})
            <input inputMode="decimal" value={amount} onChange={event => { setAmount(event.target.value); setTransferKey(''); }} placeholder="0.00" required/>
          </label>
          <label>Note (optional)
            <input value={reference} maxLength={120} onChange={event => { setReference(event.target.value); setTransferKey(''); }} placeholder="What is this transfer for?"/>
          </label>
          <button type="submit" className="account-open-button" disabled={busy || !sourceId || !destinationId || !compatibleDestinations.length}>{busy ? 'Please wait…' : 'Review and record transfer'}</button>
        </form>}
      {message && <p className="bank-message" role="status">{message}</p>}
      <small className="ledger-security-note"><ShieldCheck size={15}/> Your internal ledger records are protected by account ownership and balance checks.</small>
    </section>
  </>;
}

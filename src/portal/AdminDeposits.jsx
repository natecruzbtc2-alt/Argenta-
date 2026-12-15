import React,{useEffect,useMemo,useState} from 'react';
import {addDoc,collection,doc,getDocs,limit,query,runTransaction,serverTimestamp} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {Plus,RefreshCw,ArrowUpRight,CheckCircle2,Info} from 'lucide-react';
import './admin.css';

const money=(minor,currency='EUR')=>new Intl.NumberFormat('en-GB',{style:'currency',currency}).format(Number(minor||0)/100);

export default function AdminDeposits({customers=[],user}){
 const [accounts,setAccounts]=useState([]);
 const [entries,setEntries]=useState([]);
 const [customer,setCustomer]=useState('');
 const [currency,setCurrency]=useState('EUR');
 const [accountName,setAccountName]=useState('Current account');
 const [accountId,setAccountId]=useState('');
 const [amount,setAmount]=useState('');
 const [note,setNote]=useState('Manual test-ledger credit');
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');

 const selectedAccounts=useMemo(()=>accounts.filter(a=>a.ownerUid===customer&&a.accountType==='customer_current'),[accounts,customer]);
 const selectedAccount=accounts.find(a=>a.id===accountId);

 async function migrateLegacyTestAccounts(){
  const legacy=await getDocs(query(collection(db,'bankAccounts'),limit(300)));
  for(const oldDoc of legacy.docs){
   const old=oldDoc.data();
   if(old.ledgerMode!=='simulated'||old.isRealFunds!==false||old.status!=='active'||!old.ownerUid)continue;
   if(!['EUR','GBP','USD'].includes(old.currency))continue;
   const accountRef=doc(db,'ledgerAccounts','legacy_'+oldDoc.id);
   const amount=Number(old.balanceMinor||0);
   if(!Number.isSafeInteger(amount)||amount<0)continue;
   const adjustmentRef=amount>0?doc(collection(db,'adminLedgerAdjustments')):null;
   const auditRef=doc(collection(db,'adminAuditLog'));
   await runTransaction(db,async tx=>{
    const existing=await tx.get(accountRef);
    if(existing.exists())return;
    const accountData={
     ownerUid:old.ownerUid,currency:old.currency,accountName:'Legacy test account',
     accountReference:old.accountReference||('LEGACY-'+oldDoc.id.slice(0,12).toUpperCase()),
     status:'active',accountType:'customer_current',balanceMinor:amount,
     availableBalanceMinor:amount,createdAt:serverTimestamp(),createdByAdmin:user.uid,
     legacyBankAccountId:oldDoc.id
    };
    if(adjustmentRef)accountData.lastAdminAdjustmentId=adjustmentRef.id;
    tx.set(accountRef,accountData);
    if(adjustmentRef)tx.set(adjustmentRef,{
     adjustmentId:adjustmentRef.id,accountId:accountRef.id,ownerUid:old.ownerUid,legacyBankAccountId:oldDoc.id,
     currency:old.currency,amountMinor:amount,balanceBeforeMinor:0,balanceAfterMinor:amount,
     description:'Migrated existing internal test-ledger balance',
     type:'legacy_test_balance_migration',isRealFunds:false,actorUid:user.uid,
     actorEmail:user.email||'',createdAt:serverTimestamp()
    });
    tx.set(auditRef,{
     actorUid:user.uid,actorEmail:user.email||'',action:'legacy_test_account_migrated',
     details:{legacyBankAccountId:oldDoc.id,ledgerAccountId:accountRef.id,ownerUid:old.ownerUid,balanceMinor:amount,currency:old.currency,isRealFunds:false},
     createdAt:serverTimestamp()
    });
   });
  }
 }

 async function refresh(){
  await migrateLegacyTestAccounts();
  const [a,l]=await Promise.all([
   getDocs(query(collection(db,'ledgerAccounts'),limit(300))),
   getDocs(query(collection(db,'adminLedgerAdjustments'),limit(300)))
  ]);
  setAccounts(a.docs.map(d=>({id:d.id,...d.data()})));
  setEntries(l.docs.map(d=>({id:d.id,...d.data()})).sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0)));
 }
 useEffect(()=>{refresh().catch(e=>setMessage(e.message));},[]);

 async function createAccount(e){
  e.preventDefault();
  if(!customer||!user?.uid)return;
  setBusy(true);setMessage('');
  try{
   const reference='INT-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
   await addDoc(collection(db,'ledgerAccounts'),{
    ownerUid:customer,currency,accountName:accountName.trim()||'Current account',
    accountReference:reference,status:'active',accountType:'customer_current',
    balanceMinor:0,availableBalanceMinor:0,createdAt:serverTimestamp(),createdByAdmin:user.uid
   });
   setMessage('Customer ledger account created. It now uses the same account records shown in the customer portal. This is an internal test ledger, not a real deposit account.');
   await refresh();
  }catch(e){setMessage(e.message||'Account could not be created.');}
  finally{setBusy(false);}
 }

 async function credit(e){
  e.preventDefault();
  const minor=Math.round(Number(amount)*100);
  if(!selectedAccount||!Number.isSafeInteger(minor)||minor<=0||minor>100000000){setMessage('Enter a valid credit amount.');return;}
  setBusy(true);setMessage('');
  try{
   const accountDoc=doc(db,'ledgerAccounts',selectedAccount.id);
   const adjustmentDoc=doc(collection(db,'adminLedgerAdjustments'));
   const auditDoc=doc(collection(db,'adminAuditLog'));
   await runTransaction(db,async tx=>{
    const snap=await tx.get(accountDoc);
    if(!snap.exists())throw new Error('Account no longer exists. Refresh and try again.');
    const a=snap.data();
    if(a.status!=='active'||a.accountType!=='customer_current')throw new Error('Only active customer ledger accounts can be adjusted.');
    if(a.ownerUid!==customer||a.currency!==selectedAccount.currency)throw new Error('The selected customer or currency changed. Refresh and try again.');
    const previous=Number(a.balanceMinor||0);
    const next=previous+minor;
    if(!Number.isSafeInteger(previous)||previous<0||!Number.isSafeInteger(next))throw new Error('Balance limit exceeded.');
    tx.update(accountDoc,{
     balanceMinor:next,availableBalanceMinor:next,
     lastAdminAdjustmentId:adjustmentDoc.id,updatedAt:serverTimestamp()
    });
    tx.set(adjustmentDoc,{
     adjustmentId:adjustmentDoc.id,accountId:selectedAccount.id,ownerUid:a.ownerUid,
     currency:a.currency,amountMinor:minor,balanceBeforeMinor:previous,balanceAfterMinor:next,
     description:note.trim().slice(0,120)||'Manual test-ledger credit',
     type:'manual_test_credit',isRealFunds:false,actorUid:user.uid,
     actorEmail:user.email||'',createdAt:serverTimestamp()
    });
    tx.set(auditDoc,{
     actorUid:user.uid,actorEmail:user.email||'',action:'customer_test_ledger_credited',
     details:{accountId:selectedAccount.id,customerUid:a.ownerUid,amountMinor:minor,currency:a.currency,adjustmentId:adjustmentDoc.id,isRealFunds:false},
     createdAt:serverTimestamp()
    });
   });
   setAmount('');
   setMessage('Customer ledger balance updated and recorded. The customer portal reads this same account balance. This is a test-ledger adjustment only; no money was received or transferred.');
   await refresh();
  }catch(e){setMessage(e.message||'Ledger adjustment failed.');}
  finally{setBusy(false);}
 }

 return <div className="admin-deposits">
  <div className="admin-box">
   <div className="box-head"><div><h3>Customer ledger accounts</h3><p>Create an account in the same ledger collection used by the customer portal.</p></div><button type="button" className="refresh" onClick={()=>refresh()} disabled={busy}><RefreshCw size={14}/> Refresh</button></div>
   <div className="admin-warning"><Info size={15}/> Admin-created accounts and credits are internal test-ledger records only. They do not represent money received, a bank deposit, or crypto on-chain.</div>
   <form className="admin-issue" onSubmit={createAccount}>
    <label>Customer<select required value={customer} onChange={e=>{setCustomer(e.target.value);setAccountId('')}}><option value="">Select customer…</option>{customers.map(c=><option key={c.id} value={c.id}>{c.legalName||c.preferredName||c.email||c.id} — {c.email||c.id}</option>)}</select></label>
    <label>Account name<input value={accountName} maxLength={60} onChange={e=>setAccountName(e.target.value)} placeholder="Current account"/></label>
    <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}>{['EUR','GBP','USD','CHF','SEK','NOK','DKK','PLN','CZK'].map(code=><option key={code}>{code}</option>)}</select></label>
    <button disabled={busy||!customer}><Plus size={15}/> Create customer account</button>
   </form>
  </div>
  <div className="admin-box">
   <h3>Credit a customer test ledger</h3>
   <form className="admin-issue" onSubmit={credit}>
    <label>Customer<select required value={customer} onChange={e=>{setCustomer(e.target.value);setAccountId('')}}><option value="">Select customer…</option>{customers.map(c=><option key={c.id} value={c.id}>{c.legalName||c.preferredName||c.email||c.id} — {c.email||c.id}</option>)}</select></label>
    <label>Account<select required value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Select account…</option>{selectedAccounts.map(a=><option key={a.id} value={a.id}>{a.accountName||'Account'} · {a.currency} · {money(a.balanceMinor,a.currency)}</option>)}</select></label>
    <label>Amount ({selectedAccount?.currency||'—'})<input required type="number" min="0.01" max="1000000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/></label>
    <label>Adjustment description<input maxLength={120} value={note} onChange={e=>setNote(e.target.value)} placeholder="Reason for this test adjustment"/></label>
    <button disabled={busy||!selectedAccount||!amount}><ArrowUpRight size={15}/> {busy?'Processing…':'Credit test ledger'}</button>
   </form>
   {selectedAccount&&<p className="admin-warning">Current customer-visible balance: <b>{money(selectedAccount.balanceMinor,selectedAccount.currency)}</b>.</p>}
  </div>
  {message&&<p className="admin-message"><CheckCircle2 size={15}/>{message}</p>}
  <div className="admin-box"><h3>Customer ledger balances</h3>{accounts.length?accounts.map(a=>{const c=customers.find(x=>x.id===a.ownerUid);return <div className="admin-line" key={a.id}><span><b>{c?.legalName||c?.preferredName||c?.email||a.ownerUid}</b><small>{a.accountName||'Account'} · {a.accountReference||a.id} · {a.currency} · {a.status}</small></span><b>{money(a.balanceMinor,a.currency)}</b></div>}):<p>No customer ledger accounts have been created yet.</p>}</div>
  <div className="admin-box"><h3>Recent test-ledger adjustments</h3>{entries.length?entries.slice(0,30).map(x=><div className="admin-line" key={x.id}><span><b>{x.description||'Ledger adjustment'}</b><small>{x.accountId} · {x.createdAt?.toDate?.().toLocaleString?.()||'Just recorded'} · TEST LEDGER ONLY</small></span><b>{money(x.amountMinor,x.currency)}</b></div>):<p>No ledger adjustments recorded yet.</p>}</div>
 </div>;
}

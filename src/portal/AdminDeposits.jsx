import React,{useEffect,useMemo,useState} from 'react';
import {addDoc,collection,getDocs,limit,query,runTransaction,serverTimestamp,doc} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {Plus,Wallet,RefreshCw,ArrowUpRight,AlertTriangle,CheckCircle2} from 'lucide-react';
import './admin.css';

const money=(minor,currency='EUR')=>new Intl.NumberFormat('en-GB',{style:'currency',currency}).format(Number(minor||0)/100);
const accountRef=()=> 'INT-TEST-'+Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>(x%10)).join('');

export default function AdminDeposits({customers=[],user}){
 const [accounts,setAccounts]=useState([]),[entries,setEntries]=useState([]),[customer,setCustomer]=useState(''),[currency,setCurrency]=useState('EUR'),[accountId,setAccountId]=useState(''),[amount,setAmount]=useState(''),[note,setNote]=useState('Manual admin credit'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const selectedAccounts=useMemo(()=>accounts.filter(a=>a.ownerUid===customer&&a.ledgerMode==='simulated'&&a.isRealFunds===false),[accounts,customer]);
 const selectedAccount=accounts.find(a=>a.id===accountId);
 async function refresh(){
  const [a,l]=await Promise.all([getDocs(query(collection(db,'bankAccounts'),limit(300))),getDocs(query(collection(db,'accountLedger'),limit(300)))]);
  setAccounts(a.docs.map(d=>({id:d.id,...d.data()})));
  setEntries(l.docs.map(d=>({id:d.id,...d.data()})).sort((x,y)=>(y.createdAt?.seconds||0)-(x.createdAt?.seconds||0)));
 }
 useEffect(()=>{refresh().catch(e=>setMessage(e.message));},[]);
 async function createAccount(e){
  e.preventDefault();if(!customer)return;setBusy(true);setMessage('');
  try{
   const reference=accountRef();
   await addDoc(collection(db,'bankAccounts'),{ownerUid:customer,currency,accountReference:reference,accountType:'demo_balance',status:'active',balanceMinor:0,ledgerMode:'simulated',isRealFunds:false,createdBy:user.uid,createdAt:serverTimestamp()});
   setMessage('Internal test account created with a zero balance. It does not hold real funds.');
   await refresh();
  }catch(e){setMessage(e.message)}finally{setBusy(false)}
 }
 async function credit(e){
  e.preventDefault();
  const minor=Math.round(Number(amount)*100);
  if(!selectedAccount||!Number.isSafeInteger(minor)||minor<=0||minor>100000000){setMessage('Enter a valid credit amount.');return;}
  setBusy(true);setMessage('');
  try{
   const accountDoc=doc(db,'bankAccounts',selectedAccount.id);
   const ledgerDoc=doc(collection(db,'accountLedger'));
   const auditDoc=doc(collection(db,'adminAuditLog'));
   await runTransaction(db,async tx=>{
    const snap=await tx.get(accountDoc);
    if(!snap.exists())throw new Error('Account no longer exists.');
    const a=snap.data();
    if(a.status!=='active'||a.isRealFunds!==false||a.ledgerMode!=='simulated')throw new Error('Only active internal test accounts can receive manual credits.');
    if(a.currency!==selectedAccount.currency)throw new Error('Account currency changed. Refresh and try again.');
    const previous=Number(a.balanceMinor||0),next=previous+minor;
    if(!Number.isSafeInteger(next))throw new Error('Balance limit exceeded.');
    tx.update(accountDoc,{balanceMinor:next,lastCreditedAt:serverTimestamp()});
    tx.set(ledgerDoc,{accountId:selectedAccount.id,ownerUid:a.ownerUid,type:'manual_credit',direction:'credit',amountMinor:minor,currency:a.currency,description:note.trim().slice(0,120)||'Manual admin credit',createdBy:user.uid,createdByEmail:user.email||'',createdAt:serverTimestamp(),isRealFunds:false});
    tx.set(auditDoc,{actorUid:user.uid,actorEmail:user.email||'',action:'demo_balance_credited',details:{accountId:selectedAccount.id,customerUid:a.ownerUid,amountMinor:minor,currency:a.currency,ledgerEntryId:ledgerDoc.id},createdAt:serverTimestamp()});
   });
   setAmount('');setMessage('Internal test balance updated and ledger entry recorded. No money was transferred or deposited.');
   await refresh();
  }catch(e){setMessage(e.message)}finally{setBusy(false)}
 }
 return <div className="admin-deposits">
  <div className="admin-box">
   <div className="box-head"><div><h3>Customer account funding</h3><p>Create an internal test account or record a test-ledger adjustment.</p></div><button className="refresh" onClick={()=>refresh()}><RefreshCw size={14}/> Refresh</button></div>
   <div className="admin-warning"><AlertTriangle size={14}/> INTERNAL TEST LEDGER ONLY — adjustments change displayed test figures. They are not cash, bank deposits, payments or customer funds.</div>
   <form className="admin-issue" onSubmit={createAccount}>
    <label>Customer<select required value={customer} onChange={e=>{setCustomer(e.target.value);setAccountId('')}}><option value="">Select customer…</option>{customers.map(c=><option key={c.id} value={c.id}>{c.legalName||c.preferredName||c.email||c.id} — {c.email||c.id}</option>)}</select></label>
    <label>New account currency<select value={currency} onChange={e=>setCurrency(e.target.value)}><option>EUR</option><option>GBP</option><option>USD</option></select></label>
    <button disabled={busy||!customer}><Plus size={15}/> Create test account</button>
   </form>
  </div>
  <div className="admin-box">
   <h3>Credit a customer account</h3>
   <form className="admin-issue" onSubmit={credit}>
    <label>Customer<select required value={customer} onChange={e=>{setCustomer(e.target.value);setAccountId('')}}><option value="">Select customer…</option>{customers.map(c=><option key={c.id} value={c.id}>{c.legalName||c.preferredName||c.email||c.id} — {c.email||c.id}</option>)}</select></label>
    <label>Account<select required value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Select account…</option>{selectedAccounts.map(a=><option key={a.id} value={a.id}>{a.accountReference} · {a.currency} · {money(a.balanceMinor,a.currency)}</option>)}</select></label>
    <label>Amount ({selectedAccount?.currency||'—'})<input required type="number" min="0.01" max="1000000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00"/></label>
    <label>Credit description<input maxLength="120" value={note} onChange={e=>setNote(e.target.value)} placeholder="Reason for this adjustment"/></label>
    <button disabled={busy||!selectedAccount||!amount}><ArrowUpRight size={15}/> {busy?'Processing…':'Adjust test balance'}</button>
   </form>
   {selectedAccount&&<p className="admin-warning">Current displayed balance: <b>{money(selectedAccount.balanceMinor,selectedAccount.currency)}</b>. Account: {selectedAccount.accountReference}.</p>}
  </div>
  {message&&<p className="admin-message"><CheckCircle2 size={15}/>{message}</p>}
  <div className="admin-box"><h3>Customer account balances</h3>{accounts.length?accounts.map(a=>{const c=customers.find(x=>x.id===a.ownerUid);return <div className="admin-line" key={a.id}><span><b>{c?.legalName||c?.preferredName||c?.email||a.ownerUid}</b><small>{a.accountReference} · {a.currency} · {a.status}</small></span><b>{money(a.balanceMinor,a.currency)}</b></div>}):<p>No accounts have been provisioned yet. Select a customer above to create an internal test account.</p>}</div>
  <div className="admin-box"><h3>Recent credit ledger</h3>{entries.length?entries.slice(0,30).map(x=><div className="admin-line" key={x.id}><span><b>{x.description||'Account entry'}</b><small>{x.accountId} · {x.createdAt?.toDate?.().toLocaleString?.()||'Just recorded'} · {x.isRealFunds===false?'INTERNAL TEST':''}</small></span><b>{money(x.amountMinor,x.currency)}</b></div>):<p>No credit entries recorded yet.</p>}</div>
 </div>;
}

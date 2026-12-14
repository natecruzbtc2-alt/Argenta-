import React,{useEffect,useState} from 'react';
import {collection,getDocs,query,orderBy,limit} from 'firebase/firestore';
import {auth,db} from '../lib/firebase';
import {ArrowDownToLine,CheckCircle2,Ban,RefreshCw,Mail,AlertCircle} from 'lucide-react';
import './withdrawals.css';
const money=(minor,currency)=>`${(Number(minor||0)/100).toFixed(2)} ${currency||'EUR'}`;
export default function WithdrawalAdmin(){
 const [items,setItems]=useState([]),[busy,setBusy]=useState(''),[message,setMessage]=useState('');
 async function refresh(){const snap=await getDocs(query(collection(db,'withdrawalRequests'),orderBy('createdAt','desc'),limit(200)));setItems(snap.docs.map(d=>({id:d.id,...d.data()})));}
 useEffect(()=>{refresh().catch(e=>setMessage(e.message));},[]);
 async function act(item,action){setBusy(item.id+action);setMessage('');try{const token=await auth.currentUser.getIdToken();const r=await fetch(`https://argenta.natecruzbtc2.workers.dev/withdrawals/${encodeURIComponent(item.id)}/${action}`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:'{}'});const data=await r.json();if(!r.ok)throw new Error(data.error||'The request could not be updated.');setMessage(action==='approve'?(data.emailSent?'Withdrawal approved and confirmation email sent.':'Withdrawal approved, but the confirmation email was not sent. Check the email status before retrying.'):'Withdrawal request rejected.');await refresh();}catch(e){setMessage(e.message)}finally{setBusy('')}}
 return <div className="withdrawal-admin"><div className="withdrawal-admin-head"><div><small>OPERATIONS / WITHDRAWALS</small><h2>Withdrawal requests</h2><p>Review customer requests. Approval does not transfer funds.</p></div><button onClick={()=>refresh()}><RefreshCw size={14}/> Refresh</button></div>
 {message&&<p className="withdrawal-message"><AlertCircle size={14}/>{message}</p>}
 {items.length?items.map(x=><article className="withdrawal-admin-row" key={x.id}><div className="withdrawal-admin-main"><span className="withdrawal-icon"><ArrowDownToLine size={18}/></span><div><b>{money(x.amountMinor,x.currency)}</b><small>Customer UID: {x.ownerUid}</small><small>Destination: {x.destinationLabel}</small><small>Reference: {x.id}</small></div></div><div className="withdrawal-admin-state"><span className={'withdrawal-status '+(x.status||'pending')}>{x.status||'pending'}</span><small><Mail size={12}/> Email: {x.emailStatus||'not_sent'}</small></div>{x.status==='pending'&&<div className="withdrawal-admin-actions"><button disabled={!!busy} onClick={()=>act(x,'approve')}><CheckCircle2 size={14}/> {busy===x.id+'approve'?'Approving…':'Approve & email'}</button><button className="reject" disabled={!!busy} onClick={()=>act(x,'reject')}><Ban size={14}/> Reject</button></div>}</article>):<div className="withdrawal-empty">No withdrawal requests found.</div>}
 </div>;
}

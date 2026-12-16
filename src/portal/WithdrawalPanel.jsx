import React,{useEffect,useState} from 'react';
import {addDoc,collection,getDocs,query,where,limit,serverTimestamp,doc,updateDoc} from 'firebase/firestore';
import {auth,db} from '../lib/firebase';
import {ArrowDownToLine,Clock3,CheckCircle2,AlertCircle} from 'lucide-react';
import './withdrawals.css';
const money=(minor,currency)=>`${(Number(minor||0)/100).toFixed(2)} ${currency||'EUR'}`;
export default function WithdrawalPanel(){
 const [items,setItems]=useState([]),[amount,setAmount]=useState(''),[currency,setCurrency]=useState('EUR'),[destination,setDestination]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function refresh(){const user=auth.currentUser;if(!user)return;const snap=await getDocs(query(collection(db,'withdrawalRequests'),where('ownerUid','==',user.uid),limit(25)));setItems(snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));}
 useEffect(()=>{refresh().catch(e=>setMessage(e.message));},[]);
 async function submit(e){e.preventDefault();const user=auth.currentUser;const minor=Math.round(Number(amount)*100);if(!user||!Number.isSafeInteger(minor)||minor<=0||minor>100000000||!destination.trim())return;setBusy(true);setMessage('');try{const requestRef=await addDoc(collection(db,'withdrawalRequests'),{ownerUid:user.uid,amountMinor:minor,currency,destinationLabel:destination.trim().slice(0,100),status:'pending',emailStatus:'not_sent',createdAt:serverTimestamp()});setAmount('');setDestination('');let notice='Your withdrawal request has been submitted for administrator review. No funds have been transferred.';try{const token=await user.getIdToken();const response=await fetch(`https://argenta.natecruzbtc2.workers.dev/withdrawals/${encodeURIComponent(requestRef.id)}/notify-created`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:'{}'});const result=await response.json();if(!response.ok||!result.emailSent){await updateDoc(doc(db,'withdrawalRequests',requestRef.id),{emailStatus:'failed'}).catch(()=>{});notice+=' We could not send the confirmation email. Please check your email address or contact support.';}else{notice+=' A confirmation email has been sent.';}}catch(emailError){await updateDoc(doc(db,'withdrawalRequests',requestRef.id),{emailStatus:'failed'}).catch(()=>{});notice+=' The request is saved, but its confirmation email could not be sent. Please contact support.';}setMessage(notice);await refresh();}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 return <section className="withdrawal-panel">
  <div className="withdrawal-heading"><div><small>WITHDRAWALS</small><h2>Request a withdrawal</h2><p>Submit a request for review by the InteNegra operations team.</p></div><span className="withdrawal-icon"><ArrowDownToLine size={20}/></span></div>
  <form className="withdrawal-form" onSubmit={submit}>
   <label>Amount<input required type="number" min="0.01" max="1000000" step="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
   <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="USD">USD</option></select></label>
   <label className="withdrawal-destination">Destination label<input required maxLength="100" placeholder="e.g. Personal bank account ending 1234" value={destination} onChange={e=>setDestination(e.target.value)}/></label>
   <button disabled={busy}>{busy?'Submitting…':'Submit withdrawal request'} <ArrowDownToLine size={16}/></button>
  </form>
  <p className="withdrawal-disclaimer"><AlertCircle size={14}/> Submission is not a transfer. Requests remain pending until reviewed; approval email confirms approval only, not receipt of funds.</p>
  {message&&<p className="withdrawal-message">{message}</p>}
  <div className="withdrawal-history"><h3>Recent withdrawal requests</h3>{items.length?items.map(x=><article key={x.id}><div><b>{money(x.amountMinor,x.currency)}</b><small>{x.destinationLabel}</small><small>Ref: {x.id}</small></div><span className={'withdrawal-status '+(x.status||'pending')}>{x.status||'pending'}</span></article>):<p className="withdrawal-empty">No withdrawal requests yet.</p>}</div>
 </section>;
}

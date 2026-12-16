import React,{useEffect,useState} from 'react';
import {collection,doc,getDocs,orderBy,query,updateDoc,serverTimestamp} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {AlertTriangle,CheckCircle2,ExternalLink,RefreshCw} from 'lucide-react';

const btc=value=>(Number(value||0)/100000000).toFixed(8);
export default function AdminBtcDeposits({user}){
 const [items,setItems]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function refresh(){
  const snap=await getDocs(query(collection(db,'btcDepositRequests'),orderBy('createdAt','desc')));
  setItems(snap.docs.map(d=>({id:d.id,...d.data()})));
 }
 useEffect(()=>{refresh().catch(e=>setMessage('Could not load BTC deposit submissions: '+e.message));},[]);
 async function review(item,status){
  if(item.status!=='pending_review')return;
  const note=status==='reviewed'
   ?'Admin independently reviewed the public Bitcoin transaction details.'
   :'Bitcoin transaction could not be verified against the submitted details.';
  setBusy(true);setMessage('');
  try{
   await updateDoc(doc(db,'btcDepositRequests',item.id),{status,reviewedBy:user.uid,reviewedAt:serverTimestamp(),reviewNote:note});
   setMessage(status==='reviewed'?'TXID marked reviewed. No customer balance was credited.':'Submission marked rejected.');
   await refresh();
  }catch(e){setMessage('Review update failed: '+e.message);}
  finally{setBusy(false);}
 }
 return <div className="admin-btc-deposits">
  <div className="admin-warning"><AlertTriangle size={15}/> Manual review queue only. Open the transaction in a Bitcoin explorer and independently check the receiving address, amount and confirmations. Marking reviewed records the admin check; it does not credit customer balances.</div>
  <div className="box-head"><div><h3>BTC deposit submissions</h3><p>{items.filter(x=>x.status==='pending_review').length} awaiting review</p></div><button className="refresh" onClick={()=>refresh()}><RefreshCw size={14}/> Refresh</button></div>
  {items.length?items.map(item=><article className="admin-btc-deposit-row" key={item.id}>
   <div><b>{btc(item.amountSats)} BTC · {item.status.replaceAll('_',' ')}</b><small>Customer UID: {item.ownerUid}</small><small>Submitted: {item.createdAt?.toDate?.().toLocaleString?.()||'—'}</small><code>{item.txid}</code><a href={'https://mempool.space/tx/'+item.txid} target="_blank" rel="noreferrer">Inspect on mempool.space <ExternalLink size={13}/></a><small>Destination: {item.depositAddress}</small>{item.reviewNote&&<small>{item.reviewNote}</small>}</div>
   {item.status==='pending_review'?<div className="admin-btc-actions"><button disabled={busy} onClick={()=>review(item,'reviewed')}><CheckCircle2 size={14}/> Mark reviewed</button><button disabled={busy} className="secondary" onClick={()=>review(item,'rejected')}>Reject</button></div>:<span className="test-pill">{item.status}</span>}
  </article>):<p>No BTC deposit references have been submitted.</p>}
  {message&&<p className="admin-message">{message}</p>}
 </div>;
}

import React,{useEffect,useMemo,useState} from 'react';
import {collection,getDocs,serverTimestamp,doc,getDoc,writeBatch} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {isValidCryptoDestinationAddress} from './address-validation.js';
import {AlertTriangle,CheckCircle2,Clock3,RefreshCw,ShieldCheck} from 'lucide-react';

const PRESETS=[
 {asset:'ETH',network:'Ethereum',networkCode:'eth-ethereum',standard:'Native ETH / ERC-20',address:'0xa2686D0a1D9E03d180fd9569cc8577A5d9dEfda6'},
 {asset:'BTC',network:'Bitcoin',networkCode:'btc-bitcoin',standard:'Native BTC',address:'bc1qwtlzcy24t2xe3k7q607k4myttanspdwlmsvhes'},
 {asset:'USDT',network:'TRON',networkCode:'usdt-tron',standard:'TRC-20',address:'TEp4wYZcYtyGCMyr28f9bYovNYpcpWX9cU'}
];
const stamp=v=>v?.toDate?v.toDate().toLocaleString():'—';
export default function AdminCryptoWallets({user}){
 const [items,setItems]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[now,setNow]=useState(Date.now());
 const [asset,setAsset]=useState(PRESETS[0].networkCode),[address,setAddress]=useState(PRESETS[0].address),[label,setLabel]=useState('Initial destination');
 const refresh=async()=>{setError('');try{const snap=await getDocs(collection(db,'cryptoWalletDestinations'));setItems(snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.id.localeCompare(b.id)));}catch(e){setError('Could not load wallet destination records: '+e.message)}};
 useEffect(()=>{refresh()},[]);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer)},[]);
 useEffect(()=>{const current=items.find(x=>x.networkCode===asset);if(current)setAddress(current.address)},[items,asset]);
 const selected=PRESETS.find(x=>x.networkCode===asset);
 const active=useMemo(()=>items.filter(x=>x.status==='active'),[items]);
 const pending=useMemo(()=>items.filter(x=>x.status==='pending_approval'),[items]);
 const rotationLabel=item=>{const activated=item.activatedAt?.toDate?.();if(!activated)return 'Timer starts after approval';const remaining=activated.getTime()+3*60*60*1000-now;if(remaining<=0)return 'Rotation due — manual replacement and approval required';const hours=Math.floor(remaining/3600000),minutes=Math.floor((remaining%3600000)/60000);return hours+'h '+minutes+'m remaining'};
 const submit=async(e)=>{e.preventDefault();setMessage('');setError('');if(!isValidCryptoDestinationAddress(asset,address.trim())){setError('Address format does not match the selected network. Check the address and network carefully.');return;}setBusy(true);try{
  const destinationRef=doc(db,'cryptoWalletDestinations',selected.networkCode);
  const previous=await getDoc(destinationRef);
  const batch=writeBatch(db);
  batch.set(destinationRef,{asset:selected.asset,network:selected.network,networkCode:selected.networkCode,standard:selected.standard,address:address.trim(),label:label.trim()||'Destination',status:'pending_approval',createdBy:user.uid,createdByEmail:user.email||'',createdAt:serverTimestamp(),rotationHours:3,approvedBy:null,approvedByEmail:null,approvedAt:null,activatedAt:null});
  batch.set(doc(collection(db,'adminAuditLog')),{actorUid:user.uid,actorEmail:user.email||'',action:'crypto_destination_submitted',details:{asset:selected.asset,network:selected.network,networkCode:selected.networkCode,previousAddress:previous.exists()?previous.data().address:null,newAddress:address.trim()},createdAt:serverTimestamp()});
  await batch.commit();
  setMessage('Destination submitted for approval. The previous address is no longer shown to customers while this change awaits a second administrator.');await refresh();
 }catch(e){setError('Submission failed: '+e.message)}finally{setBusy(false)}};
 const approve=async(item)=>{if(item.createdBy===user.uid){setError('A different authorised administrator must approve this destination.');return;}setBusy(true);setError('');setMessage('');try{
  const batch=writeBatch(db);
  batch.update(doc(db,'cryptoWalletDestinations',item.networkCode),{status:'active',approvedBy:user.uid,approvedByEmail:user.email||'',approvedAt:serverTimestamp(),activatedAt:serverTimestamp()});
  batch.set(doc(collection(db,'adminAuditLog')),{actorUid:user.uid,actorEmail:user.email||'',action:'crypto_destination_approved',details:{asset:item.asset,network:item.network,networkCode:item.networkCode,address:item.address},createdAt:serverTimestamp()});
  await batch.commit();setMessage('Destination approved and marked active. Blockchain monitoring and transfers remain disabled.');await refresh();
 }catch(e){setError('Approval failed: '+e.message)}finally{setBusy(false)}};
 return <div className="admin-wallet-manager">
  <div className="admin-wallet-banner"><ShieldCheck size={19}/><div><b>Public destination management · no private keys</b><p>One canonical destination per network. A second authorised administrator must approve every address before it becomes visible in the customer Crypto Zone.</p></div></div>
  <div className="admin-wallet-stats"><article><small>ACTIVE DESTINATIONS</small><b>{active.length} / 3</b></article><article><small>AWAITING APPROVAL</small><b>{pending.length}</b></article><article><small>ROTATION INTERVAL</small><b>3 hours</b></article></div>
  <section className="admin-box admin-wallet-form"><div className="admin-wallet-heading"><div><small className="eyebrow">DESTINATION SETUP</small><h3>Submit a receiving address</h3></div><span className="test-pill">PENDING APPROVAL</span></div>
   <form onSubmit={submit}><label>Asset and network<select value={asset} onChange={e=>{const next=PRESETS.find(x=>x.networkCode===e.target.value);setAsset(e.target.value);setAddress(items.find(x=>x.networkCode===e.target.value)?.address||next?.address||'')}}>{PRESETS.map(x=><option key={x.networkCode} value={x.networkCode}>{x.asset} · {x.network} · {x.standard}</option>)}</select></label><label>Public destination address<input value={address} onChange={e=>setAddress(e.target.value)} autoComplete="off" spellCheck="false" required/></label><label>Internal label<input value={label} onChange={e=>setLabel(e.target.value)} maxLength={60}/></label><div className="admin-wallet-address-hint"><b>Network format check:</b> {selected.network} · {selected.standard}. The format check cannot prove ownership, control, or that the address is safe.</div><button disabled={busy} type="submit">{busy?'Submitting…':'Submit for separate approval'}</button></form>
  </section>
  <section className="admin-box"><div className="admin-wallet-heading"><div><small className="eyebrow">APPROVAL QUEUE</small><h3>Destinations awaiting approval</h3></div><button className="refresh" onClick={refresh}><RefreshCw size={14}/> Refresh</button></div>
   {pending.length?pending.map(x=><article className="admin-wallet-record" key={x.id}><div><b>{x.asset} · {x.network}</b><small>{x.standard} · Submitted {stamp(x.createdAt)}</small><code>{x.address}</code><small>Submitted by {x.createdByEmail||x.createdBy}</small></div><button disabled={busy||x.createdBy===user.uid} title={x.createdBy===user.uid?'A different administrator must approve':'Approve destination'} onClick={()=>approve(x)}><CheckCircle2 size={15}/>{x.createdBy===user.uid?'Awaiting second admin':'Approve & activate'}</button></article>):<p className="admin-wallet-empty">No destination changes are awaiting approval.</p>}
  </section>
  <section className="admin-box"><div className="admin-wallet-heading"><div><small className="eyebrow">CURRENT DESTINATIONS</small><h3>Approved addresses</h3></div></div>
   {active.length?active.map(x=><article className="admin-wallet-record" key={x.id}><div><b>{x.asset} · {x.network} <span className="crypto-active-tag">ACTIVE CONFIG</span></b><small>{x.standard} · Activated {stamp(x.activatedAt)}</small><small className={rotationLabel(x).startsWith('Rotation due')?'admin-rotation-due':''}>3-hour rotation: {rotationLabel(x)}</small><code>{x.address}</code><small>Approved by {x.approvedByEmail||x.approvedBy}</small></div><span className="admin-wallet-no-send">Deposits not monitored</span></article>):<p className="admin-wallet-empty">No destination is active. The three supplied addresses remain unconfigured until submitted and approved.</p>}
  </section>
  <div className="admin-wallet-rotation"><Clock3 size={18}/><div><b>Three-hour rotation controls — draft only</b><p>Each approved destination records a three-hour rotation interval. Automatic scheduling, automatic pause of payouts, expiry enforcement and notifications are not enabled on the Firebase Spark plan. Do not rely on this timer for fund protection.</p></div></div>
  <div className="admin-wallet-warning"><AlertTriangle size={18}/><span>Approval only publishes a public address in the customer interface. It does not activate blockchain detection, confirmations, EUR ledger credits, signing, withdrawals or payouts.</span></div>
  {message&&<p className="admin-message"><CheckCircle2 size={15}/>{message}</p>}{error&&<p className="admin-message admin-wallet-error"><AlertTriangle size={15}/>{error}</p>}
 </div>;
}

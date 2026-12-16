import React,{useEffect,useMemo,useState} from 'react';
import {collection,getDocs,serverTimestamp,doc,getDoc,writeBatch} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {isValidCryptoDestinationAddress} from './address-validation.js';
import {AlertTriangle,CheckCircle2,RefreshCw,ShieldCheck,LockKeyhole} from 'lucide-react';

const NETWORKS=[
 {asset:'BTC',network:'Bitcoin',networkCode:'btc-bitcoin',standard:'Native BTC'},
 {asset:'ETH',network:'Ethereum',networkCode:'eth-ethereum',standard:'Native ETH'},
 {asset:'USDT',network:'Ethereum',networkCode:'usdt-ethereum',standard:'ERC-20'},
 {asset:'SOL',network:'Solana',networkCode:'sol-solana',standard:'Native SOL'}
];
const stamp=v=>v?.toDate?v.toDate().toLocaleString():'—';
export default function AdminCryptoWallets({user}){
 const [items,setItems]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [asset,setAsset]=useState(NETWORKS[0].networkCode),[address,setAddress]=useState(''),[label,setLabel]=useState('');
 const refresh=async()=>{setError('');try{const snap=await getDocs(collection(db,'cryptoWalletDestinations'));setItems(snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.id.localeCompare(b.id)));}catch(e){setError('Could not load wallet destination records: '+e.message)}};
 useEffect(()=>{refresh()},[]);
 useEffect(()=>{const current=items.find(x=>x.networkCode===asset);setAddress(current?.address||'');setLabel(current?.label||'')},[items,asset]);
 const selected=NETWORKS.find(x=>x.networkCode===asset);
 const active=useMemo(()=>items.filter(x=>x.status==='active'&&NETWORKS.some(n=>n.networkCode===x.networkCode)),[items]);
 const pending=useMemo(()=>items.filter(x=>x.status==='pending_approval'&&NETWORKS.some(n=>n.networkCode===x.networkCode)),[items]);
 const submit=async(e)=>{e.preventDefault();setMessage('');setError('');
  if(!isValidCryptoDestinationAddress(asset,address.trim())){setError('Address format does not match the selected network. Verify the network and address independently.');return;}
  setBusy(true);try{
   const destinationRef=doc(db,'cryptoWalletDestinations',selected.networkCode);
   const previous=await getDoc(destinationRef);
   const batch=writeBatch(db);
   batch.set(destinationRef,{asset:selected.asset,network:selected.network,networkCode:selected.networkCode,standard:selected.standard,address:address.trim(),label:label.trim()||'Treasury destination',status:'pending_approval',depositEnabled:false,custodyVerified:false,createdBy:user.uid,createdByEmail:user.email||'',createdAt:serverTimestamp(),rotationHours:3,approvedBy:null,approvedByEmail:null,approvedAt:null,activatedAt:null});
   batch.set(doc(collection(db,'adminAuditLog')),{actorUid:user.uid,actorEmail:user.email||'',action:'crypto_destination_submitted',details:{asset:selected.asset,network:selected.network,networkCode:selected.networkCode,previousAddress:previous.exists()?previous.data().address:null,newAddress:address.trim(),depositEnabled:false},createdAt:serverTimestamp()});
   await batch.commit();
   setMessage('Address submitted for second-admin review. It will remain hidden from customers and cannot receive deposits through InteNegra.');await refresh();
  }catch(e){setError('Submission failed: '+e.message)}finally{setBusy(false)}
 };
 const approve=async(item)=>{if(item.createdBy===user.uid){setError('A different authorised administrator must approve this destination.');return;}
  setBusy(true);setError('');setMessage('');try{
   const batch=writeBatch(db);
   batch.update(doc(db,'cryptoWalletDestinations',item.networkCode),{status:'active',depositEnabled:false,custodyVerified:false,approvedBy:user.uid,approvedByEmail:user.email||'',approvedAt:serverTimestamp(),activatedAt:serverTimestamp()});
   batch.set(doc(collection(db,'adminAuditLog')),{actorUid:user.uid,actorEmail:user.email||'',action:'crypto_destination_approved_disabled',details:{asset:item.asset,network:item.network,networkCode:item.networkCode,address:item.address},createdAt:serverTimestamp()});
   await batch.commit();setMessage('Address configuration approved. Deposit activation remains locked until custody and monitoring checks are completed.');await refresh();
  }catch(e){setError('Approval failed: '+e.message)}finally{setBusy(false)}
 };
 return <div className="admin-wallet-manager">
  <div className="admin-wallet-banner"><ShieldCheck size={19}/><div><b>Company receiving address registry</b><p>Configure public addresses for the four requested mainnets. A second administrator must approve each address. Approval alone does not enable deposits.</p></div></div>
  <div className="admin-wallet-stats"><article><small>APPROVED CONFIGURATIONS</small><b>{active.length} / 4</b></article><article><small>AWAITING APPROVAL</small><b>{pending.length}</b></article><article><small>LIVE DEPOSIT NETWORKS</small><b>0 / 4</b></article></div>
  <section className="admin-box admin-wallet-form"><div className="admin-wallet-heading"><div><small className="eyebrow">TREASURY ADDRESS SETUP</small><h3>Submit a receiving address</h3></div><span className="test-pill">DEPOSITS DISABLED</span></div>
   <form onSubmit={submit}>
    <label>Asset and network<select value={asset} onChange={e=>setAsset(e.target.value)}>{NETWORKS.map(x=><option key={x.networkCode} value={x.networkCode}>{x.asset} · {x.network} · {x.standard}</option>)}</select></label>
    <label>Public receiving address<input value={address} onChange={e=>setAddress(e.target.value)} autoComplete="off" spellCheck="false" required/></label>
    <label>Internal label<input value={label} onChange={e=>setLabel(e.target.value)} maxLength={60} placeholder="e.g. Treasury wallet 01"/></label>
    <div className="admin-wallet-address-hint"><b>Network format check:</b> {selected.network} · {selected.standard}. A valid format does not prove company ownership, multisig control or address safety. Do not enter private keys or seed phrases.</div>
    <button disabled={busy} type="submit">{busy?'Submitting…':'Submit for separate approval'}</button>
   </form>
  </section>
  <section className="admin-box"><div className="admin-wallet-heading"><div><small className="eyebrow">APPROVAL QUEUE</small><h3>Addresses awaiting approval</h3></div><button className="refresh" onClick={refresh}><RefreshCw size={14}/> Refresh</button></div>
   {pending.length?pending.map(x=><article className="admin-wallet-record" key={x.id}><div><b>{x.asset} · {x.network}</b><small>{x.standard} · Submitted {stamp(x.createdAt)}</small><code>{x.address}</code><small>Submitted by {x.createdByEmail||x.createdBy}</small></div><button disabled={busy||x.createdBy===user.uid} title={x.createdBy===user.uid?'A different administrator must approve':'Approve address configuration'} onClick={()=>approve(x)}><CheckCircle2 size={15}/>{x.createdBy===user.uid?'Awaiting second admin':'Approve configuration'}</button></article>):<p className="admin-wallet-empty">No address configurations are awaiting approval.</p>}
  </section>
  <section className="admin-box"><div className="admin-wallet-heading"><div><small className="eyebrow">ADDRESS REGISTRY</small><h3>Configured destinations</h3></div></div>
   {active.length?active.map(x=><article className="admin-wallet-record" key={x.id}><div><b>{x.asset} · {x.network} <span className="crypto-active-tag">APPROVED CONFIG</span></b><small>{x.standard} · Approved {stamp(x.approvedAt)}</small><code>{x.address}</code><small>Approved by {x.approvedByEmail||x.approvedBy}</small></div><span className="admin-wallet-no-send"><LockKeyhole size={14}/> Deposits disabled</span></article>):<p className="admin-wallet-empty">No approved address configurations. Legacy addresses are not automatically trusted or enabled.</p>}
  </section>
  <div className="admin-wallet-warning"><AlertTriangle size={18}/><span>All four deposit networks remain disabled. Do not accept customer funds until multisignature custody, ownership verification, chain monitoring, confirmation policies, reconciliation and the real-funds ledger have been independently tested.</span></div>
  {message&&<p className="admin-message"><CheckCircle2 size={15}/>{message}</p>}{error&&<p className="admin-message admin-wallet-error"><AlertTriangle size={15}/>{error}</p>}
 </div>;
}

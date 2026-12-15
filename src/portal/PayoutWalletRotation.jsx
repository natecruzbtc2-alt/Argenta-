import React,{useEffect,useMemo,useState} from 'react';
import {collection,doc,getDoc,serverTimestamp,writeBatch} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {AlertCircle,CheckCircle2,Clock3,RefreshCw,ShieldCheck,Wallet} from 'lucide-react';

const ROTATION_INTERVAL_MS=3*60*60*1000;
const ETH_ADDRESS=/^0x[a-fA-F0-9]{40}$/;

function timestampMs(value){
  if(value?.toDate)return value.toDate().getTime();
  if(value instanceof Date)return value.getTime();
  return 0;
}

export default function PayoutWalletRotation({user}){
  const [config,setConfig]=useState(null);
  const [nextAddress,setNextAddress]=useState('');
  const [now,setNow]=useState(Date.now());
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');

  async function refresh(){
    setLoading(true);
    try{
      const snapshot=await getDoc(doc(db,'payoutWalletRotation','current'));
      setConfig(snapshot.exists()?snapshot.data():null);
      setMessage('');
    }catch(error){setMessage(error.message||'Could not load payout wallet settings.');}
    finally{setLoading(false);}
  }

  useEffect(()=>{refresh();const clock=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(clock);},[]);

  const lastApproved=timestampMs(config?.lastApprovedAt);
  const nextApprovalAt=lastApproved?lastApproved+ROTATION_INTERVAL_MS:0;
  const rotationDue=!lastApproved||now>=nextApprovalAt;
  const remaining=Math.max(0,nextApprovalAt-now);
  const countdown=useMemo(()=>{
    const hours=Math.floor(remaining/3600000);
    const minutes=Math.floor((remaining%3600000)/60000);
    const seconds=Math.floor((remaining%60000)/1000);
    return [hours,minutes,seconds].map(x=>String(x).padStart(2,'0')).join(':');
  },[remaining]);

  async function approveNextWallet(event){
    event.preventDefault();
    const address=nextAddress.trim();
    if(!ETH_ADDRESS.test(address)){setMessage('Enter a valid 42-character Ethereum wallet address.');return;}
    if(address.toLowerCase()===String(config?.currentAddress||'').toLowerCase()){
      setMessage('The new address must be different from the currently approved address.');return;
    }
    if(!rotationDue){setMessage('The next wallet approval is not due yet.');return;}
    const confirmed=window.confirm('Approve this Ethereum Mainnet payout wallet and make it the active destination?\n\n'+address+'\n\nThis updates the recorded destination only. It does not transfer funds.');
    if(!confirmed)return;
    setBusy(true);setMessage('');
    try{
      const batch=writeBatch(db);
      const configRef=doc(db,'payoutWalletRotation','current');
      const auditRef=doc(collection(db,'adminAuditLog'));
      batch.set(configRef,{
        currentAddress:address,
        network:'Ethereum Mainnet',
        chainId:1,
        status:'active',
        lastApprovedAt:serverTimestamp(),
        approvedByUid:user.uid,
        approvedByEmail:user.email||'',
        updatedAt:serverTimestamp()
      });
      batch.set(auditRef,{
        actorUid:user.uid,
        actorEmail:user.email||'',
        action:'eth_payout_wallet_rotation_approved',
        details:{
          previousAddress:config?.currentAddress||null,
          newAddress:address,
          network:'Ethereum Mainnet',
          chainId:1,
          rotationIntervalHours:3,
          fundsTransferred:false
        },
        createdAt:serverTimestamp()
      });
      await batch.commit();
      setNextAddress('');
      setMessage('New Ethereum payout destination approved and recorded. No funds were transferred.');
      await refresh();
    }catch(error){setMessage(error.message||'Wallet approval failed.');}
    finally{setBusy(false);}
  }

  return <div className="payout-rotation">
    <div className="payout-rotation-head">
      <div><small>ETHEREUM MAINNET / DESTINATION CONTROL</small><h2>Rotating payout wallet</h2><p>Approve a different payout destination every three hours. Payouts must remain paused when approval is overdue.</p></div>
      <span className="payout-rotation-icon"><Wallet size={20}/></span>
    </div>
    <div className="payout-rotation-status">
      <div><small>CURRENT APPROVED DESTINATION</small><code>{config?.currentAddress||'No wallet approved yet'}</code><span>{config?.network||'Ethereum Mainnet'} · Chain ID 1</span></div>
      <span className={'payout-rotation-badge '+(rotationDue?'due':'active')}>{rotationDue?'APPROVAL REQUIRED':'CURRENTLY APPROVED'}</span>
    </div>
    <div className="payout-rotation-timing">
      <div><Clock3 size={17}/><span>{rotationDue?'A new approval is due': 'Next approval window in'}</span><b>{rotationDue?'Due now':countdown}</b></div>
      <p>{lastApproved?'Last approved: '+new Date(lastApproved).toLocaleString():'Approve the first Ethereum destination to initialise the rotation schedule.'}</p>
    </div>
    <form onSubmit={approveNextWallet} className="payout-rotation-form">
      <label>Next Ethereum wallet address<input value={nextAddress} onChange={event=>setNextAddress(event.target.value)} placeholder="0x…" autoComplete="off" spellCheck="false" /></label>
      <button type="submit" disabled={busy||loading||!rotationDue||!ETH_ADDRESS.test(nextAddress.trim())}>{busy?'Recording approval…':'Approve and activate next wallet'}</button>
    </form>
    <p className="payout-rotation-note"><ShieldCheck size={15}/> Only an authorised administrator can approve a destination. Every approval is written to the audit log. The three-hour reminder appears in this console while it is open; this screen does not send background notifications.</p>
    <p className="payout-rotation-warning"><AlertCircle size={15}/> This is destination approval tracking only. No smart contract is connected here and no cryptocurrency is moved. Do not enable payouts until the contract enforces the approved address on-chain.</p>
    {message&&<p className="payout-rotation-message"><CheckCircle2 size={15}/>{message}</p>}
    <button type="button" className="payout-rotation-refresh" onClick={refresh} disabled={loading}><RefreshCw size={14}/> Refresh wallet status</button>
  </div>;
}

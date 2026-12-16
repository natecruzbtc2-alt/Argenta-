import React,{useEffect,useState} from 'react';
import {collection,doc,getDocs,query,where,setDoc,serverTimestamp} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {ShieldCheck,Copy,AlertTriangle,Network,Clock3} from 'lucide-react';
import WalletConnect from './WalletConnect.jsx';

const ASSETS=[
 {id:'btc-bitcoin',asset:'BTC',network:'Bitcoin',standard:'Native BTC',wallet:'Trust Wallet',connector:'Not connected to InteNegra yet',detail:'Bitcoin address format (bc1…). MetaMask does not support native BTC.'},
 {id:'eth-ethereum',asset:'ETH',network:'Ethereum',standard:'Native ETH / ERC-20',wallet:'MetaMask or Trust Wallet',connector:'EVM wallet connection available',detail:'Ethereum mainnet only for this initial configuration.'},
 {id:'usdt-tron',asset:'USDT',network:'TRON',standard:'TRC-20',wallet:'Trust Wallet',connector:'Not connected to InteNegra yet',detail:'TRON network only. Do not send ERC-20 USDT to a TRON address.'}
];
const shorten=value=>value?value.slice(0,9)+'…'+value.slice(-7):'';

export default function CryptoZone({user}){
 const [destinations,setDestinations]=useState([]),[loadError,setLoadError]=useState(''),[copied,setCopied]=useState('');
 const [requests,setRequests]=useState([]),[txid,setTxid]=useState(''),[amount,setAmount]=useState(''),[submitting,setSubmitting]=useState(false),[submitMessage,setSubmitMessage]=useState('');
 useEffect(()=>{let alive=true;(async()=>{try{
  const snap=await getDocs(query(collection(db,'cryptoWalletDestinations'),where('status','==','active')));
  if(alive)setDestinations(snap.docs.map(d=>({id:d.id,...d.data()})));
  const requestSnap=await getDocs(query(collection(db,'btcDepositRequests'),where('ownerUid','==',user.uid)));
  if(alive)setRequests(requestSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));
 }catch(e){if(alive)setLoadError('Approved destination details are not currently available.');}})();return()=>{alive=false}},[user?.uid]);
 const submitBtcDeposit=async(e)=>{
  e.preventDefault();setSubmitMessage('');
  const destination=destinations.find(x=>x.networkCode==='btc-bitcoin'&&x.status==='active');
  const hash=txid.trim().toLowerCase();
  if(!destination){setSubmitMessage('No approved Bitcoin receiving address is currently available.');return;}
  if(!/^[a-f0-9]{64}$/.test(hash)){setSubmitMessage('Enter a valid 64-character Bitcoin transaction ID (TXID).');return;}
  const value=amount.trim();
  if(!/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,8})?$/.test(value)){setSubmitMessage('Enter a BTC amount with up to 8 decimal places.');return;}
  const parts=value.split('.');
  const sats=BigInt(parts[0])*100000000n+BigInt(((parts[1]||'')+'00000000').slice(0,8));
  if(sats<=0n||sats>2100000000000000n){setSubmitMessage('Enter a valid BTC amount.');return;}
  setSubmitting(true);
  try{
   await setDoc(doc(db,'btcDepositRequests',hash),{ownerUid:user.uid,asset:'BTC',network:'Bitcoin',networkCode:'btc-bitcoin',depositAddress:destination.address,txid:hash,amountSats:Number(sats),status:'pending_review',createdAt:serverTimestamp()});
   setTxid('');setAmount('');setSubmitMessage('Deposit reference submitted for manual review. No balance has been credited.');
   const snap=await getDocs(query(collection(db,'btcDepositRequests'),where('ownerUid','==',user.uid),orderBy('createdAt','desc')));
   setRequests(snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));
  }catch(e){setSubmitMessage(e.code==='permission-denied'?'Submission was blocked by the deposit security rules. Refresh and try again.':e.code==='already-exists'?'This transaction ID has already been submitted.':'Could not submit deposit reference: '+e.message);}
  finally{setSubmitting(false);}
 };
 const copy=async(id,address)=>{try{await navigator.clipboard.writeText(address);setCopied(id);setTimeout(()=>setCopied(''),1800)}catch{setLoadError('Clipboard access was unavailable. Please copy the address manually.')}};
 return <div className="crypto-zone">
  <div className="crypto-zone-intro"><span className="crypto-zone-mark">₿</span><div><small className="eyebrow">INTENEGRA / DIGITAL ASSETS</small><h2>Crypto Zone</h2><p>Network-specific information for Bitcoin, Ethereum and USDT on TRON. BTC transaction references can be submitted for manual review; blockchain deposit monitoring is not active.</p></div></div>
  <div className="crypto-safety-note"><ShieldCheck size={18}/><span><b>Self-custody first</b>Your wallet controls your keys and signs any wallet transaction. InteNegra never asks for recovery phrases or private keys.</span></div>
  <WalletConnect/>
  <div className="crypto-assets-heading"><div><small className="eyebrow">SUPPORTED NETWORKS</small><h3>Asset and network details</h3></div><span className="crypto-status-pill">CONFIGURATION ONLY</span></div>
  <div className="crypto-asset-grid">{ASSETS.map(asset=>{const destination=destinations.find(x=>x.asset===asset.asset&&x.networkCode===asset.id);return <article className="crypto-asset-card" key={asset.id}>
   <div className="crypto-asset-top"><span className="crypto-asset-symbol">{asset.asset==='BTC'?'₿':asset.asset==='ETH'?'◆':'₮'}</span><span className="crypto-asset-network">{asset.network}</span></div>
   <h3>{asset.asset}</h3><b>{asset.standard}</b><p>{asset.detail}</p>
   <div className="crypto-asset-wallet"><small>WALLET SUPPORT</small><span>{asset.wallet}</span><span className="crypto-connector-status">{asset.connector}</span></div>
   <div className="crypto-destination"><small>INTENEGRA RECEIVING DESTINATION</small>{destination?<><code>{asset.asset==='BTC'?destination.address:shorten(destination.address)}</code><button type="button" onClick={()=>copy(asset.id,destination.address)}><Copy size={14}/>{copied===asset.id?'Copied':'Copy address'}</button><span className="crypto-live-note">Approved public destination · Verify network before any transfer</span></>:<span className="crypto-awaiting">Awaiting admin approval · No active deposit address</span>}</div>
  </article>})}</div>
  {loadError&&<p className="crypto-error" role="alert">{loadError}</p>}
  <section className="btc-deposit-panel">
   <div className="crypto-assets-heading"><div><small className="eyebrow">BITCOIN / CUSTOMER DEPOSITS</small><h3>Submit a BTC deposit reference</h3></div><span className="crypto-status-pill">MANUAL REVIEW</span></div>
   {destinations.some(x=>x.networkCode==='btc-bitcoin'&&x.status==='active')?<form className="btc-deposit-form" onSubmit={submitBtcDeposit}>
    <p>Do not send BTC to this address yet. InteNegra has not enabled deposit monitoring or verified operational custody. Submit a TXID here only if operations has specifically asked you to record an existing transaction.</p>
    <label>BTC amount<input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00100000" required/></label>
    <label>Bitcoin transaction ID (TXID)<input value={txid} onChange={e=>setTxid(e.target.value)} placeholder="64-character transaction hash" autoComplete="off" spellCheck="false" required maxLength={64}/></label>
    <button type="submit" disabled={submitting}>{submitting?'Submitting…':'Submit for review'}</button>
   </form>:<p className="crypto-awaiting">BTC deposits cannot be submitted until an administrator approves a Bitcoin receiving address.</p>}
   {submitMessage&&<p className="crypto-error" role="status">{submitMessage}</p>}
   <div className="btc-deposit-history"><h4>Your deposit submissions</h4>{requests.length?requests.map(item=><article key={item.id}><span><b>{(item.amountSats/100000000).toFixed(8)} BTC</b><small>{item.txid.slice(0,14)}…{item.txid.slice(-10)}</small></span><span className={'btc-deposit-status '+item.status}>{item.status==='pending_review'?'Pending review':item.status==='reviewed'?'Reviewed by admin — no credit':item.status==='rejected'?'Rejected':item.status}</span></article>):<p>No BTC deposit references submitted.</p>}</div>
  </section>
  <div className="crypto-zone-warning"><AlertTriangle size={18}/><div><b>Manual review only — no automatic credit</b><p>Submitting a TXID does not prove receipt or confirmation. An administrator must independently inspect the Bitcoin transaction, destination, amount and confirmation status. This workflow records review status only; it does not credit a balance or move funds.</p></div></div>
  <div className="crypto-zone-foot"><Network size={15}/> Network selection is explicit. BTC / Bitcoin, ETH / Ethereum and USDT / TRON (TRC-20) are separate networks and are not interchangeable. <Clock3 size={15}/> Three-hour rotation is not active.</div>
 </div>;
}

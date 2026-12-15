import React,{useEffect,useState} from 'react';
import {collection,getDocs,query,where} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {ShieldCheck,Copy,AlertTriangle,Network,Clock3} from 'lucide-react';
import WalletConnect from './WalletConnect.jsx';

const ASSETS=[
 {id:'btc-bitcoin',asset:'BTC',network:'Bitcoin',standard:'Native BTC',wallet:'Trust Wallet',connector:'Not connected to InteNegra yet',detail:'Bitcoin address format (bc1…). MetaMask does not support native BTC.'},
 {id:'eth-ethereum',asset:'ETH',network:'Ethereum',standard:'Native ETH / ERC-20',wallet:'MetaMask or Trust Wallet',connector:'EVM wallet connection available',detail:'Ethereum mainnet only for this initial configuration.'},
 {id:'usdt-tron',asset:'USDT',network:'TRON',standard:'TRC-20',wallet:'Trust Wallet',connector:'Not connected to InteNegra yet',detail:'TRON network only. Do not send ERC-20 USDT to a TRON address.'}
];
const shorten=value=>value?value.slice(0,9)+'…'+value.slice(-7):'';

export default function CryptoZone(){
 const [destinations,setDestinations]=useState([]),[loadError,setLoadError]=useState(''),[copied,setCopied]=useState('');
 useEffect(()=>{let alive=true;(async()=>{try{
  const snap=await getDocs(query(collection(db,'cryptoWalletDestinations'),where('status','==','active')));
  if(alive)setDestinations(snap.docs.map(d=>({id:d.id,...d.data()})));
 }catch(e){if(alive)setLoadError('Approved destination details are not currently available.');}})();return()=>{alive=false}},[]);
 const copy=async(id,address)=>{try{await navigator.clipboard.writeText(address);setCopied(id);setTimeout(()=>setCopied(''),1800)}catch{setLoadError('Clipboard access was unavailable. Please copy the address manually.')}};
 return <div className="crypto-zone">
  <div className="crypto-zone-intro"><span className="crypto-zone-mark">₿</span><div><small className="eyebrow">INTENEGRA / DIGITAL ASSETS</small><h2>Crypto Zone</h2><p>Network-specific information for Bitcoin, Ethereum and USDT on TRON. Deposits and withdrawals are not active.</p></div></div>
  <div className="crypto-safety-note"><ShieldCheck size={18}/><span><b>Self-custody first</b>Your wallet controls your keys and signs any wallet transaction. InteNegra never asks for recovery phrases or private keys.</span></div>
  <WalletConnect/>
  <div className="crypto-assets-heading"><div><small className="eyebrow">SUPPORTED NETWORKS</small><h3>Asset and network details</h3></div><span className="crypto-status-pill">CONFIGURATION ONLY</span></div>
  <div className="crypto-asset-grid">{ASSETS.map(asset=>{const destination=destinations.find(x=>x.asset===asset.asset&&x.networkCode===asset.id);return <article className="crypto-asset-card" key={asset.id}>
   <div className="crypto-asset-top"><span className="crypto-asset-symbol">{asset.asset==='BTC'?'₿':asset.asset==='ETH'?'◆':'₮'}</span><span className="crypto-asset-network">{asset.network}</span></div>
   <h3>{asset.asset}</h3><b>{asset.standard}</b><p>{asset.detail}</p>
   <div className="crypto-asset-wallet"><small>WALLET SUPPORT</small><span>{asset.wallet}</span><span className="crypto-connector-status">{asset.connector}</span></div>
   <div className="crypto-destination"><small>INTENEGRA RECEIVING DESTINATION</small>{destination?<><code>{shorten(destination.address)}</code><button type="button" onClick={()=>copy(asset.id,destination.address)}><Copy size={14}/>{copied===asset.id?'Copied':'Copy address'}</button><span className="crypto-live-note">Approved public destination · Verify network before any transfer</span></>:<span className="crypto-awaiting">Awaiting admin approval · No active deposit address</span>}</div>
  </article>})}</div>
  {loadError&&<p className="crypto-error" role="alert">{loadError}</p>}
  <div className="crypto-zone-warning"><AlertTriangle size={18}/><div><b>Do not send funds yet</b><p>Deposit monitoring, confirmations, automatic EUR ledger crediting, withdrawals and destination rotation are not operational. Only an approved destination will be displayed here; the presence of an address does not mean deposits are monitored.</p></div></div>
  <div className="crypto-zone-foot"><Network size={15}/> Network selection is explicit. BTC / Bitcoin, ETH / Ethereum and USDT / TRON (TRC-20) are separate networks and are not interchangeable. <Clock3 size={15}/> Three-hour rotation is not active.</div>
 </div>;
}

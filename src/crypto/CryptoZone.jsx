import React,{useEffect,useState} from 'react';
import {collection,getDocs,query,where} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {ShieldCheck,AlertTriangle,Network,LockKeyhole} from 'lucide-react';
import WalletConnect from './WalletConnect.jsx';

const ASSETS=[
 {id:'btc-bitcoin',asset:'BTC',network:'Bitcoin mainnet',standard:'Native BTC',wallet:'Trust Wallet',detail:'Bitcoin uses UTXO transactions. It does not use EVM token approvals.'},
 {id:'eth-ethereum',asset:'ETH',network:'Ethereum mainnet',standard:'Native ETH',wallet:'MetaMask or Trust Wallet',detail:'Native ETH transfers are signed directly in the connected EVM wallet.'},
 {id:'usdt-ethereum',asset:'USDT',network:'Ethereum mainnet',standard:'ERC-20',wallet:'MetaMask or Trust Wallet',detail:'Ethereum USDT is a token transfer. Never send TRC-20 USDT to an Ethereum address.'},
 {id:'sol-solana',asset:'SOL',network:'Solana mainnet',standard:'Native SOL',wallet:'Trust Wallet',detail:'Solana uses its own transaction and finality model, separate from EVM networks.'}
];

export default function CryptoZone(){
 const [destinations,setDestinations]=useState([]),[loadError,setLoadError]=useState('');
 useEffect(()=>{let alive=true;(async()=>{try{
  const snap=await getDocs(query(collection(db,'cryptoWalletDestinations'),where('status','==','active'),where('depositEnabled','==',true),where('custodyVerified','==',true)));
  if(alive)setDestinations(snap.docs.map(d=>({id:d.id,...d.data()})));
 }catch(e){if(alive)setLoadError('Deposit configuration is not currently available.');}})();return()=>{alive=false}},[]);
 const isDepositEnabled=networkCode=>destinations.some(item=>
  item.networkCode===networkCode&&item.status==='active'&&item.depositEnabled===true&&item.custodyVerified===true
 );
 return <div className="crypto-zone">
  <div className="crypto-zone-intro"><span className="crypto-zone-mark">₿</span><div><small className="eyebrow">INTENEGRA / DIGITAL ASSETS</small><h2>Crypto Zone</h2><p>Four planned mainnet deposit networks: Bitcoin, Ethereum, Ethereum USDT and Solana. Network-specific deposit services are being prepared.</p></div></div>
  <div className="crypto-safety-note"><ShieldCheck size={18}/><span><b>Company custody controls</b>Deposits will be sent only to verified company-controlled receiving wallets. InteNegra will never ask for your recovery phrase, private key or wallet password.</span></div>
  <WalletConnect/>
  <div className="crypto-assets-heading"><div><small className="eyebrow">SUPPORTED NETWORKS</small><h3>Choose an asset</h3></div><span className="crypto-status-pill">PREPARATION</span></div>
  <div className="crypto-asset-grid">{ASSETS.map(asset=>{
   const enabled=isDepositEnabled(asset.id);
   return <article className="crypto-asset-card" key={asset.id}>
    <div className="crypto-asset-top"><span className="crypto-asset-symbol">{asset.asset==='BTC'?'₿':asset.asset==='ETH'?'◆':asset.asset==='USDT'?'₮':'◎'}</span><span className="crypto-asset-network">{asset.network}</span></div>
    <h3>{asset.asset}</h3><b>{asset.standard}</b><p>{asset.detail}</p>
    <div className="crypto-asset-wallet"><small>WALLET SUPPORT</small><span>{asset.wallet}</span></div>
    <div className="crypto-destination"><small>DEPOSIT STATUS</small>
     {enabled?<span className="crypto-live-note">Receiving configuration enabled</span>:<span className="crypto-awaiting"><LockKeyhole size={14}/> Deposits not yet enabled</span>}
    </div>
   </article>;
  })}</div>
  {loadError&&<p className="crypto-error" role="alert">{loadError}</p>}
  <div className="crypto-zone-warning"><AlertTriangle size={18}/><div><b>Do not send funds yet</b><p>Receiving addresses, custody ownership, blockchain monitoring, confirmation thresholds and the real-funds ledger have not been activated. Do not transfer cryptocurrency to any address previously shown in an earlier configuration.</p></div></div>
  <div className="crypto-zone-foot"><Network size={15}/> BTC · Bitcoin mainnet · ETH · Ethereum mainnet · USDT · Ethereum ERC-20 · SOL · Solana mainnet.</div>
 </div>;
}

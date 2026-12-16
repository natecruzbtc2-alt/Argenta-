import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Wallet,LogOut,Copy,ExternalLink,ShieldCheck} from 'lucide-react';

const shorten=(address)=>address?address.slice(0,7)+'…'+address.slice(-5):'';
const networks={ '0x1':'Ethereum Mainnet' };
function nativeBalance(raw){
 try{
  const n=BigInt(raw||'0'),whole=n/1000000000000000000n,frac=(n%1000000000000000000n).toString().padStart(18,'0').slice(0,6).replace(/0+$/,'');
  return whole.toString()+(frac?'.'+frac:'');
 }catch{return 'Unavailable'}
}
function matchesWallet(kind,provider,info={}){
 const name=String(info.name||'').toLowerCase();
 const rdns=String(info.rdns||'').toLowerCase();
 if(kind==='metamask')return provider?.isMetaMask===true||rdns==='io.metamask'||name.includes('metamask');
 if(kind==='trustwallet')return provider?.isTrust===true||provider?.isTrustWallet===true||rdns.includes('trustwallet')||name.includes('trust wallet');
 return false;
}
function findProvider(kind,announced=[]){
 if(typeof window==='undefined')return null;
 const trust=window.trustwallet?.ethereum;
 if(kind==='trustwallet'&&trust&&matchesWallet(kind,trust,{name:'Trust Wallet'}))return trust;
 const eth=window.ethereum;
 const providers=Array.isArray(eth?.providers)?eth.providers:[eth].filter(Boolean);
 const direct=providers.find(provider=>matchesWallet(kind,provider));
 if(direct)return direct;
 return announced.find(item=>matchesWallet(kind,item.provider,item.info))?.provider||null;
}

export default function WalletConnect({compact=false}){
 const [wallet,setWallet]=useState(null),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const [announced,setAnnounced]=useState([]);
 const providerRef=useRef(null);
 useEffect(()=>{
  if(typeof window==='undefined')return;
  const discovered=new Map();
  const announce=(event)=>{
   const detail=event.detail;
   if(!detail?.provider||!detail?.info)return;
   discovered.set(detail.info.uuid||detail.info.rdns||detail.info.name,detail);
   setAnnounced([...discovered.values()]);
  };
  window.addEventListener('eip6963:announceProvider',announce);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  return()=>window.removeEventListener('eip6963:announceProvider',announce);
 },[]);
 const refresh=useCallback(async(provider,kind,address)=>{
  const chainId=await provider.request({method:'eth_chainId'});
  const balance=chainId==='0x1'?await provider.request({method:'eth_getBalance',params:[address,'latest']}):null;
  providerRef.current=provider;
  setWallet({kind,address,chainId,balance:balance===null?null:nativeBalance(balance)});
 },[]);
 const connect=async(kind)=>{
  setBusy(kind);setError('');
  try{
   const provider=findProvider(kind,announced);
   if(!provider)throw new Error(kind==='metamask'?'MetaMask was not detected. Open InteNegra in MetaMask or enable its browser extension.':'Trust Wallet was not detected. Open InteNegra in the Trust Wallet browser or enable its browser extension.');
   if(typeof provider.request!=='function')throw new Error('The selected wallet does not expose a compatible EIP-1193 provider.');
   const accounts=await provider.request({method:'eth_requestAccounts'});
   if(!accounts?.[0])throw new Error('The wallet did not return an account.');
   await refresh(provider,kind,accounts[0]);
  }catch(e){setError(e?.code===4001?'Connection request was rejected.':e?.message||'Wallet connection failed.');}
  finally{setBusy('');}
 };
 const disconnect=()=>{providerRef.current=null;setWallet(null);setError('');};
 useEffect(()=>{
  const provider=providerRef.current;
  if(!wallet||!provider?.on)return;
  const accountsChanged=(accounts)=>{
   if(!accounts?.length){disconnect();return;}
   refresh(provider,wallet.kind,accounts[0]).catch(e=>setError(e.message));
  };
  const chainChanged=()=>provider.request({method:'eth_accounts'}).then(accounts=>{
   if(!accounts?.length){disconnect();return;}
   return refresh(provider,wallet.kind,accounts[0]);
  }).catch(e=>setError(e.message));
  const disconnected=()=>disconnect();
  provider.on('accountsChanged',accountsChanged);
  provider.on('chainChanged',chainChanged);
  provider.on('disconnect',disconnected);
  return()=>{
   provider.removeListener?.('accountsChanged',accountsChanged);
   provider.removeListener?.('chainChanged',chainChanged);
   provider.removeListener?.('disconnect',disconnected);
  };
 },[wallet,refresh]);
 const copyAddress=async()=>{
  try{await navigator.clipboard.writeText(wallet.address);}
  catch{setError('Clipboard access was unavailable. Please copy the address manually.');}
 };
 return <section className={compact?'in-wallet-connect compact':'in-wallet-connect'}>
  <div className="in-wallet-connect-head"><span className="in-wallet-icon"><Wallet size={21}/></span><div><b>Connect your self-custody wallet</b><p>MetaMask or Trust Wallet only. Your keys stay in your wallet.</p></div></div>
  {wallet?<div className="in-wallet-connected"><div><span className="in-wallet-connected-label"><ShieldCheck size={14}/> CONNECTED · {wallet.kind==='metamask'?'METAMASK':'TRUST WALLET'}</span><b>{shorten(wallet.address)}</b><small>{networks[wallet.chainId]||'Unsupported / unlisted network'} · {wallet.balance===null?'Balance unavailable on this network':wallet.balance+' ETH'}</small></div><div className="in-wallet-actions"><button type="button" onClick={copyAddress} aria-label="Copy wallet address"><Copy size={15}/></button><button type="button" onClick={disconnect} aria-label="Disconnect wallet"><LogOut size={15}/></button></div></div>:<div className="in-wallet-buttons"><button type="button" disabled={!!busy} onClick={()=>connect('metamask')}>{busy==='metamask'?'Connecting…':'Connect MetaMask'} <ExternalLink size={14}/></button><button type="button" disabled={!!busy} onClick={()=>connect('trustwallet')}>{busy==='trustwallet'?'Connecting…':'Connect Trust Wallet'} <ExternalLink size={14}/></button></div>}
  {error&&<p className="in-wallet-error" role="alert">{error}</p>}
  <p className="in-wallet-disclaimer">Connection reads your public Ethereum address, network and native ETH balance only. InteNegra never receives your recovery phrase or private keys. No transaction is sent by connecting.</p>
 </section>;
}

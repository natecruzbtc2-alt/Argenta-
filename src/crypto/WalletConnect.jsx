import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Wallet,LogOut,Copy,ExternalLink,ShieldCheck} from 'lucide-react';

const shorten=(address)=>address?address.slice(0,7)+'…'+address.slice(-5):'';
const networks={
 '0x1':'Ethereum','0x89':'Polygon','0x38':'BNB Smart Chain','0xa4b1':'Arbitrum One',
 '0xa':'Optimism','0x2105':'Base','0xe708':'Linea','0xa86a':'Avalanche C-Chain',
 '0x144':'zkSync Era','0x19':'Cronos','0x171':'PulseChain'
};
function nativeBalance(raw){
 try{
  const n=BigInt(raw||'0'),whole=n/1000000000000000000n,frac=(n%1000000000000000000n).toString().padStart(18,'0').slice(0,6).replace(/0+$/,'');
  return whole.toString()+(frac?'.'+frac:'');
 }catch{return 'Unavailable'}
}
function findProvider(kind){
 if(typeof window==='undefined')return null;
 const eth=window.ethereum;
 const providers=Array.isArray(eth?.providers)?eth.providers:[eth].filter(Boolean);
 if(kind==='metamask')return providers.find(p=>p?.isMetaMask)||null;
 if(kind==='trustwallet')return window.trustwallet?.ethereum||providers.find(p=>p?.isTrust||p?.isTrustWallet)||null;
 return null;
}

export default function WalletConnect({compact=false}){
 const [wallet,setWallet]=useState(null),[busy,setBusy]=useState(''),[error,setError]=useState('');
 const refresh=useCallback(async(provider,kind,address)=>{
  const [chainId,balance]=await Promise.all([
   provider.request({method:'eth_chainId'}),
   provider.request({method:'eth_getBalance',params:[address,'latest']})
  ]);
  setWallet({kind,address,chainId,balance:nativeBalance(balance)});
 },[]);
 const connect=async(kind)=>{
  setBusy(kind);setError('');
  try{
   const provider=findProvider(kind);
   if(!provider)throw new Error(kind==='metamask'?'MetaMask was not detected. Open InteNegra in MetaMask or install its browser extension.':'Trust Wallet was not detected. Open InteNegra in the Trust Wallet browser or install its browser extension.');
   const accounts=await provider.request({method:'eth_requestAccounts'});
   if(!accounts?.[0])throw new Error('The wallet did not return an account.');
   await refresh(provider,kind,accounts[0]);
   window.__intenegraWalletProvider=provider;
  }catch(e){setError(e?.code===4001?'Connection request was rejected.':e?.message||'Wallet connection failed.');}
  finally{setBusy('');}
 };
 const disconnect=()=>{setWallet(null);setError('');window.__intenegraWalletProvider=null;};
 useEffect(()=>{
  if(!wallet)return;
  const provider=window.__intenegraWalletProvider;
  if(!provider?.on)return;
  const accountsChanged=(accounts)=>{if(!accounts?.length)disconnect();else refresh(provider,wallet.kind,accounts[0]).catch(e=>setError(e.message));};
  const chainChanged=(chainId)=>{setWallet(current=>current?{...current,chainId}:current);};
  provider.on('accountsChanged',accountsChanged);provider.on('chainChanged',chainChanged);
  return()=>{provider.removeListener?.('accountsChanged',accountsChanged);provider.removeListener?.('chainChanged',chainChanged);};
 },[wallet,refresh]);
 return <section className={compact?'in-wallet-connect compact':'in-wallet-connect'}>
  <div className="in-wallet-connect-head"><span className="in-wallet-icon"><Wallet size={21}/></span><div><b>Connect your self-custody wallet</b><p>MetaMask or Trust Wallet only. Your keys stay in your wallet.</p></div></div>
  {wallet?<div className="in-wallet-connected"><div><span className="in-wallet-connected-label"><ShieldCheck size={14}/> CONNECTED · {wallet.kind==='metamask'?'METAMASK':'TRUST WALLET'}</span><b>{shorten(wallet.address)}</b><small>{networks[wallet.chainId]||'Unsupported / unlisted network'} · {wallet.balance} native units</small></div><div className="in-wallet-actions"><button type="button" onClick={()=>navigator.clipboard?.writeText(wallet.address)} aria-label="Copy wallet address"><Copy size={15}/></button><button type="button" onClick={disconnect} aria-label="Disconnect wallet"><LogOut size={15}/></button></div></div>:<div className="in-wallet-buttons"><button type="button" disabled={!!busy} onClick={()=>connect('metamask')}>{busy==='metamask'?'Connecting…':'Connect MetaMask'} <ExternalLink size={14}/></button><button type="button" disabled={!!busy} onClick={()=>connect('trustwallet')}>{busy==='trustwallet'?'Connecting…':'Connect Trust Wallet'} <ExternalLink size={14}/></button></div>}
  {error&&<p className="in-wallet-error" role="alert">{error}</p>}
  <p className="in-wallet-disclaimer">Connection only reads your public address, network and native balance. InteNegra never receives your recovery phrase or private keys. No transaction is sent by connecting.</p>
 </section>;
}

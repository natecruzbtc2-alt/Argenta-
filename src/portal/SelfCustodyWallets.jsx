import React, { useState } from 'react';
import { Wallet, ExternalLink, RefreshCw, ShieldCheck, AlertCircle } from 'lucide-react';
import './self-custody-wallets.css';

const ETH_USDT = '0xdAC17F958D2ee523a2206206994597C13D831ec7';
const TRON_USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const ETH_RPC = 'https://ethereum-rpc.publicnode.com';

function formatUsdt(raw) {
  const value = BigInt(raw || '0');
  const whole = value / 1000000n;
  const fraction = (value % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}
function encodeAddress(address) {
  return address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
}

export default function SelfCustodyWallets() {
  const [eth, setEth] = useState(null);
  const [tron, setTron] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function connectEthereum() {
    setBusy('eth'); setError('');
    try {
      const provider = window.ethereum;
      if (!provider) throw new Error('No injected Ethereum wallet found. Install MetaMask or another EVM wallet.');
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      const address = accounts?.[0];
      if (!address) throw new Error('No Ethereum account was returned.');
      const chainId = await provider.request({ method: 'eth_chainId' });
      if (chainId !== '0x1') throw new Error('Please switch your wallet to Ethereum Mainnet, then connect again.');
      const response = await fetch(ETH_RPC, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: ETH_USDT, data: '0x70a08231' + encodeAddress(address) }, 'latest'] })
      });
      const payload = await response.json();
      if (!response.ok || payload.error || !payload.result) throw new Error('Could not read USDT balance from Ethereum.');
      setEth({ address, balance: formatUsdt(BigInt(payload.result).toString()) });
    } catch (e) { setError(e.message || 'Ethereum wallet connection failed.'); }
    finally { setBusy(''); }
  }

  async function connectTron() {
    setBusy('tron'); setError('');
    try {
      const link = window.tronLink;
      if (!link) throw new Error('No TRON wallet found. Install TronLink, then try again.');
      await link.request({ method: 'tron_requestAccounts' });
      const tronWeb = window.tronWeb || link.tronWeb;
      const address = tronWeb?.defaultAddress?.base58;
      if (!address || !tronWeb?.contract) throw new Error('TRON wallet is not ready. Unlock TronLink and try again.');
      const network = tronWeb.fullNode?.host || '';
      if (network && !network.includes('trongrid.io') && !network.includes('tron')) {
        throw new Error('Please connect to TRON Mainnet.');
      }
      const contract = await tronWeb.contract().at(TRON_USDT);
      const raw = await contract.balanceOf(address).call();
      setTron({ address, balance: formatUsdt(raw.toString()) });
    } catch (e) { setError(e.message || 'TRON wallet connection failed.'); }
    finally { setBusy(''); }
  }

  function disconnect(which) {
    if (which === 'eth') setEth(null);
    if (which === 'tron') setTron(null);
  }

  return (
    <section className="dashboard-section scw-section" id="crypto-wallets">
      <div className="section-heading">
        <div><small className="eyebrow">SELF-CUSTODY · USDT</small><h2>Crypto wallets</h2></div>
        <span>Read-only connection</span>
      </div>
      <p className="scw-intro">Connect a wallet to view its USDT balance. Your keys and funds stay in your wallet; InteNegra cannot move or receive these assets through this connection.</p>
      {error && <div className="scw-error" role="alert"><AlertCircle size={16}/>{error}</div>}
      <div className="scw-grid">
        <article className="scw-card">
          <div className="scw-card-top"><span className="scw-network-mark">ETH</span><div><b>Ethereum</b><small>USDT · ERC-20 · Mainnet</small></div></div>
          {eth ? <><div className="scw-balance"><small>Wallet USDT balance</small><strong>{eth.balance} <span>USDT</span></strong></div><code>{eth.address}</code><button className="scw-secondary" onClick={()=>disconnect('eth')}>Disconnect</button></> :
            <button className="scw-connect" disabled={!!busy} onClick={connectEthereum}>{busy === 'eth' ? 'Connecting…' : <><Wallet size={16}/> Connect Ethereum wallet</>}</button>}
          <a href={`https://etherscan.io/token/${ETH_USDT}`} target="_blank" rel="noreferrer">Official token contract <ExternalLink size={12}/></a>
        </article>
        <article className="scw-card">
          <div className="scw-card-top"><span className="scw-network-mark tron">TRX</span><div><b>TRON</b><small>USDT · TRC-20 · Mainnet</small></div></div>
          {tron ? <><div className="scw-balance"><small>Wallet USDT balance</small><strong>{tron.balance} <span>USDT</span></strong></div><code>{tron.address}</code><button className="scw-secondary" onClick={()=>disconnect('tron')}>Disconnect</button></> :
            <button className="scw-connect" disabled={!!busy} onClick={connectTron}>{busy === 'tron' ? 'Connecting…' : <><Wallet size={16}/> Connect TRON wallet</>}</button>}
          <a href={`https://tronscan.org/#/contract/${TRON_USDT}`} target="_blank" rel="noreferrer">Official token contract <ExternalLink size={12}/></a>
        </article>
      </div>
      <div className="scw-notice"><ShieldCheck size={16}/><span>Read-only balance display. No transfer, approval, signing, seed phrase or private-key request is made. Balances are fetched from public blockchain RPC services and are not funds held by InteNegra.</span></div>
    </section>
  );
}

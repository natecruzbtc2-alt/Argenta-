import React, { useEffect, useState } from 'react';
import { Wallet, ExternalLink, ShieldCheck, AlertCircle, BadgeCheck, LoaderCircle } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, walletFunctions } from '../lib/firebase';
import './self-custody-wallets.css';

const ETH_USDT = '0xdAC17F958D2ee523a2206206994597C13D831ec7';
const TRON_USDT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const ETH_RPC = 'https://ethereum-rpc.publicnode.com';
// Keep ownership verification disabled until its trusted Firebase Functions backend is deployed.
const WALLET_VERIFICATION_ENABLED = import.meta.env.VITE_WALLET_VERIFICATION_ENABLED === 'true';

function formatUsdt(raw) {
  const value = BigInt(raw || '0');
  const whole = value / 1000000n;
  const fraction = (value % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}
function encodeAddress(address) {
  return address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
}
function toHexMessage(message) {
  return '0x' + Array.from(new TextEncoder().encode(message), byte => byte.toString(16).padStart(2, '0')).join('');
}

export default function SelfCustodyWallets() {
  const [eth, setEth] = useState(null);
  const [tron, setTron] = useState(null);
  const [verified, setVerified] = useState({ ethereum: null, tron: null });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    async function loadVerified() {
      const uid = auth?.currentUser?.uid;
      if (!uid || !db) return;
      try {
        const [ethDoc, tronDoc] = await Promise.all([
          getDoc(doc(db, 'walletLinks', `${uid}_ethereum`)),
          getDoc(doc(db, 'walletLinks', `${uid}_tron`))
        ]);
        if (alive) setVerified({
          ethereum: ethDoc.exists() ? ethDoc.data() : null,
          tron: tronDoc.exists() ? tronDoc.data() : null
        });
      } catch { if (alive) setError('Could not load your saved wallet verification status.'); }
    }
    loadVerified();
    return () => { alive = false; };
  }, []);

  async function readEthereum(address) {
    const response = await fetch(ETH_RPC, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: ETH_USDT, data: '0x70a08231' + encodeAddress(address) }, 'latest'] })
    });
    const payload = await response.json();
    if (!response.ok || payload.error || !payload.result) throw new Error('Could not read USDT balance from Ethereum.');
    return formatUsdt(BigInt(payload.result).toString());
  }

  async function connectEthereum() {
    setBusy('eth'); setError(''); setNotice('');
    try {
      const provider = window.ethereum;
      if (!provider) throw new Error('No injected Ethereum wallet found. Install MetaMask or another EVM wallet.');
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      const address = accounts?.[0];
      if (!address) throw new Error('No Ethereum account was returned.');
      const chainId = await provider.request({ method: 'eth_chainId' });
      if (chainId !== '0x1') throw new Error('Please switch your wallet to Ethereum Mainnet, then connect again.');
      setEth({ address, balance: await readEthereum(address) });
    } catch (e) { setError(e.message || 'Ethereum wallet connection failed.'); }
    finally { setBusy(''); }
  }

  async function connectTron() {
    setBusy('tron'); setError(''); setNotice('');
    try {
      const link = window.tronLink;
      if (!link) throw new Error('No TRON wallet found. Install TronLink, then try again.');
      await link.request({ method: 'tron_requestAccounts' });
      const tronWeb = window.tronWeb || link.tronWeb;
      const address = tronWeb?.defaultAddress?.base58;
      if (!address || !tronWeb?.contract) throw new Error('TRON wallet is not ready. Unlock TronLink and try again.');
      const network = String(tronWeb.fullNode?.host || '').toLowerCase();
      if (!network || /shasta|nile|testnet|devnet/.test(network) || (!network.includes('trongrid.io') && !network.includes('tron'))) {
        throw new Error('Please connect to TRON Mainnet. Testnet wallets are not supported.');
      }
      const contract = await tronWeb.contract().at(TRON_USDT);
      const raw = await contract.balanceOf(address).call();
      setTron({ address, balance: formatUsdt(raw.toString()) });
    } catch (e) { setError(e.message || 'TRON wallet connection failed.'); }
    finally { setBusy(''); }
  }

  async function verifyWallet(chain) {
    if (!WALLET_VERIFICATION_ENABLED) {
      setError('Wallet ownership verification is unavailable because its trusted verification service is not deployed. Connecting a wallet or reading a public balance does not verify ownership.');
      return;
    }
    const wallet = chain === 'ethereum' ? eth : tron;
    if (!wallet || !walletFunctions) { setError('Wallet verification is not configured.'); return; }
    setBusy(`verify-${chain}`); setError(''); setNotice('');
    try {
      const createChallenge = httpsCallable(walletFunctions, 'createWalletVerificationChallenge');
      const verifyOwnership = httpsCallable(walletFunctions, 'verifyWalletOwnership');
      const challengeResult = await createChallenge({ chain, address: wallet.address });
      const { challengeId, message } = challengeResult.data;
      let signature;
      if (chain === 'ethereum') {
        const provider = window.ethereum;
        signature = await provider.request({ method: 'personal_sign', params: [toHexMessage(message), wallet.address] });
      } else {
        const tronWeb = window.tronWeb || window.tronLink?.tronWeb;
        if (!tronWeb?.trx?.signMessageV2) throw new Error('Your TronLink version does not support readable message signing. Update TronLink and try again.');
        signature = await tronWeb.trx.signMessageV2(message);
      }
      const result = await verifyOwnership({ challengeId, signature });
      setVerified(current => ({ ...current, [chain]: result.data.wallet }));
      setNotice(`${chain === 'ethereum' ? 'Ethereum' : 'TRON'} wallet ownership verified. No transaction was sent.`);
    } catch (e) {
      setError(e?.message || (typeof e === 'string' ? e : 'Wallet verification failed.'));
    } finally { setBusy(''); }
  }

  function disconnect(which) {
    if (which === 'eth') setEth(null);
    if (which === 'tron') setTron(null);
  }

  function verificationStatus(chain, address) {
    const record = verified[chain];
    return record && record.address?.toLowerCase() === address?.toLowerCase();
  }

  return (
    <section className="dashboard-section scw-section" id="crypto-wallets">
      <div className="section-heading">
        <div><small className="eyebrow">SELF-CUSTODY · USDT</small><h2>Crypto wallets</h2></div>
        <span>{WALLET_VERIFICATION_ENABLED ? 'Wallet ownership checks' : 'Read-only connection · verification pending'}</span>
      </div>
      <p className="scw-intro">Connect a self-custody wallet to read its public USDT balance. Your keys and funds stay in your wallet. A public balance read does not verify wallet ownership or move funds.</p>
      {!WALLET_VERIFICATION_ENABLED && <div className="scw-notice" role="status"><AlertCircle size={16}/><span>Ownership verification is temporarily disabled until the trusted verification backend is deployed. No ownership claim will be recorded from this screen.</span></div>}
      {error && <div className="scw-error" role="alert"><AlertCircle size={16}/>{error}</div>}
      {notice && <div className="scw-success" role="status"><BadgeCheck size={16}/>{notice}</div>}
      <div className="scw-grid">
        <article className="scw-card">
          <div className="scw-card-top"><span className="scw-network-mark">ETH</span><div><b>Ethereum</b><small>USDT · ERC-20 · Mainnet</small></div></div>
          {eth ? <>
            <div className="scw-balance"><small>Wallet USDT balance</small><strong>{eth.balance} <span>USDT</span></strong></div>
            <code>{eth.address}</code>
            {verificationStatus('ethereum', eth.address) ? <div className="scw-verified"><BadgeCheck size={15}/> Ownership verified</div> : <button className="scw-verify" disabled={!!busy || !WALLET_VERIFICATION_ENABLED} onClick={()=>verifyWallet('ethereum')}>{!WALLET_VERIFICATION_ENABLED ? 'Verification service unavailable' : busy === 'verify-ethereum' ? <><LoaderCircle size={15}/> Waiting for verification…</> : <><ShieldCheck size={15}/> Verify wallet ownership</>}</button>}
            <button className="scw-secondary" onClick={()=>disconnect('eth')}>Disconnect</button>
          </> : <button className="scw-connect" disabled={!!busy} onClick={connectEthereum}>{busy === 'eth' ? 'Connecting…' : <><Wallet size={16}/> Connect Ethereum wallet</>}</button>}
          <a href={`https://etherscan.io/token/${ETH_USDT}`} target="_blank" rel="noreferrer">Official token contract <ExternalLink size={12}/></a>
        </article>
        <article className="scw-card">
          <div className="scw-card-top"><span className="scw-network-mark tron">TRX</span><div><b>TRON</b><small>USDT · TRC-20 · Mainnet</small></div></div>
          {tron ? <>
            <div className="scw-balance"><small>Wallet USDT balance</small><strong>{tron.balance} <span>USDT</span></strong></div>
            <code>{tron.address}</code>
            {verificationStatus('tron', tron.address) ? <div className="scw-verified"><BadgeCheck size={15}/> Ownership verified</div> : <button className="scw-verify" disabled={!!busy || !WALLET_VERIFICATION_ENABLED} onClick={()=>verifyWallet('tron')}>{!WALLET_VERIFICATION_ENABLED ? 'Verification service unavailable' : busy === 'verify-tron' ? <><LoaderCircle size={15}/> Waiting for verification…</> : <><ShieldCheck size={15}/> Verify wallet ownership</>}</button>}
            <button className="scw-secondary" onClick={()=>disconnect('tron')}>Disconnect</button>
          </> : <button className="scw-connect" disabled={!!busy} onClick={connectTron}>{busy === 'tron' ? 'Connecting…' : <><Wallet size={16}/> Connect TRON wallet</>}</button>}
          <a href={`https://tronscan.org/#/contract/${TRON_USDT}`} target="_blank" rel="noreferrer">Official token contract <ExternalLink size={12}/></a>
        </article>
      </div>
      <div className="scw-notice"><ShieldCheck size={16}/><span>Only a server-verified signature marks a wallet as owned by your account. InteNegra never asks for seed phrases or private keys. Verification does not transfer funds, create a deposit address, or make wallet assets available to InteNegra.</span></div>
    </section>
  );
}

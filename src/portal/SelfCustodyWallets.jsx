import React, { useEffect, useState } from 'react';
import { Wallet, ExternalLink, ShieldCheck, AlertCircle, BadgeCheck, LoaderCircle } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, walletFunctions } from '../lib/firebase';
import './self-custody-wallets.css';

const ETH_USDT = '0xdAC17F958D2ee523a2206206994597C13D831ec7';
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

function getWalletConnectionError(error, walletName) {
  const message = String(error?.message || '');
  if (error?.code === -32002 || /already pending|request.*pending/i.test(message)) {
    return `A ${walletName} connection request is already open. Open your wallet and approve or reject that request. Once it closes, you can press Connect again. There is no retry limit.`;
  }
  if (error?.code === 4001 || /user rejected|user denied/i.test(message)) {
    return `You cancelled the ${walletName} connection. You can try again whenever you are ready; there is no retry limit.`;
  }
  return message || `${walletName} connection failed. You can try again.`;
}

function matchesWalletProvider(provider, info, walletType) {
  const name = String(info?.name || '').toLowerCase();
  const rdns = String(info?.rdns || '').toLowerCase();

  if (walletType === 'metamask') {
    return (provider?.isMetaMask && !provider?.isTrust && !provider?.isTrustWallet)
      || rdns === 'io.metamask'
      || name.includes('metamask');
  }
  if (walletType === 'trustwallet') {
    return provider?.isTrust === true
      || provider?.isTrustWallet === true
      || rdns === 'com.trustwallet.app'
      || name.includes('trust wallet');
  }
  return false;
}

async function findWalletProvider(walletType) {
  const injected = window.ethereum;
  const providers = Array.isArray(injected?.providers)
    ? injected.providers
    : injected ? [injected] : [];

  const direct = providers.find(provider => matchesWalletProvider(provider, null, walletType));
  if (direct) return direct;

  if (walletType === 'trustwallet' && window.trustwallet?.ethereum) {
    return window.trustwallet.ethereum;
  }

  // Support wallets that announce themselves through the EIP-6963 multi-wallet standard.
  if (typeof window.addEventListener !== 'function' || typeof window.dispatchEvent !== 'function') {
    return null;
  }

  return new Promise(resolve => {
    let settled = false;
    const finish = provider => {
      if (settled) return;
      settled = true;
      window.removeEventListener('eip6963:announceProvider', onAnnounce);
      window.clearTimeout(timeoutId);
      resolve(provider || null);
    };
    const onAnnounce = event => {
      const detail = event.detail || {};
      if (detail.provider && matchesWalletProvider(detail.provider, detail.info, walletType)) {
        finish(detail.provider);
      }
    };
    window.addEventListener('eip6963:announceProvider', onAnnounce);
    const timeoutId = window.setTimeout(() => finish(null), 700);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
  });
}

export default function SelfCustodyWallets() {
  const [wallet, setWallet] = useState(null);
  const [verified, setVerified] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    async function loadVerified() {
      const uid = auth?.currentUser?.uid;
      if (!uid || !db) return;
      try {
        const walletDoc = await getDoc(doc(db, 'walletLinks', `${uid}_ethereum`));
        if (alive) setVerified(walletDoc.exists() ? walletDoc.data() : null);
      } catch {
        if (alive) setError('Could not load your saved wallet verification status.');
      }
    }
    loadVerified();
    return () => { alive = false; };
  }, []);

  async function readEthereum(address) {
    const response = await fetch(ETH_RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_call',
        params: [{ to: ETH_USDT, data: '0x70a08231' + encodeAddress(address) }, 'latest']
      })
    });
    const payload = await response.json();
    if (!response.ok || payload.error || !payload.result) {
      throw new Error('Could not read USDT balance from Ethereum Mainnet.');
    }
    return formatUsdt(BigInt(payload.result).toString());
  }

  async function connectWallet(walletType) {
    const walletName = walletType === 'metamask' ? 'MetaMask' : 'Trust Wallet';
    setBusy(walletType);
    setError('');
    setNotice('');
    try {
      const provider = await findWalletProvider(walletType);
      if (!provider) {
        throw new Error(`${walletName} is installed but was not exposed to this page. Check that the extension is enabled for this website, then refresh the page and try again. If you have multiple wallet extensions, make sure ${walletName} is enabled in your browser.`);
      }
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      const address = accounts?.[0];
      if (!address) throw new Error('No wallet account was returned.');

      const chainId = await provider.request({ method: 'eth_chainId' });
      if (chainId !== '0x1') {
        throw new Error('Please switch your wallet to Ethereum Mainnet. The app will detect the network automatically.');
      }

      const balance = await readEthereum(address);
      setWallet({ type: walletType, name: walletName, address, balance, provider });
    } catch (e) {
      setError(getWalletConnectionError(e, walletName));
    } finally {
      setBusy('');
    }
  }

  async function verifyWallet() {
    if (!WALLET_VERIFICATION_ENABLED) {
      setError('Wallet ownership verification is unavailable because its trusted verification service is not deployed. Connecting a wallet or reading a public balance does not verify ownership.');
      return;
    }
    if (!wallet || !walletFunctions) {
      setError('Wallet verification is not configured.');
      return;
    }
    setBusy('verify');
    setError('');
    setNotice('');
    try {
      const createChallenge = httpsCallable(walletFunctions, 'createWalletVerificationChallenge');
      const verifyOwnership = httpsCallable(walletFunctions, 'verifyWalletOwnership');
      const challengeResult = await createChallenge({ chain: 'ethereum', address: wallet.address });
      const { challengeId, message } = challengeResult.data;
      const signature = await wallet.provider.request({
        method: 'personal_sign',
        params: [toHexMessage(message), wallet.address]
      });
      const result = await verifyOwnership({ challengeId, signature });
      setVerified(result.data.wallet);
      setNotice('Wallet ownership verified. No transaction was sent.');
    } catch (e) {
      setError(e?.message || (typeof e === 'string' ? e : 'Wallet verification failed.'));
    } finally {
      setBusy('');
    }
  }

  const isVerified = Boolean(
    verified && wallet && verified.address?.toLowerCase() === wallet.address.toLowerCase()
  );

  return (
    <section className="dashboard-section scw-section" id="crypto-wallets">
      <div className="section-heading">
        <div><small className="eyebrow">SELF-CUSTODY · USDT</small><h2>Crypto wallet</h2></div>
        <span>{WALLET_VERIFICATION_ENABLED ? 'Wallet ownership checks' : 'Read-only connection · verification pending'}</span>
      </div>
      <p className="scw-intro">
        Connect with MetaMask or Trust Wallet. The app detects the wallet provider automatically and reads its public USDT balance on Ethereum Mainnet. Your keys and funds stay in your wallet.
      </p>
      {!WALLET_VERIFICATION_ENABLED && (
        <div className="scw-notice" role="status">
          <AlertCircle size={16}/>
          <span>Ownership verification is temporarily disabled until the trusted verification backend is deployed. No ownership claim will be recorded from this screen.</span>
        </div>
      )}
      {error && <div className="scw-error" role="alert"><AlertCircle size={16}/>{error}</div>}
      {notice && <div className="scw-success" role="status"><BadgeCheck size={16}/>{notice}</div>}

      {!wallet ? (
        <div className="scw-provider-grid">
          <button className="scw-provider" disabled={!!busy} onClick={() => connectWallet('metamask')}>
            <span className="scw-provider-mark metamask">M</span>
            <span className="scw-provider-copy">
              <b>{busy === 'metamask' ? 'Connecting MetaMask…' : 'MetaMask'}</b>
              <small>Connect your MetaMask wallet</small>
            </span>
            {busy === 'metamask' ? <LoaderCircle size={18}/> : <Wallet size={18}/>}
          </button>
          <button className="scw-provider" disabled={!!busy} onClick={() => connectWallet('trustwallet')}>
            <span className="scw-provider-mark trustwallet">T</span>
            <span className="scw-provider-copy">
              <b>{busy === 'trustwallet' ? 'Connecting Trust Wallet…' : 'Trust Wallet'}</b>
              <small>Connect your Trust Wallet</small>
            </span>
            {busy === 'trustwallet' ? <LoaderCircle size={18}/> : <Wallet size={18}/>}
          </button>
        </div>
      ) : (
        <article className="scw-card scw-connected-card">
          <div className="scw-card-top">
            <span className={`scw-provider-mark ${wallet.type}`}>{wallet.type === 'metamask' ? 'M' : 'T'}</span>
            <div><b>{wallet.name} connected</b><small>USDT · Ethereum Mainnet</small></div>
          </div>
          <div className="scw-balance">
            <small>Public wallet USDT balance</small>
            <strong>{wallet.balance} <span>USDT</span></strong>
          </div>
          <code>{wallet.address}</code>
          {isVerified ? (
            <div className="scw-verified"><BadgeCheck size={15}/> Ownership verified</div>
          ) : (
            <button className="scw-verify" disabled={!!busy || !WALLET_VERIFICATION_ENABLED} onClick={verifyWallet}>
              {!WALLET_VERIFICATION_ENABLED
                ? 'Verification service unavailable'
                : busy === 'verify'
                  ? <><LoaderCircle size={15}/> Waiting for verification…</>
                  : <><ShieldCheck size={15}/> Verify wallet ownership</>}
            </button>
          )}
          <button className="scw-secondary" onClick={() => setWallet(null)}>Disconnect</button>
          <a href={`https://etherscan.io/token/${ETH_USDT}`} target="_blank" rel="noreferrer">
            Official USDT token contract <ExternalLink size={12}/>
          </a>
        </article>
      )}

      <div className="scw-notice">
        <ShieldCheck size={16}/>
        <span>Only a server-verified signature marks a wallet as owned by your account. InteNegra never asks for seed phrases or private keys. A public balance read does not verify ownership, transfer funds, or make wallet assets available to InteNegra.</span>
      </div>
    </section>
  );
}

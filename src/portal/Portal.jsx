import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import AdminConsole from './AdminConsole';
import { ShieldCheck, ArrowRight, LogOut, Wallet, CreditCard, ArrowUpRight, AlertCircle, Building2, ArrowDownToLine, Eye } from 'lucide-react';
import './portal.css';
import '../brand-system.css';

export default function Portal() {
  const [session,setSession]=useState(null),[sessionLoading,setSessionLoading]=useState(true),[mode,setMode]=useState('signin');
  const [currentPath,setCurrentPath]=useState(window.location.pathname);
  const routeKey=currentPath.replace(/^\/app\/?/,'').split('/')[0]||'dashboard';
  const routeSections={dashboard:'overview',accounts:'accounts',payments:'payments',cards:'cards',withdrawals:'withdrawals','crypto-wallet':'crypto-wallet','buy-sell-crypto':'buy-sell-crypto','crypto-transfers':'crypto-transfers',transactions:'transactions',profile:'profile-settings',security:'security',support:'support'};
  const activeSection=routeSections[routeKey]||'overview';
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[profileBusy,setProfileBusy]=useState(false),[profileMessage,setProfileMessage]=useState('');
  const [profile,setProfile]=useState(null),[accounts,setAccounts]=useState([]),[payments,setPayments]=useState([]),[transactions,setTransactions]=useState([]),[isAdmin,setIsAdmin]=useState(false),[cardPanel,setCardPanel]=useState(''),[showCardNumber,setShowCardNumber]=useState(false);

  useEffect(() => {
    const syncPath = () => setCurrentPath(window.location.pathname);
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  useEffect(() => {
    let alive = true;
    api.me()
      .then(({ user }) => {
        if (!alive) return;
        setSession(user || null);
        setIsAdmin(Boolean(user?.isAdmin));
      })
      .catch(() => {
        if (!alive) return;
        setSession(null);
        setIsAdmin(false);
      })
      .finally(() => {
        if (alive) setSessionLoading(false);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    (async () => {
      try {
        const [profileResult, accountResult, transactionResult] = await Promise.all([
          api.profile(),
          api.accounts(),
          api.transactions(),
        ]);
        if (!alive) return;
        setProfile(profileResult.profile || null);
        setAccounts(accountResult.accounts || []);
        setTransactions(transactionResult.transactions || []);
        // Payment requests remain unavailable until their authenticated API is implemented.
        setPayments([]);
      } catch (error) {
        if (alive) setMessage(error.message);
      }
    })();
    return () => { alive = false; };
  }, [session]);

  function handlePortalNavigation(event) {
    const link = event.target.closest?.('a');
    if (!link || link.target || link.hasAttribute('download')) return;

    const url = new URL(link.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/app/')) return;

    event.preventDefault();
    if (url.pathname === window.location.pathname) return;

    window.history.pushState({}, '', url.pathname + url.search + url.hash);
    setCurrentPath(url.pathname);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function logout() {
    setBusy(true);
    try {
      await api.logout();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSession(null);
      setIsAdmin(false);
      setBusy(false);
    }
  }

  async function authSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      if (mode === 'signup') {
        await api.register({ email, password, preferredName: name });
        await api.logout();
        setMessage('Account created. Email verification has not yet been configured. Account approval is a separate process.');
        setMode('signin');
      } else {
        const { user } = await api.login({ email, password });
        setSession(user);
        setIsAdmin(Boolean(user?.isAdmin));
      }
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setProfileBusy(true);
    setProfileMessage('');
    try {
      const form = new FormData(event.currentTarget);
      const changes = { preferredName: String(form.get('preferredName') || '').trim() };
      const legalName = String(form.get('legalName') || '').trim();
      const countryCode = String(form.get('countryCode') || '').trim().toUpperCase();
      if (legalName) changes.legalName = legalName;
      if (countryCode) changes.countryCode = countryCode;
      await api.updateProfile(changes);
      const result = await api.profile();
      setProfile(result.profile || null);
      setProfileMessage('Your profile details have been saved.');
    } catch (error) {
      setProfileMessage(error.message || 'We could not save your profile. Please try again.');
    } finally {
      setProfileBusy(false);
    }
  }

  async function onboarding(event) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const form = new FormData(event.currentTarget);
      const countryCode = form.get('country');
      const legalName = form.get('legal_name');
      const customerType = form.get('type');
      await api.onboarding({ countryCode, legalName, customerType });
      const result = await api.profile();
      setProfile(result.profile || null);
      setMessage('Application submitted for review. This does not open an account or activate funds.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  if (sessionLoading) return <main className="bank-portal bank-auth-page" aria-live="polite"><p>Restoring your secure session…</p></main>;
  if (session && isAdmin) return <AdminConsole onExit={logout} />;
  if(!session)return <main className="bank-portal bank-auth-page"><div className="service-status-banner" role="note"><ShieldCheck size={14}/><span><b>ACCOUNT STATUS</b> · Virtual card issuance and live payment services are not yet available.</span></div><header className="portal-header"><a className="portal-brand" href="/">INTENEGRA<span></span></a><span className="secure-label"><ShieldCheck size={14}/> SECURE CUSTOMER ACCESS</span></header><section className="auth-layout"><div className="auth-story"><small className="eyebrow">YOUR FINANCES, IN ONE PLACE</small><h1>Banking that<br/><em>moves with you.</em></h1><p>A clearer view of your accounts, cards and everyday money—built around you.</p><div className="auth-points"><span><ShieldCheck size={16}/> Protected sign-in</span><span><CreditCard size={16}/> Virtual card dashboard</span></div><div className="auth-card-art"><div className="auth-card-top"><b>INTENEGRA</b><span>PREMIUM</span></div><div className="auth-card-chip"/><div className="auth-card-bottom"><span>YOUR FINANCIAL WORLD</span><b>IN CONTROL.</b></div></div></div><form className="auth-panel" onSubmit={authSubmit}><small className="panel-kicker">{mode==='signin'?'WELCOME BACK':'GET STARTED'}</small><h2>{mode==='signin'?'Sign in':'Create your access'}</h2><p className="form-intro">{mode==='signin'?'Continue to your personal banking overview.':'Set up your secure customer access.'}</p><p className="auth-divider"><span>Email sign-in is currently supported</span></p><p className="auth-divider"><span>or continue with email</span></p>{mode==='signup'&&<label>Preferred name<input required value={name} onChange={e=>setName(e.target.value)}/></label>}<label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"/></label><label>Password<input type="password" required minLength="12" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='signin'?'current-password':'new-password'} placeholder="At least 12 characters"/></label>{message&&<p className="bank-message">{message}</p>}<button className="primary-action" disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in securely':'Create account'} <ArrowRight size={17}/></button><p className="switch-mode">{mode==='signin'?'New to InteNegra?':'Already registered?'} <a href="#" onClick={e=>{e.preventDefault();setMode(mode==='signin'?'signup':'signin');setMessage('')}}>{mode==='signin'?'Create access':'Sign in'}</a></p><small className="form-disclaimer">Registration does not constitute approval for a bank account or financial service.</small></form></section><footer className="portal-footer">INTENEGRA · INTENEGRA <span>SECURE CUSTOMER PLATFORM</span></footer></main>;
  return <main className="bank-portal bank-dashboard-page" onClick={handlePortalNavigation}><div className="service-status-banner" role="note"><ShieldCheck size={14}/><span><b>ACCOUNT STATUS</b> · Virtual card issuance and live payment services are not yet available.</span></div><header className="portal-header"><a className="portal-brand" href="/">INTENEGRA<span></span></a><div className="header-actions"><span className="secure-label"><i/> SECURE SESSION</span><span className="user-pill">{session.email}</span><button className="icon-action" onClick={logout}><LogOut size={15}/> Sign out</button></div></header><section className="dashboard-shell"><aside className="dashboard-sidebar"><div className="side-caption">YOUR SPACE</div><a className={activeSection==='overview'?'side-link active':'side-link'} href="/app/dashboard"><Wallet size={17}/> Overview</a><a className={activeSection==='cards'?'side-link active':'side-link'} href="/app/cards"><CreditCard size={17}/> Virtual Card</a><a className={activeSection==='accounts'?'side-link active':'side-link'} href="/app/accounts"><Building2 size={17}/> Accounts</a><a className={activeSection==='payments'?'side-link active':'side-link'} href="/app/payments"><ArrowUpRight size={17}/> Payments</a><a className={activeSection==='withdrawals'?'side-link active':'side-link'} href="/app/withdrawals"><ArrowDownToLine size={17}/> Withdrawals</a><a className={activeSection==='crypto-wallet'?'side-link active':'side-link'} href="/app/crypto-wallet"><Wallet size={17}/> Crypto wallet</a><a className={activeSection==='buy-sell-crypto'?'side-link active':'side-link'} href="/app/buy-sell-crypto"><ArrowUpRight size={17}/> Buy & sell crypto</a><a className={activeSection==='crypto-transfers'?'side-link active':'side-link'} href="/app/crypto-transfers"><ArrowDownToLine size={17}/> Crypto transfers</a><a className={activeSection==='transactions'?'side-link active':'side-link'} href="/app/transactions"><ArrowUpRight size={17}/> Transactions</a><a className={activeSection==='profile-settings'?'side-link active':'side-link'} href="/app/profile"><Building2 size={17}/> Profile & settings</a><a className={activeSection==='security'?'side-link active':'side-link'} href="/app/security"><ShieldCheck size={17}/> Security</a><a className={activeSection==='support'?'side-link active':'side-link'} href="/app/support"><AlertCircle size={17}/> Support</a><div className="sidebar-bottom"><ShieldCheck size={17}/><span><b>Your security matters</b><small>Protected customer access</small></span></div></aside><div className="dashboard-content" id="overview" data-active-section={activeSection}><div className="welcome-row"><div><small className="eyebrow">PERSONAL BANKING</small><h1>Good to see you{profile?.preferredName?', '+profile.preferredName:''}.</h1><p>Here’s your financial overview.</p></div><div className="profile-avatar">{(profile?.preferredName||session.email||'A').slice(0,1).toUpperCase()}</div></div>{message&&<p className="bank-message">{message}</p>}{!profile||profile.onboardingStatus==='not_started'?<form className="onboarding-panel" onSubmit={onboarding}><div className="panel-icon"><ShieldCheck size={21}/></div><small className="eyebrow">FIRST STEP</small><h2>Let’s get your application started.</h2><p>Share a few details so the team can review your application. Identity checks and approval happen separately.</p><div className="onboarding-fields"><label>Full legal name<input name="legal_name" required placeholder="Your full name"/></label><label>Country<select name="country" required defaultValue=""><option value="" disabled>Select country</option>{['BE','NL','FR','DE','IE','ES','IT','PT','AT','LU','GB','CH'].map(c=><option key={c}>{c}</option>)}</select></label><label>Customer type<select name="type"><option value="individual">Personal</option><option value="business">Business</option></select></label></div><button className="primary-action" disabled={busy}>{busy?'Submitting…':'Submit application'} <ArrowRight size={17}/></button></form>:<><div className="overview-metrics"><article><span className="metric-icon"><Wallet size={17}/></span><small>YOUR ACCOUNTS</small><b>{accounts.length}</b><span className="metric-foot">Provisioned accounts</span></article><article><span className="metric-icon"><ShieldCheck size={17}/></span><small>APPLICATION STATUS</small><b className="status-value">{profile.onboardingStatus||'In review'}</b><span className="metric-foot">Customer verification</span></article><article><span className="metric-icon"><ArrowUpRight size={17}/></span><small>TRANSACTIONS</small><b>{transactions.length}</b><span className="metric-foot">Recorded ledger entries</span></article></div><section className="dashboard-section" id="cards"><div className="section-heading"><div><small className="eyebrow">PAYMENT TOOLS</small><h2>Your cards</h2></div><button type="button" className="card-manage-trigger" onClick={()=>setCardPanel('manage')}>Manage cards <ArrowUpRight size={15}/></button></div><div className="cards-grid"><article className="bank-card card-emerald"><div className="bank-card-top"><b>INTENEGRA</b><span>VIRTUAL CARD</span></div><div className="card-chip"/><div className="card-number-row"><div className="card-number" aria-live="polite">{showCardNumber?'CARD NOT ISSUED':'••••  ••••  ••••  ••••'}</div><button type="button" className="card-reveal-button" aria-label={showCardNumber?'Hide card number':'Show card number'} aria-pressed={showCardNumber} onClick={()=>setShowCardNumber(value=>!value)}><Eye size={17}/><span>{showCardNumber?'Hide':'Show'}</span></button></div><div className="bank-card-bottom"><span><small>CARDHOLDER</small><b>{(profile?.legalName||profile?.preferredName||session.preferredName||'YOUR NAME').toUpperCase()}</b></span><span><small>CARD STATUS</small><b>NOT ISSUED</b></span><strong>◉</strong></div></article><div className="card-note card-issuance-note"><span className="card-note-icon"><CreditCard size={20}/></span><b>Your virtual card is not issued yet</b><p>InteNegra has not connected a card issuer. Card details will appear here after an authorised issuer approves and provisions your virtual card.</p><span className="card-note-status">ISSUANCE NOT YET AVAILABLE</span><div className="card-action-row"><button type="button" className="card-detail-trigger" onClick={()=>setCardPanel('details')}>View card details <ArrowUpRight size={15}/></button><button type="button" className="card-manage-secondary" onClick={()=>setCardPanel('manage')}>Manage card</button></div></div></div>{cardPanel&&<div className="card-dialog-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setCardPanel('')}}><section className="card-dialog" role="dialog" aria-modal="true" aria-labelledby="card-dialog-title"><button type="button" className="card-dialog-close" aria-label="Close" onClick={()=>setCardPanel('')}>×</button><small className="eyebrow">INTENEGRA / VIRTUAL CARD</small><h2 id="card-dialog-title">{cardPanel==='details'?'Card details':'Manage your card'}</h2><div className="card-dialog-status"><span className="status-pulse"/> NOT ISSUED</div>{cardPanel==='details'?<><p>No virtual card has been issued to this account yet. The eye control can show or hide this field, but there is no real number, expiry date or security code to reveal until an issuer provisions the card.</p><div className="card-detail-list"><span>Card number <b>{showCardNumber?'Not issued':'••••  ••••  ••••  ••••'}</b></span><span>Expiry date <b>Not available</b></span><span>Security code <b>Not issued</b></span><span>Cardholder <b>{(profile?.legalName||profile?.preferredName||session.email||'Customer')}</b></span></div></>:<><p>Card controls become available after an authorised issuer provisions your virtual card. Nothing has been frozen, blocked or changed.</p><div className="card-control-list"><div><span><b>Freeze card</b><small>Temporarily stop card transactions.</small></span><button type="button" disabled title="Available after card issuance">Unavailable</button></div><div><span><b>Replace card</b><small>Request a replacement from the issuer.</small></span><button type="button" disabled title="Available after card issuance">Unavailable</button></div><div><span><b>Spending limits</b><small>Set card purchase controls.</small></span><button type="button" disabled title="Available after card issuance">Unavailable</button></div></div></>}<button type="button" className="card-dialog-done" onClick={()=>setCardPanel('')}>Close</button></section></div>}</section><section className="dashboard-section" id="accounts"><div className="section-heading"><div><small className="eyebrow">YOUR MONEY</small><h2>Accounts</h2></div><span>{accounts.length} connected</span></div><p className="account-ledger-note">Account balances shown here are not live funds held by a bank.</p><div className="data-panel">{accounts.length?accounts.map(a=><div className="data-row" key={a.id}><span className="data-icon"><Wallet size={17}/></span><div className="data-main"><b>{a.accountType==='demo_balance'?'Account':(a.accountType||'Account')}</b><small>Reference: {a.accountReference||'Unavailable'}</small><small>{a.isRealFunds?'Provider-confirmed funds':'Simulated ledger · not real funds'} · {a.ledgerMode||'mode unavailable'}</small><small>{a.createdAt?`Opened ${new Date(a.createdAt).toLocaleDateString()}`:'Opening date unavailable'}</small></div><span className="data-meta">{(Number(a.balanceMinor||0)/100).toFixed(2)} {a.currency||'EUR'}</span><span className="status-tag">{a.status||'Pending'}</span></div>):<div className="empty-state"><Wallet size={22}/><b>No accounts yet</b><p>Accounts will appear here once they have been provisioned and approved.</p></div>}</div></section><section className="dashboard-section" id="payments"><div className="section-heading"><div><small className="eyebrow">ACTIVITY</small><h2>Payment requests</h2></div><span>Latest activity</span></div><div className="data-panel">{payments.length?payments.map(t=><div className="data-row" key={t.id}><span className="data-icon"><ArrowUpRight size={17}/></span><div className="data-main"><b>{t.beneficiaryName||'Payment request'}</b><small>Payment request</small></div><span className="data-meta">{(Number(t.amountMinor||0)/100).toFixed(2)} {t.currency||''}</span><span className="status-tag">{t.status||'Pending'}</span></div>):<div className="empty-state"><ArrowUpRight size={22}/><b>No payment requests</b><p>Payment activity will appear here when a request is created.</p></div>}</div></section></>}<section className="dashboard-section" id="withdrawals"><div className="data-panel"><div className="empty-state"><Wallet size={22}/><b>Withdrawal requests are being connected</b><p>This feature will be enabled after its authenticated Hetzner API routes and administrator review workflow are complete. No withdrawal or transfer is currently being processed.</p></div></div></section>
<section className="dashboard-section" id="crypto-wallet"><div className="section-heading"><div><small className="eyebrow">NON-CUSTODIAL ACCESS</small><h2>Crypto wallet</h2></div><span>Integration pending</span></div><div className="data-panel"><div className="empty-state"><Wallet size={22}/><b>Wallet connection is being migrated</b><p>Wallet connectivity will remain non-custodial. InteNegra will not request or store seed phrases or private keys. Mainnet deposits and withdrawals remain disabled until the required controls are implemented and verified.</p></div></div></section>
<section className="dashboard-section" id="buy-sell-crypto"><div className="section-heading"><div><small className="eyebrow">CRYPTO MARKETS</small><h2>Buy & sell crypto</h2></div><span>Not yet enabled</span></div><div className="data-panel"><div className="empty-state"><Wallet size={22}/><b>Wallet-native trading only</b><p>Buy, sell and swap using the features inside MetaMask or Trust Wallet. InteNegra does not operate an exchange or fiat on/off-ramp. Review any third-party wallet service terms and fees in your wallet before proceeding.</p></div></div></section>
<section className="dashboard-section" id="crypto-transfers"><div className="section-heading"><div><small className="eyebrow">ON-CHAIN MOVEMENT</small><h2>Crypto deposits & withdrawals</h2></div><span>Not yet enabled</span></div><div className="data-panel"><div className="empty-state"><ArrowDownToLine size={22}/><b>Receive to your connected wallet · Send with wallet approval</b><p>Your receive address is the public address shown by your connected wallet on the selected network. Sending is initiated and signed in MetaMask or Trust Wallet. Always verify the network and address; sending to the wrong network may permanently lose funds.</p></div></div></section>
<section className="dashboard-section" id="transactions"><div className="section-heading"><div><small className="eyebrow">ACTIVITY</small><h2>Transactions</h2></div><span>{transactions.length} recorded</span></div><div className="data-panel">{transactions.length?transactions.map(t=><div className="data-row" key={t.id}><span className="data-icon"><ArrowUpRight size={17}/></span><div className="data-main"><b>{t.description||t.type||'Ledger transaction'}</b><small>{t.type||'Account activity'} · {t.createdAt?new Date(t.createdAt).toLocaleString():'Date unavailable'}</small><small>{t.isRealFunds?'Provider-confirmed':'Simulated ledger · not real funds'}</small></div><span className="data-meta">{t.direction==='credit'?'+':'−'}{(Math.abs(Number(t.amountMinor||0))/100).toFixed(2)} {t.currency||''}</span><span className="status-tag">{t.direction||'recorded'}</span></div>):<div className="empty-state"><ArrowUpRight size={22}/><b>No ledger entries yet</b><p>Transactions will appear here when recorded in your account ledger. Simulated entries are clearly identified and are not real funds.</p></div>}</div></section>
<section className="dashboard-section" id="profile-settings"><div className="section-heading"><div><small className="eyebrow">YOUR DETAILS</small><h2>Profile & settings</h2></div><span>Update your personal details</span></div><div className="data-panel"><div className="data-row"><span className="data-main"><b>{profile?.preferredName||profile?.legalName||'Customer profile'}</b><small>{session.email}</small></span><span className="status-tag">Signed in</span></div><div className="data-row"><span className="data-main"><b>Application status</b><small>Customer verification workflow</small></span><span className="status-tag">{profile?.onboardingStatus||'Not started'}</span></div><form key={`${profile?.id||'profile'}-${profile?.preferredName||''}-${profile?.legalName||''}-${profile?.countryCode||''}`} className="onboarding-panel" onSubmit={saveProfile}><small className="eyebrow">PERSONAL INFORMATION</small><div className="onboarding-fields"><label>Preferred name<input name="preferredName" type="text" maxLength={80} defaultValue={profile?.preferredName||''} autoComplete="nickname"/></label><label>Full legal name<input name="legalName" type="text" maxLength={160} defaultValue={profile?.legalName||''} autoComplete="name"/></label><label>Country code<input name="countryCode" type="text" minLength={2} maxLength={2} pattern="[A-Za-z]{2}" title="Enter a two-letter country code, such as GB or DE" defaultValue={profile?.countryCode||''} autoComplete="country"/></label></div><p className="form-disclaimer">Your sign-in email is shown above and cannot be changed here. Identity and account approval decisions remain separate from profile edits.</p>{profileMessage&&<p className="bank-message" role="status">{profileMessage}</p>}<button className="primary-action" type="submit" disabled={profileBusy}>{profileBusy?'Saving…':'Save profile changes'} <ArrowRight size={17}/></button></form></div></section>
<section className="dashboard-section" id="security"><div className="section-heading"><div><small className="eyebrow">PROTECTION</small><h2>Security</h2></div></div><div className="data-panel"><div className="empty-state"><ShieldCheck size={22}/><b>Secure account access</b><p>Authentication is provided by the InteNegra API on Hetzner. Multi-factor authentication and security-event history remain part of the security implementation.</p></div></div></section>
<section className="dashboard-section" id="support"><div className="section-heading"><div><small className="eyebrow">HELP & ASSISTANCE</small><h2>Support</h2></div></div><div className="data-panel"><div className="empty-state"><AlertCircle size={22}/><b>InteNegra customer support</b><p>Use the public Contact & Support page for current enquiry information. A dedicated authenticated support workflow is part of the platform build.</p><a href="/contact">Contact InteNegra →</a></div></div></section></div></section><footer className="portal-footer">INTENEGRA · INTENEGRA <span>Customer portal · Financial services subject to authorisation and operational controls.</span></footer></main>;
}

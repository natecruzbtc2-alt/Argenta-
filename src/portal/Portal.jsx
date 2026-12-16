import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendEmailVerification, reload, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, addDoc, query, where, limit, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import { ShieldCheck, ArrowRight, LogOut, Wallet, CreditCard, ArrowUpRight, AlertCircle, Building2, ArrowDownToLine, Eye } from 'lucide-react';
import './portal.css';
import '../brand-system.css';
import AdminPanel from './AdminPanel';
import WithdrawalPanel from './WithdrawalPanel';
import CryptoZone from '../crypto/CryptoZone.jsx';
import SupportPanel from './SupportPanel.jsx';

export default function Portal() {
  const [session,setSession]=useState(null),[mode,setMode]=useState('signin');
  const [authReady,setAuthReady]=useState(false),[roleCheckReady,setRoleCheckReady]=useState(false);
  const [currentPath,setCurrentPath]=useState(()=>window.location.pathname);
  const routeKey=currentPath.replace(/^\/app\/?/,'').split('/')[0]||'dashboard';
  const routeSections={dashboard:'overview',accounts:'accounts',payments:'payments',cards:'cards',withdrawals:'withdrawals','crypto-wallet':'crypto-wallet','buy-sell-crypto':'buy-sell-crypto','crypto-transfers':'crypto-transfers',transactions:'transactions',profile:'profile-settings',security:'security',support:'support'};
  const activeSection=routeSections[routeKey]||'overview';
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[verificationNotice,setVerificationNotice]=useState('');
  const [profile,setProfile]=useState(null),[accounts,setAccounts]=useState([]),[payments,setPayments]=useState([]),[isAdmin,setIsAdmin]=useState(false),[cardPanel,setCardPanel]=useState(''),[showCardNumber,setShowCardNumber]=useState(false);

  useEffect(()=>{
    if(!auth){setAuthReady(true);return;}
    let active=true;
    let unsubscribe=()=>{};
    (async()=>{
      // Do not expose the signed-out screen until Firebase has restored persisted auth.
      try {
        if(typeof auth.authStateReady==='function') await auth.authStateReady();
      } catch {}
      if(!active)return;
      setSession(auth.currentUser||null);
      unsubscribe=onAuthStateChanged(auth,user=>{
        if(!active)return;
        setSession(user||null);
        setIsAdmin(false);
        setRoleCheckReady(!user);
        setAuthReady(true);
      });
    })();
    return()=>{active=false;unsubscribe();};
  },[]);
  useEffect(()=>{
    const syncPath=()=>setCurrentPath(window.location.pathname);
    window.addEventListener('popstate',syncPath);
    return()=>window.removeEventListener('popstate',syncPath);
  },[]);
  function handlePortalNavigation(event){
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const anchor=event.target.closest?.('a[href]');
    if(!anchor||anchor.target==='_blank'||anchor.hasAttribute('download'))return;
    const next=new URL(anchor.href,window.location.origin);
    if(next.origin!==window.location.origin||!next.pathname.startsWith('/app'))return;
    event.preventDefault();
    if(next.pathname!==window.location.pathname||next.search!==window.location.search){
      window.history.pushState({},'',next.pathname+next.search+next.hash);
      setCurrentPath(next.pathname);
    }
  }
  useEffect(()=>{if(!session||!db)return;let alive=true;setRoleCheckReady(false);(async()=>{
    // Check the administrator allowlist independently of all customer-data reads.
    try {
      const admin=await getDoc(doc(db,'adminUsers',session.uid));
      if(!alive)return;
      const enabled=admin.exists() && admin.data().enabled===true;
      setIsAdmin(enabled);
      setRoleCheckReady(true);
      if(!enabled)setMessage(`Admin access is not enabled for this signed-in UID: ${session.uid}`);
    } catch(adminError) {
      if(alive){setIsAdmin(false);setRoleCheckReady(true);setMessage(`Admin access check failed: ${adminError.code||adminError.message}`);}
    }
    try {
      const p=await getDoc(doc(db,'customerProfiles',session.uid));
      if(!alive)return;
      setProfile(p.exists()?p.data():null);
    } catch(profileError) {
      if(alive)setMessage(`Customer profile read failed: ${profileError.code||profileError.message}`);
    }
    try {
      const [a,t]=await Promise.all([
        getDocs(query(collection(db,'bankAccounts'),where('ownerUid','==',session.uid))),
        getDocs(query(collection(db,'paymentRequests'),where('ownerUid','==',session.uid),limit(8)))
      ]);
      if(!alive)return;
      setAccounts(a.docs.map(x=>({id:x.id,...x.data()})));
      setPayments(t.docs.map(x=>({id:x.id,...x.data()})));
    } catch(dataError) {
      if(alive)setMessage(dataError.code||dataError.message);
    }
  })();return()=>{alive=false}},[session]);
  function authErrorMessage(err){
    const messages={
      'auth/too-many-requests':'Firebase temporarily blocked email requests from this device. Please wait before trying again.',
      'auth/quota-exceeded':'Firebase email delivery quota has been reached. Please contact InteNegra support.',
      'auth/unauthorized-continue-uri':'The verification link domain is not authorised in Firebase Authentication.',
      'auth/invalid-continue-uri':'The verification link configuration is invalid.',
      'auth/network-request-failed':'Network error. Check your connection and try again.',
      'auth/expired-action-code':'This verification link has expired. Request a new email.',
      'auth/invalid-action-code':'This verification link is invalid or has already been used. Request a new email.'
    };
    return messages[err?.code]||err?.message||'An unexpected authentication error occurred.';
  }
  async function authSubmit(e){
    e.preventDefault();setBusy(true);setMessage('');setVerificationNotice('');
    try{
      if(mode==='signup'){
        const credential=await createUserWithEmailAndPassword(auth,email.trim(),password);
        await setDoc(doc(db,'customerProfiles',credential.user.uid),{
          userId:credential.user.uid,email:credential.user.email,preferredName:name,
          onboardingStatus:'not_started',createdAt:serverTimestamp()
        });
        try{
          await sendEmailVerification(credential.user);
          setVerificationNotice('A verification email was successfully requested from Firebase. Check your inbox and spam folder. You must verify your email before entering the customer portal.');
        }catch(sendError){
          setVerificationNotice('Your account was created, but Firebase could not send the verification email. Use the resend button below. If it keeps failing, contact support with this error: '+authErrorMessage(sendError));
        }
      }else{
        const credential=await signInWithEmailAndPassword(auth,email.trim(),password);
        if(!credential.user.emailVerified){
          setVerificationNotice('Your email address is not verified yet. Resend the verification email below, then return here and refresh verification status.');
        }
      }
    }catch(err){setMessage(authErrorMessage(err));}
    finally{setBusy(false);}
  }
  async function resendVerification(){
    if(!session)return;
    setBusy(true);setMessage('');
    try{
      await sendEmailVerification(session);
      setVerificationNotice('Firebase accepted the verification email request. Check your inbox and spam folder. If it does not arrive, ask your email administrator to allow Firebase Authentication verification messages.');
    }catch(err){setMessage(authErrorMessage(err));}
    finally{setBusy(false);}
  }
  async function refreshVerification(){
    if(!session)return;
    setBusy(true);setMessage('');
    try{
      await reload(session);
      const refreshed=auth.currentUser||session;
      setSession(refreshed);
      if(refreshed.emailVerified)setVerificationNotice('Email verified. Your secure customer access is ready.');
      else setVerificationNotice('Firebase still reports this email as unverified. Open the latest verification email, complete the link, then try again.');
    }catch(err){setMessage(authErrorMessage(err));}
    finally{setBusy(false);}
  }
  async function googleSubmit(){
    setBusy(true);setMessage('');
    try {
      const provider=new GoogleAuthProvider();
      provider.setCustomParameters({prompt:'select_account'});
      const credential=await signInWithPopup(auth,provider);
      if(!credential.user.emailVerified){
        setVerificationNotice('Your Google account email is not verified. Complete Google account verification before continuing.');
      }
      const profileRef=doc(db,'customerProfiles',credential.user.uid);
      const existing=await getDoc(profileRef);
      if(!existing.exists()){
        await setDoc(profileRef,{
          userId:credential.user.uid,
          email:credential.user.email,
          preferredName:credential.user.displayName||'',
          onboardingStatus:'not_started',
          createdAt:serverTimestamp()
        });
      }
    } catch(err) {
      setMessage(err.code==='auth/unauthorized-domain'
        ? 'This website domain is not yet authorised for Google sign-in in Firebase Authentication.'
        : err.message);
    } finally {setBusy(false);}
  }
  async function onboarding(e){e.preventDefault();setBusy(true);setMessage('');try{
    const f=new FormData(e.currentTarget),country=f.get('country'),legalName=f.get('legal_name'),customerType=f.get('type');
    await addDoc(collection(db,'onboardingApplications'),{userId:session.uid,countryCode:country,legalName,customerType,status:'submitted',createdAt:serverTimestamp()});
    await updateDoc(doc(db,'customerProfiles',session.uid),{legalName,countryCode:country,onboardingStatus:'submitted'});
    setProfile(p=>({...p,legalName,countryCode:country,onboardingStatus:'submitted'}));
    setMessage('Application submitted for review. This does not open an account or activate funds.');
  }catch(err){setMessage(err.message)}finally{setBusy(false)}}
  if(!isFirebaseConfigured)return <main className="bank-portal"><header><a href="/">INTENEGRA</a><span>INTENEGRA CUSTOMER ACCESS</span></header><section className="bank-config"><ShieldCheck/><small>SECURE CUSTOMER PLATFORM</small><h1>Banking, with<br/><em>clarity.</em></h1><p>Firebase is not configured in this deployment. Customer registration is disabled until the project settings and security rules are deployed.</p><aside><AlertCircle/> Firebase project integration is pending.</aside><ul><li>Firebase Authentication integration prepared</li><li>Firestore customer data integration prepared</li><li>Customer-only Firestore rules included</li><li className="pending">Firebase Hosting and security rules deployment still required</li></ul><a href="/">Return to main site →</a></section><footer>INDEPENDENT PLATFORM DEVELOPMENT · EUROPEAN FOCUS</footer></main>;
  if(!authReady || (session && !roleCheckReady)) return <main className="bank-portal bank-auth-page"><section className="auth-panel" aria-live="polite"><small className="panel-kicker">INTENEGRA SECURE ACCESS</small><h2>Restoring your secure session</h2><p className="form-intro">Please wait while we verify your sign-in and access permissions.</p></section></main>;
  if(session && !session.emailVerified) return <main className="bank-portal bank-auth-page"><header className="portal-header"><a className="portal-brand" href="/">INTENEGRA<span></span></a><span className="secure-label"><ShieldCheck size={14}/> EMAIL VERIFICATION REQUIRED</span></header><section className="auth-layout"><div className="auth-story"><small className="eyebrow">ONE LAST SECURITY STEP</small><h1>Verify your<br/><em>email address.</em></h1><p>We need to confirm you control this email address before opening your customer workspace.</p></div><section className="auth-panel" aria-live="polite"><small className="panel-kicker">ACCOUNT SECURITY</small><h2>Check your inbox</h2><p className="form-intro">Verification link sent to <b>{session.email}</b>. Check your spam or junk folder too.</p>{verificationNotice&&<p className="bank-message">{verificationNotice}</p>}{message&&<p className="bank-message" role="alert">{message}</p>}<button type="button" className="primary-action" disabled={busy} onClick={resendVerification}>{busy?'Please wait…':'Resend verification email'} <ArrowRight size={17}/></button><button type="button" className="verification-secondary" disabled={busy} onClick={refreshVerification}>I have verified — refresh status</button><button type="button" className="verification-secondary" disabled={busy} onClick={()=>signOut(auth)}>Sign out</button><small className="form-disclaimer">InteNegra will never ask for your password or recovery phrase by email.</small></section></section><footer className="portal-footer">INTENEGRA · SECURE CUSTOMER PLATFORM</footer></main>;
  if(session && isAdmin) return <AdminPanel user={session} onExit={()=>signOut(auth)}/>;
  if(!session)return <main className="bank-portal bank-auth-page"><div className="service-status-banner" role="note"><ShieldCheck size={14}/><span><b>ACCOUNT STATUS</b> · Virtual card issuance and live payment services are not yet available.</span></div><header className="portal-header"><a className="portal-brand" href="/">INTENEGRA<span></span></a><span className="secure-label"><ShieldCheck size={14}/> SECURE CUSTOMER ACCESS</span></header><section className="auth-layout"><div className="auth-story"><small className="eyebrow">YOUR FINANCES, IN ONE PLACE</small><h1>Banking that<br/><em>moves with you.</em></h1><p>A clearer view of your accounts, cards and everyday money—built around you.</p><div className="auth-points"><span><ShieldCheck size={16}/> Protected sign-in</span><span><CreditCard size={16}/> Virtual card dashboard</span></div><div className="auth-card-art"><div className="auth-card-top"><b>INTENEGRA</b><span>PREMIUM</span></div><div className="auth-card-chip"/><div className="auth-card-bottom"><span>YOUR FINANCIAL WORLD</span><b>IN CONTROL.</b></div></div></div><form className="auth-panel" onSubmit={authSubmit}><small className="panel-kicker">{mode==='signin'?'WELCOME BACK':'GET STARTED'}</small><h2>{mode==='signin'?'Sign in':'Create your access'}</h2><p className="form-intro">{mode==='signin'?'Continue to your personal banking overview.':'Set up your secure customer access.'}</p><button type="button" className="google-signin" disabled={busy} onClick={googleSubmit}><span className="google-mark">G</span> Continue with Google</button><p className="auth-divider"><span>or continue with email</span></p>{mode==='signup'&&<label>Preferred name<input required value={name} onChange={e=>setName(e.target.value)}/></label>}<label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"/></label><label>Password<input type="password" required minLength="12" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='signin'?'current-password':'new-password'} placeholder="At least 12 characters"/></label>{verificationNotice&&<p className="bank-message" role="status">{verificationNotice}</p>}{message&&<p className="bank-message" role="alert">{message}</p>}<button className="primary-action" disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in securely':'Create account'} <ArrowRight size={17}/></button><p className="switch-mode">{mode==='signin'?'New to InteNegra?':'Already registered?'} <a href="#" onClick={e=>{e.preventDefault();setMode(mode==='signin'?'signup':'signin');setMessage('')}}>{mode==='signin'?'Create access':'Sign in'}</a></p><small className="form-disclaimer">Registration does not constitute approval for a bank account or financial service.</small></form></section><footer className="portal-footer">INTENEGRA · INTENEGRA <span>SECURE CUSTOMER PLATFORM</span></footer></main>;
  return <main className="bank-portal bank-dashboard-page" onClick={handlePortalNavigation}><div className="service-status-banner" role="note"><ShieldCheck size={14}/><span><b>ACCOUNT STATUS</b> · Virtual card issuance and live payment services are not yet available.</span></div><header className="portal-header"><a className="portal-brand" href="/">INTENEGRA<span></span></a><div className="header-actions"><span className="secure-label"><i/> SECURE SESSION</span><span className="user-pill">{session.email}</span><button className="icon-action" onClick={()=>signOut(auth)}><LogOut size={15}/> Sign out</button></div></header><section className="dashboard-shell"><aside className="dashboard-sidebar"><div className="side-caption">YOUR SPACE</div><a className={activeSection==='overview'?'side-link active':'side-link'} href="/app/dashboard"><Wallet size={17}/> Overview</a><a className={activeSection==='cards'?'side-link active':'side-link'} href="/app/cards"><CreditCard size={17}/> Virtual Card</a><a className={activeSection==='accounts'?'side-link active':'side-link'} href="/app/accounts"><Building2 size={17}/> Accounts</a><a className={activeSection==='payments'?'side-link active':'side-link'} href="/app/payments"><ArrowUpRight size={17}/> Payments</a><a className={activeSection==='withdrawals'?'side-link active':'side-link'} href="/app/withdrawals"><ArrowDownToLine size={17}/> Withdrawals</a><a className={activeSection==='crypto-wallet'?'side-link active':'side-link'} href="/app/crypto-wallet"><Wallet size={17}/> Crypto wallet</a><a className={activeSection==='buy-sell-crypto'?'side-link active':'side-link'} href="/app/buy-sell-crypto"><ArrowUpRight size={17}/> Buy & sell crypto</a><a className={activeSection==='crypto-transfers'?'side-link active':'side-link'} href="/app/crypto-transfers"><ArrowDownToLine size={17}/> Crypto transfers</a><a className={activeSection==='transactions'?'side-link active':'side-link'} href="/app/transactions"><ArrowUpRight size={17}/> Transactions</a><a className={activeSection==='profile-settings'?'side-link active':'side-link'} href="/app/profile"><Building2 size={17}/> Profile & settings</a><a className={activeSection==='security'?'side-link active':'side-link'} href="/app/security"><ShieldCheck size={17}/> Security</a><a className={activeSection==='support'?'side-link active':'side-link'} href="/app/support"><AlertCircle size={17}/> Support</a><div className="sidebar-bottom"><ShieldCheck size={17}/><span><b>Your security matters</b><small>Protected customer access</small></span></div></aside><div className="dashboard-content" id="overview" data-active-section={activeSection}><div className="welcome-row"><div><small className="eyebrow">PERSONAL BANKING</small><h1>Good to see you{profile?.preferredName?', '+profile.preferredName:''}.</h1><p>Here’s your financial overview.</p></div><div className="profile-avatar">{(profile?.preferredName||session.email||'A').slice(0,1).toUpperCase()}</div></div>{message&&<p className="bank-message">{message}</p>}{!profile||profile.onboardingStatus==='not_started'?<form className="onboarding-panel" onSubmit={onboarding}><div className="panel-icon"><ShieldCheck size={21}/></div><small className="eyebrow">FIRST STEP</small><h2>Let’s get your application started.</h2><p>Share a few details so the team can review your application. Identity checks and approval happen separately.</p><div className="onboarding-fields"><label>Full legal name<input name="legal_name" required placeholder="Your full name"/></label><label>Country<select name="country" required defaultValue=""><option value="" disabled>Select country</option>{['BE','NL','FR','DE','IE','ES','IT','PT','AT','LU','GB','CH'].map(c=><option key={c}>{c}</option>)}</select></label><label>Customer type<select name="type"><option value="individual">Personal</option><option value="business">Business</option></select></label></div><button className="primary-action" disabled={busy}>{busy?'Submitting…':'Submit application'} <ArrowRight size={17}/></button></form>:<><div className="overview-metrics"><article><span className="metric-icon"><Wallet size={17}/></span><small>YOUR ACCOUNTS</small><b>{accounts.length}</b><span className="metric-foot">Provisioned accounts</span></article><article><span className="metric-icon"><ShieldCheck size={17}/></span><small>APPLICATION STATUS</small><b className="status-value">{profile.onboardingStatus||'In review'}</b><span className="metric-foot">Customer verification</span></article><article><span className="metric-icon"><ArrowUpRight size={17}/></span><small>PAYMENT REQUESTS</small><b>{payments.length}</b><span className="metric-foot">Recent requests</span></article></div>{activeSection==='cards'&&(<section className="dashboard-section" id="cards"><div className="section-heading"><div><small className="eyebrow">PAYMENT TOOLS</small><h2>Your cards</h2></div><button type="button" className="card-manage-trigger" onClick={()=>setCardPanel('manage')}>Manage cards <ArrowUpRight size={15}/></button></div><div className="cards-grid"><article className="bank-card card-emerald"><div className="bank-card-top"><b>INTENEGRA</b><span>VIRTUAL CARD</span></div><div className="card-chip"/><div className="card-number-row"><div className="card-number" aria-live="polite">{showCardNumber?'CARD NOT ISSUED':'••••  ••••  ••••  ••••'}</div><button type="button" className="card-reveal-button" aria-label={showCardNumber?'Hide card number':'Show card number'} aria-pressed={showCardNumber} onClick={()=>setShowCardNumber(value=>!value)}><Eye size={17}/><span>{showCardNumber?'Hide':'Show'}</span></button></div><div className="bank-card-bottom"><span><small>CARDHOLDER</small><b>{(profile?.legalName||profile?.preferredName||session.displayName||'YOUR NAME').toUpperCase()}</b></span><span><small>CARD STATUS</small><b>NOT ISSUED</b></span><strong>◉</strong></div></article><div className="card-note card-issuance-note"><span className="card-note-icon"><CreditCard size={20}/></span><b>Your virtual card is not issued yet</b><p>InteNegra has not connected a card issuer. Card details will appear here after an authorised issuer approves and provisions your virtual card.</p><span className="card-note-status">ISSUANCE NOT YET AVAILABLE</span><div className="card-action-row"><button type="button" className="card-detail-trigger" onClick={()=>setCardPanel('details')}>View card details <ArrowUpRight size={15}/></button><button type="button" className="card-manage-secondary" onClick={()=>setCardPanel('manage')}>Manage card</button></div></div></div>{cardPanel&&<div className="card-dialog-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setCardPanel('')}}><section className="card-dialog" role="dialog" aria-modal="true" aria-labelledby="card-dialog-title"><button type="button" className="card-dialog-close" aria-label="Close" onClick={()=>setCardPanel('')}>×</button><small className="eyebrow">INTENEGRA / VIRTUAL CARD</small><h2 id="card-dialog-title">{cardPanel==='details'?'Card details':'Manage your card'}</h2><div className="card-dialog-status"><span className="status-pulse"/> NOT ISSUED</div>{cardPanel==='details'?<><p>No virtual card has been issued to this account yet. The eye control can show or hide this field, but there is no real number, expiry date or security code to reveal until an issuer provisions the card.</p><div className="card-detail-list"><span>Card number <b>{showCardNumber?'Not issued':'••••  ••••  ••••  ••••'}</b></span><span>Expiry date <b>Not available</b></span><span>Security code <b>Not issued</b></span><span>Cardholder <b>{(profile?.legalName||profile?.preferredName||session.email||'Customer')}</b></span></div></>:<><p>Card controls become available after an authorised issuer provisions your virtual card. Nothing has been frozen, blocked or changed.</p><div className="card-control-list"><div><span><b>Freeze card</b><small>Temporarily stop card transactions.</small></span><button type="button" disabled title="Available after card issuance">Unavailable</button></div><div><span><b>Replace card</b><small>Request a replacement from the issuer.</small></span><button type="button" disabled title="Available after card issuance">Unavailable</button></div><div><span><b>Spending limits</b><small>Set card purchase controls.</small></span><button type="button" disabled title="Available after card issuance">Unavailable</button></div></div></>}<button type="button" className="card-dialog-done" onClick={()=>setCardPanel('')}>Close</button></section></div>}</section>)} {activeSection==='accounts'&&(<section className="dashboard-section" id="accounts"><div className="section-heading"><div><small className="eyebrow">YOUR MONEY</small><h2>Accounts</h2></div><span>{accounts.length} connected</span></div><p className="account-ledger-note">Account balances shown here are not live funds held by a bank.</p><div className="data-panel">{accounts.length?accounts.map(a=><div className="data-row" key={a.id}><span className="data-icon"><Wallet size={17}/></span><div className="data-main"><b>{a.accountType==='demo_balance'?'Account':(a.accountType||'Account')}</b><small>{a.accountReference||'Reference unavailable'}</small></div><span className="data-meta">{(Number(a.balanceMinor||0)/100).toFixed(2)} {a.currency||'EUR'}</span><span className="status-tag">{a.status||'Pending'}</span></div>):<div className="empty-state"><Wallet size={22}/><b>No accounts yet</b><p>Accounts will appear here once they have been provisioned and approved.</p></div>}</div></section>)} {activeSection==='payments'&&(<section className="dashboard-section" id="payments"><div className="section-heading"><div><small className="eyebrow">ACTIVITY</small><h2>Payment requests</h2></div><span>Latest activity</span></div><div className="data-panel">{payments.length?payments.map(t=><div className="data-row" key={t.id}><span className="data-icon"><ArrowUpRight size={17}/></span><div className="data-main"><b>{t.beneficiaryName||'Payment request'}</b><small>Payment request</small></div><span className="data-meta">{(Number(t.amountMinor||0)/100).toFixed(2)} {t.currency||''}</span><span className="status-tag">{t.status||'Pending'}</span></div>):<div className="empty-state"><ArrowUpRight size={22}/><b>No payment requests</b><p>Payment activity will appear here when a request is created.</p></div>}</div></section>)} </>}{activeSection==='withdrawals'&&(<section className="dashboard-section" id="withdrawals">{profile?.onboardingStatus==='approved'&&accounts.length>0?<WithdrawalPanel/>:<div className="data-panel"><div className="empty-state"><Wallet size={22}/><b>Withdrawals not yet available</b><p>Withdrawal requests become available after your application is approved and an account is provisioned.</p></div></div>}</section>)} 
{activeSection==='crypto-wallet'&&(<section className="dashboard-section" id="crypto-wallet"><CryptoZone/></section>)} 
{activeSection==='buy-sell-crypto'&&(<section className="dashboard-section" id="buy-sell-crypto"><div className="section-heading"><div><small className="eyebrow">CRYPTO MARKETS</small><h2>Buy & sell crypto</h2></div><span>Not yet enabled</span></div><div className="data-panel"><div className="empty-state"><Wallet size={22}/><b>Wallet-native trading only</b><p>Buy, sell and swap using the features inside MetaMask or Trust Wallet. InteNegra does not operate an exchange or fiat on/off-ramp. Review any third-party wallet service terms and fees in your wallet before proceeding.</p></div></div></section>)} 
{activeSection==='crypto-transfers'&&(<section className="dashboard-section" id="crypto-transfers"><div className="section-heading"><div><small className="eyebrow">ON-CHAIN MOVEMENT</small><h2>Crypto deposits & withdrawals</h2></div><span>Not yet enabled</span></div><div className="data-panel"><div className="empty-state"><ArrowDownToLine size={22}/><b>Receive to your connected wallet · Send with wallet approval</b><p>Your receive address is the public address shown by your connected wallet on the selected network. Sending is initiated and signed in MetaMask or Trust Wallet. Always verify the network and address; sending to the wrong network may permanently lose funds.</p></div></div></section>)} 
{activeSection==='transactions'&&(<section className="dashboard-section" id="transactions"><div className="section-heading"><div><small className="eyebrow">ACTIVITY</small><h2>Transactions</h2></div><span>Customer activity</span></div><div className="data-panel"><div className="empty-state"><ArrowUpRight size={22}/><b>Transaction history</b><p>Provider-confirmed banking and crypto transactions will be listed here. No sample transactions are displayed.</p></div></div></section>)} 
{activeSection==='profile-settings'&&(<section className="dashboard-section" id="profile-settings"><div className="section-heading"><div><small className="eyebrow">YOUR DETAILS</small><h2>Profile & settings</h2></div></div><div className="data-panel"><div className="data-row"><span className="data-main"><b>{profile?.preferredName||profile?.legalName||'Customer profile'}</b><small>{session.email}</small></span><span className="status-tag">Signed in</span></div><div className="data-row"><span className="data-main"><b>Application status</b><small>Customer verification workflow</small></span><span className="status-tag">{profile?.onboardingStatus||'Not started'}</span></div></div></section>)} 
{activeSection==='security'&&(<section className="dashboard-section" id="security"><div className="section-heading"><div><small className="eyebrow">PROTECTION</small><h2>Security</h2></div></div><div className="data-panel"><div className="empty-state"><ShieldCheck size={22}/><b>Secure account access</b><p>Authentication is provided through Firebase. Additional session management, customer MFA and security-event history remain part of the security implementation.</p></div></div></section>)} 
{activeSection==='support'&&(<section className="dashboard-section" id="support"><SupportPanel user={session}/></section>)} </div></section><footer className="portal-footer">INTENEGRA · INTENEGRA <span>Customer portal · Financial services subject to authorisation and operational controls.</span></footer></main>;
}

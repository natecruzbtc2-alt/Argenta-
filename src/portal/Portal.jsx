import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendEmailVerification, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, addDoc, query, where, limit, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import { ShieldCheck, ArrowRight, LogOut, Wallet, CreditCard, ArrowUpRight, AlertCircle, Building2, ArrowDownToLine } from 'lucide-react';
import './portal.css';
import AdminPanel from './AdminPanel';
import WithdrawalPanel from './WithdrawalPanel';

export default function Portal() {
  const [session,setSession]=useState(null),[mode,setMode]=useState('signin');
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [profile,setProfile]=useState(null),[accounts,setAccounts]=useState([]),[payments,setPayments]=useState([]),[isAdmin,setIsAdmin]=useState(false);

  useEffect(()=>{if(!auth)return;return onAuthStateChanged(auth,user=>{setSession(user||null);setIsAdmin(false)});},[]);
  useEffect(()=>{if(!session||!db)return;let alive=true;(async()=>{
    // Check the administrator allowlist independently of all customer-data reads.
    try {
      const admin=await getDoc(doc(db,'adminUsers',session.uid));
      if(!alive)return;
      const enabled=admin.exists() && admin.data().enabled===true;
      setIsAdmin(enabled);
      if(!enabled)setMessage(`Admin access is not enabled for this signed-in UID: ${session.uid}`);
    } catch(adminError) {
      if(alive){setIsAdmin(false);setMessage(`Admin access check failed: ${adminError.code||adminError.message}`);}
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
  async function authSubmit(e){e.preventDefault();setBusy(true);setMessage('');try{
    if(mode==='signup'){
      const credential=await createUserWithEmailAndPassword(auth,email,password);
      await setDoc(doc(db,'customerProfiles',credential.user.uid),{userId:credential.user.uid,email:credential.user.email,preferredName:name,onboardingStatus:'not_started',createdAt:serverTimestamp()});
      await sendEmailVerification(credential.user);
      setMessage('Account created. Check your email to verify your address. Account approval is a separate process.');
      setMode('signin');
      await signOut(auth);
    } else {await signInWithEmailAndPassword(auth,email,password);}
  }catch(err){setMessage(err.message)}finally{setBusy(false)}}
  async function googleSubmit(){
    setBusy(true);setMessage('');
    try {
      const provider=new GoogleAuthProvider();
      provider.setCustomParameters({prompt:'select_account'});
      const credential=await signInWithPopup(auth,provider);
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
  if(session && isAdmin) return <AdminPanel user={session} onExit={()=>signOut(auth)}/>;
  if(!isFirebaseConfigured)return <main className="bank-portal"><header><a href="/">INTENEGRA</a><span>ARGENTA CUSTOMER ACCESS</span></header><section className="bank-config"><ShieldCheck/><small>SECURE CUSTOMER PLATFORM</small><h1>Banking, with<br/><em>clarity.</em></h1><p>Firebase is not configured in this deployment. Customer registration is disabled until the project settings and security rules are deployed.</p><aside><AlertCircle/> Firebase project integration is pending.</aside><ul><li>Firebase Authentication integration prepared</li><li>Firestore customer data integration prepared</li><li>Customer-only Firestore rules included</li><li className="pending">Firebase Hosting and security rules deployment still required</li></ul><a href="/">Return to main site →</a></section><footer>INDEPENDENT PLATFORM DEVELOPMENT · EUROPEAN FOCUS</footer></main>;
  if(!session)return <main className="bank-portal bank-auth-page"><div className="simulation-banner" role="note"><ShieldCheck size={14}/><span><b>FICTIONAL SIMULATION</b> · No real bank accounts, deposits or payment services.</span></div><header className="portal-header"><a className="portal-brand" href="/">ARGENTA<span> / INTENEGRA</span></a><span className="secure-label"><ShieldCheck size={14}/> SECURE CUSTOMER ACCESS</span></header><section className="auth-layout"><div className="auth-story"><small className="eyebrow">YOUR FINANCES, IN ONE PLACE</small><h1>Banking that<br/><em>moves with you.</em></h1><p>A clearer view of your accounts, cards and everyday money—built around you.</p><div className="auth-points"><span><ShieldCheck size={16}/> Protected sign-in</span><span><CreditCard size={16}/> Card-ready dashboard</span></div><div className="auth-card-art"><div className="auth-card-top"><b>ARGENTA</b><span>PREMIUM</span></div><div className="auth-card-chip"/><div className="auth-card-bottom"><span>YOUR FINANCIAL WORLD</span><b>IN CONTROL.</b></div></div></div><form className="auth-panel" onSubmit={authSubmit}><small className="panel-kicker">{mode==='signin'?'WELCOME BACK':'GET STARTED'}</small><h2>{mode==='signin'?'Sign in':'Create your access'}</h2><p className="form-intro">{mode==='signin'?'Continue to your personal banking overview.':'Set up your secure customer access.'}</p><button type="button" className="google-signin" disabled={busy} onClick={googleSubmit}><span className="google-mark">G</span> Continue with Google</button><p className="auth-divider"><span>or continue with email</span></p>{mode==='signup'&&<label>Preferred name<input required value={name} onChange={e=>setName(e.target.value)}/></label>}<label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com"/></label><label>Password<input type="password" required minLength="12" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='signin'?'current-password':'new-password'} placeholder="At least 12 characters"/></label>{message&&<p className="bank-message">{message}</p>}<button className="primary-action" disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in securely':'Create account'} <ArrowRight size={17}/></button><p className="switch-mode">{mode==='signin'?'New to Argenta?':'Already registered?'} <a href="#" onClick={e=>{e.preventDefault();setMode(mode==='signin'?'signup':'signin');setMessage('')}}>{mode==='signin'?'Create access':'Sign in'}</a></p><small className="form-disclaimer">Registration does not constitute approval for a bank account or financial service.</small></form></section><footer className="portal-footer">ARGENTA · INTENEGRA <span>SECURE CUSTOMER PLATFORM</span></footer></main>;
  return <main className="bank-portal bank-dashboard-page"><div className="simulation-banner" role="note"><ShieldCheck size={14}/><span><b>FICTIONAL SIMULATION</b> · No real bank accounts, deposits or payment services.</span></div><header className="portal-header"><a className="portal-brand" href="/">ARGENTA<span> / INTENEGRA</span></a><div className="header-actions"><span className="secure-label"><i/> SECURE SESSION</span><span className="user-pill">{session.email}</span><button className="icon-action" onClick={()=>signOut(auth)}><LogOut size={15}/> Sign out</button></div></header><section className="dashboard-shell"><aside className="dashboard-sidebar"><div className="side-caption">YOUR SPACE</div><a className="side-link active" href="#overview"><Wallet size={17}/> Overview</a><a className="side-link" href="#cards"><CreditCard size={17}/> Cards</a><a className="side-link" href="#accounts"><Building2 size={17}/> Accounts</a><a className="side-link" href="#payments"><ArrowUpRight size={17}/> Payments</a><a className="side-link" href="#withdrawals"><ArrowDownToLine size={17}/> Withdrawals</a><div className="sidebar-bottom"><ShieldCheck size={17}/><span><b>Your security matters</b><small>Protected customer access</small></span></div></aside><div className="dashboard-content" id="overview"><div className="welcome-row"><div><small className="eyebrow">PERSONAL BANKING</small><h1>Good to see you{profile?.preferredName?', '+profile.preferredName:''}.</h1><p>Here’s your financial overview.</p></div><div className="profile-avatar">{(profile?.preferredName||session.email||'A').slice(0,1).toUpperCase()}</div></div>{message&&<p className="bank-message">{message}</p>}{!profile||profile.onboardingStatus==='not_started'?<form className="onboarding-panel" onSubmit={onboarding}><div className="panel-icon"><ShieldCheck size={21}/></div><small className="eyebrow">FIRST STEP</small><h2>Let’s get your application started.</h2><p>Share a few details so the team can review your application. Identity checks and approval happen separately.</p><div className="onboarding-fields"><label>Full legal name<input name="legal_name" required placeholder="Your full name"/></label><label>Country<select name="country" required defaultValue=""><option value="" disabled>Select country</option>{['BE','NL','FR','DE','IE','ES','IT','PT','AT','LU','GB','CH'].map(c=><option key={c}>{c}</option>)}</select></label><label>Customer type<select name="type"><option value="individual">Personal</option><option value="business">Business</option></select></label></div><button className="primary-action" disabled={busy}>{busy?'Submitting…':'Submit application'} <ArrowRight size={17}/></button></form>:<><div className="overview-metrics"><article><span className="metric-icon"><Wallet size={17}/></span><small>YOUR ACCOUNTS</small><b>{accounts.length}</b><span className="metric-foot">Provisioned accounts</span></article><article><span className="metric-icon"><ShieldCheck size={17}/></span><small>APPLICATION STATUS</small><b className="status-value">{profile.onboardingStatus||'In review'}</b><span className="metric-foot">Customer verification</span></article><article><span className="metric-icon"><ArrowUpRight size={17}/></span><small>PAYMENT REQUESTS</small><b>{payments.length}</b><span className="metric-foot">Recent requests</span></article></div><section className="dashboard-section" id="cards"><div className="section-heading"><div><small className="eyebrow">PAYMENT TOOLS</small><h2>Your cards</h2></div><span>Manage your payment access</span></div><div className="cards-grid">{accounts.length?accounts.slice(0,2).map((a,i)=><article className={'bank-card '+(i%2?'card-silver':'card-emerald')} key={a.id}><div className="bank-card-top"><b>ARGENTA</b><span>{a.status||'ACCOUNT'}</span></div><div className="card-chip"/><div className="card-number">•••• &nbsp; •••• &nbsp; •••• &nbsp; {String(a.accountReference||'0000').slice(-4)}</div><div className="bank-card-bottom"><span><small>ACCOUNT HOLDER</small><b>{profile?.preferredName||'ARGENTA CUSTOMER'}</b></span><span><small>ACCOUNT</small><b>{a.currency||'EUR'}</b></span><strong>◉</strong></div></article>):<article className="bank-card card-emerald card-preview"><div className="bank-card-top"><b>ARGENTA</b><span>DIGITAL CARD CONCEPT</span></div><div className="card-chip"/><div className="card-number">•••• &nbsp; •••• &nbsp; •••• &nbsp; ••••</div><div className="bank-card-bottom"><span><small>CARDHOLDER</small><b>YOUR NAME HERE</b></span><span><small>STATUS</small><b>PREVIEW ONLY</b></span><strong>◉</strong></div><div className="preview-stamp">NOT ISSUED</div></article>}<div className="card-note"><CreditCard size={20}/><b>Card services</b><p>Card controls and issuance will appear here when an eligible card is provisioned for your account.</p><span>NO ACTIVE CARD DATA</span></div></div></section><section className="dashboard-section" id="accounts"><div className="section-heading"><div><small className="eyebrow">YOUR MONEY</small><h2>Accounts</h2></div><span>{accounts.length} connected</span></div><p className="account-ledger-note">Displayed balances are internal demo ledger values only; they are not cash deposits or funds held by a bank.</p><div className="data-panel">{accounts.length?accounts.map(a=><div className="data-row" key={a.id}><span className="data-icon"><Wallet size={17}/></span><div className="data-main"><b>{a.accountType||'Bank account'}</b><small>{a.accountReference||'Reference unavailable'}</small></div><span className="data-meta">{(Number(a.balanceMinor||0)/100).toFixed(2)} {a.currency||'EUR'}</span><span className="status-tag">{a.status||'Pending'}</span></div>):<div className="empty-state"><Wallet size={22}/><b>No accounts yet</b><p>Accounts will appear here once they have been provisioned and approved.</p></div>}</div></section><section className="dashboard-section" id="payments"><div className="section-heading"><div><small className="eyebrow">ACTIVITY</small><h2>Payment requests</h2></div><span>Latest activity</span></div><div className="data-panel">{payments.length?payments.map(t=><div className="data-row" key={t.id}><span className="data-icon"><ArrowUpRight size={17}/></span><div className="data-main"><b>{t.beneficiaryName||'Payment request'}</b><small>Payment request</small></div><span className="data-meta">{(Number(t.amountMinor||0)/100).toFixed(2)} {t.currency||''}</span><span className="status-tag">{t.status||'Pending'}</span></div>):<div className="empty-state"><ArrowUpRight size={22}/><b>No payment requests</b><p>Payment activity will appear here when a request is created.</p></div>}</div></section></>}<section className="dashboard-section" id="withdrawals">{profile?.onboardingStatus==='approved'&&accounts.length>0?<WithdrawalPanel/>:<div className="data-panel"><div className="empty-state"><Wallet size={22}/><b>Withdrawals not yet available</b><p>Withdrawal requests become available after your application is approved and an account is provisioned.</p></div></div>}</section></div></section><footer className="portal-footer">ARGENTA · INTENEGRA <span>Customer portal · Financial services subject to authorisation and operational controls.</span></footer></main>;
}

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendEmailVerification, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, addDoc, query, where, limit, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import { ShieldCheck, ArrowRight, LogOut, Wallet, CreditCard, ArrowUpRight, AlertCircle } from 'lucide-react';
import './portal.css';
import AdminPanel from './AdminPanel';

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
  if(!session)return <main className="bank-portal"><header><a href="/">INTENEGRA</a><span>ARGENTA CUSTOMER ACCESS</span></header><section className="bank-auth"><div><small>EUROPEAN CUSTOMER PLATFORM</small><h1>Your money.<br/><em>Your direction.</em></h1><p>Secure access to the InteNegra customer platform.</p><ShieldCheck/> Managed authentication and protected sessions</div><form onSubmit={authSubmit}><small>{mode==='signin'?'WELCOME BACK':'GET STARTED'}</small><h2>{mode==='signin'?'Sign in to Argenta':'Create customer access'}</h2><button type="button" className="google-signin" disabled={busy} onClick={googleSubmit}><span className="google-mark">G</span> Continue with Google</button><p className="auth-divider"><span>or use email</span></p>{mode==='signup'&&<label>Preferred name<input required value={name} onChange={e=>setName(e.target.value)}/></label>}<label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></label><label>Password<input type="password" required minLength="12" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='signin'?'current-password':'new-password'}/></label>{message&&<p className="bank-message">{message}</p>}<button disabled={busy}>{busy?'Please wait…':mode==='signin'?'Sign in securely':'Create access'} <ArrowRight size={16}/></button><p>{mode==='signin'?'New customer?':'Already registered?'} <a href="#" onClick={e=>{e.preventDefault();setMode(mode==='signin'?'signup':'signin');setMessage('')}}>{mode==='signin'?'Register':'Sign in'}</a></p><small>Registration is not approval for a bank account or financial service.</small></form></section><footer>INTENEGRA · ARGENTA · CUSTOMER ACCESS</footer></main>;
  return <main className="bank-portal"><header><a href="/">INTENEGRA</a><span>{session.email} {isAdmin&&<button onClick={()=>window.location.reload()}>Admin console</button>} <button onClick={()=>signOut(auth)}><LogOut size={14}/> Sign out</button></span></header><section className="bank-dashboard"><small>CUSTOMER OVERVIEW</small><h1>Welcome{profile?.preferredName?', '+profile.preferredName:''}.</h1><p>Your customer overview.</p>{message&&<p className="bank-message">{message}</p>}{!profile||profile.onboardingStatus==='not_started'?<form className="bank-onboard" onSubmit={onboarding}><h2>Start your account application</h2><p>Submit basic details for review. Identity checks and approval are performed separately.</p><label>Full legal name<input name="legal_name" required/></label><label>Country<select name="country" required defaultValue=""><option value="" disabled>Select country</option>{['BE','NL','FR','DE','IE','ES','IT','PT','AT','LU','GB','CH'].map(c=><option key={c}>{c}</option>)}</select></label><label>Customer type<select name="type"><option value="individual">Personal</option><option value="business">Business</option></select></label><button disabled={busy}>Submit application <ArrowRight size={16}/></button></form>:<><div className="bank-stats"><article><Wallet/> <small>ACCOUNTS</small><b>{accounts.length}</b></article><article><CreditCard/><small>ONBOARDING</small><b>{profile.onboardingStatus}</b></article><article><ArrowUpRight/><small>PAYMENT REQUESTS</small><b>{payments.length}</b></article></div><section className="bank-list"><h2>Accounts</h2>{accounts.length?accounts.map(a=><p key={a.id}>{a.accountType} · {a.accountReference} · {a.currency} · {a.status}</p>):<p>No accounts have been provisioned for this customer.</p>}</section><section className="bank-list"><h2>Payment requests</h2>{payments.length?payments.map(t=><p key={t.id}>{t.beneficiaryName} · {(t.amountMinor/100).toFixed(2)} {t.currency} · {t.status}</p>):<p>No payment requests.</p>}</section></>}</section><footer>Customer portal · Account approval and payment services are subject to authorisation and operational controls.</footer></main>;
}

import React,{useEffect,useMemo,useState} from 'react';
import {collection,doc,getDocs,getDoc,query,limit,orderBy,addDoc,updateDoc,serverTimestamp} from 'firebase/firestore';
import {Users,ClipboardList,CreditCard,History,LayoutDashboard,RefreshCw,Search,Plus,MessageCircle,ArrowDownToLine,Wallet,Coins,ArrowLeftRight,CheckCircle2,Ban,Snowflake,LogOut,ShieldCheck,AlertCircle} from 'lucide-react';
import {db} from '../lib/firebase';
import './admin.css';
import WithdrawalAdmin from './WithdrawalAdmin';
import AdminDeposits from './AdminDeposits';
import AdminCryptoWallets from '../crypto/AdminCryptoWallets.jsx';
import SupportAdmin from './SupportAdmin.jsx';
import {AdminPayments,AdminCards,AdminAudit,AdminCustomerDirectory,AdminOnboardingReview} from './AdminServiceModules.jsx';
const label=s=>String(s||'unknown').replaceAll('_',' ');
const date=v=>v?.toDate?v.toDate().toLocaleString():'—';
export default function AdminPanel({user,onExit}){
 const [tab,setTab]=useState('overview'),[customers,setCustomers]=useState([]),[apps,setApps]=useState([]),[events,setEvents]=useState([]),[search,setSearch]=useState(''),[customer,setCustomer]=useState(''),[expiry,setExpiry]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[message,setMessage]=useState('');
 async function refresh(){setLoading(true);try{const [c,a,e]=await Promise.all([getDocs(query(collection(db,'customerProfiles'),limit(300))),getDocs(query(collection(db,'onboardingApplications'),limit(300))),getDocs(query(collection(db,'adminAuditLog'),orderBy('createdAt','desc'),limit(100)))]);setCustomers(c.docs.map(x=>({id:x.id,...x.data()})));setApps(a.docs.map(x=>({id:x.id,...x.data()})));setEvents(e.docs.map(x=>({id:x.id,...x.data()})));}catch(e){setMessage(e.message)}finally{setLoading(false)}}
 useEffect(()=>{refresh()},[]);
 const chosen=customers.find(x=>x.id===customer),filtered=useMemo(()=>customers.filter(x=>(x.legalName||x.preferredName||x.email||'').toLowerCase().includes(search.toLowerCase())),[customers,search]);
 async function audit(action,details){await addDoc(collection(db,'adminAuditLog'),{actorUid:user.uid,actorEmail:user.email,action,details,createdAt:serverTimestamp()})}
 async function review(a,status){setBusy(true);setMessage('');try{await updateDoc(doc(db,'onboardingApplications',a.id),{status,reviewedBy:user.uid,reviewedAt:serverTimestamp()});await updateDoc(doc(db,'customerProfiles',a.userId),{onboardingStatus:status});await audit('onboarding_'+status,{applicationId:a.id,customerUid:a.userId});setMessage('Application '+status+'.');await refresh()}catch(e){setMessage(e.message)}finally{setBusy(false)}}
 const nav=[['overview','Overview',LayoutDashboard],['customers','Customers',Users],['applications','Applications',ClipboardList],['deposits','Deposits',ArrowDownToLine],['test-ledger','Legacy ledger',Wallet],['withdrawals','Withdrawals',ArrowDownToLine],['payments','Payments',ArrowLeftRight],['crypto','Crypto wallets',Coins],['cards','Cards',CreditCard],['support','Customer support',MessageCircle],['audit','Audit log',History]];
 return <main className="admin-app"><aside className="admin-side"><a href="/">INTENEGRA <small>OPERATIONS CONSOLE</small></a><div className="admin-who"><ShieldCheck/><span>{user.email}<small>Authorised administrator</small></span></div><nav>{nav.map(([id,name,Icon])=><button className={tab===id?'selected':''} key={id} onClick={()=>setTab(id)}><Icon size={17}/>{name}</button>)}</nav><button className="admin-exit" onClick={onExit}><LogOut size={15}/> Sign out</button></aside><section className="admin-content"><header><div><small>OPERATIONS / {tab.toUpperCase()}</small><h1>{nav.find(x=>x[0]===tab)[1]}</h1></div><div><b className="test-pill">SERVICE STATUS</b><button className="refresh" onClick={refresh}><RefreshCw size={14}/> Refresh</button></div></header>
 {message&&<p className="admin-message"><AlertCircle size={15}/>{message}</p>}{loading&&<p>Loading records…</p>}
 {!loading&&tab==='overview'&&<><div className="admin-hero"><small>OPERATIONS SNAPSHOT</small><h2>Customer operations, at a glance.</h2><p>Review onboarding and virtual card issuance status.</p></div><div className="admin-kpis">{[['CUSTOMERS',customers.length],['APPLICATIONS TO REVIEW',apps.filter(a=>a.status==='submitted').length],['VIRTUAL CARDS ISSUED',0],['ISSUANCE STATUS','Unavailable']].map(x=><article key={x[0]}><small>{x[0]}</small><b>{x[1]}</b></article>)}</div><div className="admin-box"><h3>Recent applications</h3>{apps.slice(0,6).map(a=><div className="admin-line" key={a.id}><span><b>{a.legalName||'Applicant'}</b><small>{a.countryCode} · {a.customerType}</small></span><em>{label(a.status)}</em></div>)}</div></>}
 {!loading&&tab==='customers'&&<AdminCustomerDirectory customers={customers} filtered={filtered} search={search} setSearch={setSearch} label={label}/>}
 {!loading&&tab==='test-ledger'&&<AdminDeposits customers={customers} user={user}/>}
 {!loading&&tab==='deposits'&&<div className="admin-box"><h3>Provider deposit operations</h3><p>No banking or payment provider is connected for live customer deposits. This area is reserved for provider-confirmed deposit events, reconciliation, exceptions and audit history.</p><b className="test-pill">LIVE DEPOSIT PROVIDER NOT CONNECTED</b></div>}
 {!loading&&tab==='applications'&&<AdminOnboardingReview apps={apps} busy={busy} review={review} label={label}/>}
 {!loading&&tab==='payments'&&<AdminPayments/>}
 {!loading&&tab==='crypto'&&<AdminCryptoWallets user={user} />}
 {!loading&&tab==='cards'&&<AdminCards/>}{!loading&&tab==='withdrawals'&&<WithdrawalAdmin/>}
 {!loading&&tab==='support'&&<SupportAdmin user={user}/>}
 {!loading&&tab==='audit'&&<AdminAudit events={events} date={date} label={label}/>}
 <footer>INTENEGRA OPERATIONS · VIRTUAL CARD ISSUANCE NOT CONNECTED</footer></section></main>
}
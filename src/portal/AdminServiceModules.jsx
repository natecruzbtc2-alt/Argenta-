import React from 'react';
import {ArrowLeftRight,CreditCard,History,ShieldCheck,Search,CheckCircle2,Ban} from 'lucide-react';
import './admin.css';

export function AdminPayments(){
 return <section className="admin-box" aria-labelledby="payments-oversight-title">
  <h3 id="payments-oversight-title"><ArrowLeftRight size={17}/> Payment oversight</h3>
  <p>No live payment rail is connected. This module is reserved for provider-originated payment instructions, signed status events, settlement matching, exceptions and reconciliation.</p>
  <b className="test-pill">PAYMENT PROVIDER NOT CONNECTED</b>
 </section>;
}
export function AdminCards(){
 return <section className="admin-box" aria-labelledby="card-issuance-title">
  <h3 id="card-issuance-title"><CreditCard size={17}/> Card programme operations</h3>
  <p>No card issuer is connected to InteNegra. The console cannot provision a genuine payment card, PAN, expiry date or security code. Issuance and card controls remain disabled until an authorised issuer is integrated and tested.</p>
  <b className="test-pill">ISSUER NOT CONNECTED · NO CARDS ISSUED</b>
 </section>;
}
export function AdminAudit({events=[],date,label}){
 return <section className="admin-box" aria-labelledby="admin-audit-title">
  <h3 id="admin-audit-title"><History size={17}/> Administrator audit trail</h3>
  {events.length?events.map(e=><div className="admin-audit" key={e.id}><span><b>{label(e.action)}</b><small>{e.actorEmail||e.actorUid} · {date(e.createdAt)}</small></span><code>{JSON.stringify(e.details||{})}</code></div>):<p><ShieldCheck size={15}/> No administrator events have been recorded.</p>}
 </section>;
}

export function AdminCustomerDirectory({customers=[],filtered=[],search,setSearch,label}){
 return <section className="admin-box" aria-labelledby="customer-directory-title">
  <h3 id="customer-directory-title">Customer directory</h3>
  <div className="admin-search"><Search size={15}/><input placeholder="Search customer or email" value={search} onChange={e=>setSearch(e.target.value)}/></div>
  <div className="admin-scroll"><table><thead><tr><th>Name</th><th>Email</th><th>Country</th><th>Onboarding</th><th>UID</th></tr></thead><tbody>{filtered.map(c=><tr key={c.id}><td>{c.legalName||c.preferredName||'—'}</td><td>{c.email||'—'}</td><td>{c.countryCode||'—'}</td><td>{label(c.onboardingStatus)}</td><td>{c.id.slice(0,12)}…</td></tr>)}</tbody></table></div>
  {!customers.length&&<p>No customer profiles have been created yet.</p>}
 </section>;
}
export function AdminOnboardingReview({apps=[],busy,review,label}){
 return <section className="admin-box" aria-labelledby="onboarding-review-title">
  <h3 id="onboarding-review-title">Onboarding review</h3>
  {apps.length?apps.map(a=><article className="admin-application" key={a.id}><div><small>{a.countryCode} · {a.customerType}</small><b>{a.legalName||'Applicant'}</b><small>{a.userId}</small><em>{label(a.status)}</em></div>{a.status==='submitted'&&<div><button disabled={busy} onClick={()=>review(a,'approved')}><CheckCircle2 size={14}/> Approve</button><button className="danger" disabled={busy} onClick={()=>review(a,'rejected')}><Ban size={14}/> Reject</button></div>}</article>):<p>No onboarding applications are awaiting review.</p>}
 </section>;
}

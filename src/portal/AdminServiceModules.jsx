import React from 'react';
import {ArrowLeftRight,CreditCard,History,ShieldCheck} from 'lucide-react';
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

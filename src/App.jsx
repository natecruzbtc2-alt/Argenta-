import React from 'react';
import {ArrowRight,ArrowUpRight,ShieldCheck,Wallet,Globe2,LockKeyhole,ChartNoAxesCombined,Menu} from 'lucide-react';
import './styles.css';

const features=[
  {icon:Wallet,title:'Everyday money',copy:'A clearer place to understand account activity and keep your financial life organised.'},
  {icon:ShieldCheck,title:'Built around control',copy:'A thoughtful experience with security-conscious access and clear account information.'},
  {icon:ChartNoAxesCombined,title:'A longer view',copy:'Bring your financial picture into focus with a calm, considered digital experience.'}
];
function Brand(){return <a className="brand" href="#home" aria-label="InteNegra home"><span className="mark"><i/><i/><i/></span><b>InteNegra</b></a>}
export default function App(){
 return <main className="in-home" id="home">
  <header className="in-header"><Brand/><nav><a href="#approach">Our approach</a><a href="#experience">The experience</a><a href="#security">Security</a></nav><a className="in-access" href="?portal=banking">Customer access <ArrowUpRight size={15}/></a></header>
  <section className="in-hero">
   <div className="in-hero-copy"><div className="in-eyebrow"><i/> A MORE CONSIDERED FINANCIAL EXPERIENCE</div><h1>Clarity for your money.<br/><em>Confidence for what’s next.</em></h1><p>InteNegra is shaping a more thoughtful digital financial experience — bringing your account information, activity and everyday money tools into one clear space.</p><div className="in-hero-actions"><a className="in-primary" href="?portal=banking">Enter your account <ArrowRight size={16}/></a><a className="in-text-link" href="#approach">Explore InteNegra <ArrowUpRight size={15}/></a></div><div className="in-trustline"><ShieldCheck size={16}/> Designed with privacy, clarity and control in mind</div></div>
   <div className="in-visual" aria-label="Abstract InteNegra brand artwork"><div className="in-visual-top"><span>INTENEGRA / DIGITAL</span><span>01 — 03</span></div><div className="in-orb orb-one"/><div className="in-orb orb-two"/><div className="in-ribbon"/><div className="in-visual-bottom"><b>IN</b><span>Move with clarity.<br/><strong>Build with intention.</strong></span></div><small className="in-coordinate">A NEW PERSPECTIVE<br/>ON EVERYDAY FINANCE</small></div>
  </section>
  <div className="in-proof"><div><b>01</b><span>Clarity over complexity</span></div><div><b>02</b><span>Security-conscious design</span></div><div><b>03</b><span>Human-centred experience</span></div></div>
  <section className="in-section" id="approach"><div className="in-section-intro"><small>01 / OUR APPROACH</small><h2>Financial tools should feel<br/><em>clear, calm and in control.</em></h2><p>We believe a good digital experience starts with making the important things easier to understand. InteNegra is being developed around that principle.</p></div><div className="in-feature-grid" id="experience">{features.map((f,i)=>{const Icon=f.icon;return <article key={f.title}><div className="in-feature-icon"><Icon size={20}/></div><small>0{i+1}</small><h3>{f.title}</h3><p>{f.copy}</p><span>THE INTENEGRA EXPERIENCE</span></article>})}</div></section>
  <section className="in-security" id="security"><div><small>02 / SECURITY & TRANSPARENCY</small><h2>Trust is built into<br/><em>the details.</em></h2><p>We are building the platform in stages. Account access and displayed balances currently operate as a development simulation; no live deposits, withdrawals or payment processing are available.</p><a href="?portal=banking">Open customer access <ArrowRight size={15}/></a></div><div className="in-security-card"><LockKeyhole size={24}/><b>Designed with care.</b><p>Clear status indicators, protected sign-in and transparent product boundaries.</p><div><span/><span/><span/></div><small>PLATFORM DEVELOPMENT IN PROGRESS</small></div></section>
  <footer className="in-footer"><Brand/><span>© 2026 InteNegra · Digital financial experience</span><span>Development simulation. Not a bank or a provider of regulated financial services.</span><a href="#home">Back to top ↑</a></footer>
 </main>
}

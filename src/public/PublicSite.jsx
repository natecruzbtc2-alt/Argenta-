import React from 'react';
import { ArrowRight, ArrowUpRight, ShieldCheck, Wallet, CreditCard, Building2, Globe2, CircleHelp, LockKeyhole, Sparkles, Menu } from 'lucide-react';
import './public.css';
import WalletConnect from '../crypto/WalletConnect.jsx';

const pages = [
  { path:'/', label:'Home' },
  { path:'/personal-banking', label:'Personal' },
  { path:'/business-banking', label:'Business' },
  { path:'/cards', label:'Cards' },
  { path:'/payments', label:'Payments' },
  { path:'/crypto', label:'Crypto' },
  { path:'/security', label:'Security' },
  { path:'/about', label:'About' },
  { path:'/contact', label:'Support' }
];

const content = {
  '/personal-banking': {
    eyebrow:'PERSONAL BANKING', title:'Your money, in a clearer light.', intro:'A considered place for everyday finances, account visibility and the decisions that move life forward.',
    points:[['Accounts with context','A clear view of account details, balances and activity when connected services are available.'],['Everyday movement','A considered payments experience designed around transparency and control.'],['One financial view','Bring account activity and supported digital assets into one customer experience.']],
    icon:Wallet
  },
  '/business-banking': {
    eyebrow:'BUSINESS BANKING', title:'A more considered way to do business.', intro:'Financial tools for founders and teams who value clarity, visibility and control as they grow.',
    points:[['Business account overview','A structured view of business account information and activity.'],['Payment operations','Clear payment requests, review states and transaction records.'],['Digital asset readiness','A roadmap for supported business crypto services, subject to provider and jurisdiction availability.']],
    icon:Building2
  },
  '/cards': {
    eyebrow:'CARDS', title:'A card experience with clarity built in.', intro:'Explore the InteNegra card proposition, with transparent controls and a clear view of availability.',
    points:[['Card controls','A dedicated place for card status and controls when an issuing partner is connected.'],['Physical and virtual','Card options depend on issuer, supported markets and programme approval.'],['Security first','Sensitive card credentials remain with the authorised issuer and are never stored in the InteNegra browser app.']],
    icon:CreditCard
  },
  '/payments': {
    eyebrow:'PAYMENTS', title:'Move value with confidence.', intro:'A straightforward payments experience designed around clear details, visible status and accountable operations.',
    points:[['Transfers','A clear flow for supported transfer types and destinations.'],['Transaction visibility','Follow submitted, pending, processing, settled and failed states.'],['Operational oversight','Payment services require verified banking or payment partners before live transfers can be enabled.']],
    icon:ArrowRight
  },
  '/crypto': {
    eyebrow:'CRYPTO', title:'Digital assets are central to InteNegra.', intro:'Crypto is a core part of the InteNegra product vision: wallets, asset visibility, buying and selling, and on-chain transfers within one coherent experience.',
    points:[['Crypto wallet','Connect MetaMask or Trust Wallet to view your public wallet address, network and on-chain balance.'],['Buy and sell','Buy, sell and swap using the wallet-native features available in MetaMask or Trust Wallet. InteNegra does not operate an exchange.'],['Deposits and withdrawals','Receive to your own connected wallet address and send only after reviewing and approving the transaction in your wallet.'],['Responsible by design','InteNegra never holds recovery phrases or private keys. Wallet support is limited to MetaMask and Trust Wallet.']],
    icon:Globe2,
    featured:true
  },
  '/security': {
    eyebrow:'SECURITY', title:'Trust is built into every layer.', intro:'Security is not a feature at the edge of the experience. It shapes identity, access, data and every financial operation.',
    points:[['Account protection','Authentication, verification and session controls.'],['Operational safeguards','Role-based access, audit trails and independent approval controls.'],['Crypto safeguards','Provider custody controls, transaction screening and signed event processing before live crypto operations.']],
    icon:LockKeyhole
  },
  '/about': {
    eyebrow:'ABOUT INTENEGRA', title:'A different perspective on finance.', intro:'InteNegra brings traditional financial experiences and digital assets together through a clear, deliberate and human-centred product philosophy.',
    points:[['Clarity','Make complex financial information easier to understand.'],['Control','Give customers transparent choices and meaningful visibility.'],['Connection','Bring accounts, payments and crypto into a coherent experience.']],
    icon:Sparkles
  },
  '/contact': {
    eyebrow:'CONTACT & SUPPORT', title:'A clear path to the right support.', intro:'Questions about InteNegra, account access or the product roadmap? Reach the team through the available support channel.',
    points:[['Customer assistance','Account and access support for registered customers.'],['Product enquiries','Learn about the platform and planned services.'],['Service status','Live availability will be clearly stated; provider-dependent features will not be presented as active before verification.']],
    icon:CircleHelp
  }
};

function Brand(){return <a className="in-brand" href="/" aria-label="InteNegra home"><span className="in-brand-mark">I<span>N</span></span><span>intenegra<span className="in-gold">.</span></span></a>}

function Header({active}) {
  return <header className="in-public-header">
    <Brand/>
    <nav aria-label="Main navigation">{pages.slice(1).map(p=><a key={p.path} className={active===p.path?'active':''} href={p.path}>{p.label}</a>)}</nav>
    <a className="in-client-link" href="/app">Client access <ArrowUpRight size={15}/></a>
    <details className="in-mobile-menu"><summary aria-label="Open navigation"><Menu size={20}/></summary><div className="in-mobile-links">{pages.map(p=><a key={p.path} href={p.path}>{p.label}</a>)}<a href="/app">Client access</a></div></details>
  </header>
}

function Footer(){
  return <footer className="in-public-footer"><Brand/><div className="in-footer-links">{pages.slice(1).map(p=><a key={p.path} href={p.path}>{p.label}</a>)}</div><p>© {new Date().getFullYear()} InteNegra. Financial and crypto services are subject to provider availability, eligibility and applicable regulation.</p></footer>
}

function Home(){
  return <>
    <section className="in-public-hero">
      <div className="in-hero-grid"/>
      <div className="in-hero-copy"><span className="in-eyebrow"><i/> INDEPENDENT DIGITAL FINANCE</span><h1>Finance, with<br/><em>another dimension.</em></h1><p>Traditional financial experiences and digital assets, brought together with clarity, control and intention.</p><div className="in-actions"><a className="in-button" href="/crypto">Explore crypto <ArrowUpRight size={17}/></a><a className="in-text-link" href="/personal-banking">Discover InteNegra <ArrowRight size={16}/></a></div><div className="in-hero-caption">CLARITY IS A FORM OF FREEDOM <span>IN / 001</span></div></div>
      <div className="in-hero-art" aria-label="Abstract forest-green and gold InteNegra artwork"><div className="in-art-orbit orbit-1"/><div className="in-art-orbit orbit-2"/><div className="in-art-core">IN<span>°</span></div><div className="in-art-label">DIGITAL FINANCE<br/>REIMAGINED</div></div>
    </section>
    <section className="in-intro-section"><span className="in-eyebrow">THE INTENEGRA APPROACH</span><h2>One financial world.<br/><em>More ways to move.</em></h2><p>From everyday accounts and payments to crypto wallets and digital asset transfers, InteNegra is designed as one connected experience—not separate products stitched together.</p></section>
    <section className="in-product-grid">{[
      ['/personal-banking','Personal banking','A clear view of the everyday.','01',Wallet],
      ['/business-banking','Business banking','Tools for the next stage of growth.','02',Building2],
      ['/cards','Cards','A considered card experience.','03',CreditCard],
      ['/payments','Payments','Clarity from request to settlement.','04',ArrowRight],
      ['/crypto','Crypto','Wallets, markets and on-chain movement.','05',Globe2],
      ['/security','Security','Protection at every layer.','06',ShieldCheck]
    ].map(([href,title,copy,n,Icon])=><a className={href==='/crypto'?'in-product-card crypto-card':'in-product-card'} href={href} key={href}><span>{n} / INTENEGRA</span><Icon size={23}/><h3>{title}</h3><p>{copy}</p><b>Explore <ArrowUpRight size={15}/></b></a>)}</section>
    <section className="in-crypto-banner"><div><span className="in-eyebrow">A CORE PART OF THE PLATFORM</span><h2>Crypto is not an add-on.<br/><em>It is part of the architecture.</em></h2><p>Connect MetaMask or Trust Wallet. Your keys remain yours; InteNegra reads public wallet information and lets you approve transactions inside your wallet.</p><a className="in-button" href="/crypto">Discover InteNegra Crypto <ArrowUpRight size={17}/></a></div><div className="in-crypto-symbol">₿<span>Ξ</span></div></section>
  </>
}

function DetailPage({page,isSupport=false}){
  const Icon=page.icon;
  return <section className={page.featured?'in-detail in-detail-featured':'in-detail'}>
    <div className="in-detail-top"><span className="in-eyebrow">{page.eyebrow}</span><span>INTENEGRA / {page.eyebrow.split(' ')[0]}</span></div>
    <div className="in-detail-layout"><div><div className="in-detail-icon"><Icon size={26}/></div><h1>{page.title}</h1><p className="in-detail-intro">{page.intro}</p><a className="in-button" href="/app">Enter client access <ArrowUpRight size={17}/></a></div><div className="in-detail-points">{page.points.map(([title,copy],i)=><article key={title}><span>0{i+1}</span><div><h2>{title}</h2><p>{copy}</p></div></article>)}</div></div>
    {isSupport&&<section className="in-support-contact"><div><span className="in-eyebrow">REGISTERED CUSTOMERS</span><h2>Speak to the support team.</h2><p>Sign in to send a secure support request, receive a ticket reference and track replies from the InteNegra operations team.</p><a className="in-button" href="/app/support">Open customer support <ArrowUpRight size={17}/></a></div><div className="in-support-note"><ShieldCheck size={22}/><b>Secure, trackable requests</b><span>Your messages are linked to your customer account. Never share passwords, one-time codes or wallet recovery phrases.</span></div></section>}{page.featured&&<><div className="in-crypto-wallet-area"><WalletConnect/></div><div className="in-crypto-status"><ShieldCheck size={17}/><p>MetaMask and Trust Wallet are the only supported wallet apps. Wallet connection reads public blockchain data; signing and transaction approval stay inside your chosen wallet. No custody, exchange or fiat on/off-ramp is provided by InteNegra.</p></div></>}
  </section>
}

export default function PublicSite(){
  const path=window.location.pathname.replace(/\/$/,'')||'/';
  const page=content[path];
  return <main className="in-public"><Header active={path}/>{page?<DetailPage page={page} isSupport={path==='/contact'}/>:<Home/>}<Footer/></main>
}

import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Portal from './portal/Portal.jsx';
import './styles.css';

class PortalErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('InteNegra application render failure:', error); }
  render() {
    if (this.state.failed) return (
      <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,background:'#f5f8f5',color:'#17251f',fontFamily:'Arial,sans-serif'}}>
        <section style={{maxWidth:460,padding:28,background:'#fff',border:'1px solid #dce5dc',borderRadius:12}}>
          <h1 style={{marginTop:0}}>We’re restoring your customer portal</h1>
          <p>The page encountered an error while loading. Your account records have not been changed. Reload the page to try again.</p>
          <button onClick={()=>window.location.reload()} style={{padding:'12px 18px',background:'#176344',color:'#fff',border:0,borderRadius:6,fontWeight:700}}>Reload portal</button>
        </section>
      </main>
    );
    return this.props.children;
  }
}

const params = new URLSearchParams(window.location.search);
const isCustomerPlatform = window.location.pathname.startsWith('/app') || params.get('portal') === 'banking';
const Root = isCustomerPlatform ? Portal : App;

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);

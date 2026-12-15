import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Portal from './portal/Portal.jsx';
import './styles.css';

const params = new URLSearchParams(window.location.search);
const isCustomerPlatform = window.location.pathname.startsWith('/app') || params.get('portal') === 'banking';
const Root = isCustomerPlatform ? Portal : App;

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);

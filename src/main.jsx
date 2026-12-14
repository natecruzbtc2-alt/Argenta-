import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Portal from './portal/Portal.jsx';
import './styles.css';
const Root = new URLSearchParams(window.location.search).get('portal') === 'banking' ? Portal : App;
createRoot(document.getElementById('root')).render(<React.StrictMode><Root /></React.StrictMode>);

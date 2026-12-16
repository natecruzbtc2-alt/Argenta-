import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

// Firebase web-app configuration for the InteNegra/Argenta project.
// These values identify the Firebase web app; access is enforced by Auth and Firestore rules.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBfkDJBp_Of9CQhs9qXsWs5zUeQQxu3MAU',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'integra-58639.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'integra-58639',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'integra-58639.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '679945486124',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:679945486124:web:44e0ed12f4e7f9a0353689',
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(Boolean);
export const app = isFirebaseConfigured ? (getApps().length ? getApp() : initializeApp(firebaseConfig)) : null;
const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY || '6LfLT0kuAAAAAEvHRCc8dfzF9Wnprm23lGgsOOwv';
// reCAPTCHA Enterprise site keys are public. This initializes App Check before
// Firebase services are used. Enable Firestore enforcement only after metrics
// confirm legitimate production clients are receiving valid App Check tokens.
export const appCheck = app && appCheckSiteKey
  ? initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey), isTokenAutoRefreshEnabled: true })
  : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const walletFunctions = app ? getFunctions(app, 'europe-west2') : null;

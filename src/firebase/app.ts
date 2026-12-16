import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

import { firebaseConfig } from './config';

const env = import.meta.env;

/**
 * `npm run dev:emu` (Vite mode "emulator") talks to local Firebase emulators
 * instead of the real project. A "demo-" project id never touches the cloud.
 */
export const usingEmulators = env.MODE === 'emulator' || env.VITE_USE_EMULATORS === 'true';

const config = usingEmulators
  ? { apiKey: 'demo-api-key', authDomain: 'demo-hisaab.firebaseapp.com', projectId: 'demo-hisaab', appId: 'demo-app' }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain,
      projectId: env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
      appId: env.VITE_FIREBASE_APP_ID || firebaseConfig.appId,
    };

/** False when a production build is missing its VITE_FIREBASE_* settings. */
export const isConfigured = Boolean(config.apiKey && config.projectId);

function init(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  const app = initializeApp(config);
  // Email + password only, so Auth is set up without the popup/redirect
  // machinery getAuth() adds (Google's gapi script and a hidden iframe, which
  // phones and Safari otherwise load at start-up): less to download, and the
  // Content-Security-Policy needn't allow either. Sessions are kept where
  // getAuth() keeps them (IndexedDB, else localStorage), so nobody is signed out.
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  // Offline-first: data is cached in IndexedDB, the app opens with no network,
  // and writes made offline are queued and uploaded when back online.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (usingEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
  }
  return { app, auth, db };
}

const instance = isConfigured ? init() : null;

/**
 * App Check (optional): with VITE_RECAPTCHA_SITE_KEY set, every request
 * carries proof that it comes from this web app on a real browser
 * (reCAPTCHA v3, invisible), so once enforcement is switched on in the
 * Firebase console, scripts calling the API directly are turned away. Without
 * the key nothing is loaded at all. Never with the emulators.
 * Sync starts after this has settled (firebase/sync.ts).
 */
// Read straight from import.meta.env so a build without the key drops this code entirely.
const siteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
export const appCheckReady: Promise<void> =
  instance && siteKey && !usingEmulators
    ? import('firebase/app-check')
        .then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
          initializeAppCheck(instance.app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: true });
        })
        .catch((err) => console.warn('App Check could not start', err))
    : Promise.resolve();

/** Firebase handles. Only call after checking `isConfigured` (the app shows a setup screen otherwise). */
export function fb(): { auth: Auth; db: Firestore } {
  if (!instance) throw new Error('Firebase is not configured. See README → "Set up Firebase".');
  return instance;
}

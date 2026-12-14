import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

const env = import.meta.env;

/**
 * Local development without a real Firebase project talks to the Firebase
 * emulators (`npm run dev:emu`). A "demo-" project id never touches the cloud.
 */
export const usingEmulators = env.VITE_USE_EMULATORS === 'true' || (env.DEV && !env.VITE_FIREBASE_API_KEY);

const config = usingEmulators
  ? { apiKey: 'demo-api-key', authDomain: 'demo-hisaab.firebaseapp.com', projectId: 'demo-hisaab', appId: 'demo-app' }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    };

/** False when a production build is missing its VITE_FIREBASE_* settings. */
export const isConfigured = Boolean(config.apiKey && config.projectId);

function init(): { auth: Auth; db: Firestore } {
  const app = initializeApp(config);
  const auth = getAuth(app);
  // Offline-first: data is cached in IndexedDB, the app opens with no network,
  // and writes made offline are queued and uploaded when back online.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (usingEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
  }
  return { auth, db };
}

const instance = isConfigured ? init() : null;

/** Firebase handles. Only call after checking `isConfigured` (the app shows a setup screen otherwise). */
export function fb(): { auth: Auth; db: Firestore } {
  if (!instance) throw new Error('Firebase is not configured. See README → "Set up Firebase".');
  return instance;
}

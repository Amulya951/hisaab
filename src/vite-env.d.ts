/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Firebase web-app config (Firebase console → Project settings → Your apps). Public by design. */
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  /**
   * Optional reCAPTCHA v3 site key: turns on Firebase App Check
   * (src/firebase/app.ts). Public by design, like the Firebase config.
   */
  readonly VITE_RECAPTCHA_SITE_KEY?: string;
  /** "true" to use the local Firebase emulators (npm run dev:emu). */
  readonly VITE_USE_EMULATORS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

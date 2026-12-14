/**
 * The Firebase project this copy of Hisaab uses.
 *
 * These values are NOT secrets: Firebase web config is shipped to every
 * visitor's browser and only identifies the project. What protects the data
 * is firestore.rules (deployed to the project) plus email verification.
 *
 * Running your own copy? Replace these with your project's values
 * (Firebase console → Project settings → Your apps → Web app), or set the
 * VITE_FIREBASE_* environment variables, which take precedence.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyCQWQ-jNx3K0GpkAHtV6GKIMvTimVbtBkQ',
  authDomain: 'hisaab-split-dirb.firebaseapp.com',
  projectId: 'hisaab-split-dirb',
  appId: '1:139214831569:web:a828c9574707ec8457eaf0',
};

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { startSync } from './firebase/sync';
import { parseInviteToken } from './lib/invite';
import { usePrefs } from './store/usePrefs';

// Invite link (…/?join=TOKEN): remember the token so it survives signing up
// and verifying the email, then tidy the address bar so it isn't bookmarked
// or shared by accident.
const url = new URL(location.href);
if (url.searchParams.has('join')) {
  const token = parseInviteToken(url.href);
  if (token) usePrefs.getState().setPendingJoin(token);
  url.searchParams.delete('join');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

startSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

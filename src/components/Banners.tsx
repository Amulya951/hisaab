import { useState } from 'react';
import { CloudOff, UploadCloud } from 'lucide-react';
import { migrateLocalData, writeErrorMessage } from '../firebase/actions';
import { readLegacyState } from '../lib/migrate';
import { useCloud } from '../store/useCloud';
import { usePrefs } from '../store/usePrefs';
import { toast } from './ui/Toast';
import { btn } from './ui/styles';

/** Shown while offline: everything still works and syncs later. */
export function OfflineBanner() {
  const online = useCloud((s) => s.online);
  if (online) return null;
  return (
    <div role="status" className="mx-4 mt-3 flex items-center gap-2 rounded-2xl bg-surface-2 px-3 py-2 text-xs text-muted">
      <CloudOff className="size-4 shrink-0" />
      You're offline. Changes are saved on this phone and sync when you're back online.
    </div>
  );
}

const V1_KEY = 'hisaab';
const V1_BACKUP_KEY = 'hisaab-v1-backup';

/**
 * Hisaab v1 kept groups only on this device. Offer once to move them into the
 * account (you become the host; friends become "not joined" people you can
 * invite). The old data is kept under another key, never deleted.
 */
export function MigrateBanner() {
  const [legacy] = useState(() => readLegacyState(localStorage.getItem(V1_KEY)));
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const setActiveGroup = usePrefs((s) => s.setActiveGroup);

  if (!legacy || hidden) return null;
  const n = legacy.groups.length;

  const move = async () => {
    setBusy(true);
    try {
      const moved = await migrateLocalData(legacy);
      const raw = localStorage.getItem(V1_KEY);
      if (raw) localStorage.setItem(V1_BACKUP_KEY, raw);
      localStorage.removeItem(V1_KEY);
      setActiveGroup(legacy.groups[0]?.id ?? null);
      toast(moved > 0 ? `Moved ${moved} ${moved === 1 ? 'group' : 'groups'} to your account` : 'Already in your account');
      setHidden(true);
    } catch (err) {
      toast(writeErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-4 mt-3 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <UploadCloud className="size-4 text-pos" /> {n} {n === 1 ? 'group' : 'groups'} saved on this device
      </p>
      <p className="mt-1 text-muted">
        Move {n === 1 ? 'it' : 'them'} into your account so friends can join and add expenses too. You'll be the host.
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" className={btn.smallAccent} onClick={move} disabled={busy}>
          {busy ? 'Moving…' : 'Move to my account'}
        </button>
        <button type="button" className={btn.small} onClick={() => setHidden(true)} disabled={busy}>
          Later
        </button>
      </div>
    </div>
  );
}

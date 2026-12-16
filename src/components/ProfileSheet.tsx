import { useRef, useState, type FormEvent } from 'react';
import { BadgeCheck, Camera, Download, KeyRound, LogOut, Trash2 } from 'lucide-react';
import { MIN_PASSWORD, authErrorMessage, changePassword, signOutUser } from '../firebase/auth';
import { exportAllData, saveProfile, tryWrite, writeErrorMessage } from '../firebase/actions';
import { useCloud } from '../store/useCloud';
import { createBackup } from '../lib/backup';
import { photoToDataUrl } from '../utils/image';
import { downloadText } from '../utils/download';
import { Sheet } from './ui/Sheet';
import { Avatar } from './ui/Avatar';
import { toast } from './ui/Toast';
import { btn, cx, input, label } from './ui/styles';

export function ProfileSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Your account">
      <ProfileBody />
    </Sheet>
  );
}

function ProfileBody() {
  const user = useCloud((s) => s.user);
  const profile = useCloud((s) => (s.user ? s.profiles[s.user.uid] : undefined));
  const currentName = profile?.name ?? user?.displayName ?? '';
  const photo = profile?.photo ?? null;

  const [name, setName] = useState(currentName);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!user) return null;

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await photoToDataUrl(file);
      if (tryWrite(() => saveProfile({ name: currentName || name, photo: dataUrl })) !== null) toast('Photo updated');
    } catch (err) {
      toast((err as Error).message || 'Couldn’t use that photo.');
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const saveName = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast('Enter a name.');
    if (tryWrite(() => saveProfile({ name, photo })) !== null) toast('Name saved');
  };

  // Every group's full history, read once now (only the open group's is kept on the device).
  const backup = async () => {
    setBackupBusy(true);
    try {
      const data = await exportAllData();
      downloadText(`hisaab-backup-${new Date().toISOString().slice(0, 10)}.json`, createBackup(data));
    } catch (err) {
      toast(writeErrorMessage(err));
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Photo */}
      <div className="flex flex-col items-center gap-3">
        <Avatar id={user.uid} name={currentName || user.email} size="lg" photo={photo} me />
        <div className="flex gap-2">
          <button type="button" className={btn.small} onClick={() => fileRef.current?.click()} disabled={photoBusy}>
            <Camera className="size-4" /> {photoBusy ? 'Saving…' : photo ? 'Change photo' : 'Add photo'}
          </button>
          {photo && (
            <button
              type="button"
              className={btn.small}
              onClick={() => {
                if (tryWrite(() => saveProfile({ name: currentName, photo: null })) !== null) toast('Photo removed');
              }}
            >
              <Trash2 className="size-4" /> Remove
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Choose a profile photo"
          onChange={(e) => void pickPhoto(e.target.files?.[0])}
        />
      </div>

      {/* Name */}
      <form onSubmit={saveName}>
        <label htmlFor="profile-name" className={label}>
          Your name
        </label>
        <div className="flex gap-2">
          <input
            id="profile-name"
            className={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoComplete="name"
          />
          <button type="submit" className={cx(btn.primary, 'px-4')} disabled={!name.trim() || name.trim() === currentName}>
            Save
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">Your name and photo are shown to people in your groups. Your email isn't.</p>
      </form>

      {/* Email */}
      <div>
        <p className={label}>Email</p>
        <p className="flex items-center gap-2 break-all">
          {user.email}
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-pos">
            <BadgeCheck className="size-3.5" /> Verified
          </span>
        </p>
      </div>

      <PasswordSection />

      <div className="-mx-2 flex flex-col border-t border-line pt-3">
        <button
          type="button"
          className="flex h-12 items-center gap-4 rounded-md px-3 text-left font-medium transition hover:bg-surface-2 disabled:opacity-40"
          onClick={() => void backup()}
          disabled={backupBusy}
        >
          <Download className="size-5 text-muted" /> {backupBusy ? 'Preparing backup…' : 'Download a backup (JSON)'}
        </button>
        <button
          type="button"
          className="flex h-12 items-center gap-4 rounded-md px-3 text-left font-medium text-danger transition hover:bg-surface-2"
          onClick={() => void signOutUser()}
        >
          <LogOut className="size-5" /> Sign out
        </button>
      </div>
    </div>
  );
}

/** Changing the password needs the current one, and signs out your other devices. */
function PasswordSection() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) {
    return (
      <button type="button" className={cx(btn.secondary, 'w-full')} onClick={() => setOpen(true)}>
        <KeyRound className="size-4" /> Change password
      </button>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (next.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (next === current) return setError('Pick a password different from the current one.');
    setBusy(true);
    try {
      await changePassword(current, next);
      toast('Password changed. Your other devices will be signed out.');
      setOpen(false);
      setCurrent('');
      setNext('');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-md bg-surface-2/60 p-4" noValidate>
      <p className="font-semibold">Change password</p>
      <input
        className={input}
        type="password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        placeholder="Current password"
        aria-label="Current password"
        autoComplete="current-password"
      />
      <input
        className={input}
        type="password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        placeholder={`New password (${MIN_PASSWORD}+ characters)`}
        aria-label="New password"
        autoComplete="new-password"
      />
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={btn.secondary} onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button type="submit" className={cx(btn.primary, 'h-11')} disabled={busy || !current || !next}>
          {busy ? 'Saving…' : 'Update'}
        </button>
      </div>
    </form>
  );
}

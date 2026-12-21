import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { joinWithInvite, previewInvite, writeErrorMessage, type InvitePreview } from '../firebase/actions';
import { useCloud } from '../store/useCloud';
import { usePrefs } from '../store/usePrefs';
import { Sheet } from './ui/Sheet';
import { toast } from './ui/Toast';
import { btn, cx } from './ui/styles';

/**
 * Opens after signing in when this device was opened from an invite link
 * (main.tsx saves the ?join= token). Asks before joining.
 */
export function JoinSheet() {
  const token = usePrefs((s) => s.pendingJoin);
  const setPendingJoin = usePrefs((s) => s.setPendingJoin);
  const groupsLoaded = useCloud((s) => s.groupsLoaded);

  return (
    <Sheet open={!!token && groupsLoaded} onClose={() => setPendingJoin(null)} title="Join a group">
      {token && <JoinBody key={token} token={token} />}
    </Sheet>
  );
}

type State =
  | { kind: 'loading' }
  | { kind: 'invalid'; expired: boolean }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; invite: InvitePreview; already: boolean };

function JoinBody({ token }: { token: string }) {
  const setPendingJoin = usePrefs((s) => s.setPendingJoin);
  const setActiveGroup = usePrefs((s) => s.setActiveGroup);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  useEffect(() => {
    let alive = true;
    previewInvite(token)
      .then((invite) => {
        if (!alive) return;
        if (!invite || invite === 'expired') return setState({ kind: 'invalid', expired: invite === 'expired' });
        const already = useCloud.getState().groups.some((g) => g.id === invite.groupId);
        setState({ kind: 'ready', invite, already });
      })
      .catch((err) => alive && setState({ kind: 'error', message: writeErrorMessage(err) }));
    return () => {
      alive = false;
    };
  }, [token, attempt]);

  const done = () => setPendingJoin(null);

  const open = (groupId: string) => {
    setActiveGroup(groupId);
    done();
  };

  const join = async (invite: InvitePreview) => {
    setJoining(true);
    setJoinError('');
    try {
      await joinWithInvite(invite);
      toast(`Joined "${invite.groupName}"`);
      open(invite.groupId);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      setJoinError(
        code === 'permission-denied'
          ? 'This link can’t be used anymore. It may have expired, been used already or been reset by the host. Ask them for a new one.'
          : writeErrorMessage(err),
      );
    } finally {
      setJoining(false);
    }
  };

  if (state.kind === 'loading') {
    return <p className="py-6 text-center text-muted">Checking the invite…</p>;
  }

  if (state.kind === 'invalid') {
    return (
      <div className="space-y-4 text-center">
        <p className="text-muted">
          {state.expired
            ? 'This invite link has expired. Group links work for 30 days. Ask someone in the group for a new one.'
            : "This invite link doesn't work anymore. The host may have reset it. Ask them to send you a new one."}
        </p>
        <button type="button" className={cx(btn.secondary, 'w-full')} onClick={done}>
          OK
        </button>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="space-y-4 text-center">
        <p className="text-muted">{state.message}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btn.secondary} onClick={done}>
            Not now
          </button>
          <button type="button" className={cx(btn.primary, 'h-11')} onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const { invite, already } = state;

  if (already) {
    return (
      <div className="space-y-4 text-center">
        <p>
          You're already in <strong>{invite.groupName}</strong>.
        </p>
        <button type="button" className={cx(btn.primary, 'w-full')} onClick={() => open(invite.groupId)}>
          Open group
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-lg bg-accent/15 text-pos">
          <UserPlus className="size-7" />
        </span>
        <p className="mt-3 text-sm text-muted">You've been invited to</p>
        <p className="font-display text-xl font-medium">{invite.groupName}</p>
      </div>

      <p className="rounded-md bg-surface-2 p-3 text-sm text-muted">
        {invite.memberName ? (
          <>
            This link is for <strong className="text-ink">{invite.memberName}</strong>. If that's you, join to take over
            their spot: expenses already added for {invite.memberName} become yours.
          </>
        ) : (
          <>Everyone in the group will see your name and photo, and you'll see and add the group's expenses.</>
        )}
      </p>

      {joinError && (
        <p className="text-sm text-danger" role="alert">
          {joinError}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={btn.secondary} onClick={done}>
          Not now
        </button>
        <button type="button" className={cx(btn.primary, 'h-11')} onClick={() => join(invite)} disabled={joining}>
          {joining ? 'Joining…' : invite.memberName ? `Join as ${invite.memberName}` : 'Join group'}
        </button>
      </div>
    </div>
  );
}

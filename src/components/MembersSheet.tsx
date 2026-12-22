import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, Link2, Pencil, RotateCcw, Share2, UserPlus, X } from 'lucide-react';
import type { Member } from '../types';
import { formatINR } from '../lib/money';
import { inviteMessage } from '../lib/invite';
import {
  addMember,
  createPersonalInvite,
  groupInviteUrl,
  groupLinkStatus,
  removeMember,
  renameMember,
  resetGroupInvite,
  tryWrite,
  writeErrorMessage,
  type LinkStatus,
} from '../firebase/actions';
import { useCloud } from '../store/useCloud';
import type { GroupView } from '../store/useGroupView';
import { copyText } from '../utils/clipboard';
import { shareText } from '../utils/share';
import { Sheet } from './ui/Sheet';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Avatar } from './ui/Avatar';
import { toast } from './ui/Toast';
import { btn, cx, input } from './ui/styles';

export function MembersSheet({ open, onClose, view }: { open: boolean; onClose: () => void; view: GroupView }) {
  return (
    <Sheet open={open} onClose={onClose} title="Members">
      <MembersEditor view={view} />
    </Sheet>
  );
}

async function shareInvite(text: string) {
  const res = await shareText(text);
  if (res === 'copied') toast('Invite copied. Paste it in WhatsApp.');
  else if (res === 'failed') toast("Couldn't copy on this browser");
}

function MembersEditor({ view }: { view: GroupView }) {
  const { group, activeMembers, balances, isHost } = view;
  const allEntries = useCloud((s) => s.entries[group.id]);

  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const res = tryWrite(() => addMember(group, name));
    if (!res) return; // not sent (too fast): keep the name typed
    if (res.ok) {
      setName('');
      setError('');
      inputRef.current?.focus(); // stay ready to add the next person
    } else {
      setError(res.reason);
    }
  };

  const confirmRemove = () => {
    if (!toRemove) return;
    const res = tryWrite(() =>
      removeMember(group, toRemove.id, {
        balances,
        entries: allEntries ?? view.entries,
        complete: view.historyComplete,
      }),
    );
    if (!res) return; // not sent (too fast): the dialog stays open
    toast(res.ok ? `Removed ${view.fullNameOf(toRemove.id)}` : res.reason);
    setToRemove(null);
  };

  const removing = toRemove ? { name: view.fullNameOf(toRemove.id), joined: view.hasJoined(toRemove.id) } : null;

  return (
    <>
      <GroupLinkCard view={view} />

      {isHost && (
        <>
          <form onSubmit={add} className="mt-5 flex gap-2">
            <input
              ref={inputRef}
              className={input}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Add someone by name"
              aria-label="Name of the person to add"
              maxLength={30}
              autoComplete="off"
            />
            <button type="submit" className={cx(btn.primary, 'px-4')} aria-label="Add person" disabled={!name.trim()}>
              <UserPlus className="size-5" />
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-danger">{error}</p>}
          <p className="mt-2 text-xs text-muted">
            You can split with people before they join. Tap <strong>Invite</strong> next to someone to send them their
            own link, so their expenses so far become theirs.
          </p>
        </>
      )}

      <ul className="mt-4 divide-y divide-line">
        {activeMembers.map((m) => (
          <MemberRow
            key={m.id}
            view={view}
            member={m}
            balance={balances[m.id] ?? 0}
            onRemove={() => {
              const b = balances[m.id] ?? 0;
              // Check up front so we don't ask "are you sure?" only to refuse.
              if (b !== 0) {
                const what = b > 0 ? `is owed ${formatINR(b)}` : `owes ${formatINR(-b)}`;
                toast(`${view.fullNameOf(m.id)} still ${what}. Settle up first.`);
              } else {
                setToRemove(m);
              }
            }}
          />
        ))}
      </ul>

      {view.pastMembers.length > 0 && (
        <section aria-labelledby="past-heading" className="mt-5">
          <h3 id="past-heading" className="text-xs font-semibold tracking-wider text-muted uppercase">
            Past members
          </h3>
          <ul className="mt-1 divide-y divide-line">
            {view.pastMembers.map((m) => {
              const b = balances[m.id] ?? 0;
              return (
                <li key={m.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{view.fullNameOf(m.id)}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {m.leftAt ? `Left ${shortDate(m.leftAt)}` : 'Removed'}
                    {b !== 0 && (
                      <span className={b > 0 ? 'text-pos' : 'text-neg'}>
                        {b > 0 ? ` · is owed ${formatINR(b)}` : ` · owes ${formatINR(-b)}`}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!isHost && (
        <p className="mt-4 rounded-md bg-surface-2 p-3 text-xs text-muted">
          Only the host, {view.fullNameOf(group.hostMemberId)}, can add, rename or remove people.
        </p>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? ''}?`}
        message={
          removing?.joined
            ? `${removing.name} will lose access to this group. Past expenses keep their name.`
            : "They'll be hidden from new expenses. Past expenses keep their name, and adding them again later restores them."
        }
        confirmLabel="Remove"
        onConfirm={confirmRemove}
        onCancel={() => setToRemove(null)}
      />
    </>
  );
}

const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/**
 * The group's shareable link. Anyone in the group can share it; only the host
 * can reset it. Links work for 30 days; an expired one is replaced by the host.
 */
function GroupLinkCard({ view }: { view: GroupView }) {
  const { group, isHost } = view;
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  // Checked each time the card opens (one read). Unknown (null) while loading or offline.
  const [status, setStatus] = useState<{ token: string; link: LinkStatus } | null>(null);
  const url = groupInviteUrl(group);

  const token = group.inviteToken;
  useEffect(() => {
    let alive = true;
    groupLinkStatus(token)
      .then((link) => alive && setStatus({ token, link }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token]);

  const link = status?.token === token ? status.link : null;
  const dead = link !== null && link.kind !== 'active';

  const reset = async () => {
    setConfirmReset(false);
    setResetting(true);
    try {
      await resetGroupInvite(group);
      toast('New link ready. The old one no longer works.');
    } catch (err) {
      toast(writeErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="rounded-md bg-surface-2/70 p-4">
      <p className="flex items-center gap-2 font-semibold">
        <Link2 className="size-4 text-pos" /> Invite with a link
      </p>
      {dead ? (
        <p className="mt-1 text-sm text-muted" role="status">
          This link has expired, so nobody new can join with it.{' '}
          {isHost ? 'Make a new one to invite people.' : 'Ask the host for a new one.'}
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted">
          Anyone with this link can join "{group.name}" after creating an account.
          {link?.kind === 'active' && link.expiresAt !== null && ` It works until ${shortDate(link.expiresAt)}.`}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {!dead && (
          <>
            <button
              type="button"
              className={btn.smallAccent}
              onClick={() => shareInvite(inviteMessage({ groupName: group.name, url }))}
              disabled={resetting}
            >
              <Share2 className="size-4" /> Share
            </button>
            <button
              type="button"
              className={btn.small}
              disabled={resetting}
              onClick={async () => toast((await copyText(url)) ? 'Link copied' : "Couldn't copy on this browser")}
            >
              <Copy className="size-4" /> Copy link
            </button>
          </>
        )}
        {isHost &&
          (dead ? (
            <button type="button" className={btn.smallAccent} onClick={reset} disabled={resetting}>
              <RotateCcw className="size-4" /> {resetting ? 'Making a new link…' : 'Make a new link'}
            </button>
          ) : (
            <button type="button" className={btn.small} onClick={() => setConfirmReset(true)} disabled={resetting}>
              <RotateCcw className="size-4" /> {resetting ? 'Resetting…' : 'Reset'}
            </button>
          ))}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the invite link?"
        message="The current link stops working, so nobody new can join with it. People already in the group stay."
        confirmLabel="Reset link"
        onConfirm={reset}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}

function MemberRow({
  view,
  member,
  balance,
  onRemove,
}: {
  view: GroupView;
  member: Member;
  balance: number;
  onRemove: () => void;
}) {
  const { group, isHost } = view;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(member.name);
  const [personalLink, setPersonalLink] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const isMe = member.id === view.meId;
  const isGroupHost = member.id === group.hostMemberId;
  const joined = view.hasJoined(member.id);
  const displayName = view.fullNameOf(member.id);

  const save = (e: FormEvent) => {
    e.preventDefault();
    const res = tryWrite(() => renameMember(group, member.id, draft));
    if (!res) return;
    if (res.ok) setEditing(false);
    else toast(res.reason);
  };

  // Creating the link needs the server, so it's a separate tap from sharing:
  // phones only allow the share sheet straight after a tap.
  const makeLink = async () => {
    setCreating(true);
    try {
      setPersonalLink(await createPersonalInvite(group, member));
    } catch (err) {
      toast(writeErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  if (editing) {
    return (
      <li className="py-2">
        <form onSubmit={save} className="flex items-center gap-2">
          <input
            className={cx(input, 'h-10')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={`New name for ${member.name}`}
            maxLength={30}
            autoFocus
          />
          <button type="submit" className={btn.icon} aria-label="Save name">
            <Check className="size-5" />
          </button>
          <button
            type="button"
            className={btn.icon}
            aria-label="Cancel rename"
            onClick={() => {
              setDraft(member.name);
              setEditing(false);
            }}
          >
            <X className="size-5" />
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className="py-2.5">
      <div className="flex items-center gap-3">
        <Avatar id={member.id} name={displayName} />
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5 font-medium">
            <span className="truncate">{displayName}</span>
            {isMe && <Badge>You</Badge>}
            {isGroupHost && <Badge tone="accent">Host</Badge>}
          </p>
          <p className="truncate text-xs">
            <span className={balance > 0 ? 'text-pos' : balance < 0 ? 'text-neg' : 'text-muted'}>
              {balance > 0 ? `gets back ${formatINR(balance)}` : balance < 0 ? `owes ${formatINR(-balance)}` : 'settled up'}
            </span>
            {!joined && <span className="text-muted"> · not joined</span>}
          </p>
        </div>
        {isHost && !joined && (
          <>
            <button type="button" className={btn.small} onClick={makeLink} disabled={creating}>
              {creating ? '…' : 'Invite'}
            </button>
            <button type="button" className={btn.icon} onClick={() => setEditing(true)} aria-label={`Rename ${member.name}`}>
              <Pencil className="size-4" />
            </button>
          </>
        )}
        {isHost && !isGroupHost && (
          <button type="button" className={btn.icon} onClick={onRemove} aria-label={`Remove ${displayName}`}>
            <X className="size-5" />
          </button>
        )}
      </div>

      {personalLink && (
        <div className="animate-fade mt-2 ml-12 rounded-md bg-surface-2/70 p-3 text-sm">
          <p className="text-muted">
            Link for <strong className="text-ink">{member.name}</strong> only. It works once.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className={btn.smallAccent}
              onClick={() => shareInvite(inviteMessage({ groupName: group.name, url: personalLink, forName: member.name }))}
            >
              <Share2 className="size-4" /> Share
            </button>
            <button
              type="button"
              className={btn.small}
              onClick={async () => toast((await copyText(personalLink)) ? 'Link copied' : "Couldn't copy on this browser")}
            >
              <Copy className="size-4" /> Copy link
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function Badge({ children, tone = 'default' }: { children: string; tone?: 'default' | 'accent' }) {
  return (
    <span
      className={cx(
        'shrink-0 rounded-sm px-1.5 py-px text-xs font-medium',
        tone === 'accent' ? 'bg-accent/20 text-pos' : 'bg-surface-2 text-muted',
      )}
    >
      {children}
    </span>
  );
}

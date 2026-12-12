import { useRef, useState, type FormEvent } from 'react';
import { Check, Pencil, UserPlus, X } from 'lucide-react';
import { ME_ID, type Member } from '../types';
import { formatINR } from '../lib/money';
import { useHisaab } from '../store/useHisaab';
import type { GroupView } from '../store/useGroupView';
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

function MembersEditor({ view }: { view: GroupView }) {
  const { group, activeMembers, balances } = view;
  const addMember = useHisaab((s) => s.addMember);
  const removeMember = useHisaab((s) => s.removeMember);

  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const res = addMember(group.id, name);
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
    const res = removeMember(group.id, toRemove.id);
    toast(res.ok ? `Removed ${toRemove.name}` : res.reason);
    setToRemove(null);
  };

  return (
    <>
      <form onSubmit={add} className="flex gap-2">
        <input
          ref={inputRef}
          className={input}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          placeholder="Add a friend's name"
          aria-label="Friend's name"
          maxLength={30}
          autoComplete="off"
          autoFocus={activeMembers.length === 1}
        />
        <button type="submit" className={cx(btn.primary, 'px-4')} aria-label="Add member" disabled={!name.trim()}>
          <UserPlus className="size-5" />
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}

      <ul className="mt-4 divide-y divide-line">
        {activeMembers.map((m) => (
          <MemberRow
            key={m.id}
            groupId={group.id}
            member={m}
            balance={balances[m.id] ?? 0}
            onRemove={() => {
              const b = balances[m.id] ?? 0;
              // Check up front so we don't ask "are you sure?" only to refuse.
              if (b !== 0) {
                const what = b > 0 ? `is owed ${formatINR(b)}` : `owes ${formatINR(-b)}`;
                toast(`${m.name} still ${what}. Settle up first.`);
              } else {
                setToRemove(m);
              }
            }}
          />
        ))}
      </ul>

      {activeMembers.length === 1 && (
        <p className="mt-4 rounded-2xl bg-surface-2 p-4 text-sm text-muted">
          👋 Add the people you split with: flatmates, trip buddies, the office lunch gang.
        </p>
      )}

      <ConfirmDialog
        open={toRemove !== null}
        title={`Remove ${toRemove?.name ?? ''}?`}
        message="They'll be hidden from new expenses. Past expenses keep their name, and adding them again later restores them."
        confirmLabel="Remove"
        onConfirm={confirmRemove}
        onCancel={() => setToRemove(null)}
      />
    </>
  );
}

function MemberRow({
  groupId,
  member,
  balance,
  onRemove,
}: {
  groupId: string;
  member: Member;
  balance: number;
  onRemove: () => void;
}) {
  const renameMember = useHisaab((s) => s.renameMember);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(member.name);
  const isMe = member.id === ME_ID;

  const save = (e: FormEvent) => {
    e.preventDefault();
    const res = renameMember(groupId, member.id, draft);
    if (res.ok) setEditing(false);
    else toast(res.reason);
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
    <li className="flex items-center gap-3 py-2.5">
      <Avatar id={member.id} name={member.name} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {member.name} {isMe && <span className="text-xs font-normal text-muted">(you)</span>}
        </p>
        <p className={cx('text-xs', balance > 0 ? 'text-pos' : balance < 0 ? 'text-neg' : 'text-muted')}>
          {balance > 0 ? `gets back ${formatINR(balance)}` : balance < 0 ? `owes ${formatINR(-balance)}` : 'settled up'}
        </p>
      </div>
      <button type="button" className={btn.icon} onClick={() => setEditing(true)} aria-label={`Rename ${member.name}`}>
        <Pencil className="size-4" />
      </button>
      {!isMe && (
        <button type="button" className={btn.icon} onClick={onRemove} aria-label={`Remove ${member.name}`}>
          <X className="size-5" />
        </button>
      )}
    </li>
  );
}

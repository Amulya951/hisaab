import { useState, type FormEvent } from 'react';
import { createGroup, renameGroup, tryWrite, writeKeys } from '../firebase/actions';
import { useDraftId, useWritePending } from '../firebase/guard';
import { usePrefs } from '../store/usePrefs';
import type { Group } from '../types';
import { Sheet } from './ui/Sheet';
import { ExpenseIcon } from './ui/icons';
import { GROUP_PRESETS } from './ui/iconKeys';
import { toast } from './ui/Toast';
import { btn, chip, input, label } from './ui/styles';


type Props =
  | { mode: 'create'; open: boolean; onClose: () => void; initialName?: string }
  | { mode: 'rename'; open: boolean; onClose: () => void; group: Group };

/** Create a group (optionally with friends in one go) or rename an existing one (host only). */
export function GroupFormSheet(props: Props) {
  // One draft per opening: creating it twice (a double tap) creates one group.
  const draftId = useDraftId(props.open);
  const pending = useWritePending(props.mode === 'create' ? writeKeys.newGroup(draftId) : null);
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={props.mode === 'create' ? 'New group' : 'Rename group'}
      footer={
        <button type="submit" form="group-form" className={`${btn.primary} w-full`} disabled={pending}>
          {props.mode === 'create' ? 'Create group' : 'Save'}
        </button>
      }
    >
      <GroupForm {...props} draftId={draftId} />
    </Sheet>
  );
}

function GroupForm(props: Props & { draftId: string }) {
  const setActiveGroup = usePrefs((s) => s.setActiveGroup);
  const [name, setName] = useState(props.mode === 'create' ? (props.initialName ?? '') : props.group.name);
  const [friends, setFriends] = useState('');
  const [error, setError] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Give the group a name.');
      return;
    }
    if (props.mode === 'create') {
      // "Rahul, Priya and Amit" → ["Rahul", "Priya", "Amit"]
      const names = friends.split(/,|\band\b|\n/i).map((s) => s.trim()).filter(Boolean);
      const id = tryWrite(() => createGroup(name, names, props.draftId));
      if (id === null) return; // not sent (too fast, or a repeat): keep the form
      setActiveGroup(id);
      toast(`Created "${name.trim()}"`);
    } else {
      if (tryWrite(() => renameGroup(props.group, name)) === null) return;
    }
    props.onClose();
  };

  return (
    <form id="group-form" onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="group-name" className={label}>
          Group name
        </label>
        <input
          id="group-name"
          className={input}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          placeholder="e.g. Goa trip"
          autoFocus
          maxLength={40}
          autoComplete="off"
        />
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        {props.mode === 'create' && (
          <div className="mt-3 flex flex-wrap gap-2">
            {GROUP_PRESETS.map((s) => (
              <button key={s.label} type="button" className={chip(name === s.label)} onClick={() => setName(s.label)}>
                <ExpenseIcon icon={s.icon} className="size-4" />
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {props.mode === 'create' && (
        <div>
          <label htmlFor="group-friends" className={label}>
            Friends <span className="font-normal normal-case tracking-normal">(optional)</span>
          </label>
          <input
            id="group-friends"
            className={input}
            value={friends}
            onChange={(e) => setFriends(e.target.value)}
            placeholder="Rahul, Priya, Amit"
            autoComplete="off"
          />
          <p className="mt-2 text-xs text-muted">
            Separate names with commas. You're added automatically as the host. You can split with friends right away
            and send each of them an invite link later.
          </p>
        </div>
      )}
    </form>
  );
}

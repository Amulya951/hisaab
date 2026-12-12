import { useState, type FormEvent } from 'react';
import { useHisaab } from '../store/useHisaab';
import { Sheet } from './ui/Sheet';
import { toast } from './ui/Toast';
import { btn, chip, input, label } from './ui/styles';

const SUGGESTIONS = ['🏠 PG', '🏖️ Goa trip', '🍱 Office lunch', '🎉 Party'];

type Props =
  | { mode: 'create'; open: boolean; onClose: () => void; initialName?: string }
  | { mode: 'rename'; open: boolean; onClose: () => void; groupId: string; initialName: string };

/** Create a group (optionally with friends in one go) or rename an existing one. */
export function GroupFormSheet(props: Props) {
  return (
    <Sheet
      open={props.open}
      onClose={props.onClose}
      title={props.mode === 'create' ? 'New group' : 'Rename group'}
      footer={
        <button type="submit" form="group-form" className={`${btn.primary} w-full`}>
          {props.mode === 'create' ? 'Create group' : 'Save'}
        </button>
      }
    >
      <GroupForm {...props} />
    </Sheet>
  );
}

function GroupForm(props: Props) {
  const createGroup = useHisaab((s) => s.createGroup);
  const renameGroup = useHisaab((s) => s.renameGroup);
  const [name, setName] = useState(props.initialName ?? '');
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
      createGroup(name, names);
      toast(`Created "${name.trim()}"`);
    } else {
      renameGroup(props.groupId, name);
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
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className={chip(name === s)} onClick={() => setName(s)}>
                {s}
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
          <p className="mt-2 text-xs text-muted">Separate names with commas. You're added automatically as "Me".</p>
        </div>
      )}
    </form>
  );
}

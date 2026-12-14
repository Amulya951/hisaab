import { useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { useCloud } from '../store/useCloud';
import { usePrefs } from '../store/usePrefs';
import { chip, cx } from './ui/styles';

/** Horizontally scrolling group chips. Tap to switch, "+ New group" to create. */
export function GroupSelector({ activeId, onNewGroup }: { activeId: string; onNewGroup: () => void }) {
  const groups = useCloud((s) => s.groups);
  const setActiveGroup = usePrefs((s) => s.setActiveGroup);
  const activeRef = useRef<HTMLButtonElement>(null);

  // Keep the selected chip visible, e.g. right after creating a group at the end of the row.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }, [activeId]);

  return (
    <nav aria-label="Groups" className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
      {groups.map((g) => {
        const active = g.id === activeId;
        return (
          <button
            key={g.id}
            ref={active ? activeRef : undefined}
            type="button"
            aria-pressed={active}
            onClick={() => setActiveGroup(g.id)}
            className={cx(chip(active), 'max-w-[11rem]')}
          >
            <span className="truncate">{g.name}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onNewGroup}
        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-dashed border-muted/50 px-3.5 text-sm font-medium text-muted transition hover:text-ink"
      >
        <Plus className="size-4" /> New group
      </button>
    </nav>
  );
}

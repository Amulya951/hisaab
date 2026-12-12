import { useMemo } from 'react';
import { useHisaab } from './useHisaab';
import { computeBalances } from '../lib/balances';
import { simplifyDebts } from '../lib/settle';
import { ME_ID, type Entry, type Group, type Member, type Paise, type Transfer } from '../types';

export interface GroupView {
  group: Group;
  /** Members who can be picked for new expenses (not soft-removed). */
  activeMembers: Member[];
  /** This group's entries, newest first. */
  entries: Entry[];
  balances: Record<string, Paise>;
  transfers: Transfer[];
  nameOf: (memberId: string) => string;
  /** memberId → index among friends (Me excluded), used for avatar colours. */
  tones: Record<string, number>;
}

/**
 * Derived data for the active group. Select raw slices from the store and
 * derive inside useMemo: Zustand v5 selectors that build new arrays on every
 * call would re-render endlessly.
 */
export function useActiveGroupView(): GroupView | null {
  const groups = useHisaab((s) => s.groups);
  const entries = useHisaab((s) => s.entries);
  const activeGroupId = useHisaab((s) => s.activeGroupId);

  return useMemo(() => {
    const group = groups.find((g) => g.id === activeGroupId) ?? groups[0];
    if (!group) return null;

    const groupEntries = entries.filter((e) => e.groupId === group.id).sort((a, b) => b.createdAt - a.createdAt);
    const balances = computeBalances(
      group.members.map((m) => m.id),
      groupEntries,
    );
    const names = new Map(group.members.map((m) => [m.id, m.name]));

    return {
      group,
      activeMembers: group.members.filter((m) => !m.removed),
      entries: groupEntries,
      balances,
      transfers: simplifyDebts(balances),
      nameOf: (id: string) => names.get(id) ?? 'Someone',
      tones: Object.fromEntries(group.members.filter((m) => m.id !== ME_ID).map((m, i) => [m.id, i])),
    };
  }, [groups, entries, activeGroupId]);
}

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ME_ID, type Entry, type Group, type Member, type Paise, type SplitMode } from '../types';
import { computeBalances, isMemberReferenced } from '../lib/balances';
import { checkExactSplit } from '../lib/split';
import { formatINR } from '../lib/money';
import { newId } from '../utils/id';

export type Theme = 'dark' | 'light';

/** Everything that gets saved to localStorage. */
interface PersistedData {
  groups: Group[];
  entries: Entry[];
  activeGroupId: string | null;
  theme: Theme;
}

export interface NewExpense {
  groupId: string;
  description: string;
  amount: Paise;
  paidBy: string;
  splitMode: SplitMode;
  shares: Record<string, Paise>;
}

export interface NewSettlement {
  groupId: string;
  from: string;
  to: string;
  amount: Paise;
}

export type Result = { ok: true } | { ok: false; reason: string };

interface Actions {
  /** Creates a group with "Me" plus any extra member names, makes it active, returns its id. */
  createGroup: (name: string, memberNames?: string[]) => string;
  renameGroup: (groupId: string, name: string) => void;
  /** Deletes the group AND all of its expenses/settlements. */
  deleteGroup: (groupId: string) => void;
  setActiveGroup: (groupId: string) => void;

  addMember: (groupId: string, name: string) => Result;
  renameMember: (groupId: string, memberId: string, name: string) => Result;
  removeMember: (groupId: string, memberId: string) => Result;

  addExpense: (input: NewExpense) => void;
  addSettlement: (input: NewSettlement) => void;
  deleteEntry: (entryId: string) => void;

  setTheme: (theme: Theme) => void;
}

export type HisaabState = PersistedData & Actions;

const ME: Member = { id: ME_ID, name: 'Me' };

const cleanName = (s: string) => s.trim().replace(/\s+/g, ' ');
const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** Applies `fn` to one group, leaving the rest untouched. */
const mapGroup = (groups: Group[], id: string, fn: (g: Group) => Group) => groups.map((g) => (g.id === id ? fn(g) : g));

export const useHisaab = create<HisaabState>()(
  persist(
    (set, get) => ({
      groups: [],
      entries: [],
      activeGroupId: null,
      theme: 'dark',

      createGroup: (name, memberNames = []) => {
        const id = newId();
        const members: Member[] = [ME];
        for (const raw of memberNames) {
          const n = cleanName(raw);
          if (n && !members.some((m) => sameName(m.name, n))) members.push({ id: newId(), name: n });
        }
        const group: Group = { id, name: cleanName(name) || 'Untitled group', members, createdAt: Date.now() };
        set((s) => ({ groups: [...s.groups, group], activeGroupId: id }));
        return id;
      },

      renameGroup: (groupId, name) => {
        const n = cleanName(name);
        if (!n) return;
        set((s) => ({ groups: mapGroup(s.groups, groupId, (g) => ({ ...g, name: n })) }));
      },

      deleteGroup: (groupId) =>
        set((s) => {
          const groups = s.groups.filter((g) => g.id !== groupId);
          return {
            groups,
            entries: s.entries.filter((e) => e.groupId !== groupId),
            activeGroupId: s.activeGroupId === groupId ? (groups[0]?.id ?? null) : s.activeGroupId,
          };
        }),

      setActiveGroup: (groupId) => set({ activeGroupId: groupId }),

      addMember: (groupId, name) => {
        const n = cleanName(name);
        if (!n) return { ok: false, reason: 'Enter a name.' };
        const group = get().groups.find((g) => g.id === groupId);
        if (!group) return { ok: false, reason: 'Group not found.' };

        const existing = group.members.find((m) => sameName(m.name, n));
        if (existing && !existing.removed) return { ok: false, reason: `${existing.name} is already in this group.` };

        set((s) => ({
          groups: mapGroup(s.groups, groupId, (g) => ({
            ...g,
            // Re-adding someone who was soft-removed brings back the same member
            // (same id), so their old expenses reconnect to them.
            members: existing
              ? g.members.map((m) => (m.id === existing.id ? { ...m, removed: false } : m))
              : [...g.members, { id: newId(), name: n }],
          })),
        }));
        return { ok: true };
      },

      renameMember: (groupId, memberId, name) => {
        const n = cleanName(name);
        if (!n) return { ok: false, reason: 'Enter a name.' };
        const group = get().groups.find((g) => g.id === groupId);
        if (group?.members.some((m) => m.id !== memberId && !m.removed && sameName(m.name, n))) {
          return { ok: false, reason: `${n} is already in this group.` };
        }
        set((s) => ({
          groups: mapGroup(s.groups, groupId, (g) => ({
            ...g,
            members: g.members.map((m) => (m.id === memberId ? { ...m, name: n } : m)),
          })),
        }));
        return { ok: true };
      },

      /**
       * Removing someone with money outstanding would make the group's
       * balances stop adding up, so that is blocked. People with old (settled)
       * expenses are soft-removed so history still shows their name; people who
       * were never used are deleted outright.
       */
      removeMember: (groupId, memberId) => {
        if (memberId === ME_ID) return { ok: false, reason: "You can't remove yourself." };
        const { groups, entries } = get();
        const group = groups.find((g) => g.id === groupId);
        const member = group?.members.find((m) => m.id === memberId);
        if (!group || !member) return { ok: false, reason: 'Member not found.' };

        const groupEntries = entries.filter((e) => e.groupId === groupId);
        const balance = computeBalances([memberId], groupEntries)[memberId] ?? 0;
        if (balance !== 0) {
          const what = balance > 0 ? `is owed ${formatINR(balance)}` : `owes ${formatINR(-balance)}`;
          return { ok: false, reason: `${member.name} still ${what}. Settle up first.` };
        }

        const keep = isMemberReferenced(memberId, groupEntries);
        set((s) => ({
          groups: mapGroup(s.groups, groupId, (g) => ({
            ...g,
            members: keep
              ? g.members.map((m) => (m.id === memberId ? { ...m, removed: true } : m))
              : g.members.filter((m) => m.id !== memberId),
          })),
        }));
        return { ok: true };
      },

      addExpense: (input) => {
        // Defensive: the form validates this already, but the store refuses to
        // persist data that would break the "shares sum to amount" invariant.
        const check = checkExactSplit(input.amount, input.shares);
        if (!check.ok) throw new Error(`Shares (${check.assigned}) do not add up to amount (${input.amount})`);
        set((s) => ({
          entries: [
            ...s.entries,
            {
              kind: 'expense',
              id: newId(),
              createdAt: Date.now(),
              ...input,
              description: cleanName(input.description) || 'Untitled expense',
            },
          ],
        }));
      },

      addSettlement: (input) => {
        if (input.amount <= 0 || input.from === input.to) throw new Error('Invalid settlement');
        set((s) => ({ entries: [...s.entries, { kind: 'settlement', id: newId(), createdAt: Date.now(), ...input }] }));
      },

      deleteEntry: (entryId) => set((s) => ({ entries: s.entries.filter((e) => e.id !== entryId) })),

      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'hisaab', // localStorage key (also read by the theme script in index.html)
      version: 1, // bump + add `migrate` when the data shape changes
      storage: createJSONStorage(() => localStorage),
      partialize: (s): PersistedData => ({
        groups: s.groups,
        entries: s.entries,
        activeGroupId: s.activeGroupId,
        theme: s.theme,
      }),
    },
  ),
);

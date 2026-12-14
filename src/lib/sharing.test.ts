import { describe, expect, it } from 'vitest';
import { canEditEntry, isHost, myMemberId } from './permissions';
import { buildInviteUrl, inviteMessage, isValidToken, newInviteToken, parseInviteToken } from './invite';
import { LEGACY_ME_ID, migrateLegacy, readLegacyState } from './migrate';
import { computeBalances } from './balances';
import type { Entry, Group } from '../types';

const group: Pick<Group, 'hostUid' | 'members'> = {
  hostUid: 'host',
  members: [
    { id: 'm1', name: 'Host', uid: 'host', removed: false, order: 0 },
    { id: 'm2', name: 'Rahul', uid: 'rahul', removed: false, order: 1 },
    { id: 'm3', name: 'Old', uid: 'old', removed: true, order: 2 },
    { id: 'm4', name: 'Priya', uid: null, removed: false, order: 3 },
  ],
};

describe('permissions', () => {
  it('only the host is host', () => {
    expect(isHost(group, 'host')).toBe(true);
    expect(isHost(group, 'rahul')).toBe(false);
    expect(isHost(group, null)).toBe(false);
  });

  it('finds my member spot, ignoring removed spots', () => {
    expect(myMemberId(group, 'rahul')).toBe('m2');
    expect(myMemberId(group, 'old')).toBeNull();
    expect(myMemberId(group, 'nobody')).toBeNull();
  });

  it('entries can be edited by whoever added them, or the host', () => {
    expect(canEditEntry({ createdBy: 'rahul' }, group, 'rahul')).toBe(true);
    expect(canEditEntry({ createdBy: 'rahul' }, group, 'host')).toBe(true);
    expect(canEditEntry({ createdBy: 'host' }, group, 'rahul')).toBe(false);
    expect(canEditEntry({ createdBy: 'rahul' }, group, null)).toBe(false);
  });
});

describe('invite links', () => {
  it('tokens are long, URL-safe and unique', () => {
    const tokens = new Set(Array.from({ length: 200 }, () => newInviteToken()));
    expect(tokens.size).toBe(200);
    for (const t of tokens) {
      expect(t).toHaveLength(24);
      expect(isValidToken(t)).toBe(true);
    }
  });

  it('round-trips through a URL', () => {
    const t = newInviteToken();
    expect(buildInviteUrl('https://hisaab.app/', t)).toBe(`https://hisaab.app/?join=${t}`);
    expect(parseInviteToken(buildInviteUrl('https://hisaab.app', t))).toBe(t);
  });

  it('rejects missing or tampered tokens', () => {
    expect(parseInviteToken('https://hisaab.app/')).toBeNull();
    expect(parseInviteToken('https://hisaab.app/?join=short')).toBeNull();
    expect(parseInviteToken('https://hisaab.app/?join=<script>alert(1)</script>xxxxxxxx')).toBeNull();
    expect(parseInviteToken('not a url')).toBeNull();
  });

  it('personal invite messages name the person', () => {
    expect(inviteMessage({ groupName: 'PG', url: 'u', forName: 'Rahul' })).toContain('Hi Rahul');
    expect(inviteMessage({ groupName: 'PG', url: 'u' })).toContain('"PG"');
  });
});

describe('migrating this-device data to an account', () => {
  const legacyJson = JSON.stringify({
    state: {
      groups: [
        {
          id: 'g1',
          name: 'Goa trip',
          createdAt: 5,
          members: [
            { id: 'me', name: 'Me' },
            { id: 'r', name: 'Rahul' },
            { id: 'x', name: 'Ex', removed: true },
          ],
        },
      ],
      entries: [
        { kind: 'expense', id: 'e1', groupId: 'g1', description: 'Villa', amount: 9000, paidBy: 'me', splitMode: 'equal', shares: { me: 4500, r: 4500 }, createdAt: 10 },
        { kind: 'settlement', id: 's1', groupId: 'g1', from: 'r', to: 'me', amount: 1000, createdAt: 11 },
        { kind: 'expense', id: 'orphan', groupId: 'gone', description: 'X', amount: 1, paidBy: 'me', splitMode: 'equal', shares: { me: 1 }, createdAt: 12 },
      ],
      theme: 'dark',
    },
    version: 1,
  });

  it('reads v1 data and ignores junk', () => {
    expect(readLegacyState(null)).toBeNull();
    expect(readLegacyState('nope')).toBeNull();
    expect(readLegacyState(JSON.stringify({ state: { groups: [], entries: [] } }))).toBeNull();
    expect(readLegacyState(legacyJson)?.groups).toHaveLength(1);
  });

  it('links "Me" to the account, keeps friends as not-joined people, and keeps balances identical', () => {
    const legacy = readLegacyState(legacyJson)!;
    const { groups, entries } = migrateLegacy(legacy, { uid: 'U', name: 'Amulya', newToken: () => 'tok' });
    const g = groups[0]!;

    expect(g).toMatchObject({ hostUid: 'U', hostMemberId: LEGACY_ME_ID, memberUids: ['U'], inviteToken: 'tok' });
    expect(g.members.map((m) => [m.id, m.name, m.uid, m.removed])).toEqual([
      ['me', 'Amulya', 'U', false],
      ['r', 'Rahul', null, false],
      ['x', 'Ex', null, true],
    ]);
    // orphan entry (group no longer exists) is dropped; others gain ownership info
    expect(entries.map((e) => e.id)).toEqual(['e1', 's1']);
    expect(entries.every((e) => e.createdBy === 'U' && e.deleted === false)).toBe(true);

    const ids = g.members.map((m) => m.id);
    expect(computeBalances(ids, entries)).toEqual(computeBalances(ids, legacy.entries.filter((e: Entry) => e.groupId === 'g1')));
  });
});

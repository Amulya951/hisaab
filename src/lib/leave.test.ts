import { describe, expect, it } from 'vitest';
import { checkLeave, pastMembers, peopleIn, peopleWithMoney } from './leave';
import type { Member } from '../types';

const me = { uid: 'u-me', memberId: 'me' };
const fine = { online: true, unsynced: false };
const group = (balance: number) => ({ hostUid: 'u-host', balances: { host: 0 - balance, me: balance } });
const person = (id: string, extra: Partial<Member> = {}): Member => ({ id, name: id, uid: null, removed: false, order: 0, ...extra });

describe('checkLeave', () => {
  it('lets a settled member leave', () => {
    expect(checkLeave(group(0), me, fine)).toEqual({ kind: 'ok' });
    expect(checkLeave({ hostUid: 'u-host', balances: {} }, me, fine)).toEqual({ kind: 'ok' }); // never in an expense
  });

  it('stops anyone who owes or is owed, even one paisa', () => {
    expect(checkLeave(group(-62000), me, fine)).toEqual({ kind: 'unsettled', balance: -62000 });
    expect(checkLeave(group(1), me, fine)).toEqual({ kind: 'unsettled', balance: 1 });
  });

  it('waits for their payments to be confirmed', () => {
    expect(checkLeave({ ...group(0), unconfirmed: { me: 1 } }, me, fine)).toEqual({ kind: 'unconfirmed' });
    expect(checkLeave({ ...group(0), unconfirmed: { me: 0, host: 2 } }, me, fine).kind).toBe('ok');
  });

  it('never lets the host leave', () => {
    expect(checkLeave({ hostUid: 'u-me', balances: { me: 0 } }, me, fine).kind).toBe('host');
  });

  it('needs a connection, everything uploaded, and stored balances', () => {
    expect(checkLeave(group(0), me, { online: false, unsynced: false }).kind).toBe('offline');
    expect(checkLeave(group(0), me, { online: true, unsynced: true }).kind).toBe('unsynced');
    expect(checkLeave({ hostUid: 'u-host' }, me, fine).kind).toBe('notReady');
  });
});

describe('people who have gone', () => {
  const members = [
    person('a'),
    person('early', { removed: true, leftAt: 100 }),
    person('kicked', { removed: true }),
    person('late', { removed: true, leftAt: 200 }),
  ];

  it('lists them, latest first', () => {
    expect(pastMembers({ members }).map((m) => m.id)).toEqual(['late', 'early', 'kicked']);
  });

  it('keeps someone visible while money is still open', () => {
    expect(peopleWithMoney({ members }, { a: 500, late: -500 }).map((m) => m.id)).toEqual(['a', 'late']);
    expect(peopleWithMoney({ members }, { a: 0 }).map((m) => m.id)).toEqual(['a']);
  });

  it('knows who an entry moves money for', () => {
    expect(peopleIn({ kind: 'expense', paidBy: 'a', shares: { a: 1, b: 2 } })).toEqual(['a', 'b']);
    expect(peopleIn({ kind: 'settlement', from: 'a', to: 'b' })).toEqual(['a', 'b']);
  });
});

import { describe, expect, it } from 'vitest';
import { canConfirm, hasWaiting, isWaiting, waitingDelta } from './payments';
import type { Expense, Settlement } from '../types';

const member = (id: string, uid: string | null) => ({ id, name: id, uid, removed: false, order: 0 });
const group = {
  hostUid: 'u-host',
  hostMemberId: 'host',
  memberUids: ['u-host', 'u-a', 'u-b'],
  members: [member('host', 'u-host'), member('a', 'u-a'), member('b', 'u-b'), member('typed', null), member('gone', 'u-gone')],
};
const pay = (extra: Partial<Settlement> = {}): Settlement => ({
  kind: 'settlement', id: 'p', groupId: 'g', from: 'a', to: 'b', amount: 100, createdAt: 1, confirmedBy: null, ...extra });

describe('who can confirm a payment', () => {
  it('whoever received it, never whoever paid', () => {
    expect(canConfirm(group, { from: 'a', to: 'b' }, 'u-b')).toBe(true);
    expect(canConfirm(group, { from: 'a', to: 'b' }, 'u-a')).toBe(false);
  });
  it('the host, for other people’s payments', () => {
    expect(canConfirm(group, { from: 'a', to: 'b' }, 'u-host')).toBe(true);
    expect(canConfirm(group, { from: 'a', to: 'typed' }, 'u-host')).toBe(true);
    expect(canConfirm(group, { from: 'a', to: 'typed' }, 'u-b')).toBe(false);
  });
  it('the host’s own payment only when the receiver can’t answer', () => {
    expect(canConfirm(group, { from: 'host', to: 'a' }, 'u-host')).toBe(false);
    expect(canConfirm(group, { from: 'host', to: 'typed' }, 'u-host')).toBe(true);
    expect(canConfirm(group, { from: 'host', to: 'gone' }, 'u-host')).toBe(true); // has left
  });
});

describe('waiting payments', () => {
  it('older payments, removed ones and expenses are not waiting', () => {
    expect(isWaiting(pay())).toBe(true);
    expect(isWaiting(pay({ confirmedBy: 'u-b' }))).toBe(false);
    expect(isWaiting(pay({ confirmedBy: undefined }))).toBe(false);
    expect(isWaiting(pay({ deleted: true }))).toBe(false);
    expect(isWaiting({ kind: 'expense' } as Expense)).toBe(false);
  });
  it('counts one more when saved, one fewer when confirmed or removed', () => {
    expect(waitingDelta(null, pay())).toEqual({ from: 'a', by: 1 });
    expect(waitingDelta(null, pay({ confirmedBy: 'u-b' }))).toBeNull();
    expect(waitingDelta(pay(), pay({ confirmedBy: 'u-b' }))).toEqual({ from: 'a', by: -1 });
    expect(waitingDelta(pay(), pay({ deleted: true }))).toEqual({ from: 'a', by: -1 });
    expect(waitingDelta(pay({ confirmedBy: 'u-b' }), pay({ confirmedBy: 'u-b', deleted: true }))).toBeNull();
  });
  it('knows whether a group has any', () => {
    expect(hasWaiting({})).toBe(false);
    expect(hasWaiting({ unconfirmed: { a: 0 } })).toBe(false);
    expect(hasWaiting({ unconfirmed: { a: 0, b: 2 } })).toBe(true);
  });
});

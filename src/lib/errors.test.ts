import { describe, expect, it } from 'vitest';
import { writeErrorMessage } from './errors';

const err = (code: string) => Object.assign(new Error(code), { code });

describe('writeErrorMessage', () => {
  it('explains each kind of refusal in plain words', () => {
    expect(writeErrorMessage(err('hisaab/too-fast'))).toBe('You’re moving too fast — please wait a few seconds.');
    expect(writeErrorMessage(err('resource-exhausted'))).toMatch(/busy/);
    expect(writeErrorMessage(err('unavailable'))).toMatch(/offline/);
    expect(writeErrorMessage(new Error('offline'))).toMatch(/offline/);
    expect(writeErrorMessage(err('permission-denied'))).toMatch(/Not allowed/);
    expect(writeErrorMessage(err('permission-denied'), 'entry')).toMatch(/someone else changed this entry/);
    expect(writeErrorMessage(err('not-found'))).toMatch(/no longer exists/);
    expect(writeErrorMessage(new Error('boom'))).toBe('Couldn’t save. Please try again.');
    expect(writeErrorMessage(undefined)).toBe('Couldn’t save. Please try again.');
  });
});

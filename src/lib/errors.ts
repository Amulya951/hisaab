/**
 * A human explanation of a failed write, for a toast. `about: 'entry'` for
 * expenses and payments, where a refusal almost always means someone else
 * changed the same entry at the same moment (the rules accept a change only
 * if it builds on the latest version).
 */
export function writeErrorMessage(err: unknown, about?: 'entry'): string {
  const code = (err as { code?: string })?.code;
  if (code === 'hisaab/too-fast') return 'You’re moving too fast — please wait a few seconds.';
  if (code === 'permission-denied') {
    return about === 'entry'
      ? 'Couldn’t save: someone else changed this entry at the same moment, or you no longer have access. Check it and try again.'
      : 'Not allowed: you don’t have permission to do that.';
  }
  if (code === 'resource-exhausted') return 'Hisaab is very busy right now. Please try again in a minute.';
  if (code === 'unavailable' || code === 'deadline-exceeded' || (err as Error)?.message === 'offline') {
    return 'You’re offline. Try again when connected.';
  }
  if (code === 'not-found') return 'That no longer exists.';
  return 'Couldn’t save. Please try again.';
}

import type { Entry, Group } from '../types';

/**
 * v2 (scaffolded): JSON export/import, so data survives the browser clearing
 * localStorage. The pure functions are done and tested; the UI buttons are on
 * the roadmap (see README).
 */

export const BACKUP_VERSION = 1;

export interface BackupData {
  groups: Group[];
  entries: Entry[];
}

export interface BackupFile {
  app: 'hisaab';
  version: number;
  exportedAt: string;
  data: BackupData;
}

export function createBackup(data: BackupData, now: Date = new Date()): string {
  const file: BackupFile = { app: 'hisaab', version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
  return JSON.stringify(file, null, 2);
}

export type ParseResult = { ok: true; data: BackupData } | { ok: false; error: string };

/** Parses and shape-checks a backup file. It never throws. */
export function parseBackup(json: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  if (!isObject(raw) || raw.app !== 'hisaab') return { ok: false, error: 'This is not a Hisaab backup file.' };
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of Hisaab.' };
  }
  const data = raw.data;
  if (!isObject(data) || !Array.isArray(data.groups) || !Array.isArray(data.entries)) {
    return { ok: false, error: 'Backup file is missing groups or entries.' };
  }
  const groupsOk = data.groups.every(
    (g) => isObject(g) && typeof g.id === 'string' && typeof g.name === 'string' && Array.isArray(g.members),
  );
  const entriesOk = data.entries.every(
    (e) =>
      isObject(e) &&
      (e.kind === 'expense' || e.kind === 'settlement') &&
      typeof e.groupId === 'string' &&
      Number.isSafeInteger(e.amount),
  );
  if (!groupsOk || !entriesOk) return { ok: false, error: 'Backup file contains malformed records.' };

  return { ok: true, data: { groups: data.groups as Group[], entries: data.entries as Entry[] } };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

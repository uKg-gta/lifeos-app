import type { Workspace } from './types';

export type BackupRecord = Record<string, unknown>;
export interface ParsedBackup {
  workspace: BackupRecord;
  preferences: BackupRecord | null;
}

export const BACKUP_COLLECTIONS: (keyof Workspace)[] = [
  'tasks',
  'habits',
  'routines',
  'notes',
  'sessions',
  'syllabus',
  'transactions',
  'budgets',
  'resources',
  'goals',
  'projects',
  'investments',
  'assets',
  'liabilities',
  'exams',
  'subjects',
];

function isRecord(value: unknown): value is BackupRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function backupWorkspace(value: unknown): BackupRecord | null {
  if (!isRecord(value)) return null;
  const nested = isRecord(value.workspace)
    ? value.workspace
    : isRecord(value.data)
      ? value.data
      : value;
  if (!Array.isArray(nested.tasks) || !Array.isArray(nested.habits)) return null;
  const optional = BACKUP_COLLECTIONS.filter((key) => key !== 'tasks' && key !== 'habits');
  return optional.every((key) => nested[key] === undefined || Array.isArray(nested[key]))
    ? nested
    : null;
}

export function isBackup(value: unknown): boolean {
  return backupWorkspace(value) !== null;
}

export function parseBackupText(text: string): ParsedBackup | null {
  try {
    const parsed: unknown = JSON.parse(text);
    const workspace = backupWorkspace(parsed);
    if (!workspace) return null;
    const preferences =
      isRecord(parsed) && isRecord(parsed.preferences) ? parsed.preferences : null;
    return { workspace, preferences };
  } catch {
    return null;
  }
}

export function backupRecordCounts(workspace: BackupRecord): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const key of BACKUP_COLLECTIONS) {
    const value = workspace[key];
    if (Array.isArray(value)) counts[key] = value.length;
  }
  return counts;
}

function rowKey(row: BackupRecord): string {
  if (row.id !== undefined && row.id !== null) return `id:${String(row.id)}`;
  if (typeof row.name === 'string' && row.name) return `name:${row.name}`;
  return `value:${JSON.stringify(row)}`;
}

/** Merge imported rows into matching IDs/names; imported fields update existing rows. */
export function mergeBackupRows<T extends BackupRecord>(current: T[], incoming: T[]): T[] {
  const result = current.map((row) => ({ ...row }));
  const indexes = new Map(result.map((row, index) => [rowKey(row), index]));
  for (const row of incoming) {
    const key = rowKey(row);
    const index = indexes.get(key);
    if (index === undefined) {
      indexes.set(key, result.length);
      result.push({ ...row });
    } else {
      result[index] = { ...result[index], ...row };
    }
  }
  return result;
}

export function mergeBackupWorkspace(current: Workspace, incoming: Partial<Workspace>): Workspace {
  const merged = { ...current };
  for (const key of BACKUP_COLLECTIONS) {
    const existing = current[key];
    const next = incoming[key];
    if (Array.isArray(existing) && Array.isArray(next)) {
      Object.assign(merged, {
        [key]: mergeBackupRows(
          existing as unknown as BackupRecord[],
          next as unknown as BackupRecord[],
        ),
      });
    }
  }
  merged.subjects = [...new Set([...current.subjects, ...(incoming.subjects ?? [])])];
  return merged;
}

import { describe, expect, it } from 'vitest';
import {
  backupRecordCounts,
  isBackup,
  mergeBackupRows,
  mergeBackupWorkspace,
  parseBackupText,
} from '../../src/core/backup-utils';
import { defaultWorkspace } from '../../src/core/workspace';
import type { Workspace } from '../../src/core/types';

describe('backup parsing and merge', () => {
  it('accepts wrapped, data-wrapped and legacy root backups and rejects malformed data', () => {
    const legacy = { tasks: [], habits: [], unknownField: { keep: true } };
    expect(isBackup(legacy)).toBe(true);
    expect(isBackup({ data: legacy })).toBe(true);
    expect(isBackup({ workspace: legacy, preferences: {} })).toBe(true);
    expect(isBackup({ tasks: [], habits: [], notes: 'not-an-array' })).toBe(false);
    expect(parseBackupText('{broken')).toBeNull();
    expect(parseBackupText(JSON.stringify({ workspace: legacy }))?.workspace.unknownField).toEqual({
      keep: true,
    });
  });

  it('counts all present collections and updates matching IDs while appending new rows', () => {
    const counts = backupRecordCounts({ tasks: [{ id: 1 }], habits: [], routines: [{ id: 2 }] });
    expect(counts).toEqual({ tasks: 1, habits: 0, routines: 1 });
    const currentRows: Record<string, unknown>[] = [
      { id: 1, title: 'Old', localField: 'preserve' },
      { id: 2, title: 'Keep' },
    ];
    const importedRows: Record<string, unknown>[] = [
      { id: 1, title: 'Imported', importedField: true },
      { id: 3, title: 'New' },
    ];
    const merged = mergeBackupRows(currentRows, importedRows);
    expect(merged).toEqual([
      { id: 1, title: 'Imported', localField: 'preserve', importedField: true },
      { id: 2, title: 'Keep' },
      { id: 3, title: 'New' },
    ]);
  });

  it('merges workspace collections without dropping unrelated collections', () => {
    const current = defaultWorkspace();
    current.tasks = [
      {
        id: 1,
        title: 'Old',
        date: 'today',
        due: '',
        priority: 'Low',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
        custom: 'retained',
      },
    ];
    current.habits = [
      {
        id: 4,
        name: 'Walk',
        icon: '✓',
        frequency: 'daily',
        days: [],
        history: [],
        doneDate: '',
        streak: 0,
      },
    ];
    const incoming: Partial<Workspace> = {
      ...defaultWorkspace(),
      tasks: [
        {
          id: 1,
          title: 'Imported',
          date: 'today',
          due: '',
          priority: 'High',
          category: 'Study',
          estimate: 20,
          status: 'todo',
          imported: true,
        },
      ],
    };
    const merged = mergeBackupWorkspace(current, incoming);
    expect(merged.tasks[0]).toMatchObject({
      title: 'Imported',
      custom: 'retained',
      imported: true,
    });
    expect(merged.habits).toEqual(current.habits);
  });
});

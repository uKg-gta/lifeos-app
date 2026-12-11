import { describe, expect, it } from 'vitest';
import { defaultWorkspace } from '../../src/core/workspace';
import { rolloverWorkspace } from '../../src/core/rollover';

describe('rolloverWorkspace', () => {
  it('migrates relative task dates and refreshes due-date buckets', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 1,
        title: 'Today',
        date: 'today',
        due: '',
        priority: 'Medium',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 2,
        title: 'Tomorrow',
        date: 'tomorrow',
        due: '',
        priority: 'Medium',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 3,
        title: 'Recent overdue',
        date: 'today',
        due: '2026-12-03',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
    ];
    const result = rolloverWorkspace(workspace, new Date(2026, 11, 5, 12));
    expect(result.changed).toBe(true);
    expect(result.workspace.tasks.map((task) => [task.due, task.date])).toEqual([
      ['2026-12-05', 'today'],
      ['2026-12-06', 'tomorrow'],
      ['2026-12-03', 'none'],
    ]);
    expect(result.workspace.tasks).toHaveLength(3);
  });
  it('migrates legacy Today sessions and unscoped syllabus/session records', () => {
    const workspace = defaultWorkspace();
    workspace.exams = [{ name: 'Semester 5', date: '' }];
    workspace.sessions = [
      { id: 1, subject: 'Maths', topic: '', date: 'Today', minutes: 30, type: 'Reading' },
    ];
    workspace.syllabus = [
      { id: 2, subject: 'Maths', topic: 'Algebra', status: 'Not started', revisions: 0 },
    ];
    const result = rolloverWorkspace(workspace, new Date(2026, 11, 5, 12));
    expect(result.workspace.sessions[0]).toMatchObject({ date: '', exam: 'Semester 5' });
    expect(result.workspace.syllabus[0]?.exam).toBe('Semester 5');
  });
  it('removes tasks overdue by more than 3 days without mutating input', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 7,
        title: 'Expired',
        date: 'later',
        due: '2026-12-01',
        priority: 'Low',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 8,
        title: 'Within 3 days',
        date: 'today',
        due: '2026-12-02',
        priority: 'Medium',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
      },
    ];
    const result = rolloverWorkspace(workspace, new Date(2026, 11, 5, 12));
    expect(result.changed).toBe(true);
    expect(workspace.tasks).toHaveLength(2);
    expect(workspace.tasks[0]?.date).toBe('later');
    expect(result.workspace.tasks).toHaveLength(1);
    expect(result.workspace.tasks[0]?.id).toBe(8);
    expect(result.workspace.tasks[0]?.date).toBe('none');
  });
});

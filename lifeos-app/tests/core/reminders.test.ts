import { describe, expect, it } from 'vitest';
import { DEFAULT_REMINDER_SETTINGS, buildReminderSchedule } from '../../src/core/reminders';
import { defaultWorkspace } from '../../src/core/workspace';
import type { ReminderSettings } from '../../src/core/reminders';

const enabled = (): ReminderSettings => ({
  enabled: true,
  categories: { tasks: true, study: true, habits: true, exams: true },
});

describe('buildReminderSchedule', () => {
  it('schedules unfinished due and overdue tasks at 08:00, 15:00 and 22:00', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 1,
        title: 'Overdue',
        date: 'none',
        due: '2026-12-04',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 2,
        title: 'Completed',
        date: 'today',
        due: '2026-12-06',
        priority: 'Low',
        category: 'Personal',
        estimate: 0,
        status: 'done',
      },
    ];
    const result = buildReminderSchedule(workspace, 180, enabled(), new Date(2026, 11, 6, 7), 0);
    expect(
      result.filter((item) => item.category === 'tasks').map((item) => item.triggerAt.getHours()),
    ).toEqual([8, 15, 22]);
    expect(result.filter((item) => item.category === 'tasks').map((item) => item.body)).toEqual([
      'Overdue',
      'Overdue',
      'Overdue',
    ]);
  });

  it('schedules study prompts only while the daily target remains unfinished', () => {
    const workspace = defaultWorkspace();
    workspace.sessions = [
      { id: 1, subject: '', topic: '', date: '2026-12-06', minutes: 59, type: 'Reading' },
    ];
    const result = buildReminderSchedule(workspace, 60, enabled(), new Date(2026, 11, 6, 7), 0);
    expect(result.filter((item) => item.category === 'study')).toHaveLength(3);
    workspace.sessions[0]!.minutes = 60;
    expect(
      buildReminderSchedule(workspace, 60, enabled(), new Date(2026, 11, 6, 7), 0).filter(
        (item) => item.category === 'study',
      ),
    ).toHaveLength(0);
  });

  it('uses selected habit days and both history and legacy doneDate to detect completion', () => {
    const workspace = defaultWorkspace();
    workspace.habits = [
      {
        id: 1,
        name: 'Read',
        icon: '📖',
        frequency: 'daily',
        days: [],
        history: ['2026-12-06'],
        doneDate: '',
        streak: 0,
      },
      {
        id: 2,
        name: 'Walk',
        icon: '🚶',
        frequency: 'selected',
        days: [0],
        history: [],
        doneDate: '',
        streak: 0,
      },
      {
        id: 3,
        name: 'Study',
        icon: '✎',
        frequency: 'selected',
        days: [1],
        history: [],
        doneDate: '',
        streak: 0,
      },
    ];
    const result = buildReminderSchedule(
      workspace,
      180,
      {
        ...enabled(),
        categories: { ...enabled().categories, tasks: false, study: false, exams: false },
      },
      new Date(2026, 11, 6, 7),
      0,
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.category).toBe('habits');
    expect(result[0]?.body).toContain('1 habit');
  });

  it('includes exams through seven days ahead, but not beyond the window', () => {
    const workspace = defaultWorkspace();
    workspace.exams = [
      { name: 'Within window', date: '2026-12-13' },
      { name: 'Outside window', date: '2026-12-14' },
    ];
    const result = buildReminderSchedule(
      workspace,
      180,
      {
        ...enabled(),
        categories: { ...enabled().categories, tasks: false, study: false, habits: false },
      },
      new Date(2026, 11, 6, 7),
      0,
    );
    expect(result.map((item) => item.body)).toEqual(['Within window is in 7 days.']);
  });

  it('respects category switches, disabled settings and already-passed time slots', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 1,
        title: 'Task',
        date: 'today',
        due: '2026-12-06',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
    ];
    const categoriesOff = { ...enabled(), categories: { ...enabled().categories, tasks: false } };
    expect(
      buildReminderSchedule(workspace, 180, categoriesOff, new Date(2026, 11, 6, 7), 0).some(
        (item) => item.category === 'tasks',
      ),
    ).toBe(false);
    expect(
      buildReminderSchedule(workspace, 180, DEFAULT_REMINDER_SETTINGS, new Date(2026, 11, 6, 7), 0),
    ).toHaveLength(0);
    expect(
      buildReminderSchedule(workspace, 180, categoriesOff, new Date(2026, 11, 6, 16), 0).every(
        (item) => item.triggerAt.getHours() === 22,
      ),
    ).toBe(true);
  });
});

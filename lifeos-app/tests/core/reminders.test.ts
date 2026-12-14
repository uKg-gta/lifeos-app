import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REMINDER_SETTINGS,
  buildReminderSchedule,
  reminderScheduleFingerprint,
  resolveNotificationRoute,
} from '../../src/core/reminders';
import { defaultWorkspace } from '../../src/core/workspace';
import type { ReminderSettings } from '../../src/core/reminders';

const enabled = (): ReminderSettings => ({
  enabled: true,
  categories: { tasks: true, study: true, habits: true, exams: true },
});

describe('buildReminderSchedule', () => {
  it('schedules a single pending-task count summary at 13:00 and 17:00', () => {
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
        title: 'Due today',
        date: 'today',
        due: '2026-12-06',
        priority: 'Medium',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 3,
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
    const tasks = result.filter((item) => item.category === 'tasks');
    expect(tasks.map((item) => item.triggerAt.getHours())).toEqual([13, 17]);
    expect(tasks.map((item) => item.body)).toEqual([
      'You have 2 pending tasks today.',
      'You have 2 pending tasks today.',
    ]);
  });

  it('includes today and tomorrow tasks even when due date is blank and uses singular grammar', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 10,
        title: 'Revise Polity',
        date: 'today',
        due: '',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 11,
        title: 'Submit form',
        date: 'tomorrow',
        due: '',
        priority: 'Medium',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 12,
        title: 'Someday backlog',
        date: 'later',
        due: '',
        priority: 'Low',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
      },
    ];
    const taskOnly: ReminderSettings = {
      enabled: true,
      categories: { tasks: true, study: false, habits: false, exams: false },
    };
    const todayResult = buildReminderSchedule(
      workspace,
      180,
      taskOnly,
      new Date(2026, 11, 6, 7),
      0,
    );
    expect(todayResult.map((item) => item.body)).toEqual([
      'You have 1 pending task today.',
      'You have 1 pending task today.',
    ]);
    const twoDayResult = buildReminderSchedule(
      workspace,
      180,
      taskOnly,
      new Date(2026, 11, 6, 7),
      1,
    );
    const tomorrowItems = twoDayResult.filter((item) => item.id.startsWith('tasks:2026-12-07:'));
    expect(tomorrowItems.map((item) => item.body)).toEqual([
      'You have 2 pending tasks today.',
      'You have 2 pending tasks today.',
    ]);
  });

  it('schedules study prompts at 13:00 and 17:00 with recorded minutes until daily target is met', () => {
    const workspace = defaultWorkspace();
    workspace.sessions = [
      { id: 1, subject: '', topic: '', date: '2026-12-06', minutes: 89, type: 'Reading' },
    ];
    const result = buildReminderSchedule(workspace, 360, enabled(), new Date(2026, 11, 6, 7), 0);
    const study = result.filter((item) => item.category === 'study');
    expect(study.map((item) => item.triggerAt.getHours())).toEqual([13, 17]);
    expect(study.map((item) => item.body)).toEqual([
      '89 out of 360 minutes of study completed today.',
      '89 out of 360 minutes of study completed today.',
    ]);
    workspace.sessions[0]!.minutes = 360;
    expect(
      buildReminderSchedule(workspace, 360, enabled(), new Date(2026, 11, 6, 7), 0).filter(
        (item) => item.category === 'study',
      ),
    ).toHaveLength(0);
  });

  it('schedules pending habits at 10:00 and 14:00 using selected days and history/doneDate', () => {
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
    expect(result.map((item) => item.triggerAt.getHours())).toEqual([10, 14]);
    expect(result.map((item) => item.body)).toEqual([
      'You have 1 pending habit today.',
      'You have 1 pending habit today.',
    ]);
  });

  it('includes exams at 08:00 through seven days ahead, but not beyond the window', () => {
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
    expect(result.map((item) => item.triggerAt.getHours())).toEqual([8]);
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
      buildReminderSchedule(workspace, 180, categoriesOff, new Date(2026, 11, 6, 15), 0).every(
        (item) => item.triggerAt.getHours() === 17,
      ),
    ).toBe(true);
  });

  it('resolves notification tap routes for focus and all reminder categories', () => {
    expect(resolveNotificationRoute({ lifeosKind: 'focus' })).toBe('/(tabs)/focus');
    expect(resolveNotificationRoute({ lifeosKind: 'reminder', category: 'tasks' })).toBe(
      '/(tabs)/tasks',
    );
    expect(resolveNotificationRoute({ lifeosKind: 'reminder', category: 'study' })).toBe(
      '/(tabs)/study',
    );
    expect(resolveNotificationRoute({ lifeosKind: 'reminder', category: 'exams' })).toBe(
      '/(tabs)/study',
    );
    expect(resolveNotificationRoute({ lifeosKind: 'reminder', category: 'habits' })).toBe(
      '/(tabs)/habits',
    );
    expect(resolveNotificationRoute({ lifeosKind: 'other' })).toBeNull();
    expect(resolveNotificationRoute(undefined)).toBeNull();
  });

  it('keeps reminderScheduleFingerprint stable across unrelated note edits', () => {
    const workspace = defaultWorkspace();
    const now = new Date(2026, 11, 6, 7);
    const before = reminderScheduleFingerprint(workspace, 180, enabled(), now);
    workspace.notes.push({
      id: 1,
      title: 'Scratchpad',
      body: 'Unrelated note edit',
      category: 'Personal',
      pinned: false,
    });
    expect(reminderScheduleFingerprint(workspace, 180, enabled(), now)).toBe(before);
    workspace.tasks.push({
      id: 2,
      title: 'New task',
      date: 'today',
      due: '2026-12-06',
      priority: 'Medium',
      category: 'Study',
      estimate: 0,
      status: 'todo',
    });
    expect(reminderScheduleFingerprint(workspace, 180, enabled(), now)).not.toBe(before);
  });
});

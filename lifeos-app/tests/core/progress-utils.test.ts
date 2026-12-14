import { describe, expect, it } from 'vitest';
import {
  buildDaySnapshot,
  buildMonthGrid,
  computeYearProgress,
  resolveProgressWindowStart,
} from '../../src/core/progress-utils';
import { defaultWorkspace } from '../../src/core/workspace';

describe('progress-utils', () => {
  it('defaults the 1-year window start to Jan 1 and respects a custom start date', () => {
    const now = new Date(2026, 11, 14, 12, 0, 0);
    const defaultStart = resolveProgressWindowStart('', now);
    expect(defaultStart.getFullYear()).toBe(2026);
    expect(defaultStart.getMonth()).toBe(0);
    expect(defaultStart.getDate()).toBe(1);

    const customStart = resolveProgressWindowStart('2026-06-15', now);
    expect(customStart.getFullYear()).toBe(2026);
    expect(customStart.getMonth()).toBe(5);
    expect(customStart.getDate()).toBe(15);
  });

  it('computes 1-year study consistency average and secondary counts in the active window', () => {
    const workspace = defaultWorkspace();
    workspace.sessions = [
      { id: 1, subject: 'Polity', topic: 'FR', date: '2026-12-10', minutes: 180, type: 'Study' },
      {
        id: 2,
        subject: 'History',
        topic: 'Modern',
        date: '2026-12-11',
        minutes: 90,
        type: 'Study',
      },
      // Before custom start date -> ignored
      { id: 3, subject: 'Economy', topic: 'RBI', date: '2026-12-01', minutes: 180, type: 'Study' },
    ];
    workspace.tasks = [
      {
        id: 10,
        title: 'Done in window',
        date: 'later',
        due: '2026-12-10',
        priority: 'Medium',
        category: 'Study',
        estimate: 30,
        status: 'done',
      },
      {
        id: 11,
        title: 'Todo in window',
        date: 'later',
        due: '2026-12-11',
        priority: 'Medium',
        category: 'Study',
        estimate: 30,
        status: 'todo',
      },
    ];
    workspace.habits = [
      {
        id: 20,
        name: 'Read',
        icon: '📖',
        frequency: 'daily',
        days: [],
        history: ['2026-12-01', '2026-12-10', '2026-12-11'],
        doneDate: '',
        streak: 0,
      },
    ];

    const summary = computeYearProgress(
      workspace,
      180,
      '2026-12-10',
      new Date(2026, 11, 11, 12, 0, 0),
    );
    expect(summary.elapsedDays).toBe(2);
    expect(summary.totalStudyMins).toBe(270);
    expect(summary.expectedStudyMins).toBe(360);
    expect(summary.consistencyPct).toBe(75);
    expect(summary.avgDailyMins).toBe(135);
    expect(summary.activeStudyDays).toBe(2);
    expect(summary.tasksDone).toBe(1);
    expect(summary.habitCheckIns).toBe(2);
  });

  it('builds a Monday-first monthly square calendar grid and full day snapshot', () => {
    const workspace = defaultWorkspace();
    workspace.sessions = [
      {
        id: 1,
        subject: 'Polity',
        topic: 'Parliament',
        date: '2026-12-14',
        minutes: 180,
        type: 'Study',
      },
    ];
    workspace.tasks = [
      {
        id: 2,
        title: 'Solve PYQs',
        date: 'today',
        due: '2026-12-14',
        priority: 'Medium',
        category: 'Study',
        estimate: 45,
        status: 'done',
      },
    ];
    workspace.habits = [
      {
        id: 3,
        name: 'Walk',
        icon: '🚶',
        frequency: 'daily',
        days: [],
        history: ['2026-12-14'],
        doneDate: '2026-12-14',
        streak: 1,
      },
    ];

    const cells = buildMonthGrid(workspace, 180, 2026, 11, '2026-12-14');
    expect(cells.length % 7).toBe(0);
    const dec14 = cells.find((cell) => cell.key === '2026-12-14');
    expect(dec14).toMatchObject({
      isToday: true,
      isOutside: false,
      studyMins: 180,
      studyLevel: 3,
      hasTasks: true,
      hasHabits: true,
    });

    const snapshot = buildDaySnapshot(workspace, '2026-12-14', '2026-12-14');
    expect(snapshot.studyMins).toBe(180);
    expect(snapshot.sessions).toHaveLength(1);
    expect(snapshot.completedTasks).toBe(1);
    expect(snapshot.completedHabits).toBe(1);
  });
});

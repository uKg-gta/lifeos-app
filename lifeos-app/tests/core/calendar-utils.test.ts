import { describe, expect, it } from 'vitest';
import { calendarWeek } from '../../src/core/calendar-utils';
import { defaultWorkspace } from '../../src/core/workspace';

describe('calendar week', () => {
  it('builds a Monday-first week, includes completed dated tasks and sorts priority', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 1,
        title: 'Low',
        date: 'later',
        due: '2026-12-01',
        priority: 'Low',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 2,
        title: 'High',
        date: 'later',
        due: '2026-12-01',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'done',
      },
      {
        id: 3,
        title: 'Other week',
        date: 'later',
        due: '2026-12-16',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
    ];
    const week = calendarWeek(workspace.tasks, 0, new Date(2026, 11, 6, 12));
    expect(week[0]?.key).toBe('2026-11-30');
    expect(week[6]?.key).toBe('2026-12-06');
    expect(calendarWeek(workspace.tasks, 1, new Date(2026, 11, 6, 12))[1]?.key).toBe('2026-12-08');
    const tuesday = week[1];
    expect(tuesday?.tasks.map((task) => task.id)).toEqual([2, 1]);
  });
});

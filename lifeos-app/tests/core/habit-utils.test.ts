import { describe, expect, it } from 'vitest';
import {
  habitDoneOn,
  habitHistory,
  habitScheduledOn,
  habitStats,
  habitStreak,
} from '../../src/core/habit-utils';
import { defaultWorkspace } from '../../src/core/workspace';

describe('habit schedules and streaks', () => {
  it('merges history with legacy doneDate without duplicates', () => {
    const habit = {
      id: 1,
      name: 'Read',
      icon: '📖',
      frequency: 'daily' as const,
      days: [],
      history: ['2026-12-05', '2026-12-06'],
      doneDate: '2026-12-06',
      streak: 0,
    };
    expect(habitHistory(habit)).toEqual(['2026-12-05', '2026-12-06']);
    expect(habitDoneOn(habit, '2026-12-06')).toBe(true);
  });

  it('honours selected weekdays and skips unscheduled days in streaks', () => {
    const habit = {
      id: 1,
      name: 'Walk',
      icon: '🚶',
      frequency: 'selected' as const,
      days: [1, 3, 5],
      history: ['2026-12-02', '2026-12-04'],
      doneDate: '',
      streak: 0,
    };
    expect(habitScheduledOn(habit, '2026-12-06')).toBe(false);
    expect(habitStreak(habit, new Date(2026, 11, 6, 12))).toBe(2);
  });

  it('calculates 30-day scheduled completion rate and best streak', () => {
    const workspace = defaultWorkspace();
    workspace.habits = [
      {
        id: 1,
        name: 'Daily',
        icon: '✓',
        frequency: 'daily',
        days: [],
        history: ['2026-12-06'],
        doneDate: '',
        streak: 0,
      },
    ];
    expect(habitStats(workspace.habits, new Date(2026, 11, 6, 12))).toEqual({
      total: 30,
      done: 1,
      rate: 3,
      best: 1,
    });
  });
});

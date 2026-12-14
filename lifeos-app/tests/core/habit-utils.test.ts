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

  it('keeps the streak alive across a single missed scheduled day and breaks after two consecutive misses', () => {
    const baseHistory = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ];
    const habit = {
      id: 1,
      name: 'Meditate',
      icon: '🧘',
      frequency: 'daily' as const,
      days: [],
      history: baseHistory,
      doneDate: '',
      streak: 0,
    };

    // Day 8 missed; morning of Day 9 (before checking in) -> still 7
    expect(habitStreak(habit, new Date(2026, 11, 9, 12))).toBe(7);

    // Checking in on Day 9 continues the streak to 8 (counts completed days only)
    const resumedOnDay9 = { ...habit, history: [...baseHistory, '2026-12-09'] };
    expect(habitStreak(resumedOnDay9, new Date(2026, 11, 9, 12))).toBe(8);

    // Missing both Day 8 and Day 9 breaks the streak on Day 10
    expect(habitStreak(habit, new Date(2026, 11, 10, 12))).toBe(0);
    const restartedOnDay10 = { ...habit, history: [...baseHistory, '2026-12-10'] };
    expect(habitStreak(restartedOnDay10, new Date(2026, 11, 10, 12))).toBe(1);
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

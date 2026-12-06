import type { Habit } from './types';
import { dayKey, weekdayKey } from './date-utils';

export function habitHistory(habit: Pick<Habit, 'history' | 'doneDate'>): string[] {
  const history = Array.isArray(habit.history) ? habit.history.slice() : [];
  if (habit.doneDate && !history.includes(habit.doneDate)) history.push(habit.doneDate);
  return [...new Set(history.filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort();
}

export function habitScheduledOn(habit: Pick<Habit, 'frequency' | 'days'>, key: string): boolean {
  return (
    habit.frequency !== 'selected' ||
    (Array.isArray(habit.days) && habit.days.includes(weekdayKey(key)))
  );
}

export function habitScheduled(habit: Habit, now = new Date()): boolean {
  return habitScheduledOn(habit, dayKey(now));
}

export function habitDoneOn(habit: Habit, key: string): boolean {
  return habitHistory(habit).includes(key);
}

export function habitStreak(habit: Habit, now = new Date()): number {
  const history = new Set(habitHistory(habit));
  const cursor = new Date(now);
  if (!history.has(dayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    while (
      !habitScheduledOn(habit, dayKey(cursor)) &&
      !history.has(dayKey(cursor)) &&
      cursor.getTime() > now.getTime() - 40 * 86400000
    )
      cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  for (let index = 0; index < 400; index += 1) {
    const key = dayKey(cursor);
    if (habitScheduledOn(habit, key)) {
      if (history.has(key)) streak += 1;
      else break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface HabitStats {
  total: number;
  done: number;
  rate: number;
  best: number;
}

export function habitStats(habits: Habit[], now = new Date()): HabitStats {
  let total = 0;
  let done = 0;
  const streaks: number[] = [];
  for (const habit of habits) {
    streaks.push(habitStreak(habit, now));
    for (let offset = 0; offset < 30; offset += 1) {
      const date = new Date(now);
      date.setDate(date.getDate() - offset);
      const key = dayKey(date);
      if (habitScheduledOn(habit, key)) {
        total += 1;
        if (habitDoneOn(habit, key)) done += 1;
      }
    }
  }
  return {
    total,
    done,
    rate: total ? Math.round((done / total) * 100) : 0,
    best: streaks.length ? Math.max(...streaks) : 0,
  };
}

import type { Task } from './types';
import { addDays, dayKey } from './date-utils';
import { priorityWeight } from './format-utils';

export interface CalendarDay {
  key: string;
  date: Date;
  tasks: Task[];
}

export function calendarWeek(tasks: Task[], weekOffset = 0, now = new Date()): CalendarDay[] {
  const start = new Date(now);
  start.setHours(12, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + weekOffset * 7);
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(index, start);
    const key = dayKey(date);
    const dayTasks = tasks
      .filter((task) => task.due === key)
      .sort((left, right) => priorityWeight(right.priority) - priorityWeight(left.priority));
    return { key, date, tasks: dayTasks };
  });
}

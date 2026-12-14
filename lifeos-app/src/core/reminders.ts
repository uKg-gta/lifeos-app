import type { Workspace } from './types';
import { addDays, dayKey, weekdayKey } from './date-utils';

export const REMINDER_CATEGORIES = ['tasks', 'study', 'habits', 'exams'] as const;
export type ReminderCategory = (typeof REMINDER_CATEGORIES)[number];
export type ReminderCategorySettings = Record<ReminderCategory, boolean>;

export interface ReminderSettings {
  enabled: boolean;
  categories: ReminderCategorySettings;
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: false,
  categories: { tasks: true, study: true, habits: true, exams: true },
};

export interface ReminderCandidate {
  id: string;
  category: ReminderCategory;
  title: string;
  body: string;
  triggerAt: Date;
}

export type NotificationRoute =
  '/(tabs)/focus' | '/(tabs)/tasks' | '/(tabs)/study' | '/(tabs)/habits';

export function resolveNotificationRoute(
  data: Record<string, unknown> | undefined,
): NotificationRoute | null {
  if (!data) return null;
  if (data.lifeosKind === 'focus') return '/(tabs)/focus';
  if (data.lifeosKind !== 'reminder') return null;
  switch (data.category) {
    case 'tasks':
      return '/(tabs)/tasks';
    case 'study':
    case 'exams':
      return '/(tabs)/study';
    case 'habits':
      return '/(tabs)/habits';
    default:
      return null;
  }
}

const REMINDER_HOURS = [8, 15, 22] as const;
const localTime = (date: Date, hour: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, 0, 0, 0);

function completedHabitDates(habit: Workspace['habits'][number]): Set<string> {
  return new Set([...(habit.history ?? []), ...(habit.doneDate ? [habit.doneDate] : [])]);
}

function effectiveTaskDue(
  task: Workspace['tasks'][number],
  todayKey: string,
  tomorrowKey: string,
): string {
  if (task.due) return task.due;
  if (task.date === 'today') return todayKey;
  if (task.date === 'tomorrow') return tomorrowKey;
  return '';
}

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Number.isFinite(start) && Number.isFinite(end)
    ? Math.round((end - start) / 86400000)
    : Number.NaN;
}

function normalizedTarget(value: number): number {
  const target = Math.round(Number(value) || 180);
  return Math.max(5, Math.min(1440, target));
}

/**
 * Lightweight fingerprint of only the workspace fields that affect reminder
 * scheduling, so unrelated edits (notes, finance, library, timer ticks) don't
 * cancel and reschedule Android alarms unnecessarily.
 */
export function reminderScheduleFingerprint(
  workspace: Workspace,
  studyTargetMins: number,
  settings: ReminderSettings,
  now = new Date(),
): string {
  const today = dayKey(now);
  if (!settings.enabled) return `off:${today}`;
  return JSON.stringify({
    today,
    target: normalizedTarget(studyTargetMins),
    categories: settings.categories,
    tasks: workspace.tasks
      .filter((task) => task.status !== 'done')
      .map((task) => [task.id, task.title, task.date, task.due]),
    sessions: workspace.sessions.map((session) => [session.date, session.minutes]),
    habits: workspace.habits.map((habit) => [
      habit.id,
      habit.frequency,
      habit.days,
      habit.doneDate,
      habit.history,
    ]),
    exams: workspace.exams.map((exam) => [exam.name, exam.date]),
  });
}

/**
 * Builds the same local-time reminder slots as the original push-dispatch
 * function. It returns only future reminders whose conditions are unfinished
 * in the supplied workspace snapshot.
 */
export function buildReminderSchedule(
  workspace: Workspace,
  studyTargetMins: number,
  settings: ReminderSettings,
  now = new Date(),
  daysAhead = 7,
): ReminderCandidate[] {
  if (!settings.enabled || daysAhead < 0) return [];

  const result: ReminderCandidate[] = [];
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = dayKey(start);
  const tomorrowKey = dayKey(addDays(1, start));
  const target = normalizedTarget(studyTargetMins);

  for (let offset = 0; offset <= Math.floor(daysAhead); offset += 1) {
    const date = addDays(offset, start);
    const dateKey = dayKey(date);
    const reminderTimes = REMINDER_HOURS.map((hour) => ({
      hour,
      triggerAt: localTime(date, hour),
    })).filter((slot) => slot.triggerAt.getTime() > now.getTime());

    if (settings.categories.tasks) {
      const dueTasks = workspace.tasks.filter((task) => {
        if (task.status === 'done') return false;
        const due = effectiveTaskDue(task, todayKey, tomorrowKey);
        return Boolean(due) && due <= dateKey;
      });
      for (const task of dueTasks) {
        for (const slot of reminderTimes) {
          result.push({
            id: `task:${dateKey}:${slot.hour}:${task.id}`,
            category: 'tasks',
            title: 'Task reminder',
            body: task.title || 'You have a task due.',
            triggerAt: slot.triggerAt,
          });
        }
      }
    }

    if (settings.categories.study) {
      const studied = workspace.sessions
        .filter((session) => session.date === dateKey)
        .reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
      if (studied < target) {
        for (const slot of reminderTimes) {
          result.push({
            id: `study:${dateKey}:${slot.hour}`,
            category: 'study',
            title: 'Study target reminder',
            body: `Study progress: ${studied} of ${target} minutes completed today.`,
            triggerAt: slot.triggerAt,
          });
        }
      }
    }

    if (settings.categories.habits) {
      const pending = workspace.habits.filter((habit) => {
        const scheduled =
          habit.frequency !== 'selected' || (habit.days ?? []).includes(weekdayKey(dateKey));
        return scheduled && !completedHabitDates(habit).has(dateKey);
      });
      const triggerAt = localTime(date, 8);
      if (pending.length && triggerAt.getTime() > now.getTime()) {
        result.push({
          id: `habits:${dateKey}`,
          category: 'habits',
          title: 'Habit check-in',
          body: `${pending.length} habit(s) still to complete today.`,
          triggerAt,
        });
      }
    }

    if (settings.categories.exams) {
      const upcoming = workspace.exams.filter((exam) => {
        if (!exam.date) return false;
        const days = daysBetween(dateKey, exam.date);
        return days >= 0 && days <= 7;
      });
      const triggerAt = localTime(date, 8);
      if (triggerAt.getTime() > now.getTime()) {
        for (const exam of upcoming) {
          const days = daysBetween(dateKey, exam.date);
          result.push({
            id: `exam:${dateKey}:${exam.name}`,
            category: 'exams',
            title: 'Exam coming up',
            body: `${exam.name} is ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}.`,
            triggerAt,
          });
        }
      }
    }
  }

  return result.sort(
    (left, right) =>
      left.triggerAt.getTime() - right.triggerAt.getTime() || left.id.localeCompare(right.id),
  );
}

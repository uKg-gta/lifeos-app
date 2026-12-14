import { addDays, dayKey, weekdayKey } from './date-utils';
import type { Habit, StudySession, Task, Workspace } from './types';

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface YearProgressSummary {
  startDate: Date;
  endDate: Date;
  startKey: string;
  endKey: string;
  elapsedDays: number;
  totalDays: number;
  totalStudyMins: number;
  expectedStudyMins: number;
  consistencyPct: number;
  avgDailyMins: number;
  activeStudyDays: number;
  tasksDone: number;
  habitCheckIns: number;
  targetMins: number;
}

export interface ProgressCalendarCell {
  key: string;
  date: Date;
  dayNumber: number;
  isOutside: boolean;
  isToday: boolean;
  isFuture: boolean;
  studyMins: number;
  studyLevel: 0 | 1 | 2 | 3;
  hasTasks: boolean;
  hasHabits: boolean;
}

export interface DayHabitStatus {
  habit: Habit;
  completed: boolean;
}

export interface DayProgressSnapshot {
  key: string;
  date: Date;
  sessions: StudySession[];
  studyMins: number;
  tasks: Task[];
  completedTasks: number;
  habits: DayHabitStatus[];
  completedHabits: number;
}

export function parseDayKey(value: string): Date | null {
  if (!DAY_KEY_RE.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  const parsed = new Date(y, m - 1, d, 12, 0, 0, 0);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return null;
  }
  return parsed;
}

export function resolveProgressWindowStart(
  progressStartDate: string | undefined,
  now = new Date(),
): Date {
  const parsed = progressStartDate ? parseDayKey(progressStartDate) : null;
  if (parsed) return parsed;
  return new Date(now.getFullYear(), 0, 1, 12, 0, 0, 0);
}

function normalizedStudyTarget(studyTargetMins: number): number {
  const n = Math.round(Number(studyTargetMins) || 180);
  return Math.max(5, Math.min(1440, n));
}

function completedHabitDateSet(habit: Habit): Set<string> {
  return new Set([...(habit.history ?? []), ...(habit.doneDate ? [habit.doneDate] : [])]);
}

function studyHeatLevel(studyMins: number, targetMins: number): 0 | 1 | 2 | 3 {
  if (studyMins <= 0) return 0;
  if (studyMins >= targetMins) return 3;
  if (studyMins >= targetMins * 0.5) return 2;
  return 1;
}

export function computeYearProgress(
  workspace: Workspace,
  studyTargetMins: number,
  progressStartDate: string | undefined,
  now = new Date(),
): YearProgressSummary {
  const targetMins = normalizedStudyTarget(studyTargetMins);
  const startDate = resolveProgressWindowStart(progressStartDate, now);
  const endDate = addDays(364, startDate);
  const startKey = dayKey(startDate);
  const endKey = dayKey(endDate);
  const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const todayKey = dayKey(todayDate);

  const rawElapsed = Math.floor((todayDate.getTime() - startDate.getTime()) / 86400000) + 1;
  const elapsedDays = Math.max(0, Math.min(365, rawElapsed));
  const cutoffKey = todayKey < endKey ? todayKey : endKey;

  const studyDaySet = new Set<string>();
  let totalStudyMins = 0;
  for (const session of workspace.sessions) {
    if (!session.date || session.date < startKey || session.date > cutoffKey) continue;
    const mins = Number(session.minutes) || 0;
    if (mins > 0) {
      totalStudyMins += mins;
      studyDaySet.add(session.date);
    }
  }

  let tasksDone = 0;
  for (const task of workspace.tasks) {
    if (task.status !== 'done') continue;
    const effectiveDate = task.due || (task.date === 'today' ? todayKey : '');
    if (effectiveDate && effectiveDate >= startKey && effectiveDate <= cutoffKey) {
      tasksDone += 1;
    }
  }

  let habitCheckIns = 0;
  for (const habit of workspace.habits) {
    for (const date of completedHabitDateSet(habit)) {
      if (date >= startKey && date <= cutoffKey) habitCheckIns += 1;
    }
  }

  const expectedStudyMins = elapsedDays * targetMins;
  const consistencyPct =
    expectedStudyMins > 0
      ? Math.min(100, Math.round((totalStudyMins / expectedStudyMins) * 100))
      : 0;
  const avgDailyMins = elapsedDays > 0 ? Math.round(totalStudyMins / elapsedDays) : 0;

  return {
    startDate,
    endDate,
    startKey,
    endKey,
    elapsedDays,
    totalDays: 365,
    totalStudyMins,
    expectedStudyMins,
    consistencyPct,
    avgDailyMins,
    activeStudyDays: studyDaySet.size,
    tasksDone,
    habitCheckIns,
    targetMins,
  };
}

export function buildMonthGrid(
  workspace: Workspace,
  studyTargetMins: number,
  year: number,
  month: number,
  todayKey: string,
): ProgressCalendarCell[] {
  const targetMins = normalizedStudyTarget(studyTargetMins);
  const firstOfMonth = new Date(year, month, 1, 12, 0, 0, 0);
  const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const studyByDay = new Map<string, number>();
  for (const session of workspace.sessions) {
    if (!session.date) continue;
    studyByDay.set(
      session.date,
      (studyByDay.get(session.date) ?? 0) + (Number(session.minutes) || 0),
    );
  }

  const taskDays = new Set<string>();
  for (const task of workspace.tasks) {
    const effectiveDate = task.due || (task.date === 'today' ? todayKey : '');
    if (effectiveDate) taskDays.add(effectiveDate);
  }

  const habitDays = new Set<string>();
  for (const habit of workspace.habits) {
    for (const date of completedHabitDateSet(habit)) habitDays.add(date);
  }

  const cells: ProgressCalendarCell[] = [];
  for (let index = 0; index < totalCells; index += 1) {
    const cellDate = new Date(year, month, 1 + index - startWeekday, 12, 0, 0, 0);
    const isOutside = cellDate.getMonth() !== month;
    const key = dayKey(cellDate);
    const studyMins = isOutside ? 0 : (studyByDay.get(key) ?? 0);
    cells.push({
      key,
      date: cellDate,
      dayNumber: cellDate.getDate(),
      isOutside,
      isToday: key === todayKey,
      isFuture: !isOutside && key > todayKey,
      studyMins,
      studyLevel: isOutside ? 0 : studyHeatLevel(studyMins, targetMins),
      hasTasks: !isOutside && taskDays.has(key),
      hasHabits: !isOutside && habitDays.has(key),
    });
  }
  return cells;
}

export function buildDaySnapshot(
  workspace: Workspace,
  dateKey: string,
  todayKey: string,
): DayProgressSnapshot {
  const date = parseDayKey(dateKey) ?? new Date();
  const sessions = workspace.sessions.filter((session) => session.date === dateKey);
  const studyMins = sessions.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);

  const tasks = workspace.tasks.filter(
    (task) => task.due === dateKey || (!task.due && task.date === 'today' && dateKey === todayKey),
  );
  const completedTasks = tasks.filter((task) => task.status === 'done').length;

  const weekday = weekdayKey(dateKey);
  const habits: DayHabitStatus[] = workspace.habits
    .filter((habit) => habit.frequency !== 'selected' || (habit.days ?? []).includes(weekday))
    .map((habit) => ({
      habit,
      completed: completedHabitDateSet(habit).has(dateKey),
    }));
  const completedHabits = habits.filter((item) => item.completed).length;

  return {
    key: dateKey,
    date,
    sessions,
    studyMins,
    tasks,
    completedTasks,
    habits,
    completedHabits,
  };
}

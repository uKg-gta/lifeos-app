import type { StudySession, SyllabusItem } from './types';
import { dayKey, weekStartKey } from './date-utils';

function normalizedMinutes(value: number | string): number {
  const minutes = Math.round(Number(value) || 0);
  return Math.max(0, minutes);
}

export function formatDuration(value: number | string): string {
  const minutes = normalizedMinutes(value);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? (remainder ? `${hours}h ${remainder}m` : `${hours}h`) : `${remainder}m`;
}

export function formatHoursMinutes(value: number | string): string {
  const minutes = normalizedMinutes(value);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function progressText(done: number | string, target: number | string): string {
  const completed = normalizedMinutes(done);
  const goal = normalizedMinutes(target);
  const percent = goal ? Math.round((completed / goal) * 100) : 0;
  return `${formatDuration(completed)} studied · ${formatDuration(goal)} target · ${percent}%${completed > goal ? ` · ${formatDuration(completed - goal)} over` : ''}`;
}

export interface StudyTotals {
  today: number;
  week: number;
}

export function studyTotals(sessions: StudySession[], now = new Date()): StudyTotals {
  const today = dayKey(now);
  const monday = weekStartKey(now);
  const todayMinutes = sessions
    .filter((session) => session.date === today)
    .reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
  const weekMinutes = sessions
    .filter((session) => session.date >= monday && session.date <= today)
    .reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
  return { today: todayMinutes, week: weekMinutes };
}

export function syllabusProgress(items: SyllabusItem[]): {
  completed: number;
  total: number;
  percent: number;
} {
  const topics = items.filter((item) => Boolean(item.topic));
  const completed = topics.filter((item) => item.status === 'Completed').length;
  return {
    completed,
    total: topics.length,
    percent: topics.length ? Math.round((completed / topics.length) * 100) : 0,
  };
}

export function weeklyStudyTarget(dailyTargetMins: number): number {
  return Math.max(0, Math.round(Number(dailyTargetMins) || 0)) * 7;
}

import type { Priority, TaskDate } from './types';

export type Validation<T> = { ok: true; value: T } | { ok: false; error: string };
export interface ValidTaskInput {
  title: string;
  date: TaskDate;
  due: string;
  estimate: number;
}

export function validateTaskInput(
  title: string,
  date: TaskDate,
  due: string,
  estimate: string,
  today: string,
  tomorrow: string,
  editing: boolean,
): Validation<ValidTaskInput> {
  const cleanTitle = title.trim();
  if (!cleanTitle) return { ok: false, error: 'Enter a task title before saving.' };
  let finalDue = '';
  if (date === 'today') finalDue = today;
  else if (date === 'tomorrow') finalDue = tomorrow;
  else if (date === 'later') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || (!editing && due < today))
      return { ok: false, error: 'Choose a valid date. New tasks must be dated today or later.' };
    finalDue = due;
  }
  const minutes = Math.floor(Number(estimate) || 0);
  if (minutes < 0 || minutes > 1440)
    return { ok: false, error: 'Enter an estimate between 0 and 1440 minutes.' };
  return { ok: true, value: { title: cleanTitle, date, due: finalDue, estimate: minutes } };
}

export function validateNoteInput(title: string): Validation<{ title: string }> {
  const cleanTitle = title.trim();
  return cleanTitle
    ? { ok: true, value: { title: cleanTitle } }
    : { ok: false, error: 'Enter a note title.' };
}

export function validateTransactionInput(
  title: string,
  amount: string,
  date: string,
): Validation<{ title: string; amount: number; date: string }> {
  const cleanTitle = title.trim();
  const value = Number(amount);
  if (!cleanTitle || !Number.isFinite(value) || value <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return { ok: false, error: 'Enter a description, positive amount and valid date.' };
  return { ok: true, value: { title: cleanTitle, amount: value, date } };
}

export function validateStudySessionInput(
  minutes: string,
  date: string,
): Validation<{ minutes: number; date: string }> {
  const value = Math.round(Number(minutes));
  if (!Number.isFinite(value) || value < 1 || value > 1440)
    return { ok: false, error: 'Enter a duration from 1 to 1440 minutes.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'Use YYYY-MM-DD format.' };
  return { ok: true, value: { minutes: value, date } };
}

export function validateHabitInput(
  name: string,
  frequency: 'daily' | 'selected',
  days: number[],
): Validation<{ name: string; days: number[] }> {
  const cleanName = name.trim();
  if (!cleanName) return { ok: false, error: 'Enter a habit name.' };
  if (frequency === 'selected' && days.length === 0)
    return { ok: false, error: 'Choose at least one weekday.' };
  return { ok: true, value: { name: cleanName, days: [...new Set(days)] } };
}

export function validateGoalInput(title: string): Validation<{ title: string }> {
  const cleanTitle = title.trim();
  return cleanTitle
    ? { ok: true, value: { title: cleanTitle } }
    : { ok: false, error: 'Enter a goal name.' };
}

export function validateProjectInput(title: string): Validation<{ title: string }> {
  const cleanTitle = title.trim();
  return cleanTitle
    ? { ok: true, value: { title: cleanTitle } }
    : { ok: false, error: 'Enter a project name.' };
}

export function validateResourceInput(title: string): Validation<{ title: string }> {
  const cleanTitle = title.trim();
  return cleanTitle
    ? { ok: true, value: { title: cleanTitle } }
    : { ok: false, error: 'Enter a resource title.' };
}

export function validateBudgetInput(
  name: string,
  limit: string,
): Validation<{ name: string; limit: number }> {
  const cleanName = name.trim();
  const value = Number(limit);
  if (!cleanName || !Number.isFinite(value) || value <= 0)
    return { ok: false, error: 'Enter a category and positive monthly limit.' };
  return { ok: true, value: { name: cleanName, limit: value } };
}

export function validateNonNegativeValue(
  name: string,
  amount: string,
  label: string,
): Validation<{ name: string; amount: number }> {
  const cleanName = name.trim();
  const value = Number(amount);
  if (!cleanName || !Number.isFinite(value) || value < 0)
    return { ok: false, error: `Enter a name and non-negative ${label}.` };
  return { ok: true, value: { name: cleanName, amount: value } };
}

export function validatePriority(value: string): Priority {
  return value === 'High' || value === 'Low' ? value : 'Medium';
}

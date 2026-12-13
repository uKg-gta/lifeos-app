export function dayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function weekdayKey(key: string): number {
  return new Date(`${key}T12:00:00`).getDay();
}

export function addDays(amount: number, from = new Date()): Date {
  const date = new Date(from);
  date.setDate(date.getDate() + amount);
  return date;
}

export function weekStartKey(date = new Date()): string {
  const start = new Date(date);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return dayKey(start);
}

export function examDaysLeft(value: string, now = new Date()): string {
  const target = new Date(`${value}T00:00:00`);
  if (Number.isNaN(target.getTime())) return '—';
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const difference = Math.round((target.getTime() - today.getTime()) / 86400000);
  return difference < 0 ? '—' : String(difference);
}

function addCalendarMonths(base: Date, totalMonths: number): Date {
  const year = base.getFullYear() + Math.floor((base.getMonth() + totalMonths) / 12);
  const month = (((base.getMonth() + totalMonths) % 12) + 12) % 12;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(base.getDate(), lastDay));
}

export function examCountdownLabel(value: string, now = new Date()): string {
  const target = new Date(`${value}T00:00:00`);
  if (!value || Number.isNaN(target.getTime())) return 'Exam in —';
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (target < today) return 'Exam in —';
  if (target.getTime() === today.getTime()) return 'Exam is today';

  let totalMonths =
    (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth());
  if (addCalendarMonths(today, totalMonths) > target) totalMonths -= 1;

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const anchor = addCalendarMonths(today, totalMonths);
  const days = Math.round((target.getTime() - anchor.getTime()) / 86400000);

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
  if (days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  return parts.length ? `Exam in ${parts.join(' ')}` : 'Exam is today';
}

export function formatTime(date = new Date(), clock: '12' | '24' = '12'): string {
  const use24 = clock === '24';
  return date.toLocaleTimeString(use24 ? 'en-GB' : 'en-US', {
    hour: use24 ? '2-digit' : 'numeric',
    minute: '2-digit',
    hour12: !use24,
  });
}

export function fullDateLabel(date = new Date(), format: 'dmy' | 'mdy' | 'iso' = 'dmy'): string {
  if (format === 'iso') {
    return `${date.toLocaleDateString('en-CA')} (${date.toLocaleDateString('en-IN', { weekday: 'short' })})`;
  }
  if (format === 'mdy') {
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function dateLabel(date = new Date(), format: 'dmy' | 'mdy' | 'iso' = 'dmy'): string {
  if (format === 'iso') return date.toLocaleDateString('en-CA');
  if (format === 'mdy')
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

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

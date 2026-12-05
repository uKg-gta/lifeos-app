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

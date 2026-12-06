export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  );
}

export function priorityWeight(priority: string): number {
  return priority === 'High' ? 3 : priority === 'Low' ? 1 : 2;
}

export function formatMinutes(value: number): string {
  const minutes = Math.max(0, Math.round(value || 0));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
}

export function formatRupees(value: number): string {
  const amount = Math.round(Number(value) || 0);
  return `${amount < 0 ? '−' : ''}₹${Math.abs(amount).toLocaleString('en-IN')}`;
}

export function formatClockSeconds(value: number): string {
  const seconds = Math.max(0, Number(value) || 0);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
}

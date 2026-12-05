export function profileGreeting(name: string, now = new Date()): string {
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const cleanName = name.trim();
  return cleanName ? `${greeting}, ${cleanName}` : greeting;
}

export function toggledTheme(resolvedTheme: 'dark' | 'light'): 'dark' | 'light' {
  return resolvedTheme === 'dark' ? 'light' : 'dark';
}

export function normalizeProfileText(value: string, maxLength: number): string {
  return value.trim().slice(0, Math.max(0, maxLength));
}

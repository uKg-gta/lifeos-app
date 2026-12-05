import { describe, expect, it } from 'vitest';
import { resolveTheme } from '../../src/theme/tokens';

describe('system theme resolution', () => {
  it('follows the system scheme when the preference is system', () => {
    expect(resolveTheme('system', 'light', 'gold').mode).toBe('light');
    expect(resolveTheme('system', 'dark', 'gold').mode).toBe('dark');
    expect(resolveTheme('system', null, 'gold').mode).toBe('dark');
  });
  it('keeps explicit dark and light choices independent of the system scheme', () => {
    expect(resolveTheme('dark', 'light', 'teal').mode).toBe('dark');
    expect(resolveTheme('light', 'dark', 'teal').mode).toBe('light');
    expect(resolveTheme('light', 'dark', 'teal').accent).toBe('#286F68');
  });
});

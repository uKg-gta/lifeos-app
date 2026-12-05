import { describe, expect, it } from 'vitest';
import { normalizeProfileText, profileGreeting, toggledTheme } from '../../src/core/profile-utils';

describe('profile utilities', () => {
  it('creates greetings for each time of day and trims the display name', () => {
    expect(profileGreeting(' Umang ', new Date(2026, 11, 6, 9))).toBe('Good morning, Umang');
    expect(profileGreeting('', new Date(2026, 11, 6, 15))).toBe('Good afternoon');
    expect(profileGreeting('A', new Date(2026, 11, 6, 20))).toBe('Good evening, A');
  });
  it('toggles resolved themes and bounds profile text', () => {
    expect(toggledTheme('dark')).toBe('light');
    expect(toggledTheme('light')).toBe('dark');
    expect(normalizeProfileText('  Motto  ', 4)).toBe('Mott');
  });
});

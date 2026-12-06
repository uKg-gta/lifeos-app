import { describe, expect, it } from 'vitest';
import { normalizePreferences } from '../../src/core/workspace';

describe('preference compatibility', () => {
  it('maps legacy accent names and defaults unsupported accent values safely', () => {
    expect(normalizePreferences({ accent: 'amber' }).accent).toBe('gold');
    expect(normalizePreferences({ accent: 'coral' }).accent).toBe('orange');
    expect(normalizePreferences({ accent: 'slate' }).accent).toBe('grey');
    expect(normalizePreferences({ accent: 'unknown' }).accent).toBe('gold');
  });
  it('preserves supported appearance, study and sidebar preferences', () => {
    expect(
      normalizePreferences({
        theme: 'system',
        accent: 'teal',
        accentVersion: 2,
        studyTargetMins: 240,
        sidebarCollapsed: true,
      }),
    ).toMatchObject({
      theme: 'system',
      accent: 'teal',
      studyTargetMins: 240,
      sidebarCollapsed: true,
    });
  });
});

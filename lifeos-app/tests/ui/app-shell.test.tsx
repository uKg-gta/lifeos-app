import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AppShell } from '../../src/components/AppShell';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  updatePreferences: vi.fn(),
}));

vi.mock('expo-router', () => ({
  usePathname: () => '/home',
  useRouter: () => ({ push: mocks.push }),
  Slot: () => null,
}));

vi.mock('../../src/services/workspace-sync', () => ({
  workspaceSync: { updatePreferences: mocks.updatePreferences },
}));

vi.mock('../../src/components/SyncIndicator', () => ({
  SyncIndicator: () => null,
}));

vi.mock('../../src/theme/use-theme', () => ({
  useThemeTokens: () => ({
    mode: 'dark',
    background: '#ffffff',
    border: '#dddddd',
    surface: '#ffffff',
    text: '#111111',
    muted: '#666666',
    accent: '#b8860b',
    accentSoft: '#f5edda',
    surfaceRaised: '#f7f7f7',
    borderStrong: '#aaaaaa',
  }),
}));

afterEach(async () => {
  await cleanup();
  mocks.push.mockReset();
  mocks.updatePreferences.mockReset();
});

describe('AppShell WP1 controls', () => {
  it('opens Quick Add independently and routes all five entry types to their forms', async () => {
    await render(<AppShell />);

    const entries = [
      { label: 'Task', route: '/tasks', type: 'task' },
      { label: 'Note', route: '/notes', type: 'note' },
      { label: 'Expense', route: '/finance', type: 'expense' },
      { label: 'Study session', route: '/study', type: 'study' },
      { label: 'Habit entry', route: '/habits', type: 'habit' },
    ];

    for (const entry of entries) {
      await fireEvent.press(screen.getByRole('button', { name: 'Quick add' }));
      expect(screen.getByText('Choose what you want to add.')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: `Add ${entry.label}` }));
      expect(mocks.push).toHaveBeenLastCalledWith({
        pathname: entry.route,
        params: { quickAdd: entry.type },
      });
    }
  });

  it('keeps app-shell icon actions and phone navigation at accessible target sizes', async () => {
    await render(<AppShell />);

    const quickAdd = StyleSheet.flatten(
      screen.getByRole('button', { name: 'Quick add' }).props.style,
    );
    const home = StyleSheet.flatten(screen.getByRole('button', { name: 'Home' }).props.style);
    const more = StyleSheet.flatten(
      screen.getByRole('button', { name: 'More sections' }).props.style,
    );

    expect(quickAdd.width).toBeGreaterThanOrEqual(44);
    expect(quickAdd.height).toBeGreaterThanOrEqual(44);
    expect(home.minHeight ?? home.height).toBeGreaterThanOrEqual(44);
    expect(more.minHeight ?? more.height).toBeGreaterThanOrEqual(44);
  });

  it('persists a theme toggle through workspace preferences', async () => {
    await render(<AppShell />);
    await fireEvent.press(screen.getByRole('button', { name: 'Switch to light theme' }));

    expect(mocks.updatePreferences).toHaveBeenCalledWith(expect.any(Function));
    const update = mocks.updatePreferences.mock.calls[0]?.[0] as (preferences: {
      theme: string;
    }) => void;
    const preferences = { theme: 'system' };
    update(preferences);
    expect(preferences.theme).toBe('light');
  });
});

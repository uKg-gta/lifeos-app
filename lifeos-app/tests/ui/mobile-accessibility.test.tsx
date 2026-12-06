import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react-native';
import { ActionButton, Field, SwitchRow } from '../../src/components/NativeUI';

afterEach(async () => {
  await cleanup();
});

describe('mobile accessibility labels and roles', () => {
  it('gives a form input a stable accessible name from its visible label', async () => {
    await render(
      <Field
        label="Daily study target"
        value="180"
        onChangeText={vi.fn()}
        keyboardType="numeric"
      />,
    );

    expect(screen.getByLabelText('Daily study target')).toBeTruthy();
    expect(screen.getByLabelText('Daily study target').props.allowFontScaling).toBe(true);
  });

  it('exposes buttons and switches with their visible names', async () => {
    await render(
      <>
        <ActionButton label="Save target" onPress={vi.fn()} />
        <SwitchRow label="Dashboard study summary" value onChange={vi.fn()} />
      </>,
    );

    expect(screen.getByRole('button', { name: 'Save target' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Dashboard study summary' })).toBeTruthy();
  });
});

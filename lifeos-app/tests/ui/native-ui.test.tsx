import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import {
  ActionButton,
  ChoiceField,
  EmptyState,
  Field,
  RecordRow,
  Sheet,
  SwitchRow,
} from '../../src/components/NativeUI';

afterEach(async () => {
  await cleanup();
});

describe('native UI interactions', () => {
  it('announces an action button and invokes its handler', async () => {
    const onPress = vi.fn();
    await render(<ActionButton label="Save changes" onPress={onPress} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('exposes the selected choice and reports a changed option', async () => {
    const onChange = vi.fn();
    await render(
      <ChoiceField
        label="Frequency"
        value="Daily"
        options={['Daily', 'Weekly']}
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('button', { name: 'Daily' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Weekly' }));

    expect(onChange).toHaveBeenCalledWith('Weekly');
  });

  it('renders a sheet and invokes its close and save actions', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    await render(
      <Sheet visible title="Edit task" onClose={onClose} onSave={onSave}>
        <ActionButton label="Inside sheet" onPress={vi.fn()} />
      </Sheet>,
    );

    expect(screen.getByText('Edit task')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps interactive controls at or above the 44-point touch target baseline', async () => {
    await render(
      <>
        <ActionButton label="Save" onPress={vi.fn()} />
        <ChoiceField
          label="Frequency"
          value="Daily"
          options={['Daily', 'Weekly']}
          onChange={vi.fn()}
        />
        <Field label="Target" value="180" onChangeText={vi.fn()} />
        <SwitchRow label="Reminders" value onChange={vi.fn()} />
      </>,
    );

    const actionStyle = screen.getByRole('button', { name: 'Save' }).props.style;
    expect(StyleSheet.flatten(actionStyle).minHeight).toBeGreaterThanOrEqual(44);
    expect(
      StyleSheet.flatten(screen.getByRole('button', { name: 'Daily' }).props.style).minHeight,
    ).toBeGreaterThanOrEqual(44);
    expect(
      StyleSheet.flatten(screen.getByLabelText('Target').props.style).minHeight,
    ).toBeGreaterThanOrEqual(44);
    expect(
      StyleSheet.flatten(screen.getByRole('switch', { name: 'Reminders' }).props.style).minHeight,
    ).toBeGreaterThanOrEqual(44);
  });

  it('announces multi-select choices as checked checkboxes', async () => {
    const onChange = vi.fn();
    await render(
      <ChoiceField
        label="Reminder categories"
        value={['Tasks']}
        options={['Tasks', 'Study']}
        onChange={onChange}
        multi
      />,
    );

    expect(screen.getByRole('checkbox', { name: 'Tasks' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Study' }));
    expect(onChange).toHaveBeenCalledWith(['Tasks', 'Study']);
  });

  it('exposes empty states and actionable record rows to assistive technology', async () => {
    const onPress = vi.fn();
    await render(
      <>
        <EmptyState text="No tasks yet. Add one to begin." />
        <RecordRow title="Read chapter three" subtitle="Due tomorrow" onPress={onPress} />
      </>,
    );

    expect(screen.getByLabelText('No tasks yet. Add one to begin.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Read chapter three. Due tomorrow' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('exposes switch state and reports the toggled value', async () => {
    const onChange = vi.fn();
    await render(<SwitchRow label="Study reminders" value={false} onChange={onChange} />);

    expect(
      screen.getByRole('switch', { name: 'Study reminders' }).props.accessibilityState,
    ).toMatchObject({ checked: false });
    await fireEvent.press(screen.getByRole('switch', { name: 'Study reminders' }));

    expect(onChange).toHaveBeenCalledWith(true);
  });
});

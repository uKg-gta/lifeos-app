import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { ActionButton, ChoiceField, Sheet, SwitchRow } from '../../src/components/NativeUI';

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
    await render(<ChoiceField label="Frequency" value="Daily" options={['Daily', 'Weekly']} onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Daily' }).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Weekly' }));

    expect(onChange).toHaveBeenCalledWith('Weekly');
  });

  it('renders a sheet and invokes its close and save actions', async () => {
    const onClose = vi.fn();
    const onSave = vi.fn();
    await render(<Sheet visible title="Edit task" onClose={onClose} onSave={onSave}>
      <ActionButton label="Inside sheet" onPress={vi.fn()} />
    </Sheet>);

    expect(screen.getByText('Edit task')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('exposes switch state and reports the toggled value', async () => {
    const onChange = vi.fn();
    await render(<SwitchRow label="Study reminders" value={false} onChange={onChange} />);

    expect(screen.getByRole('switch', { name: 'Study reminders' }).props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(screen.getByRole('switch', { name: 'Study reminders' }));

    expect(onChange).toHaveBeenCalledWith(true);
  });
});

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  Sheet,
  TextButton,
} from '../../src/components/NativeUI';
import { dayKey } from '../../src/core/date-utils';
import {
  habitDoneOn,
  habitHistory,
  habitScheduledOn,
  habitStreak,
  habitStats,
} from '../../src/core/habit-utils';
import { validateHabitInput } from '../../src/core/entry-validation';
import { createRecordId } from '../../src/core/sync-core';
import type { Habit } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';

const DAYS = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];
export default function HabitsScreen() {
  const habits = useLifeOSStore((state) => state.workspace.habits);
  const params = useLocalSearchParams<{ quickAdd?: string }>();
  const router = useRouter();
  const today = dayKey();
  const [editing, setEditing] = useState<Habit | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('◉');
  const [frequency, setFrequency] = useState<'daily' | 'selected'>('daily');
  const [days, setDays] = useState<number[]>([]);
  const stats = useMemo(() => habitStats(habits), [habits]);
  const openForm = useCallback(
    (habit?: Habit) => {
      setEditing(habit ?? null);
      setName(habit?.name ?? '');
      setIcon(habit?.icon ?? '◉');
      setFrequency(habit?.frequency ?? 'daily');
      setDays(habit?.days ?? []);
      setOpen(true);
    },
    [setEditing, setName, setIcon, setFrequency, setDays, setOpen],
  );
  useEffect(() => {
    if (params.quickAdd !== 'habit') return;
    const handle = setTimeout(() => {
      openForm();
      router.setParams({ quickAdd: undefined });
    }, 0);
    return () => clearTimeout(handle);
  }, [params.quickAdd, openForm, router]);

  const saveHabit = () => {
    const result = validateHabitInput(name, frequency, days);
    if (!result.ok) {
      Alert.alert('Habit required', result.error);
      return;
    }
    void workspaceSync.updateWorkspace((w) => {
      const data = {
        name: result.value.name,
        icon,
        frequency,
        days: frequency === 'selected' ? result.value.days.sort((a, b) => a - b) : [],
        history: editing ? habitHistory(editing) : [],
        doneDate: editing?.doneDate ?? '',
      };
      if (editing) {
        const current = w.habits.find((item) => item.id === editing.id);
        if (current) Object.assign(current, data);
      } else w.habits.push({ id: createRecordId(), ...data, streak: 0 });
    });
    setOpen(false);
  };
  const toggleDone = (habit: Habit) =>
    void workspaceSync.updateWorkspace((w) => {
      const current = w.habits.find((item) => item.id === habit.id);
      if (!current) return;
      const history = habitHistory(current);
      current.history = history.includes(today)
        ? history.filter((date) => date !== today)
        : [...history, today].sort();
      current.doneDate = current.history.includes(today) ? today : '';
    });
  const deleteHabit = (habit: Habit) =>
    Alert.alert(
      'Delete habit',
      `Delete habit “${habit.name}”? Its check-in history will also be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            void workspaceSync.updateWorkspace((w) => {
              w.habits = w.habits.filter((item) => item.id !== habit.id);
            }),
        },
      ],
    );

  const scheduled = habits.filter((habit) => habitScheduledOn(habit, today));
  const done = scheduled.filter((habit) => habitDoneOn(habit, today)).length;
  return (
    <ScreenSurface
      title="Habits"
      subtitle="Create habits once. They appear automatically on their scheduled days."
      right={<ActionButton label="+ Add habit" onPress={() => openForm()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric label="Today's habits" value={`${done} / ${scheduled.length}`} />
        <Metric
          label="30-day completion"
          value={`${stats.rate}%`}
          detail={`${stats.done} / ${stats.total} scheduled check-ins`}
        />
        <Metric
          label="Best current streak"
          value={`${stats.best} day${stats.best === 1 ? '' : 's'}`}
        />
      </View>
      <Panel title="Your habits">
        {habits.length ? (
          habits.map((habit) => {
            const onToday = habitScheduledOn(habit, today);
            const checked = habitDoneOn(habit, today);
            const dayNames =
              habit.frequency === 'selected'
                ? DAYS.filter((day) => (habit.days ?? []).includes(day.value))
                    .map((day) => day.label)
                    .join(' · ')
                : 'Every day';
            return (
              <RecordRow
                key={habit.id}
                title={`${habit.icon || '◉'}  ${habit.name}`}
                subtitle={`${dayNames} · 🔥 ${habitStreak(habit)} day streak`}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 5 }}>
                    <TextButton
                      label={!onToday ? 'Not scheduled' : checked ? '✓ Done · Undo' : 'Check in +'}
                      onPress={() => {
                        if (onToday) toggleDone(habit);
                      }}
                    />
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <TextButton label="Edit" onPress={() => openForm(habit)} />
                      <TextButton label="Delete" danger onPress={() => deleteHabit(habit)} />
                    </View>
                  </View>
                }
              />
            );
          })
        ) : (
          <EmptyState text="Create a habit once. It will appear automatically on its scheduled days." />
        )}
      </Panel>
      <Panel title="Last 30 days">
        <BodyText
          text={`${stats.done} completed check-ins out of ${stats.total} scheduled`}
          muted
        />
        <View
          style={{
            height: 9,
            borderRadius: 8,
            overflow: 'hidden',
            backgroundColor: 'rgba(128,128,128,0.2)',
          }}
        >
          <View style={{ height: 9, width: `${stats.rate}%`, backgroundColor: '#10b981' }} />
        </View>
      </Panel>
      <Sheet
        visible={open}
        title={editing ? 'Edit habit' : 'New habit'}
        onClose={() => setOpen(false)}
        onSave={saveHabit}
      >
        <Field
          label="Habit name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Read for 20 minutes"
        />
        <ChoiceField
          label="Icon"
          value={icon}
          options={['◉', '📖', '🚶', '💧', '✎', '🧘', '🏋️']}
          onChange={(v) => setIcon(String(v))}
        />
        <ChoiceField
          label="Repeat"
          value={frequency}
          options={['daily', 'selected']}
          onChange={(v) => setFrequency(v as 'daily' | 'selected')}
        />
        {frequency === 'selected' ? (
          <ChoiceField
            label="Choose days (Sunday first)"
            value={days.map(String)}
            options={DAYS.map((day) => String(day.value))}
            multi
            onChange={(v) => setDays((v as string[]).map(Number))}
          />
        ) : null}
      </Sheet>
    </ScreenSurface>
  );
}

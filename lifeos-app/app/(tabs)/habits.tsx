import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, Text, View } from 'react-native';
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
import { useThemeTokens } from '../../src/theme/use-theme';

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
];
export default function HabitsScreen() {
  const habits = useLifeOSStore((state) => state.workspace.habits);
  const t = useThemeTokens();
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
          onPress: () => {
            const snapshot = JSON.parse(JSON.stringify(habit)) as Habit;
            void workspaceSync.updateWorkspace((w) => {
              w.habits = w.habits.filter((item) => item.id !== snapshot.id);
            });
            useLifeOSStore.getState().showToast(`Deleted habit “${snapshot.name}”.`, () => {
              void workspaceSync.updateWorkspace((w) => {
                if (!w.habits.some((item) => item.id === snapshot.id)) w.habits.push(snapshot);
              });
            });
          },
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
          <View style={{ gap: 7 }}>
            <BodyText text="Choose days (Monday first)" muted strong />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {DAYS.map((day) => {
                const active = days.includes(day.value);
                return (
                  <Pressable
                    key={day.value}
                    accessibilityRole="checkbox"
                    accessibilityLabel={day.label}
                    accessibilityState={{ checked: active }}
                    onPress={() =>
                      setDays((current) =>
                        active
                          ? current.filter((value) => value !== day.value)
                          : [...current, day.value],
                      )
                    }
                    style={{
                      minHeight: 44,
                      justifyContent: 'center',
                      paddingVertical: 8,
                      paddingHorizontal: 11,
                      borderRadius: 30,
                      borderWidth: 1,
                      borderColor: active ? t.accent : t.border,
                      backgroundColor: active ? t.accentSoft : t.surfaceRaised,
                    }}
                  >
                    <Text
                      allowFontScaling
                      style={{
                        color: active ? t.accent : t.text,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {day.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </Sheet>
    </ScreenSurface>
  );
}

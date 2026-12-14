import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import { PopBadge, triggerHaptic } from '../../src/components/Motion';
import {
  ActionButton,
  BodyText,
  EmptyState,
  Field,
  Metric,
  Panel,
  SelectField,
  Sheet,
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
import { TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const DAYS = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
  { value: 0, label: 'Sunday', short: 'Sun' },
];

const ICON_OPTIONS = ['◉', '📖', '🚶', '💧', '✎', '🧘', '🏋️'];

const REPEAT_OPTIONS = [
  { value: 'daily', label: 'Every day' },
  { value: 'selected', label: 'Selected days' },
];

const ICON_STYLES: Record<string, { bg: string; border: string }> = {
  '◉': { bg: 'rgba(16,185,129,0.18)', border: 'rgba(16,185,129,0.35)' },
  '📖': { bg: 'rgba(129,140,248,0.18)', border: 'rgba(129,140,248,0.35)' },
  '🚶': { bg: 'rgba(56,189,248,0.18)', border: 'rgba(56,189,248,0.35)' },
  '💧': { bg: 'rgba(96,165,250,0.18)', border: 'rgba(96,165,250,0.35)' },
  '✎': { bg: 'rgba(251,191,36,0.18)', border: 'rgba(251,191,36,0.35)' },
  '🧘': { bg: 'rgba(192,132,252,0.18)', border: 'rgba(192,132,252,0.35)' },
  '🏋️': { bg: 'rgba(251,113,133,0.18)', border: 'rgba(251,113,133,0.35)' },
};

const DEFAULT_ICON_STYLE = { bg: 'rgba(16,185,129,0.18)', border: 'rgba(16,185,129,0.30)' };

export default function HabitsScreen() {
  const habits = useLifeOSStore((state) => state.workspace.habits);
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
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

  const toggleDone = (habit: Habit) => {
    const willComplete = !habitDoneOn(habit, today);
    triggerHaptic(willComplete ? 'success' : 'light');
    void workspaceSync.updateWorkspace((w) => {
      const current = w.habits.find((item) => item.id === habit.id);
      if (!current) return;
      const history = habitHistory(current);
      current.history = history.includes(today)
        ? history.filter((date) => date !== today)
        : [...history, today].sort();
      current.doneDate = current.history.includes(today) ? today : '';
    });
  };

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
      title="Small things, often."
      titleSize={34}
      subtitle="Habits support your life; they don't inflate your productivity score."
      right={<ActionButton label="+ New habit" onPress={() => openForm()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric
          label="Today's check-ins"
          value={`${done} / ${scheduled.length}`}
          detail="Keep it realistic"
        />
        <Metric
          label="Current streak"
          value={`${stats.best} day${stats.best === 1 ? '' : 's'}`}
          detail="Best current streak"
        />
        <Metric label="Completion rate" value={`${stats.rate}%`} detail="Last 30 days" />
      </View>

      <Panel title="All habits" right={<BodyText text="Tap to check in" muted size={11} />}>
        {habits.length ? (
          <View style={styles.list}>
            {habits.map((habit, index) => {
              const checked = habitDoneOn(habit, today);
              const badgeIcon = habit.icon || '◉';
              const iconStyle = ICON_STYLES[badgeIcon] ?? DEFAULT_ICON_STYLE;
              const dayNames =
                habit.frequency === 'selected'
                  ? DAYS.filter((day) => (habit.days ?? []).includes(day.value))
                      .map((day) => day.short)
                      .join(' · ')
                  : 'Every day';
              const streak = habitStreak(habit);
              return (
                <View
                  key={habit.id}
                  style={[
                    styles.habitRow,
                    index > 0 && { borderTopWidth: 1, borderTopColor: t.border },
                  ]}
                >
                  <View
                    style={[
                      styles.habitIcon,
                      { backgroundColor: iconStyle.bg, borderColor: iconStyle.border },
                    ]}
                  >
                    <Text allowFontScaling style={[styles.habitIconText, { color: t.mint }]}>
                      {badgeIcon}
                    </Text>
                  </View>

                  <View style={styles.habitLabel}>
                    <Text
                      allowFontScaling
                      numberOfLines={1}
                      style={{
                        color: t.text,
                        fontSize: 13 * scale,
                        fontFamily: TYPOGRAPHY.bodySemibold,
                        fontWeight: '600',
                      }}
                    >
                      {habit.name}
                    </Text>
                    <Text
                      allowFontScaling
                      numberOfLines={1}
                      style={{
                        color: t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.body,
                        marginTop: 2,
                      }}
                    >
                      {`${dayNames} · 🔥 ${streak} day streak`}
                    </Text>
                  </View>

                  <View style={styles.rowActions}>
                    <PopBadge triggerKey={checked}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          checked ? `Undo check-in for ${habit.name}` : `Check in ${habit.name}`
                        }
                        accessibilityState={{ selected: checked }}
                        onPress={() => toggleDone(habit)}
                        style={({ pressed }) => [
                          styles.checkBtn,
                          {
                            backgroundColor: checked ? '#10b981' : t.surfaceRaised,
                            borderColor: checked ? '#10b981' : t.border,
                            opacity: pressed ? 0.75 : 1,
                          },
                        ]}
                      >
                        <Text
                          allowFontScaling
                          style={{
                            color: checked ? '#0b2319' : t.text,
                            fontSize: 14 * scale,
                            fontWeight: '700',
                          }}
                        >
                          {checked ? '✓' : '+'}
                        </Text>
                      </Pressable>
                    </PopBadge>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit habit"
                      hitSlop={6}
                      onPress={() => openForm(habit)}
                      style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
                    >
                      <Text
                        allowFontScaling
                        style={{ color: t.muted, fontSize: 15 * scale, fontWeight: '600' }}
                      >
                        ✎
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete habit"
                      hitSlop={6}
                      onPress={() => deleteHabit(habit)}
                      style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}
                    >
                      <Text
                        allowFontScaling
                        style={{ color: t.muted, fontSize: 18 * scale, fontWeight: '600' }}
                      >
                        ×
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState text="Create a habit once. It will appear automatically on its scheduled days." />
        )}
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
          placeholder="e.g. Stretch for five minutes"
        />
        <SelectField label="Icon" value={icon} options={ICON_OPTIONS} onChange={setIcon} />
        <SelectField
          label="Repeat"
          value={frequency}
          options={REPEAT_OPTIONS}
          onChange={(value) => setFrequency(value as 'daily' | 'selected')}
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
                      minHeight: 40,
                      justifyContent: 'center',
                      paddingVertical: 7,
                      paddingHorizontal: 11,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: active ? t.accent : t.border,
                      backgroundColor: active ? t.accentSoft : t.surfaceRaised,
                    }}
                  >
                    <Text
                      allowFontScaling
                      style={{
                        color: active ? t.accent : t.text,
                        fontSize: 12 * scale,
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

const styles = StyleSheet.create({
  list: {
    gap: 2,
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
  },
  habitIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitIconText: {
    fontSize: 16,
  },
  habitLabel: {
    flex: 1,
    minWidth: 0,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

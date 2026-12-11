import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  EmptyState,
  Metric,
  Panel,
  RecordRow,
  TextButton,
} from '../../src/components/NativeUI';
import { dayKey, weekdayKey, fullDateLabel } from '../../src/core/date-utils';
import {
  formatClockSeconds,
  formatMinutes,
  formatRupees,
  priorityWeight,
} from '../../src/core/format-utils';
import {
  buildFocusSession,
  finishFocusTimer,
  focusSessionSeconds,
  focusTimerSeconds,
  pauseFocusTimer,
  startFocusTimer,
} from '../../src/core/focus-utils';
import { createRecordId } from '../../src/core/sync-core';
import { formatDuration } from '../../src/core/study-utils';
import { profileGreeting } from '../../src/core/profile-utils';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { useThemeTokens } from '../../src/theme/use-theme';

export default function HomeScreen() {
  const workspace = useLifeOSStore((state) => state.workspace);
  const timer = useLifeOSStore((state) => state.workspace.timer);
  const preferences = useLifeOSStore((state) => state.preferences);
  const theme = useThemeTokens();
  const router = useRouter();
  const today = dayKey();
  const todaysTasks = workspace.tasks.filter(
    (task) => task.date === 'today' && (!task.due || task.due === today),
  );
  const totalWeight = todaysTasks.reduce((sum, task) => sum + priorityWeight(task.priority), 0);
  const doneWeight = todaysTasks
    .filter((task) => task.status === 'done')
    .reduce((sum, task) => sum + priorityWeight(task.priority), 0);
  const score = totalWeight ? Math.round((doneWeight / totalWeight) * 100) : null;
  const scheduledHabits = workspace.habits.filter(
    (habit) => habit.frequency !== 'selected' || (habit.days ?? []).includes(weekdayKey(today)),
  );
  const habitsDone = scheduledHabits.filter((habit) =>
    [...(habit.history ?? []), ...(habit.doneDate ? [habit.doneDate] : [])].includes(today),
  ).length;
  const todayMinutes = workspace.sessions
    .filter((session) => session.date === today)
    .reduce((sum, session) => sum + session.minutes, 0);
  const target = preferences.studyTargetMins;
  const todayExpenses = workspace.transactions.filter(
    (transaction) => transaction.type === 'expense' && transaction.date === today,
  );
  const expenseTotal = todayExpenses.reduce((sum, transaction) => sum + transaction.amount, 0);
  const expenseBreakdown = Object.entries(
    todayExpenses.reduce<Record<string, number>>((acc, item) => {
      const key = item.category || 'Other';
      acc[key] = (acc[key] ?? 0) + item.amount;
      return acc;
    }, {}),
  )
    .map(([key, value]) => `${key}: ${formatRupees(value)}`)
    .join(' · ');
  const greeting = profileGreeting(preferences.name);
  const [timerNow, setTimerNow] = useState(0);
  const finishingTimer = useRef(false);

  useEffect(() => {
    if (!timer.running) return undefined;
    const handle = setInterval(() => setTimerNow(Date.now()), 500);
    return () => clearInterval(handle);
  }, [timer.running, timer.startedAt, timer.remaining]);

  const timerSeconds = focusTimerSeconds(timer, timerNow || timer.startedAt || 0);
  const startMiniTimer = () => {
    const mins = Math.max(1, Math.round(timer.duration / 60) || 25);
    void workspaceSync.updateWorkspace((w) => {
      Object.assign(w.timer, startFocusTimer(w.timer, Date.now(), mins));
    });
  };
  const pauseMiniTimer = () => {
    void workspaceSync.updateWorkspace((w) => {
      Object.assign(w.timer, pauseFocusTimer(w.timer, Date.now()));
    });
  };
  const finishMiniTimer = useCallback(() => {
    if (!(timer.running || timer.paused) || finishingTimer.current) return;
    finishingTimer.current = true;
    const actualSeconds = focusSessionSeconds(timer, Date.now(), false);
    const session = buildFocusSession(createRecordId(), actualSeconds, dayKey(), {
      subject: '',
      topic: '',
      exam: '',
      customActivity: '',
    });
    void workspaceSync
      .updateWorkspace((w) => {
        w.sessions.unshift(session);
        Object.assign(w.timer, finishFocusTimer(w.timer));
      })
      .then(() => {
        finishingTimer.current = false;
        useLifeOSStore
          .getState()
          .showToast(`Focus session logged (${formatMinutes(session.minutes)}).`);
      })
      .catch((error: unknown) => {
        finishingTimer.current = false;
        Alert.alert(
          'Session could not be saved',
          error instanceof Error
            ? error.message
            : 'Your session remains in the timer. Please retry.',
        );
      });
  }, [timer]);
  const completeTask = (id: number) =>
    void workspaceSync.updateWorkspace((w) => {
      const task = w.tasks.find((item) => item.id === id);
      if (task) task.status = task.status === 'done' ? 'todo' : 'done';
    });
  const completeHabit = (id: number) =>
    void workspaceSync.updateWorkspace((w) => {
      const habit = w.habits.find((item) => item.id === id);
      if (!habit) return;
      const history = [
        ...new Set([...(habit.history ?? []), ...(habit.doneDate ? [habit.doneDate] : [])]),
      ];
      habit.history = history.includes(today)
        ? history.filter((key) => key !== today)
        : [...history, today].sort();
      habit.doneDate = habit.history.includes(today) ? today : '';
    });

  return (
    <ScreenSurface
      title={`${greeting}.`}
      subtitle={
        fullDateLabel(new Date(), preferences.dateFormat) + ' · A little progress, every day.'
      }
    >
      <Panel title="Today's progress">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View
            style={{
              width: 94,
              height: 94,
              borderRadius: 48,
              borderWidth: 9,
              borderColor: theme.surfaceHighest,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {score !== null ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{
                  position: 'absolute',
                  width: 94,
                  height: 94,
                  borderRadius: 48,
                  borderWidth: 9,
                  borderTopColor: theme.mint,
                  borderRightColor: score >= 25 ? theme.mint : 'transparent',
                  borderBottomColor: score >= 50 ? theme.mint : 'transparent',
                  borderLeftColor: score >= 75 ? theme.mint : 'transparent',
                  transform: [{ rotate: '-90deg' }],
                }}
              />
            ) : null}
            <BodyText text={score === null ? '—' : `${score}%`} size={23} strong />
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            <BodyText
              text={
                score === null
                  ? 'A fresh start.'
                  : score >= 80
                    ? 'A strong day.'
                    : score >= 50
                      ? 'A steady day.'
                      : 'Room to reset.'
              }
              strong
              size={16}
            />
            <BodyText
              text={
                score === null
                  ? 'Add planned tasks to start tracking your day.'
                  : 'Completed tasks weighted by priority.'
              }
              muted
            />
            <BodyText
              text={`${todaysTasks.filter((task) => task.status === 'done').length} of ${todaysTasks.length} tasks complete`}
              muted
              size={11}
            />
          </View>
        </View>
      </Panel>
      {preferences.summaries.tasks ? (
        <Panel
          title="Today's tasks"
          right={<TextButton label="Open tasks" onPress={() => router.push('/tasks')} />}
        >
          {todaysTasks.length ? (
            todaysTasks
              .slice(0, 3)
              .map((task) => (
                <RecordRow
                  key={task.id}
                  title={task.title}
                  subtitle={`${task.priority} priority · ${task.category}`}
                  right={
                    <TextButton
                      label={task.status === 'done' ? 'Undo' : 'Complete'}
                      onPress={() => completeTask(task.id)}
                    />
                  }
                />
              ))
          ) : (
            <EmptyState text="Nothing planned for today. Add a task when you are ready." />
          )}
          <BodyText
            text={`${todaysTasks.filter((task) => task.status === 'done').length} of ${todaysTasks.length} complete`}
            muted
            size={11}
          />
        </Panel>
      ) : null}
      {preferences.summaries.habits ? (
        <Panel
          title="Today's habits"
          right={<TextButton label="Open habits" onPress={() => router.push('/habits')} />}
        >
          {scheduledHabits.length ? (
            scheduledHabits.map((habit) => {
              const done = [
                ...(habit.history ?? []),
                ...(habit.doneDate ? [habit.doneDate] : []),
              ].includes(today);
              return (
                <RecordRow
                  key={habit.id}
                  title={`${habit.icon || '◉'}  ${habit.name}`}
                  subtitle={habit.frequency === 'selected' ? 'Scheduled today' : 'Every day'}
                  right={
                    <TextButton
                      label={done ? '✓ Done · Undo' : 'Check in +'}
                      onPress={() => completeHabit(habit.id)}
                    />
                  }
                />
              );
            })
          ) : (
            <EmptyState text="No habits scheduled for today." />
          )}
          <Metric label="Habits complete" value={`${habitsDone} / ${scheduledHabits.length}`} />
        </Panel>
      ) : null}
      <Panel
        tinted
        title="Focus timer"
        right={<TextButton label="Open focus" onPress={() => router.push('/focus')} />}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <View style={{ gap: 2 }}>
            <BodyText text={formatClockSeconds(timerSeconds)} size={24} strong />
            <BodyText
              text={
                timer.running
                  ? 'Session in progress'
                  : timer.paused
                    ? 'Session paused'
                    : 'Ready when you are'
              }
              muted
              size={11}
            />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {!timer.running ? (
              <ActionButton label={timer.paused ? 'Resume' : 'Start'} onPress={startMiniTimer} />
            ) : (
              <ActionButton label="Pause" variant="secondary" onPress={pauseMiniTimer} />
            )}
            {timer.running || timer.paused ? (
              <ActionButton label="Finish" variant="secondary" onPress={finishMiniTimer} />
            ) : null}
          </View>
        </View>
      </Panel>
      {preferences.summaries.study ? (
        <Panel
          title="Study today"
          right={<TextButton label="Open study" onPress={() => router.push('/study')} />}
        >
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Metric label="Studied" value={formatMinutes(todayMinutes)} />
            <Metric label="Target" value={formatDuration(target)} />
          </View>
          <View
            style={{
              height: 8,
              backgroundColor: theme.surfaceHighest,
              borderRadius: 8,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${Math.min(100, target ? (todayMinutes / target) * 100 : 0)}%`,
                height: 8,
                backgroundColor: theme.mint,
              }}
            />
          </View>
          <BodyText
            text={`${formatDuration(todayMinutes)} studied · ${formatDuration(target)} target · ${target ? Math.round((todayMinutes / target) * 100) : 0}%`}
            muted
          />
        </Panel>
      ) : null}
      <Panel
        title="Today's expenses"
        right={<TextButton label="Open finance" onPress={() => router.push('/finance')} />}
      >
        <Metric label="Total expenses today" value={formatRupees(expenseTotal)} />
        <BodyText
          text={todayExpenses.length ? expenseBreakdown : 'No expenses recorded today.'}
          muted
        />
      </Panel>
    </ScreenSurface>
  );
}

import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import { BodyText, EmptyState, Metric, Panel, TextButton } from '../../src/components/NativeUI';
import { addDays, dayKey, dateLabel } from '../../src/core/date-utils';
import { calendarWeek } from '../../src/core/calendar-utils';
import type { Task } from '../../src/core/types';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { useThemeTokens } from '../../src/theme/use-theme';

export default function CalendarScreen() {
  const tasks = useLifeOSStore((state) => state.workspace.tasks);
  const dateFormat = useLifeOSStore((state) => state.preferences.dateFormat);
  const [weekOffset, setWeekOffset] = useState(0);
  const today = dayKey();
  const days = useMemo(() => calendarWeek(tasks, weekOffset), [tasks, weekOffset]);
  const start = days[0]?.date ?? new Date();
  const total = days.reduce((sum, day) => sum + day.tasks.length, 0);
  const completed = days.reduce(
    (sum, day) => sum + day.tasks.filter((task) => task.status === 'done').length,
    0,
  );
  const theme = useThemeTokens();

  return (
    <ScreenSurface title="Calendar" subtitle="A Monday-first view of tasks scheduled for the week.">
      <Panel title="Week navigation">
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <TextButton label="← Previous" onPress={() => setWeekOffset((value) => value - 1)} />
          <TextButton label="This week" onPress={() => setWeekOffset(0)} />
          <TextButton label="Next →" onPress={() => setWeekOffset((value) => value + 1)} />
        </View>
        <Metric
          label="Tasks this week"
          value={String(total)}
          detail={`${completed} completed · ${total - completed} planned`}
        />
        <BodyText
          text={`${dateLabel(start, dateFormat)} — ${dateLabel(addDays(6, start), dateFormat)}`}
        />
      </Panel>
      <Panel title="Week at a glance">
        {days.map((day) => (
          <View key={day.key} style={{ gap: 7, paddingVertical: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <BodyText
                text={`${dateLabel(day.date, dateFormat)}${day.key === today ? ' · Today' : ''}`}
                strong
              />
              <BodyText text={String(day.tasks.length)} muted />
            </View>
            {day.tasks.length ? (
              day.tasks.map((task) => <CalendarTask key={task.id} task={task} />)
            ) : (
              <BodyText text="Nothing planned" muted />
            )}
            <View style={{ height: 1, backgroundColor: theme.border }} />
          </View>
        ))}
        {total === 0 ? <EmptyState text="No dated tasks are scheduled for this week." /> : null}
      </Panel>
    </ScreenSurface>
  );
}
function CalendarTask({ task }: { task: Task }) {
  const theme = useThemeTokens();
  return (
    <View
      style={{
        borderRadius: 10,
        padding: 10,
        backgroundColor: theme.surfaceRaised,
        gap: 4,
        borderWidth: 1,
        borderColor: theme.border,
      }}
    >
      <BodyText text={task.title} strong />
      <BodyText
        text={`${task.priority} priority · ${task.category} · ${task.status === 'done' ? 'Completed' : 'Planned'}`}
        muted
        size={11}
      />
    </View>
  );
}

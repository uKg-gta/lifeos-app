import { useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import { BodyText, EmptyState, Panel } from '../../src/components/NativeUI';
import { addDays, dateLabel, dayKey } from '../../src/core/date-utils';
import { formatMinutes } from '../../src/core/format-utils';
import {
  buildDaySnapshot,
  buildMonthGrid,
  computeYearProgress,
  parseDayKey,
} from '../../src/core/progress-utils';
import type { StudySession } from '../../src/core/types';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { RADII, TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function sessionLabel(session: StudySession): string {
  if (session.subject) {
    return session.topic ? `${session.subject} · ${session.topic}` : session.subject;
  }
  return session.topic || 'Study session';
}

function formatMonthHeading(year: number, month: number): string {
  return new Date(year, month, 1, 12, 0, 0).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function formatLongDayHeading(date: Date, dateFormat: 'dmy' | 'mdy' | 'iso'): string {
  if (dateFormat === 'iso') {
    const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
    return `${weekday}, ${dayKey(date)}`;
  }
  return date.toLocaleDateString(dateFormat === 'mdy' ? 'en-US' : 'en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function ProgressScreen() {
  const workspace = useLifeOSStore((state) => state.workspace);
  const preferences = useLifeOSStore((state) => state.preferences);
  const theme = useThemeTokens();
  const now = useMemo(() => new Date(), []);
  const todayKey = dayKey(now);

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const yearSummary = useMemo(
    () =>
      computeYearProgress(
        workspace,
        preferences.studyTargetMins,
        preferences.progressStartDate,
        now,
      ),
    [workspace, preferences.studyTargetMins, preferences.progressStartDate, now],
  );

  const monthCells = useMemo(
    () => buildMonthGrid(workspace, preferences.studyTargetMins, viewYear, viewMonth, todayKey),
    [workspace, preferences.studyTargetMins, viewYear, viewMonth, todayKey],
  );

  const daySnapshot = useMemo(
    () => (selectedDayKey ? buildDaySnapshot(workspace, selectedDayKey, todayKey) : null),
    [workspace, selectedDayKey, todayKey],
  );

  const taskDotColor = theme.mode === 'dark' ? '#7c9cbf' : '#496483';

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const jumpToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  const stepSelectedDay = (delta: number) => {
    if (!selectedDayKey) return;
    const base = parseDayKey(selectedDayKey) ?? now;
    setSelectedDayKey(dayKey(addDays(delta, base)));
  };

  if (selectedDayKey && daySnapshot) {
    const studyPct = Math.min(
      100,
      Math.round((daySnapshot.studyMins / yearSummary.targetMins) * 100),
    );
    const isFutureDay = selectedDayKey > todayKey;
    const dayEyebrow =
      selectedDayKey === todayKey
        ? 'TODAY · DAILY RECORD'
        : isFutureDay
          ? 'UPCOMING · DAILY PLAN'
          : 'DAILY RECORD';

    return (
      <ScreenSurface
        title={formatLongDayHeading(daySnapshot.date, preferences.dateFormat)}
        titleSize={28}
        subtitle={dayEyebrow}
        headerExtra={
          <View style={styles.dayTopRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Progress"
              onPress={() => setSelectedDayKey(null)}
              style={[
                styles.pillAction,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Feather name="arrow-left" size={14} color={theme.text} />
              <Text allowFontScaling style={[styles.pillActionText, { color: theme.text }]}>
                Progress
              </Text>
            </Pressable>
            <View style={styles.navGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous day"
                onPress={() => stepSelectedDay(-1)}
                style={[
                  styles.iconBtn,
                  { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
                ]}
              >
                <Text allowFontScaling style={[styles.iconBtnText, { color: theme.text }]}>
                  ←
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next day"
                onPress={() => stepSelectedDay(1)}
                style={[
                  styles.iconBtn,
                  { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
                ]}
              >
                <Text allowFontScaling style={[styles.iconBtnText, { color: theme.text }]}>
                  →
                </Text>
              </Pressable>
            </View>
          </View>
        }
      >
        <View style={styles.summaryStrip}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor:
                  daySnapshot.studyMins >= yearSummary.targetMins
                    ? `${theme.mint}22`
                    : theme.accentSoft,
                borderColor:
                  daySnapshot.studyMins >= yearSummary.targetMins
                    ? `${theme.mint}55`
                    : theme.accentBorder,
              },
            ]}
          >
            <Text
              allowFontScaling
              style={[
                styles.badgeText,
                {
                  color:
                    daySnapshot.studyMins >= yearSummary.targetMins ? theme.mint : theme.accent,
                },
              ]}
            >
              {formatMinutes(daySnapshot.studyMins)} studied
            </Text>
          </View>
          <View
            style={[
              styles.badge,
              { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
            ]}
          >
            <Text allowFontScaling style={[styles.badgeText, { color: theme.text }]}>
              {daySnapshot.completedTasks}/{daySnapshot.tasks.length} tasks
            </Text>
          </View>
          <View
            style={[
              styles.badge,
              { backgroundColor: `${theme.mint}20`, borderColor: `${theme.mint}45` },
            ]}
          >
            <Text allowFontScaling style={[styles.badgeText, { color: theme.mint }]}>
              {daySnapshot.completedHabits}/{daySnapshot.habits.length} habits
            </Text>
          </View>
        </View>

        <Panel
          title="Study sessions"
          right={
            <View
              style={[
                styles.badge,
                { backgroundColor: theme.accentSoft, borderColor: theme.accentBorder },
              ]}
            >
              <Text allowFontScaling style={[styles.badgeText, { color: theme.accent }]}>
                {formatMinutes(daySnapshot.studyMins)} / {formatMinutes(yearSummary.targetMins)}
              </Text>
            </View>
          }
        >
          <View style={[styles.barTrack, { backgroundColor: theme.surfaceHighest }]}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${studyPct}%`,
                  backgroundColor: studyPct >= 100 ? theme.mint : theme.accent,
                },
              ]}
            />
          </View>
          {daySnapshot.sessions.length ? (
            daySnapshot.sessions.map((session, idx) => (
              <View
                key={session.id}
                style={[
                  styles.itemRow,
                  idx < daySnapshot.sessions.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <View style={styles.itemMain}>
                  <Text allowFontScaling style={[styles.itemTitle, { color: theme.text }]}>
                    {sessionLabel(session)}
                  </Text>
                  <Text allowFontScaling style={[styles.itemSub, { color: theme.muted }]}>
                    {session.type || 'Study'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: theme.accentSoft, borderColor: theme.accentBorder },
                  ]}
                >
                  <Text allowFontScaling style={[styles.badgeText, { color: theme.accent }]}>
                    {formatMinutes(session.minutes)}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <EmptyState text="No study sessions logged on this date." />
          )}
        </Panel>

        <Panel
          title="Tasks"
          right={
            <View
              style={[
                styles.badge,
                { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
              ]}
            >
              <Text allowFontScaling style={[styles.badgeText, { color: theme.muted }]}>
                {daySnapshot.completedTasks} / {daySnapshot.tasks.length}
              </Text>
            </View>
          }
        >
          {daySnapshot.tasks.length ? (
            daySnapshot.tasks.map((task, idx) => {
              const done = task.status === 'done';
              const sub = [task.category, task.estimate ? `${task.estimate}m` : '']
                .filter(Boolean)
                .join(' · ');
              return (
                <View
                  key={task.id}
                  style={[
                    styles.itemRow,
                    idx < daySnapshot.tasks.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.itemLeft}>
                    <View
                      style={[
                        styles.checkBox,
                        {
                          borderColor: done ? theme.accent : theme.borderStrong,
                          backgroundColor: done ? theme.accent : 'transparent',
                        },
                      ]}
                    >
                      {done ? <Feather name="check" size={12} color="#fff" /> : null}
                    </View>
                    <View style={styles.itemMain}>
                      <Text
                        allowFontScaling
                        style={[
                          styles.itemTitle,
                          { color: done ? theme.muted : theme.text },
                          done && styles.doneTitle,
                        ]}
                      >
                        {task.title}
                      </Text>
                      {sub ? (
                        <Text allowFontScaling style={[styles.itemSub, { color: theme.muted }]}>
                          {sub}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <Text allowFontScaling style={[styles.itemSub, { color: theme.muted }]}>
                    {done ? 'Completed' : 'Planned'}
                  </Text>
                </View>
              );
            })
          ) : (
            <EmptyState text="No tasks scheduled for this date." />
          )}
        </Panel>

        <Panel
          title="Habits"
          right={
            <View
              style={[
                styles.badge,
                { backgroundColor: `${theme.mint}20`, borderColor: `${theme.mint}45` },
              ]}
            >
              <Text allowFontScaling style={[styles.badgeText, { color: theme.mint }]}>
                {daySnapshot.completedHabits} / {daySnapshot.habits.length}
              </Text>
            </View>
          }
        >
          {daySnapshot.habits.length ? (
            daySnapshot.habits.map(({ habit, completed }, idx) => (
              <View
                key={habit.id}
                style={[
                  styles.itemRow,
                  idx < daySnapshot.habits.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <View style={styles.itemLeft}>
                  <View
                    style={[
                      styles.checkBox,
                      {
                        borderColor: completed ? theme.mint : theme.borderStrong,
                        backgroundColor: completed ? theme.mint : 'transparent',
                      },
                    ]}
                  >
                    {completed ? <Feather name="check" size={12} color="#fff" /> : null}
                  </View>
                  <View style={styles.itemMain}>
                    <Text allowFontScaling style={[styles.itemTitle, { color: theme.text }]}>
                      {`${habit.icon || '◉'}  ${habit.name}`}
                    </Text>
                    <Text allowFontScaling style={[styles.itemSub, { color: theme.muted }]}>
                      {completed ? 'Completed' : isFutureDay ? 'Scheduled' : 'Not completed'}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          ) : (
            <EmptyState text="No habits scheduled for this date." />
          )}
        </Panel>
      </ScreenSurface>
    );
  }

  const heatBg = (level: 0 | 1 | 2 | 3): string => {
    if (level === 3) return `${theme.accent}52`;
    if (level === 2) return `${theme.accent}34`;
    if (level === 1) return theme.accentSoft;
    return theme.surfaceRaised;
  };

  return (
    <ScreenSurface
      title="Progress"
      titleSize={34}
      subtitle="Small, steady hours compound into an entire year."
      right={
        <View
          style={[
            styles.badge,
            { backgroundColor: theme.accentSoft, borderColor: theme.accentBorder },
          ]}
        >
          <Text allowFontScaling style={[styles.badgeText, { color: theme.accent }]}>
            Day {yearSummary.elapsedDays} of {yearSummary.totalDays}
          </Text>
        </View>
      }
    >
      <Panel>
        <View style={styles.panelHead}>
          <Text allowFontScaling style={[styles.eyebrow, { color: theme.muted }]}>
            {`1-YEAR TREND · ${dateLabel(yearSummary.startDate, preferences.dateFormat)} – ${dateLabel(yearSummary.endDate, preferences.dateFormat)}`}
          </Text>
          <View
            style={[
              styles.badge,
              { backgroundColor: `${theme.mint}20`, borderColor: `${theme.mint}45` },
            ]}
          >
            <Text allowFontScaling style={[styles.badgeText, { color: theme.mint }]}>
              Target · {formatMinutes(yearSummary.targetMins)}/day
            </Text>
          </View>
        </View>

        <View style={styles.heroRow}>
          <View style={styles.bigStat}>
            <Text allowFontScaling style={[styles.bigNum, { color: theme.text }]}>
              {yearSummary.consistencyPct}%
            </Text>
            <Text allowFontScaling style={[styles.bigSub, { color: theme.muted }]}>
              study consistency
            </Text>
          </View>
          <Text allowFontScaling style={[styles.bigSub, { color: theme.muted }]}>
            {formatMinutes(yearSummary.avgDailyMins)} / day
          </Text>
        </View>

        <View style={[styles.barTrack, { backgroundColor: theme.surfaceHighest }]}>
          <View
            style={[
              styles.barFill,
              { width: `${yearSummary.consistencyPct}%`, backgroundColor: theme.accent },
            ]}
          />
        </View>

        <View style={styles.barCaptionRow}>
          <BodyText
            text={`${formatMinutes(yearSummary.totalStudyMins)} logged`}
            muted
            size={11.5}
          />
          <BodyText
            text={`${formatMinutes(yearSummary.expectedStudyMins)} target to date`}
            muted
            size={11.5}
          />
        </View>

        <View style={[styles.metricsGrid, { borderTopColor: theme.border }]}>
          <View
            style={[
              styles.metricBox,
              { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
            ]}
          >
            <Text allowFontScaling style={[styles.metricLabel, { color: theme.muted }]}>
              Study days
            </Text>
            <Text allowFontScaling style={[styles.metricVal, { color: theme.text }]}>
              {yearSummary.activeStudyDays}
            </Text>
            <Text allowFontScaling style={[styles.metricHint, { color: theme.muted }]}>
              active days
            </Text>
          </View>
          <View
            style={[
              styles.metricBox,
              { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
            ]}
          >
            <Text allowFontScaling style={[styles.metricLabel, { color: theme.muted }]}>
              Tasks done
            </Text>
            <Text allowFontScaling style={[styles.metricVal, { color: theme.text }]}>
              {yearSummary.tasksDone}
            </Text>
            <Text allowFontScaling style={[styles.metricHint, { color: theme.muted }]}>
              in window
            </Text>
          </View>
          <View
            style={[
              styles.metricBox,
              { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
            ]}
          >
            <Text allowFontScaling style={[styles.metricLabel, { color: theme.muted }]}>
              Habits
            </Text>
            <Text allowFontScaling style={[styles.metricVal, { color: theme.text }]}>
              {yearSummary.habitCheckIns}
            </Text>
            <Text allowFontScaling style={[styles.metricHint, { color: theme.muted }]}>
              check-ins
            </Text>
          </View>
        </View>
      </Panel>

      <Panel>
        <View style={styles.calHeader}>
          <Text allowFontScaling style={[styles.calMonth, { color: theme.text }]}>
            {formatMonthHeading(viewYear, viewMonth)}
          </Text>
          <View style={styles.navGroup}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => stepMonth(-1)}
              style={[
                styles.iconBtn,
                { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
              ]}
            >
              <Text allowFontScaling style={[styles.iconBtnText, { color: theme.text }]}>
                ←
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Today"
              onPress={jumpToday}
              style={[
                styles.iconBtn,
                { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
              ]}
            >
              <Text allowFontScaling style={[styles.iconBtnText, { color: theme.text }]}>
                Today
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => stepMonth(1)}
              style={[
                styles.iconBtn,
                { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
              ]}
            >
              <Text allowFontScaling style={[styles.iconBtnText, { color: theme.text }]}>
                →
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.weekRow}>
          {WEEKDAYS.map((day) => (
            <Text key={day} allowFontScaling style={[styles.weekdayText, { color: theme.muted }]}>
              {day}
            </Text>
          ))}
        </View>

        <View style={styles.calGrid}>
          {monthCells.map((cell) => (
            <View key={cell.key} style={styles.cellWrap}>
              <Pressable
                disabled={cell.isOutside}
                accessibilityRole="button"
                accessibilityLabel={`Inspect ${cell.key}`}
                onPress={() => setSelectedDayKey(cell.key)}
                style={[
                  styles.dayCell,
                  {
                    backgroundColor: cell.isOutside ? 'transparent' : heatBg(cell.studyLevel),
                    borderColor: cell.isToday
                      ? theme.accent
                      : cell.studyLevel === 3
                        ? theme.accentBorder
                        : theme.border,
                    borderWidth: cell.isToday ? 1.5 : 1,
                    opacity: cell.isOutside ? 0.22 : cell.isFuture ? 0.55 : 1,
                  },
                ]}
              >
                <Text
                  allowFontScaling
                  style={[styles.dayNum, { color: cell.isToday ? theme.accent : theme.text }]}
                >
                  {cell.dayNumber}
                </Text>
                <View style={styles.dotsRow}>
                  {cell.studyMins > 0 ? (
                    <View style={[styles.dot, { backgroundColor: theme.accent }]} />
                  ) : null}
                  {cell.hasTasks ? (
                    <View style={[styles.dot, { backgroundColor: taskDotColor }]} />
                  ) : null}
                  {cell.hasHabits ? (
                    <View style={[styles.dot, { backgroundColor: theme.mint }]} />
                  ) : null}
                </View>
              </Pressable>
            </View>
          ))}
        </View>

        <View style={[styles.legendRow, { borderTopColor: theme.border }]}>
          <View style={styles.legendItems}>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: theme.accent }]} />
              <Text allowFontScaling style={[styles.legendText, { color: theme.muted }]}>
                Study
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: taskDotColor }]} />
              <Text allowFontScaling style={[styles.legendText, { color: theme.muted }]}>
                Tasks
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: theme.mint }]} />
              <Text allowFontScaling style={[styles.legendText, { color: theme.muted }]}>
                Habits
              </Text>
            </View>
          </View>
          <Text allowFontScaling style={[styles.legendText, { color: theme.muted }]}>
            Tap any date to inspect
          </Text>
        </View>
      </Panel>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  panelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  eyebrow: {
    fontSize: 10.5,
    fontFamily: TYPOGRAPHY.bodyBold,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  badge: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  bigStat: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  bigNum: {
    fontSize: 32,
    fontFamily: TYPOGRAPHY.display,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  bigSub: {
    fontSize: 12.5,
    fontFamily: TYPOGRAPHY.bodyMedium,
  },
  barTrack: {
    width: '100%',
    height: 10,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  barCaptionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  metricBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    gap: 2,
  },
  metricLabel: {
    fontSize: 10.5,
    fontFamily: TYPOGRAPHY.bodyMedium,
  },
  metricVal: {
    fontSize: 16,
    fontFamily: TYPOGRAPHY.display,
    fontWeight: '700',
  },
  metricHint: {
    fontSize: 10.5,
    fontFamily: TYPOGRAPHY.body,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  calMonth: {
    fontSize: 17,
    fontFamily: TYPOGRAPHY.display,
    fontWeight: '700',
  },
  navGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {
    fontSize: 12,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -3,
  },
  cellWrap: {
    width: '14.2857%',
    padding: 3,
  },
  dayCell: {
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dayNum: {
    fontSize: 13,
    fontFamily: TYPOGRAPHY.bodySemibold,
    fontVariant: ['tabular-nums'],
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 5,
  },
  dot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 3,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  legendItems: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendText: {
    fontSize: 11,
    fontFamily: TYPOGRAPHY.body,
  },
  dayTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  pillActionText: {
    fontSize: 12.5,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  summaryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 10,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  itemMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  itemTitle: {
    fontSize: 13.5,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  doneTitle: {
    textDecorationLine: 'line-through',
    opacity: 0.72,
  },
  itemSub: {
    fontSize: 11.5,
    fontFamily: TYPOGRAPHY.body,
  },
  checkBox: {
    width: 19,
    height: 19,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

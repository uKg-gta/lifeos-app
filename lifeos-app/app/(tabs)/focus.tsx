import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import { BreathingAura, triggerHaptic } from '../../src/components/Motion';
import {
  ActionButton,
  DatePickerField,
  EmptyState,
  Field,
  Panel,
  SelectField,
  Sheet,
  TextButton,
} from '../../src/components/NativeUI';
import { addDays, dayKey } from '../../src/core/date-utils';
import { validateStudySessionInput } from '../../src/core/entry-validation';
import { formatClockSeconds, formatMinutes } from '../../src/core/format-utils';
import {
  buildFocusSession,
  finishFocusTimer,
  focusSessionSeconds,
  focusTimerSeconds,
  pauseFocusTimer,
  resetFocusTimer,
  setFocusTimerMode,
  setFocusTimerPreset,
  startFocusTimer,
} from '../../src/core/focus-utils';
import { createRecordId } from '../../src/core/sync-core';
import type { FocusTimer, StudySession } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { RADII, TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const PRESETS = [25, 45, 50, 90];
const SESSION_TYPES = ['Study', 'Reading', 'Lecture', 'Practice/Test', 'Revision', 'Other'];

function formatSessionDateHeading(
  value: string,
  todayKey: string,
  yesterdayKey: string,
  format: 'dmy' | 'mdy' | 'iso',
): string {
  if (!value) return 'Earlier';
  if (value === todayKey) return 'Today';
  if (value === yesterdayKey) return 'Yesterday';
  if (format === 'iso') return value;
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return format === 'mdy'
    ? parsed.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : parsed.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
}

function sessionTitle(session: StudySession): string {
  if (session.subject) {
    return session.topic ? `${session.subject} · ${session.topic}` : session.subject;
  }
  return session.topic || 'No subject';
}

export default function FocusScreen() {
  const timer = useLifeOSStore((state) => state.workspace.timer);
  const workspace = useLifeOSStore((state) => state.workspace);
  const dateFormat = useLifeOSStore((state) => state.preferences.dateFormat);
  const theme = useThemeTokens();
  const params = useLocalSearchParams<{ quickAdd?: string }>();
  const router = useRouter();
  const [now, setNow] = useState(0);
  const [exam, setExam] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [customActivity, setCustomActivity] = useState('');
  const [customTimerOpen, setCustomTimerOpen] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(String(Math.round(timer.duration / 60) || 25));
  const [manualOpen, setManualOpen] = useState(false);
  const [manualExam, setManualExam] = useState('');
  const [manualSubject, setManualSubject] = useState('');
  const [manualActivity, setManualActivity] = useState('');
  const [manualDate, setManualDate] = useState(dayKey());
  const [manualMinutes, setManualMinutes] = useState('45');
  const [manualType, setManualType] = useState('Study');
  const [historyOpen, setHistoryOpen] = useState(false);
  const finishing = useRef(false);

  useEffect(() => {
    if (params.quickAdd !== 'study') return;
    const handle = setTimeout(() => {
      setManualExam('');
      setManualSubject('');
      setManualActivity('');
      setManualDate(dayKey());
      setManualMinutes('45');
      setManualType('Study');
      setManualOpen(true);
      router.setParams({ quickAdd: undefined });
    }, 0);
    return () => clearTimeout(handle);
  }, [params.quickAdd, router]);

  const manualSubjects = [
    ...new Set(
      workspace.syllabus
        .filter((item) => item.exam === manualExam && item.subject)
        .map((item) => item.subject),
    ),
  ].sort((a, b) => a.localeCompare(b));

  const selectedSubjects = [
    ...new Set(
      workspace.syllabus
        .filter((item) => item.exam === exam && item.subject)
        .map((item) => item.subject),
    ),
  ].sort((a, b) => a.localeCompare(b));

  const selectedTopics = workspace.syllabus
    .filter((item) => item.exam === exam && item.subject === subject && item.topic)
    .map((item) => item.topic);

  useEffect(() => {
    if (!timer.running) return undefined;
    const handle = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(handle);
  }, [timer.running, timer.startedAt, timer.remaining]);

  const currentTime = now || timer.startedAt || 0;
  const seconds = focusTimerSeconds(timer, currentTime);
  const durationMinutes = Math.max(1, Math.round(timer.duration / 60) || 25);

  const updateTimer = (update: (current: FocusTimer) => void) =>
    workspaceSync.updateWorkspace((w) => {
      update(w.timer);
    });

  const setMode = (mode: 'countdown' | 'stopwatch') => {
    if (timer.running || timer.paused) {
      Alert.alert(
        'Timer active',
        'Finish or reset the current session before changing timer mode.',
      );
      return;
    }
    void updateTimer((t) => Object.assign(t, setFocusTimerMode(t, mode)));
  };

  const setPreset = (minutes: number) => {
    if (timer.running || timer.paused) {
      Alert.alert('Timer active', 'Finish or reset the current session before changing duration.');
      return;
    }
    void updateTimer((t) => Object.assign(t, setFocusTimerPreset(t, minutes)));
  };

  const applyCustomDuration = () => {
    const parsed = Math.round(Number(customMinutes));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1440) {
      Alert.alert('Invalid duration', 'Choose a countdown from 1 to 1440 minutes.');
      return;
    }
    void updateTimer((t) => Object.assign(t, setFocusTimerPreset(t, parsed)));
    setCustomTimerOpen(false);
  };

  const start = () => {
    triggerHaptic('medium');
    void updateTimer((t) =>
      Object.assign(
        t,
        startFocusTimer(t, Date.now(), durationMinutes, {
          exam,
          subject,
          topic,
          customActivity,
        }),
      ),
    );
  };

  const pause = () => void updateTimer((t) => Object.assign(t, pauseFocusTimer(t, Date.now())));
  const reset = () => void updateTimer((t) => Object.assign(t, resetFocusTimer(t)));

  const finish = useCallback(
    (automatic = false) => {
      if (!(timer.running || timer.paused) || finishing.current) return;
      finishing.current = true;
      const actualSeconds = focusSessionSeconds(timer, Date.now(), automatic);
      const session = buildFocusSession(createRecordId(), actualSeconds, dayKey(), {
        subject,
        topic,
        exam,
        customActivity,
      });
      let saved = false;
      void workspaceSync
        .updateWorkspace((w) => {
          if (!(w.timer.running || w.timer.paused)) return;
          saved = true;
          w.sessions.unshift(session);
          Object.assign(w.timer, finishFocusTimer(w.timer));
        })
        .then(() => {
          finishing.current = false;
          setCustomActivity('');
          if (saved) {
            useLifeOSStore
              .getState()
              .showToast(`Session saved · ${formatMinutes(session.minutes)}.`);
          }
        })
        .catch((error: unknown) => {
          finishing.current = false;
          Alert.alert(
            'Session could not be saved',
            error instanceof Error
              ? error.message
              : 'Your session remains in the timer. Please retry.',
          );
        });
    },
    [timer, customActivity, subject, topic, exam],
  );

  useEffect(() => {
    if (timer.running && timer.mode === 'countdown' && seconds <= 0) finish(true);
  }, [seconds, timer.running, timer.mode, finish]);

  const openManualLog = () => {
    setManualExam(exam || '');
    setManualSubject(subject || '');
    setManualActivity(customActivity || '');
    setManualDate(dayKey());
    setManualMinutes('45');
    setManualType('Study');
    setManualOpen(true);
  };

  const saveManualSession = () => {
    const result = validateStudySessionInput(manualMinutes, manualDate);
    if (!result.ok) {
      Alert.alert('Check study session', result.error);
      return;
    }
    const cleanActivity = manualActivity.trim();
    void workspaceSync.updateWorkspace((w) => {
      w.sessions.unshift({
        id: createRecordId(),
        exam: cleanActivity ? '' : manualExam,
        subject: cleanActivity ? '' : manualSubject,
        topic: cleanActivity || '',
        date: result.value.date,
        minutes: result.value.minutes,
        type: manualType || 'Study',
      });
    });
    setManualOpen(false);
    useLifeOSStore.getState().showToast('Study session logged.');
  };

  const deleteSession = (session: StudySession) => {
    const snapshot = JSON.parse(JSON.stringify(session)) as StudySession;
    void workspaceSync.updateWorkspace((w) => {
      w.sessions = w.sessions.filter((item) => item.id !== snapshot.id);
    });
    useLifeOSStore.getState().showToast('Session deleted.', () => {
      void workspaceSync.updateWorkspace((w) => {
        if (!w.sessions.some((item) => item.id === snapshot.id)) w.sessions.unshift(snapshot);
      });
    });
  };

  const todayKey = dayKey();
  const yesterdayKey = dayKey(addDays(-1));
  const recentSessions = workspace.sessions.slice(0, 5);
  const groupedByDate = useMemo(() => {
    const groups = new Map<string, StudySession[]>();
    const sorted = [...workspace.sessions].sort((a, b) =>
      (b.date || '').localeCompare(a.date || ''),
    );
    for (const item of sorted) {
      const key = item.date || '';
      const bucket = groups.get(key) ?? [];
      bucket.push(item);
      groups.set(key, bucket);
    }
    return [...groups.entries()].map(([date, items]) => ({
      date,
      heading: formatSessionDateHeading(date, todayKey, yesterdayKey, dateFormat),
      items,
    }));
  }, [workspace.sessions, todayKey, yesterdayKey, dateFormat]);

  const linkedSummary = customActivity.trim()
    ? `Custom activity · ${customActivity.trim()}`
    : [exam, subject, topic].filter(Boolean).join(' · ') || 'No study details linked · optional';

  const statusText = timer.running ? 'Running' : timer.paused ? 'Paused' : 'Ready';
  const modeText =
    timer.mode === 'countdown' ? `Countdown · ${durationMinutes} minutes` : 'Open-ended stopwatch';

  const renderSessionRow = (item: StudySession, isLast: boolean) => {
    const isCustom = Boolean(item.topic && !item.subject);
    const sub = [
      formatSessionDateHeading(item.date, todayKey, yesterdayKey, dateFormat),
      item.type || 'Study',
      isCustom ? 'Custom activity' : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <View
        key={item.id}
        style={[
          styles.sessionRow,
          !isLast && {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View style={styles.sessionMain}>
          <Text allowFontScaling style={[styles.sessionTitle, { color: theme.text }]}>
            {sessionTitle(item)}
          </Text>
          <Text allowFontScaling style={[styles.sessionSub, { color: theme.muted }]}>
            {sub}
          </Text>
        </View>
        <View
          style={[
            styles.durationPill,
            { backgroundColor: theme.accentSoft, borderColor: theme.accentBorder },
          ]}
        >
          <Text allowFontScaling style={[styles.durationText, { color: theme.accent }]}>
            {formatMinutes(item.minutes)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete session"
          onPress={() => deleteSession(item)}
          style={styles.deleteIconBtn}
        >
          <Feather name="x" size={16} color={theme.muted} />
        </Pressable>
      </View>
    );
  };

  return (
    <ScreenSurface
      title="Protect your attention."
      titleSize={34}
      subtitle="Countdown or open-ended stopwatch. Session logging is separate from syllabus status."
      headerExtra={<ActionButton label="+ Log session" onPress={openManualLog} />}
    >
      <Panel
        title="Focus session"
        right={
          <View
            style={[
              styles.statePill,
              {
                backgroundColor: timer.running ? theme.accentSoft : theme.surfaceRaised,
                borderColor: timer.running ? theme.accentBorder : theme.border,
              },
            ]}
          >
            <Text
              allowFontScaling
              style={[styles.statePillText, { color: timer.running ? theme.accent : theme.muted }]}
            >
              {statusText}
            </Text>
          </View>
        }
      >
        <Text allowFontScaling style={[styles.modeSub, { color: theme.muted }]}>
          {modeText}
        </Text>

        <View
          style={[
            styles.segmented,
            { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
          ]}
        >
          {(
            [
              { key: 'countdown', label: 'Countdown' },
              { key: 'stopwatch', label: 'Stopwatch' },
            ] as const
          ).map((item) => {
            const active = timer.mode === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                onPress={() => setMode(item.key)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: theme.accentSoft, borderColor: theme.accent },
                ]}
              >
                <Text
                  allowFontScaling
                  style={[
                    styles.segmentText,
                    {
                      color: active ? theme.accent : theme.muted,
                      fontFamily: active ? TYPOGRAPHY.bodySemibold : TYPOGRAPHY.bodyMedium,
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {timer.mode === 'countdown' ? (
          <View style={styles.presetsRow}>
            <View
              style={[
                styles.segmented,
                { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
              ]}
            >
              {PRESETS.map((min) => {
                const active = durationMinutes === min;
                return (
                  <Pressable
                    key={min}
                    accessibilityRole="button"
                    accessibilityLabel={`${min} minutes`}
                    accessibilityState={{ selected: active }}
                    onPress={() => setPreset(min)}
                    style={[
                      styles.presetBtn,
                      active && { backgroundColor: theme.accentSoft, borderColor: theme.accent },
                    ]}
                  >
                    <Text
                      allowFontScaling
                      style={[
                        styles.segmentText,
                        {
                          color: active ? theme.accent : theme.muted,
                          fontFamily: active ? TYPOGRAPHY.bodySemibold : TYPOGRAPHY.bodyMedium,
                        },
                      ]}
                    >
                      {min}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <ActionButton
              label="Custom"
              variant="secondary"
              disabled={timer.running || timer.paused}
              onPress={() => {
                setCustomMinutes(String(durationMinutes));
                setCustomTimerOpen(true);
              }}
            />
          </View>
        ) : null}

        <View style={styles.ringWrap}>
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            <BreathingAura active={timer.running} color={theme.accent} size={234} />
            <View
              style={[
                styles.timerRing,
                {
                  borderColor: timer.running ? theme.accent : theme.borderStrong,
                  backgroundColor: theme.surfaceRaised,
                },
              ]}
            >
              <Text allowFontScaling style={[styles.clockText, { color: theme.text }]}>
                {formatClockSeconds(seconds)}
              </Text>
              <Text allowFontScaling style={[styles.clockCaption, { color: theme.muted }]}>
                {timer.mode === 'countdown' ? 'FOCUS SESSION' : 'STOPWATCH'}
              </Text>
            </View>
          </View>

          <Text allowFontScaling style={[styles.topicSummary, { color: theme.muted }]}>
            {linkedSummary}
          </Text>

          <View style={styles.timerButtons}>
            <ActionButton
              label={timer.running ? 'Running' : timer.paused ? 'Resume' : 'Start focus'}
              onPress={start}
              disabled={timer.running}
            />
            <ActionButton
              label="Pause"
              variant="secondary"
              onPress={pause}
              disabled={!timer.running}
            />
            <ActionButton
              label="Finish"
              variant="secondary"
              onPress={() => finish(false)}
              disabled={!(timer.running || timer.paused)}
            />
            <ActionButton label="Reset" variant="secondary" onPress={reset} />
          </View>
        </View>

        <View style={[styles.linkForm, { borderTopColor: theme.border }]}>
          <SelectField
            label="Exam (optional)"
            value={exam}
            placeholder="No exam selected"
            options={[
              { value: '', label: 'No exam selected' },
              ...workspace.exams.map((item) => ({ value: item.name, label: item.name })),
            ]}
            onChange={(value) => {
              setExam(value);
              setSubject('');
              setTopic('');
            }}
          />
          <SelectField
            label="Subject (optional)"
            value={subject}
            placeholder={exam ? 'Select a subject' : 'Select an exam first'}
            options={[
              { value: '', label: exam ? 'Select a subject' : 'Select an exam first' },
              ...selectedSubjects.map((name) => ({ value: name, label: name })),
            ]}
            onChange={(value) => {
              setSubject(value);
              setTopic('');
            }}
          />
          <SelectField
            label="Topic (optional)"
            value={topic}
            placeholder={subject ? 'Select a topic' : 'Select a subject first'}
            options={[
              { value: '', label: subject ? 'Select a topic' : 'Select a subject first' },
              ...selectedTopics.map((name) => ({ value: name, label: name })),
            ]}
            onChange={setTopic}
          />
          <Field
            label="Custom activity (optional)"
            value={customActivity}
            onChangeText={setCustomActivity}
            placeholder="e.g. Reading a personal development book"
          />
        </View>
      </Panel>

      <Panel
        title="Session history"
        right={
          <Text allowFontScaling style={[styles.newestText, { color: theme.muted }]}>
            Newest first
          </Text>
        }
      >
        {recentSessions.length ? (
          <>
            {recentSessions.map((item, idx) =>
              renderSessionRow(item, idx === recentSessions.length - 1),
            )}
            {workspace.sessions.length > 5 ? (
              <View style={styles.viewMoreWrap}>
                <TextButton
                  label={`View more (${workspace.sessions.length - 5} more)`}
                  onPress={() => setHistoryOpen(true)}
                />
              </View>
            ) : null}
          </>
        ) : (
          <EmptyState text="No sessions recorded yet." />
        )}
      </Panel>

      <Sheet
        visible={customTimerOpen}
        title="Custom timer"
        onClose={() => setCustomTimerOpen(false)}
        onSave={applyCustomDuration}
      >
        <Field
          label="Duration in minutes"
          value={customMinutes}
          onChangeText={setCustomMinutes}
          placeholder="e.g. 35"
          keyboardType="numeric"
        />
      </Sheet>

      <Sheet
        visible={manualOpen}
        title="Log study session"
        onClose={() => setManualOpen(false)}
        onSave={saveManualSession}
      >
        <SelectField
          label="Exam (optional)"
          value={manualExam}
          placeholder="No exam selected"
          options={[
            { value: '', label: 'No exam selected' },
            ...workspace.exams.map((item) => ({ value: item.name, label: item.name })),
          ]}
          onChange={(value) => {
            setManualExam(value);
            setManualSubject('');
          }}
        />
        <SelectField
          label="Subject (optional)"
          value={manualSubject}
          placeholder={manualExam ? 'Select a subject' : 'Select an exam first'}
          options={[
            { value: '', label: manualExam ? 'Select a subject' : 'Select an exam first' },
            ...manualSubjects.map((name) => ({ value: name, label: name })),
          ]}
          onChange={setManualSubject}
        />
        <DatePickerField label="Date" value={manualDate} onChange={setManualDate} />
        <Field
          label="Custom activity (optional)"
          value={manualActivity}
          onChangeText={setManualActivity}
          placeholder="e.g. Reading a personal development book"
        />
        <Field
          label="Duration in minutes"
          value={manualMinutes}
          onChangeText={setManualMinutes}
          placeholder="45"
          keyboardType="numeric"
        />
        <SelectField
          label="Session type"
          value={manualType}
          options={SESSION_TYPES}
          onChange={setManualType}
        />
      </Sheet>

      <Sheet visible={historyOpen} title="All sessions" onClose={() => setHistoryOpen(false)}>
        {groupedByDate.length ? (
          groupedByDate.map((group) => (
            <View key={group.date || '__earlier'} style={styles.dateGroup}>
              <Text allowFontScaling style={[styles.dateGroupHeading, { color: theme.muted }]}>
                {group.heading}
              </Text>
              {group.items.map((item, idx) =>
                renderSessionRow(item, idx === group.items.length - 1),
              )}
            </View>
          ))
        ) : (
          <EmptyState text="No sessions recorded yet." />
        )}
      </Sheet>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  modeSub: {
    fontSize: 12,
    fontFamily: TYPOGRAPHY.body,
    marginTop: -6,
  },
  statePill: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statePillText: {
    fontSize: 11.5,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  segmented: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 4,
    padding: 4,
    borderWidth: 1,
    borderRadius: RADII.pill,
  },
  segmentBtn: {
    minHeight: 36,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetBtn: {
    minHeight: 36,
    minWidth: 44,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 12.5,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ringWrap: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 14,
  },
  timerRing: {
    width: 216,
    height: 216,
    borderRadius: 108,
    borderWidth: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  clockText: {
    fontSize: 46,
    fontWeight: '700',
    letterSpacing: -1.4,
    fontFamily: TYPOGRAPHY.display,
    fontVariant: ['tabular-nums'],
  },
  clockCaption: {
    fontSize: 11,
    letterSpacing: 1.2,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  topicSummary: {
    fontSize: 12,
    textAlign: 'center',
    fontFamily: TYPOGRAPHY.body,
  },
  timerButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  linkForm: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 12,
  },
  newestText: {
    fontSize: 11.5,
    fontFamily: TYPOGRAPHY.body,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  sessionMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sessionTitle: {
    fontSize: 14,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  sessionSub: {
    fontSize: 11.5,
    fontFamily: TYPOGRAPHY.body,
  },
  durationPill: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  durationText: {
    fontSize: 11.5,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  deleteIconBtn: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewMoreWrap: {
    alignItems: 'center',
    paddingTop: 4,
  },
  dateGroup: {
    gap: 4,
  },
  dateGroupHeading: {
    fontSize: 11.5,
    fontFamily: TYPOGRAPHY.bodyBold,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
});

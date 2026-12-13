import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  DatePickerField,
  Field,
  Metric,
  Panel,
  Sheet,
} from '../../src/components/NativeUI';
import { dayKey } from '../../src/core/date-utils';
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
import { validateStudySessionInput } from '../../src/core/entry-validation';
import { createRecordId } from '../../src/core/sync-core';
import type { FocusTimer } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { useThemeTokens } from '../../src/theme/use-theme';

export default function FocusScreen() {
  const timer = useLifeOSStore((state) => state.workspace.timer);
  const workspace = useLifeOSStore((state) => state.workspace);
  const theme = useThemeTokens();
  const params = useLocalSearchParams<{ quickAdd?: string }>();
  const router = useRouter();
  const [now, setNow] = useState(0);
  const [exam, setExam] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [customActivity, setCustomActivity] = useState('');
  const [durationInput, setDurationInput] = useState(String(Math.round(timer.duration / 60) || 25));
  const [manualOpen, setManualOpen] = useState(false);
  const [manualExam, setManualExam] = useState('');
  const [manualSubject, setManualSubject] = useState('');
  const [manualTopic, setManualTopic] = useState('');
  const [manualActivity, setManualActivity] = useState('');
  const [manualDate, setManualDate] = useState(dayKey());
  const [manualMinutes, setManualMinutes] = useState('45');
  const finishing = useRef(false);

  useEffect(() => {
    if (params.quickAdd !== 'study') return;
    const handle = setTimeout(() => {
      setManualExam('');
      setManualSubject('');
      setManualTopic('');
      setManualActivity('');
      setManualDate(dayKey());
      setManualMinutes('45');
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
  ].sort();
  const selectedSubjects = [
    ...new Set(
      workspace.syllabus
        .filter((item) => item.exam === exam && item.subject)
        .map((item) => item.subject),
    ),
  ].sort();

  useEffect(() => {
    if (!timer.running) return undefined;
    const handle = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(handle);
  }, [timer.running, timer.startedAt, timer.remaining]);

  const currentTime = now || timer.startedAt || 0;
  const seconds = focusTimerSeconds(timer, currentTime);
  const minutes = Math.max(
    1,
    Math.round(Number(durationInput)) || Math.round(timer.duration / 60) || 25,
  );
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
    setDurationInput(mode === 'countdown' ? '25' : '0');
  };
  const setPreset = (value: string) => {
    const amount = Number(value);
    setDurationInput(String(amount));
    if (!Number.isFinite(amount) || amount < 1 || amount > 1440) return;
    void updateTimer((t) => Object.assign(t, setFocusTimerPreset(t, amount)));
  };
  const start = () => {
    if (
      timer.mode === 'countdown' &&
      (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440)
    ) {
      Alert.alert('Invalid duration', 'Choose a countdown from 1 to 1440 minutes.');
      return;
    }
    void updateTimer((t) => Object.assign(t, startFocusTimer(t, Date.now(), minutes)));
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
      void workspaceSync
        .updateWorkspace((w) => {
          w.sessions.unshift(session);
          Object.assign(w.timer, finishFocusTimer(w.timer));
        })
        .then(() => {
          finishing.current = false;
          setCustomActivity('');
          setTopic('');
          setSubject('');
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
    setManualExam(exam || workspace.exams[0]?.name || '');
    setManualSubject(subject);
    setManualTopic(topic);
    setManualActivity(customActivity);
    setManualDate(dayKey());
    setManualMinutes('45');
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
        subject: cleanActivity ? cleanActivity : manualSubject || 'General study',
        topic: cleanActivity ? '' : manualTopic,
        customActivity: cleanActivity,
        date: result.value.date,
        minutes: result.value.minutes,
        type: 'Study',
      });
    });
    setManualOpen(false);
    useLifeOSStore.getState().showToast('Study session logged.');
  };

  return (
    <ScreenSurface
      title="Focus"
      subtitle="Countdown or stopwatch, with optional exam and activity details."
      right={<ActionButton label="+ Log session" variant="secondary" onPress={openManualLog} />}
    >
      <Panel tinted title="Focus timer">
        <ChoiceField
          value={timer.mode}
          options={['countdown', 'stopwatch']}
          onChange={(v) => setMode(v as 'countdown' | 'stopwatch')}
        />
        {timer.mode === 'countdown' ? (
          <>
            <Field
              label="Duration in minutes"
              value={durationInput}
              onChangeText={setDurationInput}
              keyboardType="numeric"
            />
            <ChoiceField
              label="Presets"
              value={durationInput}
              options={['15', '25', '45', '60', '90']}
              onChange={(v) => setPreset(String(v))}
            />
          </>
        ) : null}
        <View style={{ alignItems: 'center', paddingVertical: 26, gap: 7 }}>
          <Text
            style={{
              color: theme.text,
              fontSize: 54,
              fontWeight: '700',
              letterSpacing: -1.5,
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatClockSeconds(seconds)}
          </Text>
          <BodyText
            text={
              timer.running
                ? 'Session in progress'
                : timer.paused
                  ? 'Session paused'
                  : 'Ready when you are'
            }
            muted
          />
          <BodyText
            text={
              timer.mode === 'countdown'
                ? `FOCUS SESSION · ${Math.round(timer.duration / 60)} MIN`
                : 'OPEN-ENDED STOPWATCH'
            }
            size={11}
            strong
          />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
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
            label="Finish & save"
            variant="secondary"
            onPress={() => finish(false)}
            disabled={!(timer.running || timer.paused)}
          />
          <ActionButton label="Reset" variant="danger" onPress={reset} />
        </View>
        <BodyText
          text="Elapsed time uses the saved start timestamp, so it remains accurate after the app is backgrounded or reopened."
          muted
          size={11}
        />
      </Panel>
      <Panel title="Link this session to study (optional)">
        <ChoiceField
          label="Exam"
          value={exam || 'None'}
          options={['None', ...workspace.exams.map((item) => item.name)]}
          onChange={(v) => {
            setExam(String(v) === 'None' ? '' : String(v));
            setSubject('');
            setTopic('');
          }}
        />
        <ChoiceField
          label="Subject"
          value={subject || 'None'}
          options={['None', ...selectedSubjects]}
          onChange={(v) => {
            setSubject(String(v) === 'None' ? '' : String(v));
            setTopic('');
          }}
        />
        <ChoiceField
          label="Topic"
          value={topic || 'None'}
          options={[
            'None',
            ...workspace.syllabus
              .filter((item) => item.exam === exam && item.subject === subject && item.topic)
              .map((item) => item.topic),
          ]}
          onChange={(v) => setTopic(String(v) === 'None' ? '' : String(v))}
        />
        <Field
          label="Custom activity"
          value={customActivity}
          onChangeText={setCustomActivity}
          placeholder="e.g. Reading a personal development book"
        />
        <BodyText
          text="A custom activity is recorded independently without linking an exam or syllabus subject."
          muted
          size={11}
        />
      </Panel>
      <Panel title="Recent focus sessions">
        {workspace.sessions
          .filter((item) => item.type === 'Study')
          .slice(0, 5)
          .map((item) => (
            <View
              key={item.id}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 7,
                gap: 8,
              }}
            >
              <BodyText text={`${item.subject || item.topic || 'Study session'} · ${item.date}`} />
              <BodyText text={formatMinutes(item.minutes)} muted />
            </View>
          ))}
        <Metric label="Total recorded sessions" value={String(workspace.sessions.length)} />
      </Panel>
      <Sheet
        visible={manualOpen}
        title="Log study session"
        onClose={() => setManualOpen(false)}
        onSave={saveManualSession}
      >
        <ChoiceField
          label="Exam"
          value={manualExam || 'None'}
          options={['None', ...workspace.exams.map((item) => item.name)]}
          onChange={(v) => {
            setManualExam(String(v) === 'None' ? '' : String(v));
            setManualSubject('');
            setManualTopic('');
          }}
        />
        <ChoiceField
          label="Subject"
          value={manualSubject || 'None'}
          options={['None', ...manualSubjects]}
          onChange={(v) => {
            setManualSubject(String(v) === 'None' ? '' : String(v));
            setManualTopic('');
          }}
        />
        <ChoiceField
          label="Topic"
          value={manualTopic || 'None'}
          options={[
            'None',
            ...workspace.syllabus
              .filter(
                (item) => item.exam === manualExam && item.subject === manualSubject && item.topic,
              )
              .map((item) => item.topic),
          ]}
          onChange={(v) => setManualTopic(String(v) === 'None' ? '' : String(v))}
        />
        <Field
          label="Custom activity"
          value={manualActivity}
          onChangeText={setManualActivity}
          placeholder="e.g. Reading a personal development book"
        />
        <DatePickerField label="Date" value={manualDate} onChange={setManualDate} />
        <Field
          label="Duration in minutes"
          value={manualMinutes}
          onChangeText={setManualMinutes}
          keyboardType="numeric"
        />
      </Sheet>
    </ScreenSurface>
  );
}

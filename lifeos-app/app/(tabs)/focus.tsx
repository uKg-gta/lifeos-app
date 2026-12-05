import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import { ActionButton, BodyText, ChoiceField, Field, Metric, Panel } from '../../src/components/NativeUI';
import { dayKey } from '../../src/core/date-utils';
import { formatClockSeconds, formatMinutes } from '../../src/core/format-utils';
import { createRecordId } from '../../src/core/sync-core';
import type { FocusTimer } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { useThemeTokens } from '../../src/theme/use-theme';

export default function FocusScreen() {
  const timer = useLifeOSStore((state) => state.workspace.timer);
  const workspace = useLifeOSStore((state) => state.workspace);
  const theme = useThemeTokens();
  const [now, setNow] = useState(0);
  const [exam, setExam] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [customActivity, setCustomActivity] = useState('');
  const [durationInput, setDurationInput] = useState(String(Math.round(timer.duration / 60) || 25));
  const finishing = useRef(false);
  const selectedSubjects = [...new Set(workspace.syllabus.filter((item) => item.exam === exam && item.subject).map((item) => item.subject))].sort();

  useEffect(() => {
    if (!timer.running) return undefined;
    const handle = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(handle);
  }, [timer.running, timer.startedAt, timer.remaining]);

  const currentTime = now || timer.startedAt || 0;
  const seconds = timer.running && timer.startedAt
    ? (timer.mode === 'countdown' ? Math.max(0, timer.remaining - Math.floor((currentTime - timer.startedAt) / 1000)) : timer.remaining + Math.floor((currentTime - timer.startedAt) / 1000))
    : timer.remaining;
  const minutes = Math.max(1, Math.round(Number(durationInput)) || Math.round(timer.duration / 60) || 25);
  const updateTimer = (update: (current: FocusTimer) => void) => workspaceSync.updateWorkspace((w) => { update(w.timer); });

  const setMode = (mode: 'countdown' | 'stopwatch') => {
    if (timer.running || timer.paused) { Alert.alert('Timer active', 'Finish or reset the current session before changing timer mode.'); return; }
    void updateTimer((t) => {
      t.mode = mode; t.duration = mode === 'countdown' ? 1500 : 0;
      t.remaining = t.duration; t.startedAt = null; t.running = false; t.paused = false;
    });
    setDurationInput(mode === 'countdown' ? '25' : '0');
  };
  const setPreset = (value: string) => {
    const amount = Number(value);
    setDurationInput(String(amount));
    if (!Number.isFinite(amount) || amount < 1 || amount > 1440) return;
    void updateTimer((t) => {
      t.mode = 'countdown'; t.duration = amount * 60; t.remaining = amount * 60;
      t.running = false; t.paused = false; t.startedAt = null;
    });
  };
  const start = () => {
    if (timer.mode === 'countdown' && (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440)) {
      Alert.alert('Invalid duration', 'Choose a countdown from 1 to 1440 minutes.'); return;
    }
    void updateTimer((t) => {
      if (t.running) return;
      if (t.mode === 'countdown') {
        const target = minutes * 60;
        if (!t.paused || t.remaining <= 0 || t.duration !== target) { t.duration = target; t.remaining = target; }
      }
      t.startedAt = Date.now(); t.running = true; t.paused = false;
    });
  };
  const pause = () => {
    if (!timer.running || !timer.startedAt) return;
    const elapsed = Math.floor((Date.now() - timer.startedAt) / 1000);
    void updateTimer((t) => {
      t.remaining = t.mode === 'countdown' ? Math.max(0, t.remaining - elapsed) : t.remaining + elapsed;
      t.running = false; t.paused = true; t.startedAt = null;
    });
  };
  const reset = () => void updateTimer((t) => {
    t.running = false; t.paused = false; t.startedAt = null;
    t.remaining = t.mode === 'countdown' ? t.duration : 0;
  });
  const finish = useCallback((automatic = false) => {
    if (!(timer.running || timer.paused) || finishing.current) return;
    finishing.current = true;
    const elapsed = timer.running && timer.startedAt ? Math.floor((Date.now() - timer.startedAt) / 1000) : 0;
    const actualSeconds = automatic ? timer.duration : timer.mode === 'countdown'
      ? Math.max(0, timer.duration - timer.remaining + elapsed) : timer.remaining + elapsed;
    const loggedMinutes = Math.max(1, Math.round(actualSeconds / 60));
    const custom = customActivity.trim();
    void workspaceSync.updateWorkspace((w) => {
      w.sessions.unshift({
        id: createRecordId(), subject: custom ? '' : subject, topic: custom || topic.trim(),
        minutes: loggedMinutes, date: dayKey(), type: 'Study', exam: custom ? '' : exam,
      });
      w.timer.running = false; w.timer.paused = false; w.timer.startedAt = null;
      w.timer.remaining = w.timer.mode === 'countdown' ? w.timer.duration : 0;
    }).then(() => {
      finishing.current = false; setCustomActivity(''); setTopic(''); setSubject('');
    }).catch((error: unknown) => {
      finishing.current = false;
      Alert.alert('Session could not be saved', error instanceof Error ? error.message : 'Your session remains in the timer. Please retry.');
    });
  }, [timer, customActivity, subject, topic, exam]);

  useEffect(() => {
    if (timer.running && timer.mode === 'countdown' && seconds <= 0) finish(true);
  }, [seconds, timer.running, timer.mode, finish]);

  return <ScreenSurface title="Focus" subtitle="Countdown or stopwatch, with optional exam and activity details.">
    <Panel title="Focus timer">
      <ChoiceField value={timer.mode} options={['countdown', 'stopwatch']} onChange={(v) => setMode(v as 'countdown' | 'stopwatch')} />
      {timer.mode === 'countdown' ? <>
        <Field label="Duration in minutes" value={durationInput} onChangeText={setDurationInput} keyboardType="numeric" />
        <ChoiceField label="Presets" value={durationInput} options={['15', '25', '45', '60', '90']} onChange={(v) => setPreset(String(v))} />
      </> : null}
      <View style={{ alignItems: 'center', paddingVertical: 26, gap: 7 }}>
        <Text style={{ color: theme.text, fontSize: 58, fontWeight: '800', letterSpacing: -2 }}>{formatClockSeconds(seconds)}</Text>
        <BodyText text={timer.running ? 'Session in progress' : timer.paused ? 'Session paused' : 'Ready when you are'} muted />
        <BodyText text={timer.mode === 'countdown' ? `FOCUS SESSION · ${Math.round(timer.duration / 60)} MIN` : 'OPEN-ENDED STOPWATCH'} size={11} strong />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <ActionButton label={timer.running ? 'Running' : timer.paused ? 'Resume' : 'Start focus'} onPress={start} disabled={timer.running} />
        <ActionButton label="Pause" variant="secondary" onPress={pause} disabled={!timer.running} />
        <ActionButton label="Finish & save" variant="secondary" onPress={() => finish(false)} disabled={!(timer.running || timer.paused)} />
        <ActionButton label="Reset" variant="danger" onPress={reset} />
      </View>
      <BodyText text="Elapsed time uses the saved start timestamp, so it remains accurate after the app is backgrounded or reopened." muted size={11} />
    </Panel>
    <Panel title="Link this session to study (optional)">
      <ChoiceField label="Exam" value={exam || 'None'} options={['None', ...workspace.exams.map((item) => item.name)]} onChange={(v) => { setExam(String(v) === 'None' ? '' : String(v)); setSubject(''); setTopic(''); }} />
      <ChoiceField label="Subject" value={subject || 'None'} options={['None', ...selectedSubjects]} onChange={(v) => { setSubject(String(v) === 'None' ? '' : String(v)); setTopic(''); }} />
      <ChoiceField label="Topic" value={topic || 'None'} options={['None', ...workspace.syllabus.filter((item) => item.exam === exam && item.subject === subject && item.topic).map((item) => item.topic)]} onChange={(v) => setTopic(String(v) === 'None' ? '' : String(v))} />
      <Field label="Custom activity" value={customActivity} onChangeText={setCustomActivity} placeholder="e.g. Reading a personal development book" />
      <BodyText text="A custom activity is recorded independently without linking an exam or syllabus subject." muted size={11} />
    </Panel>
    <Panel title="Recent focus sessions">
      {workspace.sessions.filter((item) => item.type === 'Study').slice(0, 5).map((item) =>
        <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, gap: 8 }}>
          <BodyText text={`${item.subject || item.topic || 'Study session'} · ${item.date}`} />
          <BodyText text={formatMinutes(item.minutes)} muted />
        </View>)}
      <Metric label="Total recorded sessions" value={String(workspace.sessions.length)} />
    </Panel>
  </ScreenSurface>;
}

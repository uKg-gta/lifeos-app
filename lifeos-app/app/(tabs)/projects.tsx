import { useState } from 'react';
import { Alert, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  DatePickerField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  Sheet,
  SwitchRow,
  TextButton,
} from '../../src/components/NativeUI';
import { createRecordId } from '../../src/core/sync-core';
import type { Goal } from '../../src/core/types';
import { goalCounts, goalProgress } from '../../src/core/goal-utils';
import { validateGoalInput } from '../../src/core/entry-validation';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';

const STATUSES = ['Not started', 'Active', 'Ongoing', 'Completed'];
const AREAS = ['Studies', 'Health', 'Finance', 'Career', 'Personal Growth'];

export default function GoalsScreen() {
  const goals = useLifeOSStore((state) => state.workspace.goals);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('Studies');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('Not started');
  const [desc, setDesc] = useState('');
  const [subgoalsText, setSubgoalsText] = useState('');
  const goal = goals.find((item) => item.id === selectedId) ?? null;
  const counts = goalCounts(goals);
  const activeCount = counts.active;
  const completedCount = counts.completed;
  const openForm = (item?: Goal) => {
    setEditing(item ?? null);
    setTitle(item?.title ?? '');
    setArea(item?.area ?? 'Studies');
    setDate(item?.date ?? '');
    setStatus(item?.status ?? 'Not started');
    setDesc(item?.desc ?? '');
    setSubgoalsText((item?.subgoals ?? []).map((step) => step.text).join('\n'));
    setFormOpen(true);
  };
  const saveGoal = () => {
    const result = validateGoalInput(title);
    if (!result.ok) {
      Alert.alert('Goal required', result.error);
      return;
    }
    const lines = subgoalsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    void workspaceSync.updateWorkspace((w) => {
      const existing = editing ? w.goals.find((item) => item.id === editing.id) : null;
      const oldSteps = existing?.subgoals ?? [];
      const used = new Set<number>();
      const nextSteps = lines.map((text) => {
        const old = oldSteps.find((step) => step.text === text && !used.has(step.id));
        if (old) {
          used.add(old.id);
          return { ...old };
        }
        return { id: createRecordId(), text, done: false };
      });
      const timeline = existing?.timeline ?? [];
      timeline.unshift({
        date: new Date().toISOString(),
        text: existing ? 'Goal details updated' : 'Goal created',
      });
      const data = {
        title: result.value.title,
        area,
        date: date.trim(),
        status: status as Goal['status'],
        desc,
        subgoals: nextSteps,
        timeline,
      };
      if (existing) Object.assign(existing, data);
      else w.goals.push({ id: createRecordId(), ...data });
    });
    setFormOpen(false);
  };
  const changeStatus = (value: string) => {
    if (!goal || goal.status === value) return;
    void workspaceSync.updateWorkspace((w) => {
      const item = w.goals.find((x) => x.id === goal.id);
      if (!item || item.status === value) return;
      item.status = value as Goal['status'];
      item.timeline.unshift({
        date: new Date().toISOString(),
        text: `Goal marked ${value.toLowerCase()}`,
      });
    });
  };
  const toggleSubgoal = (stepId: number, done: boolean) => {
    if (!goal) return;
    void workspaceSync.updateWorkspace((w) => {
      const item = w.goals.find((x) => x.id === goal.id);
      const step = item?.subgoals.find((x) => x.id === stepId);
      if (!item || !step || step.done === done) return;
      step.done = done;
      item.timeline.unshift({
        date: new Date().toISOString(),
        text: `${done ? 'Completed' : 'Reopened'}: ${step.text}`,
      });
    });
  };
  const deleteGoal = (item: Goal) =>
    Alert.alert('Delete goal', `Delete “${item.title}”, including its sub-goals and timeline?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const snapshot = JSON.parse(JSON.stringify(item)) as Goal;
          void workspaceSync.updateWorkspace((w) => {
            w.goals = w.goals.filter((x) => x.id !== item.id);
          });
          setDetailOpen(false);
          useLifeOSStore.getState().showToast(`Deleted goal “${snapshot.title}”.`, () => {
            void workspaceSync.updateWorkspace((w) => {
              if (!w.goals.some((x) => x.id === snapshot.id)) w.goals.push(snapshot);
            });
          });
        },
      },
    ]);

  return (
    <ScreenSurface
      title="Goals"
      subtitle="Long-term goals, milestones and progress."
      right={<ActionButton label="+ New goal" onPress={() => openForm()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric label="All goals" value={String(goals.length)} />
        <Metric label="Active" value={String(activeCount)} />
        <Metric label="Completed" value={String(completedCount)} />
      </View>
      <Panel title="Your goals">
        {goals.length ? (
          goals.map((item) => {
            const progress = goalProgress(item);
            const { total: count, completed: done, percent } = progress;
            return (
              <RecordRow
                key={item.id}
                title={item.title}
                subtitle={`${item.area} · ${item.status} · ${item.date || 'No target date'} · ${count ? `${done}/${count} sub-goals · ${percent}%` : 'No sub-goals'}`}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 5 }}>
                    <TextButton
                      label="Open"
                      onPress={() => {
                        setSelectedId(item.id);
                        setDetailOpen(true);
                      }}
                    />
                    <TextButton label="Edit" onPress={() => openForm(item)} />
                    <TextButton label="Delete" danger onPress={() => deleteGoal(item)} />
                  </View>
                }
              >
                {count ? (
                  <View
                    style={{
                      height: 5,
                      backgroundColor: 'rgba(128,128,128,0.2)',
                      borderRadius: 6,
                      overflow: 'hidden',
                      marginTop: 8,
                    }}
                  >
                    <View style={{ width: `${percent}%`, height: 5, backgroundColor: '#10b981' }} />
                  </View>
                ) : null}
              </RecordRow>
            );
          })
        ) : (
          <EmptyState text="Your long-term goals will appear here. Create your first goal when you are ready." />
        )}
      </Panel>
      <Sheet
        visible={formOpen}
        title={editing ? 'Edit goal' : 'New goal'}
        onClose={() => setFormOpen(false)}
        onSave={saveGoal}
      >
        <Field
          label="Goal name"
          value={title}
          onChangeText={setTitle}
          placeholder="What do you want to work towards?"
        />
        <ChoiceField
          label="Life area"
          value={area}
          options={AREAS}
          onChange={(v) => setArea(String(v))}
        />
        <ChoiceField
          label="Status"
          value={status}
          options={STATUSES}
          onChange={(v) => setStatus(String(v))}
        />
        <DatePickerField label="Target date (optional)" value={date} onChange={setDate} optional />
        <Field
          label="Description"
          value={desc}
          onChangeText={setDesc}
          multiline
          placeholder="Why does this goal matter?"
        />
        <Field
          label="Sub-goals (one per line)"
          value={subgoalsText}
          onChangeText={setSubgoalsText}
          multiline
          placeholder={'Complete the first milestone\nFinish the course'}
        />
      </Sheet>
      <Sheet
        visible={detailOpen && Boolean(goal)}
        title={goal?.title ?? 'Goal details'}
        onClose={() => setDetailOpen(false)}
      >
        {goal ? (
          <>
            <BodyText text={`${goal.area} · ${goal.status}`} strong />
            <BodyText text={goal.desc || 'No description added.'} />
            <BodyText text={`Target: ${goal.date || 'No target date'}`} muted />
            <ChoiceField
              label="Goal status"
              value={goal.status}
              options={STATUSES}
              onChange={(v) => changeStatus(String(v))}
            />
            <Panel title="Sub-goals">
              {goal.subgoals.length ? (
                goal.subgoals.map((step) => (
                  <SwitchRow
                    key={step.id}
                    label={step.text}
                    value={step.done}
                    onChange={(v) => toggleSubgoal(step.id, v)}
                  />
                ))
              ) : (
                <EmptyState text="No sub-goals added yet. Edit this goal to add them." />
              )}
            </Panel>
            <Panel title="Timeline">
              {goal.timeline.length ? (
                goal.timeline.map((item, index) => (
                  <RecordRow
                    key={`${item.date}-${index}`}
                    title={item.text}
                    subtitle={new Date(item.date).toLocaleString()}
                  />
                ))
              ) : (
                <EmptyState text="Goal activity will appear here." />
              )}
            </Panel>
            <ActionButton
              label="Edit goal details"
              variant="secondary"
              onPress={() => {
                setDetailOpen(false);
                openForm(goal);
              }}
            />
            <ActionButton label="Delete goal" variant="danger" onPress={() => deleteGoal(goal)} />
          </>
        ) : null}
      </Sheet>
    </ScreenSurface>
  );
}

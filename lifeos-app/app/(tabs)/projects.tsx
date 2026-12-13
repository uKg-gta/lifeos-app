import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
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
import { createRecordId } from '../../src/core/sync-core';
import type { Goal } from '../../src/core/types';
import { goalCounts, goalProgress } from '../../src/core/goal-utils';
import { validateGoalInput } from '../../src/core/entry-validation';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const STATUSES = ['Not started', 'Active', 'Ongoing', 'Completed'];
const AREAS = ['Studies', 'Health', 'Finance', 'Career', 'Personal Growth'];

function goalIcon(area: string): string {
  if (area === 'Studies') return '▤';
  if (area === 'Health') return '◉';
  return '◇';
}

export default function GoalsScreen() {
  const goals = useLifeOSStore((state) => state.workspace.goals);
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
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
  const detailProgress = goal ? goalProgress(goal) : null;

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
    Alert.alert(
      'Delete goal',
      `Delete goal “${item.title}”? Its sub-goals and timeline will also be removed.`,
      [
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
      ],
    );

  return (
    <ScreenSurface
      title="Goals"
      titleSize={34}
      subtitle="Set long-term goals, break them into sub-goals and track progress."
      right={<ActionButton label="+ New goal" onPress={() => openForm()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric label="Total goals" value={String(goals.length)} detail="All goals created" />
        <Metric label="Active goals" value={String(activeCount)} detail="Not marked complete" />
      </View>

      <Panel title="Goals">
        {goals.length ? (
          <View style={styles.grid}>
            {goals.map((item) => {
              const { total: count, completed: done, percent } = goalProgress(item);
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open goal ${item.title}`}
                  onPress={() => {
                    setSelectedId(item.id);
                    setDetailOpen(true);
                  }}
                  style={({ pressed }) => [
                    styles.goalCard,
                    {
                      backgroundColor: t.surfaceRaised,
                      borderColor: pressed ? t.accent : t.border,
                      opacity: pressed ? 0.9 : 1,
                    },
                  ]}
                >
                  <View style={[styles.moduleIcon, { backgroundColor: t.surface }]}>
                    <Text allowFontScaling style={{ color: t.accent, fontSize: 19 * scale }}>
                      {goalIcon(item.area)}
                    </Text>
                  </View>

                  <Text
                    allowFontScaling
                    style={{
                      color: t.text,
                      fontSize: 14 * scale,
                      fontFamily: TYPOGRAPHY.bodyBold,
                      fontWeight: '700',
                    }}
                  >
                    {item.title}
                  </Text>

                  {count ? (
                    <View style={{ gap: 6 }}>
                      <View style={[styles.barTrack, { backgroundColor: t.border }]}>
                        <View
                          style={[
                            styles.barFill,
                            { width: `${percent}%`, backgroundColor: t.accent },
                          ]}
                        />
                      </View>
                      <Text
                        allowFontScaling
                        style={{
                          color: t.muted,
                          fontSize: 11 * scale,
                          fontFamily: TYPOGRAPHY.body,
                        }}
                      >
                        {`${done} of ${count} sub-goals · ${percent}%`}
                      </Text>
                    </View>
                  ) : (
                    <Text
                      allowFontScaling
                      style={{
                        color: t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.body,
                      }}
                    >
                      No sub-goals added
                    </Text>
                  )}

                  <View style={[styles.moduleFoot, { borderTopColor: t.border }]}>
                    <Text
                      allowFontScaling
                      numberOfLines={1}
                      style={{
                        color: t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.body,
                        flex: 1,
                      }}
                    >
                      {`${item.area}${item.date ? ` · ${item.date}` : ' · No target date'}`}
                    </Text>
                    <Text
                      allowFontScaling
                      style={{
                        color: t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.bodySemibold,
                        fontWeight: '600',
                      }}
                    >
                      {item.status}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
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
        <SelectField label="Life area" value={area} options={AREAS} onChange={setArea} />
        <SelectField label="Status" value={status} options={STATUSES} onChange={setStatus} />
        <Field
          label="Target date (optional)"
          value={date}
          onChangeText={setDate}
          placeholder="e.g. 2028"
        />
        <Field
          label="Description"
          value={desc}
          onChangeText={setDesc}
          multiline
          placeholder="Why does this goal matter?"
        />
        <View style={{ gap: 4 }}>
          <Field
            label="Sub-goals (one per line)"
            value={subgoalsText}
            onChangeText={setSubgoalsText}
            multiline
            placeholder={'Finish a course\nComplete a project'}
          />
          <BodyText
            text="Existing completed sub-goals are preserved when their text stays the same."
            muted
            size={11}
          />
        </View>
      </Sheet>

      <Sheet
        visible={detailOpen && Boolean(goal)}
        title={goal?.title ?? 'Goal details'}
        onClose={() => setDetailOpen(false)}
      >
        {goal && detailProgress ? (
          <View style={{ gap: 14 }}>
            <View
              style={[styles.pill, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}
            >
              <Text
                allowFontScaling
                style={{
                  color: t.text,
                  fontSize: 12 * scale,
                  fontFamily: TYPOGRAPHY.bodySemibold,
                  fontWeight: '600',
                }}
              >
                {`${goal.area} · ${goal.status}`}
              </Text>
            </View>

            <BodyText text={goal.desc || 'No description added.'} />
            <BodyText text={`Target: ${goal.date || 'No target date'}`} muted size={12} />

            <View style={{ gap: 6 }}>
              <View style={[styles.barTrack, { backgroundColor: t.border }]}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${detailProgress.percent}%`, backgroundColor: t.accent },
                  ]}
                />
              </View>
              <BodyText text={`${detailProgress.percent}% progress`} strong />
            </View>

            <View style={{ gap: 8 }}>
              <Text
                allowFontScaling
                style={[
                  styles.sectionLabel,
                  { color: t.muted, fontSize: 11 * scale, fontFamily: TYPOGRAPHY.bodyBold },
                ]}
              >
                Sub-goals
              </Text>
              {goal.subgoals.length ? (
                <View style={{ gap: 6 }}>
                  {goal.subgoals.map((step) => (
                    <Pressable
                      key={step.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={step.text}
                      accessibilityState={{ checked: step.done }}
                      onPress={() => toggleSubgoal(step.id, !step.done)}
                      style={({ pressed }) => [styles.checkLine, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: step.done ? '#10b981' : t.border,
                            backgroundColor: step.done ? '#10b981' : t.surfaceRaised,
                          },
                        ]}
                      >
                        {step.done ? (
                          <Text
                            allowFontScaling
                            style={{ color: '#0b2319', fontSize: 12, fontWeight: '800' }}
                          >
                            ✓
                          </Text>
                        ) : null}
                      </View>
                      <Text
                        allowFontScaling
                        style={{
                          color: step.done ? t.muted : t.text,
                          fontSize: 13 * scale,
                          fontFamily: TYPOGRAPHY.body,
                          textDecorationLine: step.done ? 'line-through' : 'none',
                          flex: 1,
                        }}
                      >
                        {step.text}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <BodyText text="No sub-goals for this goal." muted size={12} />
              )}
            </View>

            <View style={{ gap: 6 }}>
              <Text
                allowFontScaling
                style={[
                  styles.sectionLabel,
                  { color: t.muted, fontSize: 11 * scale, fontFamily: TYPOGRAPHY.bodyBold },
                ]}
              >
                Timeline
              </Text>
              {goal.timeline.length ? (
                goal.timeline.map((item, index) => (
                  <BodyText
                    key={`${item.date}-${index}`}
                    text={`${new Date(item.date).toLocaleDateString()} · ${item.text}`}
                    muted
                    size={12}
                  />
                ))
              ) : (
                <BodyText text="Goal created" muted size={12} />
              )}
            </View>

            <SelectField
              label="Goal status"
              value={goal.status}
              options={STATUSES}
              onChange={changeStatus}
            />

            <View style={styles.goalActions}>
              <ActionButton
                label="Edit goal details"
                variant="secondary"
                onPress={() => {
                  setDetailOpen(false);
                  openForm(goal);
                }}
              />
              <ActionButton label="Delete goal" variant="danger" onPress={() => deleteGoal(goal)} />
            </View>
          </View>
        ) : null}
      </Sheet>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 12,
  },
  goalCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  moduleIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barTrack: {
    height: 6,
    borderRadius: 6,
    overflow: 'hidden',
  },
  barFill: {
    height: 6,
    borderRadius: 6,
  },
  moduleFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  pill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  sectionLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontWeight: '700',
  },
  checkLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
});

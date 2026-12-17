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
import type { Goal, ProjectRecord } from '../../src/core/types';
import { goalCounts, goalProgress } from '../../src/core/goal-utils';
import {
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  projectCounts,
  projectProgress,
} from '../../src/core/project-utils';
import { validateGoalInput, validateProjectInput } from '../../src/core/entry-validation';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { RADII, TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

type Segment = 'goals' | 'projects';

const GOAL_STATUSES = ['Not started', 'Active', 'Ongoing', 'Completed'];
const GOAL_AREAS = ['Studies', 'Health', 'Finance', 'Career', 'Personal Growth'];

function goalIcon(area: string): string {
  if (area === 'Studies') return '▤';
  if (area === 'Health') return '◉';
  return '◇';
}

function projectIcon(category: string): string {
  if (category === 'App') return '⌘';
  if (category === 'Study') return '▤';
  if (category === 'Career') return '◈';
  return '▣';
}

export default function GoalsScreen() {
  const goals = useLifeOSStore((state) => state.workspace.goals);
  const projects = useLifeOSStore((state) => state.workspace.projects);
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;

  const [segment, setSegment] = useState<Segment>('goals');

  // Goals state
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [selectedGoalId, setSelectedGoalId] = useState<number | null>(null);
  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [goalDetailOpen, setGoalDetailOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalArea, setGoalArea] = useState('Studies');
  const [goalDate, setGoalDate] = useState('');
  const [goalStatus, setGoalStatus] = useState('Not started');
  const [goalDesc, setGoalDesc] = useState('');
  const [subgoalsText, setSubgoalsText] = useState('');

  // Projects state
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [projectDetailOpen, setProjectDetailOpen] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectCategory, setProjectCategory] = useState('App');
  const [projectDate, setProjectDate] = useState('');
  const [projectStatus, setProjectStatus] = useState('Planning');
  const [projectDesc, setProjectDesc] = useState('');
  const [milestonesText, setMilestonesText] = useState('');

  const goal = goals.find((item) => item.id === selectedGoalId) ?? null;
  const gCounts = goalCounts(goals);
  const goalDetailProgress = goal ? goalProgress(goal) : null;

  const project = projects.find((item) => item.id === selectedProjectId) ?? null;
  const pCounts = projectCounts(projects);
  const projectDetailProgress = project ? projectProgress(project) : null;

  const openGoalForm = (item?: Goal) => {
    setEditingGoal(item ?? null);
    setGoalTitle(item?.title ?? '');
    setGoalArea(item?.area ?? 'Studies');
    setGoalDate(item?.date ?? '');
    setGoalStatus(item?.status ?? 'Not started');
    setGoalDesc(item?.desc ?? '');
    setSubgoalsText((item?.subgoals ?? []).map((step) => step.text).join('\n'));
    setGoalFormOpen(true);
  };

  const saveGoal = () => {
    const result = validateGoalInput(goalTitle);
    if (!result.ok) {
      Alert.alert('Goal required', result.error);
      return;
    }
    const lines = subgoalsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    void workspaceSync.updateWorkspace((w) => {
      const existing = editingGoal ? w.goals.find((item) => item.id === editingGoal.id) : null;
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
        area: goalArea,
        date: goalDate.trim(),
        status: goalStatus as Goal['status'],
        desc: goalDesc,
        subgoals: nextSteps,
        timeline,
      };
      if (existing) Object.assign(existing, data);
      else w.goals.push({ id: createRecordId(), ...data });
    });
    setGoalFormOpen(false);
  };

  const changeGoalStatus = (value: string) => {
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
            setGoalDetailOpen(false);
            useLifeOSStore.getState().showToast(`Deleted goal “${snapshot.title}”.`, () => {
              void workspaceSync.updateWorkspace((w) => {
                if (!w.goals.some((x) => x.id === snapshot.id)) w.goals.push(snapshot);
              });
            });
          },
        },
      ],
    );

  const openProjectForm = (item?: ProjectRecord) => {
    setEditingProject(item ?? null);
    setProjectTitle(item?.title ?? '');
    setProjectCategory(item?.category || 'App');
    setProjectDate(item?.date ?? '');
    setProjectStatus(item?.status || 'Planning');
    setProjectDesc(item?.desc ?? '');
    setMilestonesText((item?.milestones ?? []).map((step) => step.text).join('\n'));
    setProjectFormOpen(true);
  };

  const saveProject = () => {
    const result = validateProjectInput(projectTitle);
    if (!result.ok) {
      Alert.alert('Project required', result.error);
      return;
    }
    const lines = milestonesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    void workspaceSync.updateWorkspace((w) => {
      const existing = editingProject
        ? w.projects.find((item) => item.id === editingProject.id)
        : null;
      const oldSteps = existing?.milestones ?? [];
      const used = new Set<number>();
      const nextSteps = lines.map((text) => {
        const old = oldSteps.find((step) => step.text === text && !used.has(step.id));
        if (old) {
          used.add(old.id);
          return { ...old };
        }
        return { id: createRecordId(), text, done: false };
      });
      const timeline = existing?.timeline ? [...existing.timeline] : [];
      timeline.unshift({
        date: new Date().toISOString(),
        text: existing ? 'Project details updated' : 'Project created',
      });
      const doneCount = nextSteps.filter((step) => step.done).length;
      const data = {
        title: result.value.title,
        category: projectCategory,
        date: projectDate.trim(),
        status: projectStatus,
        desc: projectDesc,
        milestones: nextSteps,
        tasks: nextSteps.length,
        done: doneCount,
        timeline,
      };
      if (existing) Object.assign(existing, data);
      else w.projects.push({ id: createRecordId(), ...data });
    });
    setProjectFormOpen(false);
  };

  const changeProjectStatus = (value: string) => {
    if (!project || project.status === value) return;
    void workspaceSync.updateWorkspace((w) => {
      const item = w.projects.find((x) => x.id === project.id);
      if (!item || item.status === value) return;
      item.status = value;
      item.timeline = item.timeline ?? [];
      item.timeline.unshift({
        date: new Date().toISOString(),
        text: `Project marked ${value.toLowerCase()}`,
      });
    });
  };

  const toggleMilestone = (stepId: number, done: boolean) => {
    if (!project) return;
    void workspaceSync.updateWorkspace((w) => {
      const item = w.projects.find((x) => x.id === project.id);
      const step = item?.milestones?.find((x) => x.id === stepId);
      if (!item || !step || step.done === done) return;
      step.done = done;
      const milestones = item.milestones ?? [];
      item.tasks = milestones.length;
      item.done = milestones.filter((m) => m.done).length;
      item.timeline = item.timeline ?? [];
      item.timeline.unshift({
        date: new Date().toISOString(),
        text: `${done ? 'Completed' : 'Reopened'}: ${step.text}`,
      });
    });
  };

  const deleteProject = (item: ProjectRecord) =>
    Alert.alert(
      'Delete project',
      `Delete project “${item.title}”? Its milestones and timeline will also be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const snapshot = JSON.parse(JSON.stringify(item)) as ProjectRecord;
            void workspaceSync.updateWorkspace((w) => {
              w.projects = w.projects.filter((x) => x.id !== item.id);
            });
            setProjectDetailOpen(false);
            useLifeOSStore.getState().showToast(`Deleted project “${snapshot.title}”.`, () => {
              void workspaceSync.updateWorkspace((w) => {
                if (!w.projects.some((x) => x.id === snapshot.id)) w.projects.push(snapshot);
              });
            });
          },
        },
      ],
    );

  const isGoals = segment === 'goals';

  return (
    <ScreenSurface
      title={isGoals ? 'Goals' : 'Projects'}
      titleSize={34}
      subtitle={
        isGoals
          ? 'Set long-term goals, break them into sub-goals and track progress.'
          : 'Plan short-term projects, break them into milestones and finish them step by step.'
      }
      right={
        <ActionButton
          label={isGoals ? '+ New goal' : '+ New project'}
          onPress={() => (isGoals ? openGoalForm() : openProjectForm())}
        />
      }
    >
      <View style={[styles.segmented, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}>
        {(
          [
            { key: 'goals', label: 'Goals · Long-term' },
            { key: 'projects', label: 'Projects · Short-term' },
          ] as const
        ).map((item) => {
          const active = segment === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              onPress={() => setSegment(item.key)}
              style={[
                styles.segmentBtn,
                active && { backgroundColor: t.accentSoft, borderColor: t.accent },
              ]}
            >
              <Text
                allowFontScaling
                style={[
                  styles.segmentText,
                  {
                    color: active ? t.accent : t.muted,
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

      {isGoals ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Metric label="Total goals" value={String(goals.length)} detail="Long-term goals" />
            <Metric
              label="Active goals"
              value={String(gCounts.active)}
              detail="Not marked complete"
            />
          </View>

          <Panel title="Long-term goals">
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
                        setSelectedGoalId(item.id);
                        setGoalDetailOpen(true);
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
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Metric
              label="Total projects"
              value={String(projects.length)}
              detail="Short-term projects"
            />
            <Metric
              label="Active projects"
              value={String(pCounts.active)}
              detail="Not marked complete"
            />
          </View>

          <Panel title="Short-term projects">
            {projects.length ? (
              <View style={styles.grid}>
                {projects.map((item) => {
                  const { total: count, completed: done, percent } = projectProgress(item);
                  const category = item.category || 'Personal';
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open project ${item.title}`}
                      onPress={() => {
                        setSelectedProjectId(item.id);
                        setProjectDetailOpen(true);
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
                          {projectIcon(category)}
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
                            {`${done} of ${count} milestones · ${percent}%`}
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
                          No milestones added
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
                          {`${category}${item.date ? ` · ${item.date}` : ' · No target date'}`}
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
              <EmptyState text="Your short-term projects will appear here. Create your first project when you are ready." />
            )}
          </Panel>
        </>
      )}

      {/* Goal form sheet */}
      <Sheet
        visible={goalFormOpen}
        title={editingGoal ? 'Edit goal' : 'New goal'}
        onClose={() => setGoalFormOpen(false)}
        onSave={saveGoal}
      >
        <Field
          label="Goal name"
          value={goalTitle}
          onChangeText={setGoalTitle}
          placeholder="What long-term goal are you working towards?"
        />
        <SelectField
          label="Life area"
          value={goalArea}
          options={GOAL_AREAS}
          onChange={setGoalArea}
        />
        <SelectField
          label="Status"
          value={goalStatus}
          options={GOAL_STATUSES}
          onChange={setGoalStatus}
        />
        <Field
          label="Target date (optional)"
          value={goalDate}
          onChangeText={setGoalDate}
          placeholder="e.g. 2028"
        />
        <Field
          label="Description"
          value={goalDesc}
          onChangeText={setGoalDesc}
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

      {/* Goal detail sheet */}
      <Sheet
        visible={goalDetailOpen && Boolean(goal)}
        title={goal?.title ?? 'Goal details'}
        onClose={() => setGoalDetailOpen(false)}
      >
        {goal && goalDetailProgress ? (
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
                    { width: `${goalDetailProgress.percent}%`, backgroundColor: t.accent },
                  ]}
                />
              </View>
              <BodyText text={`${goalDetailProgress.percent}% progress`} strong />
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
              options={GOAL_STATUSES}
              onChange={changeGoalStatus}
            />

            <View style={styles.goalActions}>
              <ActionButton
                label="Edit goal details"
                variant="secondary"
                onPress={() => {
                  setGoalDetailOpen(false);
                  openGoalForm(goal);
                }}
              />
              <ActionButton label="Delete goal" variant="danger" onPress={() => deleteGoal(goal)} />
            </View>
          </View>
        ) : null}
      </Sheet>

      {/* Project form sheet */}
      <Sheet
        visible={projectFormOpen}
        title={editingProject ? 'Edit project' : 'New project'}
        onClose={() => setProjectFormOpen(false)}
        onSave={saveProject}
      >
        <Field
          label="Project name"
          value={projectTitle}
          onChangeText={setProjectTitle}
          placeholder="What short-term project are you working on?"
        />
        <SelectField
          label="Category"
          value={projectCategory}
          options={[...PROJECT_CATEGORIES]}
          onChange={setProjectCategory}
        />
        <SelectField
          label="Status"
          value={projectStatus}
          options={[...PROJECT_STATUSES]}
          onChange={setProjectStatus}
        />
        <Field
          label="Target date (optional)"
          value={projectDate}
          onChangeText={setProjectDate}
          placeholder="e.g. Next month or Feb 2027"
        />
        <Field
          label="Description"
          value={projectDesc}
          onChangeText={setProjectDesc}
          multiline
          placeholder="What is the scope or outcome for this project?"
        />
        <View style={{ gap: 4 }}>
          <Field
            label="Milestones (one per line)"
            value={milestonesText}
            onChangeText={setMilestonesText}
            multiline
            placeholder={'Draft outline\nBuild first version\nReview and ship'}
          />
          <BodyText
            text="Existing completed milestones are preserved when their text stays the same."
            muted
            size={11}
          />
        </View>
      </Sheet>

      {/* Project detail sheet */}
      <Sheet
        visible={projectDetailOpen && Boolean(project)}
        title={project?.title ?? 'Project details'}
        onClose={() => setProjectDetailOpen(false)}
      >
        {project && projectDetailProgress ? (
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
                {`${project.category || 'Personal'} · ${project.status}`}
              </Text>
            </View>

            <BodyText text={project.desc || 'No description added.'} />
            <BodyText text={`Target: ${project.date || 'No target date'}`} muted size={12} />

            <View style={{ gap: 6 }}>
              <View style={[styles.barTrack, { backgroundColor: t.border }]}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${projectDetailProgress.percent}%`, backgroundColor: t.accent },
                  ]}
                />
              </View>
              <BodyText text={`${projectDetailProgress.percent}% progress`} strong />
            </View>

            <View style={{ gap: 8 }}>
              <Text
                allowFontScaling
                style={[
                  styles.sectionLabel,
                  { color: t.muted, fontSize: 11 * scale, fontFamily: TYPOGRAPHY.bodyBold },
                ]}
              >
                Milestones
              </Text>
              {(project.milestones ?? []).length ? (
                <View style={{ gap: 6 }}>
                  {(project.milestones ?? []).map((step) => (
                    <Pressable
                      key={step.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={step.text}
                      accessibilityState={{ checked: step.done }}
                      onPress={() => toggleMilestone(step.id, !step.done)}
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
                <BodyText text="No milestones for this project." muted size={12} />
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
              {(project.timeline ?? []).length ? (
                (project.timeline ?? []).map((item, index) => (
                  <BodyText
                    key={`${item.date}-${index}`}
                    text={`${new Date(item.date).toLocaleDateString()} · ${item.text}`}
                    muted
                    size={12}
                  />
                ))
              ) : (
                <BodyText text="Project created" muted size={12} />
              )}
            </View>

            <SelectField
              label="Project status"
              value={project.status}
              options={[...PROJECT_STATUSES]}
              onChange={changeProjectStatus}
            />

            <View style={styles.goalActions}>
              <ActionButton
                label="Edit project details"
                variant="secondary"
                onPress={() => {
                  setProjectDetailOpen(false);
                  openProjectForm(project);
                }}
              />
              <ActionButton
                label="Delete project"
                variant="danger"
                onPress={() => deleteProject(project)}
              />
            </View>
          </View>
        ) : null}
      </Sheet>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    padding: 4,
    borderWidth: 1,
    borderRadius: RADII.pill,
  },
  segmentBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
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

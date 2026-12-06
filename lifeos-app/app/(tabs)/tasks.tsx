import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  ChoiceField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  Sheet,
  TextButton,
} from '../../src/components/NativeUI';
import { dayKey, addDays } from '../../src/core/date-utils';
import { filterTasks, taskBucketCounts, type TaskBucket } from '../../src/core/task-utils';
import { validateTaskInput } from '../../src/core/entry-validation';
import { createRecordId } from '../../src/core/sync-core';
import type { Task, TaskDate, Priority } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';

const VIEWS: TaskBucket[] = ['today', 'upcoming', 'overdue', 'completed', 'none'];
const taskViewLabel = (view: TaskBucket, count: number) =>
  `${view === 'none' ? 'No Date' : `${view.charAt(0).toUpperCase()}${view.slice(1)}`} · ${count}`;

function formatStoredDate(value: string, format: 'dmy' | 'mdy' | 'iso'): string {
  if (format === 'iso') return value;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return format === 'mdy'
    ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function TasksScreen() {
  const tasks = useLifeOSStore((state) => state.workspace.tasks);
  const dateFormat = useLifeOSStore((state) => state.preferences.dateFormat);
  const params = useLocalSearchParams<{ q?: string; quickAdd?: string }>();
  const router = useRouter();
  const [view, setView] = useState<TaskBucket>('today');
  const query = typeof params.q === 'string' ? params.q : '';
  const [priority, setPriority] = useState('All');
  const [editing, setEditing] = useState<Task | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dateMode, setDateMode] = useState<TaskDate>('today');
  const [due, setDue] = useState('');
  const [taskPriority, setTaskPriority] = useState<Priority>('Medium');
  const [category, setCategory] = useState('Study');
  const [estimate, setEstimate] = useState('');
  const today = dayKey();
  const counts = useMemo(() => taskBucketCounts(tasks, today), [tasks, today]);
  const visible = useMemo(
    () => filterTasks(tasks, today, view, query, priority),
    [tasks, today, view, query, priority],
  );

  const openForm = useCallback(
    (task?: Task) => {
      setEditing(task ?? null);
      setTitle(task?.title ?? '');
      setDateMode(task?.date ?? 'today');
      setDue(task?.due ?? '');
      setTaskPriority(task?.priority ?? 'Medium');
      setCategory(task?.category ?? 'Study');
      setEstimate(task?.estimate ? String(task.estimate) : '');
      setOpen(true);
    },
    [setEditing, setTitle, setDateMode, setDue, setTaskPriority, setCategory, setEstimate, setOpen],
  );
  useEffect(() => {
    if (params.quickAdd !== 'task') return;
    const handle = setTimeout(() => {
      openForm();
      router.setParams({ quickAdd: undefined });
    }, 0);
    return () => clearTimeout(handle);
  }, [params.quickAdd, openForm, router]);

  const saveTask = () => {
    const result = validateTaskInput(
      title,
      dateMode,
      due,
      estimate,
      today,
      dayKey(addDays(1)),
      Boolean(editing),
    );
    if (!result.ok) {
      Alert.alert('Check task', result.error);
      return;
    }
    const { title: name, date: finalDate, due: finalDue, estimate: minutes } = result.value;
    void workspaceSync.updateWorkspace((workspace) => {
      const data = {
        title: name,
        date: finalDate,
        due: finalDue,
        priority: taskPriority,
        category,
        estimate: minutes,
      };
      if (editing) {
        const existing = workspace.tasks.find((item) => item.id === editing.id);
        if (existing) Object.assign(existing, data);
      } else workspace.tasks.unshift({ id: createRecordId(), ...data, status: 'todo' });
    });
    setOpen(false);
  };
  const toggleTask = (task: Task) =>
    void workspaceSync.updateWorkspace((w) => {
      const item = w.tasks.find((row) => row.id === task.id);
      if (item) item.status = item.status === 'done' ? 'todo' : 'done';
    });
  const removeTask = (task: Task) =>
    Alert.alert('Delete task', 'Delete this task from your workspace?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          void workspaceSync.updateWorkspace((w) => {
            w.tasks = w.tasks.filter((item) => item.id !== task.id);
          }),
      },
    ]);

  return (
    <ScreenSurface
      title="Tasks"
      subtitle="Plan and review everything on your task list."
      right={<ActionButton label="+ Add task" onPress={() => openForm()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric label="Today" value={String(counts.today)} />
        <Metric label="Upcoming" value={String(counts.upcoming)} />
        <Metric label="Overdue" value={String(counts.overdue)} />
        <Metric label="Completed" value={String(counts.completed)} />
      </View>
      <Panel title="Task views">
        <ChoiceField
          value={taskViewLabel(view, counts[view])}
          options={VIEWS.map((key) => taskViewLabel(key, counts[key]))}
          onChange={(value) =>
            setView(
              VIEWS.find((key) => taskViewLabel(key, counts[key]) === String(value)) ?? 'today',
            )
          }
        />
        <Field
          label="Search tasks"
          value={query}
          onChangeText={(value) => router.setParams({ q: value })}
          placeholder="Search title or category"
        />
        <ChoiceField
          label="Priority"
          value={priority}
          options={['All', 'High', 'Medium', 'Low']}
          onChange={(value) => setPriority(String(value))}
        />
      </Panel>
      <Panel
        title={`${view === 'none' ? 'No Date' : `${view.charAt(0).toUpperCase()}${view.slice(1)}`} tasks`}
      >
        {visible.length ? (
          visible.map((task) => (
            <RecordRow
              key={task.id}
              title={task.title}
              subtitle={[
                `${task.priority} priority`,
                task.category,
                task.due ? `Due ${formatStoredDate(task.due, dateFormat)}` : 'No due date',
                task.estimate ? `${task.estimate} min` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              right={
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <TextButton
                    label={task.status === 'done' ? 'Reopen' : 'Complete'}
                    onPress={() => toggleTask(task)}
                  />
                  <TextButton label="Edit" onPress={() => openForm(task)} />
                  <TextButton label="Delete" danger onPress={() => removeTask(task)} />
                </View>
              }
            />
          ))
        ) : (
          <EmptyState
            text={
              query
                ? 'No tasks match this search and filter.'
                : 'No tasks in this view. Add a task to get started.'
            }
          />
        )}
      </Panel>
      <Sheet
        visible={open}
        title={editing ? 'Edit task' : 'New task'}
        onClose={() => setOpen(false)}
        onSave={saveTask}
      >
        <Field label="Task" value={title} onChangeText={setTitle} placeholder="What needs doing?" />
        <ChoiceField
          label="When?"
          value={dateMode}
          options={['today', 'tomorrow', 'later', 'none']}
          onChange={(value) => setDateMode(value as TaskDate)}
        />
        {dateMode === 'later' ? (
          <Field
            label="Due date (YYYY-MM-DD)"
            value={due}
            onChangeText={setDue}
            placeholder="2026-12-10"
          />
        ) : null}
        <ChoiceField
          label="Priority"
          value={taskPriority}
          options={['High', 'Medium', 'Low']}
          onChange={(value) => setTaskPriority(value as Priority)}
        />
        <ChoiceField
          label="Category"
          value={category}
          options={['Study', 'Personal', 'Health', 'Work', 'Projects']}
          onChange={(value) => setCategory(String(value))}
        />
        <Field
          label="Estimate in minutes (optional)"
          value={estimate}
          onChangeText={setEstimate}
          keyboardType="numeric"
        />
      </Sheet>
    </ScreenSurface>
  );
}

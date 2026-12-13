import { useCallback, useEffect, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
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
import { validateTaskInput } from '../../src/core/entry-validation';
import { createRecordId } from '../../src/core/sync-core';
import { filterTasks, type TaskBucket } from '../../src/core/task-utils';
import type { Priority, Task, TaskDate } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { RADII, TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const VIEWS: { key: TaskBucket; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'completed', label: 'Completed' },
  { key: 'none', label: 'No Date' },
];

const WHEN_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'later', label: 'Pick a date…' },
  { value: 'none', label: 'No date' },
];

const CATEGORY_OPTIONS = ['Study', 'Personal', 'Health', 'Work', 'Projects'];
const PRIORITY_OPTIONS: Priority[] = ['High', 'Medium', 'Low'];

function formatDueDate(value: string, format: 'dmy' | 'mdy' | 'iso'): string {
  if (format === 'iso') return value;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return format === 'mdy'
    ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function TasksScreen() {
  const tasks = useLifeOSStore((state) => state.workspace.tasks);
  const dateFormat = useLifeOSStore((state) => state.preferences.dateFormat);
  const theme = useThemeTokens();
  const params = useLocalSearchParams<{ q?: string; quickAdd?: string }>();
  const router = useRouter();
  const [view, setView] = useState<TaskBucket>('today');
  const query = typeof params.q === 'string' ? params.q : '';
  const [editing, setEditing] = useState<Task | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dateMode, setDateMode] = useState<TaskDate>('today');
  const [due, setDue] = useState('');
  const [taskPriority, setTaskPriority] = useState<Priority>('Medium');
  const [category, setCategory] = useState('Study');
  const [estimate, setEstimate] = useState('');
  const today = dayKey();
  const visible = useMemo(
    () => filterTasks(tasks, today, view, query, 'All'),
    [tasks, today, view, query],
  );
  const viewLabel = VIEWS.find((item) => item.key === view)?.label ?? '';

  const openForm = useCallback((task?: Task) => {
    setEditing(task ?? null);
    setTitle(task?.title ?? '');
    setDateMode(task?.date ?? 'today');
    setDue(task?.due ?? '');
    setTaskPriority(task?.priority ?? 'Medium');
    setCategory(task?.category ?? 'Study');
    setEstimate(task?.estimate ? String(task.estimate) : '');
    setOpen(true);
  }, []);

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

  const removeTask = (task: Task) => {
    const snapshot = JSON.parse(JSON.stringify(task)) as Task;
    void workspaceSync.updateWorkspace((w) => {
      w.tasks = w.tasks.filter((item) => item.id !== snapshot.id);
    });
    useLifeOSStore.getState().showToast(`Deleted “${snapshot.title}”.`, () => {
      void workspaceSync.updateWorkspace((w) => {
        if (!w.tasks.some((item) => item.id === snapshot.id)) w.tasks.push(snapshot);
      });
    });
  };

  const emptyMessage = query.trim()
    ? 'No tasks match this search.'
    : view === 'overdue'
      ? 'No Overdue tasks right now.'
      : `No ${viewLabel} tasks.`;

  return (
    <ScreenSurface
      title="Tasks"
      titleSize={34}
      subtitle="A flexible list, not a rigid schedule."
      right={<ActionButton label="+ New task" onPress={() => openForm()} />}
    >
      <View style={styles.toolbar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.segmented,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {VIEWS.map((item) => {
            const active = view === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                onPress={() => setView(item.key)}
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
        </ScrollView>
        <TextInput
          allowFontScaling
          accessibilityLabel="Search tasks"
          placeholder="Search tasks…"
          placeholderTextColor={theme.muted}
          value={query}
          onChangeText={(value) => router.setParams({ q: value })}
          style={[
            styles.searchInput,
            {
              color: theme.text,
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}
        />
      </View>

      <Panel>
        {visible.length ? (
          visible.map((task, index) => {
            const done = task.status === 'done';
            const meta = [
              task.category,
              task.due ? `Due ${formatDueDate(task.due, dateFormat)}` : '',
              task.estimate ? `⏱ ${task.estimate}m` : '',
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <View
                key={task.id}
                style={[
                  styles.row,
                  index < visible.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Complete ${task.title}`}
                  accessibilityState={{ checked: done }}
                  onPress={() => toggleTask(task)}
                  style={styles.checkTouch}
                >
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: done ? theme.accent : theme.borderStrong,
                        backgroundColor: done ? theme.accent : 'transparent',
                      },
                    ]}
                  >
                    {done ? <Feather name="check" size={13} color="#fff" /> : null}
                  </View>
                </Pressable>
                <View style={styles.rowMain}>
                  <Text
                    allowFontScaling
                    style={[
                      styles.rowTitle,
                      { color: done ? theme.muted : theme.text },
                      done && styles.rowTitleDone,
                    ]}
                  >
                    {task.title}
                  </Text>
                  {meta ? (
                    <Text allowFontScaling style={[styles.rowMeta, { color: theme.muted }]}>
                      {meta}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.rowActions}>
                  <TextButton label="Edit" onPress={() => openForm(task)} />
                  <TextButton label="Delete" danger onPress={() => removeTask(task)} />
                </View>
              </View>
            );
          })
        ) : (
          <EmptyState text={emptyMessage} />
        )}
      </Panel>

      <Sheet
        visible={open}
        title={editing ? 'Edit task' : 'New task'}
        onClose={() => setOpen(false)}
        onSave={saveTask}
      >
        <Field label="Task" value={title} onChangeText={setTitle} placeholder="What needs doing?" />
        <SelectField
          label="When?"
          value={dateMode}
          options={WHEN_OPTIONS}
          onChange={(value) => setDateMode(value as TaskDate)}
        />
        {dateMode === 'later' ? (
          <DatePickerField label="Due date" value={due} onChange={setDue} />
        ) : null}
        <SelectField
          label="Priority"
          value={taskPriority}
          options={PRIORITY_OPTIONS}
          onChange={(value) => setTaskPriority(value as Priority)}
        />
        <SelectField
          label="Category"
          value={category}
          options={CATEGORY_OPTIONS}
          onChange={setCategory}
        />
        <Field
          label="Estimate in minutes (optional)"
          value={estimate}
          onChangeText={setEstimate}
          placeholder="e.g. 30"
          keyboardType="numeric"
        />
      </Sheet>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    gap: 10,
  },
  segmented: {
    flexDirection: 'row',
    alignItems: 'center',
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
  searchInput: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADII.medium,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 14,
    fontFamily: TYPOGRAPHY.body,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    minHeight: 52,
  },
  checkTouch: {
    width: 36,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rowTitle: {
    fontSize: 14.5,
    fontFamily: TYPOGRAPHY.bodySemibold,
  },
  rowTitleDone: {
    textDecorationLine: 'line-through',
    opacity: 0.72,
  },
  rowMeta: {
    fontSize: 12,
    fontFamily: TYPOGRAPHY.body,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
});

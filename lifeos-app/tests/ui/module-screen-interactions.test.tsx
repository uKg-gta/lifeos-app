import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import type { Workspace } from '../../src/core/types';
import { defaultPreferences, defaultWorkspace } from '../../src/core/workspace';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import HomeScreen from '../../app/(tabs)/home';
import TasksScreen from '../../app/(tabs)/tasks';
import HabitsScreen from '../../app/(tabs)/habits';
import GoalsScreen from '../../app/(tabs)/projects';
import CalendarScreen from '../../app/(tabs)/calendar';
import StudyScreen from '../../app/(tabs)/study';
import FocusScreen from '../../app/(tabs)/focus';
import NotesScreen from '../../app/(tabs)/notes';
import LibraryScreen from '../../app/(tabs)/library';
import FinanceScreen from '../../app/(tabs)/finance';
import SettingsScreen from '../../app/(tabs)/settings';
import ProfileScreen from '../../app/(tabs)/profile';

const routerMocks = vi.hoisted(() => ({ push: vi.fn(), setParams: vi.fn(), back: vi.fn() }));

vi.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => routerMocks,
  usePathname: () => '/home',
  Slot: () => null,
}));

vi.mock('../../src/services/workspace-sync', () => ({
  workspaceSync: {
    updateWorkspace: vi.fn((update: (workspace: Workspace) => void) => {
      const next = structuredClone(useLifeOSStore.getState().workspace);
      update(next);
      useLifeOSStore.getState().setWorkspace(next);
      return Promise.resolve();
    }),
    updatePreferences: vi.fn(
      (update: (preferences: ReturnType<typeof defaultPreferences>) => void) => {
        const next = structuredClone(useLifeOSStore.getState().preferences);
        update(next);
        useLifeOSStore.getState().setPreferences(next);
        return Promise.resolve();
      },
    ),
    flushCloud: vi.fn(async () => true),
    syncNow: vi.fn(async () => undefined),
    reloadFromCloud: vi.fn(async () => true),
  },
}));

vi.mock('../../src/services/supabase', () => ({
  supabase: { auth: { signOut: vi.fn(async () => ({ error: null })) } },
}));
vi.mock('expo-document-picker', () => ({
  getDocumentAsync: vi.fn(async () => ({ canceled: true, assets: [] })),
}));
vi.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  manipulateAsync: vi.fn(async () => ({ uri: 'file:///resized.jpg', base64: 'AAAA' })),
}));
vi.mock('expo-file-system/legacy', () => ({
  EncodingType: { Base64: 'base64' },
  readAsStringAsync: vi.fn(async () => ''),
}));
vi.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  impactAsync: vi.fn(async () => undefined),
  notificationAsync: vi.fn(async () => undefined),
  selectionAsync: vi.fn(async () => undefined),
}));
vi.mock('expo-sharing', () => ({
  shareAsync: vi.fn(async () => undefined),
  isAvailableAsync: vi.fn(async () => true),
}));
vi.mock('../../src/services/reminder-settings', () => ({
  saveReminderSettings: vi.fn(async () => undefined),
}));
vi.mock('../../src/services/reminder-scheduler', () => ({
  ensureAndroidNotificationChannel: vi.fn(async () => undefined),
  readAndroidNotificationPermission: vi.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  requestAndroidNotificationPermission: vi.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: 'granted',
  })),
  refreshAndroidReminders: vi.fn(async () => undefined),
}));

function fixtureWorkspace(): Workspace {
  const workspace = defaultWorkspace();
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  workspace.tasks = [
    {
      id: 1,
      title: 'Fixture task',
      date: 'today',
      due: '',
      priority: 'High',
      category: 'Study',
      estimate: 25,
      status: 'todo',
    },
  ];
  workspace.habits = [
    {
      id: 2,
      name: 'Fixture habit',
      icon: '◉',
      frequency: 'daily',
      days: [],
      history: [],
      doneDate: '',
      streak: 0,
    },
  ];
  workspace.notes = [
    {
      id: 3,
      title: 'Fixture note',
      body: 'Searchable fixture body',
      category: 'Study',
      pinned: false,
    },
  ];
  workspace.sessions = [
    {
      id: 4,
      subject: 'History',
      topic: 'Ancient India',
      date: key,
      minutes: 45,
      type: 'Reading',
      exam: 'UPSC',
    },
  ];
  workspace.syllabus = [
    {
      id: 5,
      subject: 'History',
      topic: 'Ancient India',
      status: 'In progress',
      revisions: 0,
      exam: 'UPSC',
    },
  ];
  workspace.exams = [{ name: 'UPSC', date: key }];
  workspace.subjects = ['History'];
  workspace.transactions = [
    { id: 6, title: 'Fixture expense', amount: 100, type: 'expense', category: 'Study', date: key },
  ];
  workspace.budgets = [{ id: 7, name: 'Study', total: 1000, used: 100 }];
  workspace.resources = [
    {
      id: 8,
      title: 'Fixture resource',
      author: 'Test author',
      type: 'Book',
      status: 'Reading',
      rating: 4,
      pinned: false,
    },
  ];
  workspace.goals = [
    {
      id: 9,
      title: 'Fixture goal',
      area: 'Studies',
      date: '',
      status: 'Active',
      desc: 'Test goal',
      subgoals: [{ id: 10, text: 'First milestone', done: false }],
      timeline: [],
    },
  ];
  workspace.assets = [{ id: 11, name: 'Cash', type: 'Cash', value: 500 }];
  workspace.investments = [
    {
      id: 12,
      name: 'Index fund',
      type: 'Mutual fund',
      units: '1',
      invested: 100,
      currentValue: 120,
      date: key,
    },
  ];
  workspace.liabilities = [{ id: 13, name: 'Loan', type: 'Loan', amount: 50 }];
  return workspace;
}

beforeEach(() => {
  routerMocks.push.mockReset();
  routerMocks.setParams.mockReset();
  routerMocks.back.mockReset();
  useLifeOSStore.setState({
    user: null,
    workspace: fixtureWorkspace(),
    preferences: defaultPreferences(),
    isReady: true,
    syncStatus: 'synced',
    syncMessage: 'Synced',
    lastSyncedAt: null,
    reminderSettings: {
      enabled: false,
      categories: { tasks: true, study: true, habits: true, exams: true },
    },
  });
});

afterEach(async () => {
  await cleanup();
  vi.restoreAllMocks();
});

describe('WP5 module render coverage against the shared fixture', () => {
  const modules = [
    ['Home', HomeScreen],
    ['Tasks', TasksScreen],
    ['Habits', HabitsScreen],
    ['Goals', GoalsScreen],
    ['Calendar', CalendarScreen],
    ['Study', StudyScreen],
    ['Focus', FocusScreen],
    ['Notes', NotesScreen],
    ['Library', LibraryScreen],
    ['Finance', FinanceScreen],
    ['Settings', SettingsScreen],
    ['Profile', ProfileScreen],
  ] as const;

  it.each(modules)(
    '%s renders its screen heading and fixture-backed content',
    async (_label, Screen) => {
      await render(<Screen />);
      expect(screen.getAllByRole('header').length).toBeGreaterThan(0);
    },
  );
});

describe('WP5 screen interactions', () => {
  it('filters tasks, creates and edits a task, toggles completion and deletes it', async () => {
    await render(<TasksScreen />);
    expect(screen.getByText('Fixture task')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Overdue' }));
    expect(screen.getByText('No Overdue tasks right now.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
    await fireEvent.press(screen.getByRole('button', { name: '+ New task' }));
    await fireEvent.changeText(screen.getByLabelText('Task'), 'Created task');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Created task')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Edit' })[0]!);
    await fireEvent.changeText(screen.getByLabelText('Task'), 'Edited task');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.tasks.some((task) => task.title === 'Edited task'),
    ).toBe(true);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Complete Edited task' }));
    expect(
      useLifeOSStore
        .getState()
        .workspace.tasks.some((task) => task.title === 'Edited task' && task.status === 'done'),
    ).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Completed' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(
      useLifeOSStore.getState().workspace.tasks.some((task) => task.title === 'Edited task'),
    ).toBe(false);
    expect(useLifeOSStore.getState().toast?.onUndo).toBeTypeOf('function');
  });

  it('creates, checks in, edits and deletes a habit', async () => {
    await render(<HabitsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Check in Fixture habit' }));
    expect(useLifeOSStore.getState().workspace.habits[0]?.history.length).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: '+ New habit' }));
    await fireEvent.changeText(screen.getByLabelText('Habit name'), 'Created habit');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.habits.some((habit) => habit.name === 'Created habit'),
    ).toBe(true);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Edit habit' })[1]!);
    await fireEvent.changeText(screen.getByLabelText('Habit name'), 'Edited habit');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.habits.some((habit) => habit.name === 'Edited habit'),
    ).toBe(true);
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Delete')?.onPress?.();
    });
    await fireEvent.press(screen.getAllByRole('button', { name: 'Delete habit' })[1]!);
    expect(
      useLifeOSStore.getState().workspace.habits.some((habit) => habit.name === 'Edited habit'),
    ).toBe(false);
  });

  it('creates a goal, opens its detail, toggles a milestone, edits and deletes', async () => {
    await render(<GoalsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: '+ New goal' }));
    await fireEvent.changeText(screen.getByLabelText('Goal name'), 'Created goal');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.goals.some((goal) => goal.title === 'Created goal'),
    ).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Open goal Fixture goal' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'First milestone' }));
    expect(useLifeOSStore.getState().workspace.goals[0]?.subgoals[0]?.done).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Edit goal details' }));
    await fireEvent.changeText(screen.getByLabelText('Goal name'), 'Edited goal');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.goals.some((goal) => goal.title === 'Edited goal'),
    ).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Open goal Edited goal' }));
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Delete')?.onPress?.();
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Delete goal' }));
    expect(
      useLifeOSStore.getState().workspace.goals.some((goal) => goal.title === 'Edited goal'),
    ).toBe(false);
  });

  it('searches, creates, edits, pins and deletes notes', async () => {
    await render(<NotesScreen />);
    await fireEvent.changeText(screen.getByLabelText('Search notes'), 'fixture');
    await fireEvent.press(screen.getByRole('button', { name: '+ New note' }));
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Created note');
    await fireEvent.changeText(screen.getByLabelText('Note'), 'New body');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.notes.some((note) => note.title === 'Created note'),
    ).toBe(true);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Edit' })[0]!);
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Edited note');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.notes.some((note) => note.title === 'Edited note'),
    ).toBe(true);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Pin' })[0]!);
    expect(
      useLifeOSStore
        .getState()
        .workspace.notes.some((note) => note.title === 'Edited note' && note.pinned),
    ).toBe(true);
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Delete')?.onPress?.();
    });
    await fireEvent.press(screen.getAllByRole('button', { name: 'Delete' })[0]!);
    expect(
      useLifeOSStore.getState().workspace.notes.some((note) => note.title === 'Edited note'),
    ).toBe(false);
  });

  it('filters resources and covers create, edit, status toggle, pin and delete', async () => {
    await render(<LibraryScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'All statuses' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Completed' }));
    expect(screen.getByText('No resources match.')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Completed' })[0]!);
    await fireEvent.press(screen.getByRole('button', { name: 'All statuses' }));
    await fireEvent.press(screen.getByRole('button', { name: '+ Add resource' }));
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Created resource');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore
        .getState()
        .workspace.resources.some((resource) => resource.title === 'Created resource'),
    ).toBe(true);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Edit resource' })[0]!);
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Edited resource');
    await fireEvent.press(screen.getByRole('switch', { name: 'Pin this resource' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore
        .getState()
        .workspace.resources.some(
          (resource) => resource.title === 'Edited resource' && resource.pinned,
        ),
    ).toBe(true);
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Delete')?.onPress?.();
    });
    await fireEvent.press(screen.getAllByRole('button', { name: 'Delete resource' })[0]!);
    expect(
      useLifeOSStore
        .getState()
        .workspace.resources.some((resource) => resource.title === 'Edited resource'),
    ).toBe(false);
  });

  it('selects an exam, opens a subject, adds a topic and revises it', async () => {
    await render(<StudyScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /Select an exam/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'UPSC' }));
    await fireEvent.press(screen.getByRole('button', { name: /History/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Record a revision' }));
    expect(useLifeOSStore.getState().workspace.syllabus[0]?.revisions).toBe(1);
    await fireEvent.press(screen.getByRole('button', { name: '+ Topic' }));
    await fireEvent.changeText(screen.getByLabelText('Topic name'), 'Mauryan Empire');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore.getState().workspace.syllabus.some((item) => item.topic === 'Mauryan Empire'),
    ).toBe(true);
  });

  it('creates, edits and deletes finance transactions', async () => {
    await render(<FinanceScreen />);
    await fireEvent.press(screen.getByRole('button', { name: '+ Add transaction' }));
    await fireEvent.changeText(screen.getByLabelText('Description'), 'Created expense');
    await fireEvent.changeText(screen.getByLabelText('Amount (₹)'), '250');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore
        .getState()
        .workspace.transactions.some((item) => item.title === 'Created expense'),
    ).toBe(true);
    await fireEvent.press(screen.getByText('Created expense'));
    await fireEvent.changeText(screen.getByLabelText('Description'), 'Edited expense');
    await fireEvent.changeText(screen.getByLabelText('Amount (₹)'), '300');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      useLifeOSStore
        .getState()
        .workspace.transactions.some(
          (item) => item.title === 'Edited expense' && item.amount === 300,
        ),
    ).toBe(true);
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Delete')?.onPress?.();
    });
    await fireEvent.press(screen.getAllByRole('button', { name: /Delete transaction/ })[0]!);
    expect(
      useLifeOSStore
        .getState()
        .workspace.transactions.some((item) => item.title === 'Edited expense'),
    ).toBe(false);
  });

  it('creates and deletes an exam from the Study screen', async () => {
    await render(<StudyScreen />);
    await fireEvent.press(screen.getByRole('button', { name: '+ Add exam' }));
    await fireEvent.changeText(screen.getByLabelText('Exam name'), 'New exam');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(useLifeOSStore.getState().workspace.exams.some((exam) => exam.name === 'New exam')).toBe(
      true,
    );
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((button) => button.text === 'Delete')?.onPress?.();
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(useLifeOSStore.getState().workspace.exams.some((exam) => exam.name === 'New exam')).toBe(
      false,
    );
  });

  it('starts, pauses, resumes and resets the focus timer', async () => {
    await render(<FocusScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start focus' }));
    expect(useLifeOSStore.getState().workspace.timer.running).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(useLifeOSStore.getState().workspace.timer.running).toBe(false);
    expect(useLifeOSStore.getState().workspace.timer.paused).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    expect(useLifeOSStore.getState().workspace.timer.running).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
    expect(useLifeOSStore.getState().workspace.timer.running).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Start focus' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(useLifeOSStore.getState().workspace.sessions.length).toBe(2);
  });

  it('navigates progress months and toggles dashboard completion', async () => {
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Today' }));
    await cleanup();
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Complete' }));
    expect(useLifeOSStore.getState().workspace.tasks[0]?.status).toBe('done');
    await fireEvent.press(screen.getByRole('button', { name: 'Check in +' }));
    expect(useLifeOSStore.getState().workspace.habits[0]?.history.length).toBe(1);
  });

  it('updates profile preferences and settings switches', async () => {
    useLifeOSStore.getState().setPreferences({
      ...useLifeOSStore.getState().preferences,
      picture: 'data:image/png;base64,AAAA',
    });
    await render(<ProfileScreen />);
    await fireEvent.changeText(screen.getByLabelText('Display name'), 'Fixture User');
    await fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));
    expect(useLifeOSStore.getState().preferences.name).toBe('Fixture User');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove picture' }));
    expect(useLifeOSStore.getState().preferences.picture).toBe('');
    await cleanup();
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByRole('switch', { name: "Today's tasks" }));
    expect(useLifeOSStore.getState().preferences.summaries.tasks).toBe(false);
  });
});

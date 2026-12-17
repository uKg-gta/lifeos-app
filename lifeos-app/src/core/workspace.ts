import { createRecordId } from './sync-core';
import type {
  AccentName,
  Asset,
  Budget,
  Exam,
  FocusTimer,
  Goal,
  Habit,
  Investment,
  Liability,
  Note,
  Preferences,
  ProjectRecord,
  Resource,
  Routine,
  RoutineStep,
  StudySession,
  SyllabusItem,
  Task,
  Transaction,
  Workspace,
} from './types';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const SUPPORTED_ACCENTS: AccentName[] = [
  'gold',
  'green',
  'orange',
  'grey',
  'royal-blue',
  'rose-pink',
  'crimson-red',
  'teal',
];
const LEGACY_ACCENTS: Record<string, AccentName> = {
  amber: 'gold',
  coral: 'orange',
  slate: 'grey',
  blue: 'gold',
  violet: 'green',
};

const numberValue = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const stringValue = (value: unknown, fallback = '', maxLength = 500): string => {
  if (typeof value === 'string') return value.slice(0, maxLength);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
};
const objectRows = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          item !== null && typeof item === 'object' && !Array.isArray(item),
      )
    : [];
const validPicture = (value: unknown): string =>
  typeof value === 'string' &&
  value.length < 400000 &&
  /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)
    ? value
    : '';
const validDay = (value: unknown): value is string =>
  typeof value === 'string' && DAY_KEY.test(value);
const pick = <T extends string>(value: unknown, choices: readonly T[], fallback: T): T =>
  choices.includes(value as T) ? (value as T) : fallback;
const syncStamp = (value: Record<string, unknown>): number => numberValue(value._lifeosUpdatedAt);
const optionalExam = (value: unknown): string | undefined =>
  value == null ? undefined : stringValue(value, '', 80);

function withIds<T extends { id: number }>(
  rows: Record<string, unknown>[],
  make: (row: Record<string, unknown>, id: number) => T,
): T[] {
  const seen = new Set<number>();
  return rows.map((row) => {
    const rawNumber = Number(row.id);
    const valid =
      row.id != null &&
      row.id !== '' &&
      Number.isSafeInteger(rawNumber) &&
      rawNumber >= 0 &&
      !seen.has(rawNumber);
    let id = valid ? rawNumber : createRecordId();
    while (seen.has(id)) id = createRecordId();
    seen.add(id);
    return make({ ...row }, id);
  });
}

function normalizeStepRows(value: unknown): RoutineStep[] {
  return withIds(objectRows(value), (row, id) => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    text: stringValue(row.text, '', 200),
    done: row.done === true,
  }));
}

export function defaultWorkspace(): Workspace {
  const timer: FocusTimer = {
    mode: 'countdown',
    duration: 1500,
    remaining: 1500,
    running: false,
    startedAt: null,
    paused: false,
  };
  return {
    tasks: [],
    habits: [],
    routines: [],
    notes: [],
    sessions: [],
    syllabus: [],
    transactions: [],
    budgets: [],
    resources: [],
    goals: [],
    projects: [],
    investments: [],
    assets: [],
    liabilities: [],
    exams: [],
    subjects: [],
    studyToday: 0,
    studyWeek: 0,
    timer,
    _lifeosSync: { tombstones: {}, preferenceStamps: {}, scalarStamps: {}, workspaceStamp: 0 },
  };
}

export function defaultPreferences(): Preferences {
  return {
    theme: 'dark',
    accent: 'gold',
    accentVersion: 2,
    density: 'comfortable',
    font: 'default',
    name: '',
    motto: '',
    avatar: '',
    picture: '',
    hiddenModules: [],
    summaries: { tasks: true, study: true, habits: true, expenses: true },
    weekStart: 1,
    clock: '12',
    dateFormat: 'dmy',
    budgetResetDay: 1,
    studyTargetMins: 180,
    progressStartDate: '',
    sidebarCollapsed: false,
  };
}

export function normalizePreferences(value: unknown): Preferences {
  const input =
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const summaryInput =
    input.summaries !== null && typeof input.summaries === 'object'
      ? (input.summaries as Record<string, unknown>)
      : {};
  const defaultPrefs = defaultPreferences();
  const word = (wordValue: unknown, fallback: string): string =>
    typeof wordValue === 'string' && /^[a-z-]{1,20}$/.test(wordValue) ? wordValue : fallback;
  const savedAccent = LEGACY_ACCENTS[stringValue(input.accent)] ?? input.accent;
  const accent =
    input.accentVersion === 2 || SUPPORTED_ACCENTS.includes(savedAccent as AccentName)
      ? pick(savedAccent, SUPPORTED_ACCENTS, defaultPrefs.accent)
      : 'gold';
  const density = word(input.density, defaultPrefs.density);
  const font = word(input.font, defaultPrefs.font);
  const budgetResetCandidate = Math.round(Number(input.budgetResetDay));
  const studyTargetCandidate = Math.round(Number(input.studyTargetMins));
  return {
    ...input,
    theme: pick(input.theme, ['dark', 'light', 'system'] as const, defaultPrefs.theme),
    accent,
    accentVersion: 2,
    density: pick(density, ['compact', 'comfortable', 'spacious'] as const, defaultPrefs.density),
    font: pick(font, ['small', 'default', 'large'] as const, defaultPrefs.font),
    name: stringValue(input.name, '', 60),
    motto: stringValue(input.motto, '', 120),
    avatar: stringValue(input.avatar, defaultPrefs.avatar, 8),
    picture: validPicture(input.picture),
    hiddenModules: Array.isArray(input.hiddenModules)
      ? input.hiddenModules.filter(
          (item): item is string => typeof item === 'string' && /^[a-z]{1,20}$/.test(item),
        )
      : [],
    summaries: {
      ...summaryInput,
      tasks: summaryInput.tasks !== false,
      study: summaryInput.study !== false,
      habits: summaryInput.habits !== false,
      expenses: summaryInput.expenses !== false,
    },
    weekStart: 1,
    clock: pick(input.clock, ['12', '24'] as const, '12'),
    dateFormat: pick(input.dateFormat, ['dmy', 'mdy', 'iso'] as const, 'dmy'),
    budgetResetDay:
      Number.isInteger(budgetResetCandidate) &&
      budgetResetCandidate >= 1 &&
      budgetResetCandidate <= 28
        ? budgetResetCandidate
        : defaultPrefs.budgetResetDay,
    studyTargetMins:
      Number.isFinite(studyTargetCandidate) &&
      studyTargetCandidate >= 5 &&
      studyTargetCandidate <= 1440
        ? studyTargetCandidate
        : defaultPrefs.studyTargetMins,
    progressStartDate:
      typeof input.progressStartDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(input.progressStartDate)
        ? input.progressStartDate
        : '',
    sidebarCollapsed: input.sidebarCollapsed === true,
  };
}

export function mergePreferences(base: Preferences, over: unknown): Preferences {
  const incoming =
    over !== null && typeof over === 'object' ? (over as Record<string, unknown>) : {};
  return normalizePreferences({
    ...base,
    ...incoming,
    accentVersion: incoming.accentVersion,
    summaries: {
      ...base.summaries,
      ...(incoming.summaries as Record<string, unknown> | undefined),
    },
  });
}

export function normalizeWorkspace(value: unknown): Workspace {
  const input =
    value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const timerInput =
    input.timer !== null && typeof input.timer === 'object'
      ? (input.timer as Record<string, unknown>)
      : {};
  const startedAt = Number(timerInput.startedAt);
  const running =
    timerInput.running === true && timerInput.startedAt != null && Number.isFinite(startedAt);

  const tasks = withIds(objectRows(input.tasks), (row, id): Task => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    title: stringValue(row.title, 'Untitled', 140),
    date: pick(row.date, ['today', 'tomorrow', 'later', 'none'] as const, 'none'),
    due: validDay(row.due) ? row.due : '',
    priority: pick(row.priority, ['High', 'Medium', 'Low'] as const, 'Medium'),
    category: stringValue(row.category, 'Personal', 40),
    estimate: Math.max(0, Math.min(1440, numberValue(row.estimate))),
    status: row.status === 'done' ? 'done' : 'todo',
  }));
  const habits = withIds(objectRows(input.habits), (row, id): Habit => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    name: stringValue(row.name, 'Habit', 80),
    icon: stringValue(row.icon, '◉', 8),
    frequency: row.frequency === 'selected' ? 'selected' : 'daily',
    days: [
      ...new Set(
        (Array.isArray(row.days) ? row.days : [])
          .map(Number)
          .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6),
      ),
    ],
    history: (Array.isArray(row.history) ? row.history : []).filter(validDay),
    doneDate: validDay(row.doneDate) ? row.doneDate : '',
    streak: 0,
  }));
  const routines = withIds(objectRows(input.routines), (row, id): Routine => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    name: stringValue(row.name, 'Routine', 80),
    steps: normalizeStepRows(row.steps),
  }));
  const notes = withIds(objectRows(input.notes), (row, id): Note => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    title: stringValue(row.title, 'Untitled', 140),
    body: stringValue(row.body, '', 20000),
    category: stringValue(row.category, 'Personal', 40),
    pinned: row.pinned === true,
    url: stringValue(row.url, '', 2000) || undefined,
    fileUri: stringValue(row.fileUri, '', 2000) || undefined,
    fileName: stringValue(row.fileName, '', 260) || undefined,
    fileMime: stringValue(row.fileMime, '', 140) || undefined,
  }));
  const sessions = withIds(objectRows(input.sessions), (row, id): StudySession => {
    const exam = optionalExam(row.exam);
    return {
      ...row,
      id,
      _lifeosUpdatedAt: syncStamp(row),
      subject: stringValue(row.subject, '', 80),
      topic: stringValue(row.topic, '', 140),
      date: stringValue(row.date, '', 20),
      minutes: Math.max(0, numberValue(row.minutes)),
      type: stringValue(row.type, 'Study', 40),
      ...(exam === undefined ? {} : { exam }),
    };
  });
  const syllabus = withIds(objectRows(input.syllabus), (row, id): SyllabusItem => {
    const exam = optionalExam(row.exam);
    return {
      ...row,
      id,
      _lifeosUpdatedAt: syncStamp(row),
      subject: stringValue(row.subject, '', 80),
      topic: stringValue(row.topic, '', 140),
      status: pick(row.status, ['Not started', 'In progress', 'Completed'] as const, 'Not started'),
      revisions: Math.max(0, Math.round(numberValue(row.revisions))),
      ...(exam === undefined ? {} : { exam }),
    };
  });
  const transactions = withIds(objectRows(input.transactions), (row, id): Transaction => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    title: stringValue(row.title, '', 140),
    amount: Math.max(0, numberValue(row.amount)),
    type: row.type === 'income' ? 'income' : 'expense',
    category: stringValue(row.category, 'Other', 40),
    date: stringValue(row.date, '', 40),
  }));
  const budgets = objectRows(input.budgets)
    .map((row): Budget => ({
      ...row,
      _lifeosUpdatedAt: syncStamp(row),
      name: stringValue(row.name, '', 40),
      total: Math.max(0, numberValue(row.total)),
      used: Math.max(0, numberValue(row.used)),
    }))
    .filter((budget) => Boolean(budget.name));
  const resources = withIds(objectRows(input.resources), (row, id): Resource => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    title: stringValue(row.title, 'Untitled', 200),
    author: stringValue(row.author, '', 120),
    type: stringValue(row.type, 'Other', 40),
    status: pick(
      row.status,
      ['Want to Read', 'Not started', 'Reading', 'Completed'] as const,
      'Want to Read',
    ),
    rating:
      Number.isInteger(Number(row.rating)) && Number(row.rating) >= 1 && Number(row.rating) <= 5
        ? Number(row.rating)
        : null,
    pinned: row.pinned === true,
    url: stringValue(row.url, '', 2000) || undefined,
    fileUri: stringValue(row.fileUri, '', 2000) || undefined,
    fileName: stringValue(row.fileName, '', 260) || undefined,
    fileMime: stringValue(row.fileMime, '', 140) || undefined,
  }));
  const goals = withIds(objectRows(input.goals), (row, id): Goal => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    title: stringValue(row.title, 'Untitled', 140),
    area: stringValue(row.area, 'Personal Growth', 40),
    date: stringValue(row.date, '', 40),
    status: pick(
      row.status,
      ['Not started', 'Active', 'Ongoing', 'Completed'] as const,
      'Not started',
    ),
    desc: stringValue(row.desc, '', 5000),
    subgoals: normalizeStepRows(row.subgoals),
    timeline: objectRows(row.timeline).map((item) => ({
      ...item,
      date: stringValue(item.date, '', 40),
      text: stringValue(item.text, '', 300),
    })),
  }));
  const projects = withIds(objectRows(input.projects), (row, id): ProjectRecord => {
    const milestones = normalizeStepRows(row.milestones);
    const hasMilestones = milestones.length > 0;
    return {
      ...row,
      id,
      _lifeosUpdatedAt: syncStamp(row),
      title: stringValue(row.title, 'Untitled', 140),
      status: stringValue(row.status, 'Not started', 40),
      tasks: hasMilestones ? milestones.length : Math.max(0, numberValue(row.tasks)),
      done: hasMilestones
        ? milestones.filter((step) => step.done).length
        : Math.max(0, numberValue(row.done)),
      category: stringValue(row.category, '', 40),
      date: stringValue(row.date, '', 40),
      desc: stringValue(row.desc, '', 5000),
      milestones,
      timeline: objectRows(row.timeline).map((item) => ({
        ...item,
        date: stringValue(item.date, '', 40),
        text: stringValue(item.text, '', 300),
      })),
    };
  });
  const investments = withIds(objectRows(input.investments), (row, id): Investment => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    name: stringValue(row.name, 'Investment', 140),
    type: stringValue(row.type, 'Other', 40),
    units: stringValue(row.units, '', 40),
    invested: Math.max(0, numberValue(row.invested)),
    currentValue: Math.max(0, numberValue(row.currentValue)),
    date: stringValue(row.date, '', 20),
  }));
  const assets = withIds(objectRows(input.assets), (row, id): Asset => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    name: stringValue(row.name, 'Asset', 140),
    type: stringValue(row.type, 'Asset', 40),
    value: Math.max(0, numberValue(row.value)),
  }));
  const liabilities = withIds(objectRows(input.liabilities), (row, id): Liability => ({
    ...row,
    id,
    _lifeosUpdatedAt: syncStamp(row),
    name: stringValue(row.name, 'Liability', 140),
    type: stringValue(row.type, 'Liability', 40),
    amount: Math.max(0, numberValue(row.amount)),
  }));
  const exams = objectRows(input.exams)
    .map((row): Exam => ({
      ...row,
      _lifeosUpdatedAt: syncStamp(row),
      name: stringValue(row.name, '', 80),
      date: validDay(row.date) ? row.date : '',
    }))
    .filter((exam) => Boolean(exam.name));
  const subjects = (Array.isArray(input.subjects) ? input.subjects : [])
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.slice(0, 80));
  const rawMeta =
    input._lifeosSync !== null && typeof input._lifeosSync === 'object'
      ? (input._lifeosSync as Workspace['_lifeosSync'])
      : { tombstones: {}, preferenceStamps: {}, scalarStamps: {}, workspaceStamp: 0 };

  return {
    ...input,
    tasks,
    habits,
    routines,
    notes,
    sessions,
    syllabus,
    transactions,
    budgets,
    resources,
    goals,
    projects,
    investments,
    assets,
    liabilities,
    exams,
    subjects,
    studyToday: 0,
    studyWeek: 0,
    _lifeosSync: rawMeta,
    timer: {
      ...timerInput,
      mode: pick(timerInput.mode, ['countdown', 'stopwatch'] as const, 'countdown'),
      duration: Math.max(0, numberValue(timerInput.duration, 1500)),
      remaining: Math.max(0, numberValue(timerInput.remaining, 1500)),
      running,
      startedAt: running ? startedAt : null,
      paused: running ? false : timerInput.paused === true,
    },
  };
}

export type DateKey = `${number}-${string}-${string}`;
export type TaskDate = 'today' | 'tomorrow' | 'later' | 'none';
export type Priority = 'High' | 'Medium' | 'Low';
export type ThemePreference = 'dark' | 'light' | 'system';
export type AccentName =
  'gold' | 'green' | 'orange' | 'grey' | 'royal-blue' | 'rose-pink' | 'crimson-red' | 'teal';

export interface SyncRecord {
  id?: number | string;
  name?: string;
  _lifeosUpdatedAt?: number;
  [key: string]: unknown;
}

export interface Task extends SyncRecord {
  id: number;
  title: string;
  date: TaskDate;
  due: string;
  priority: Priority;
  category: string;
  estimate: number;
  status: 'done' | 'todo';
}

export interface Habit extends SyncRecord {
  id: number;
  name: string;
  icon: string;
  frequency: 'daily' | 'selected';
  days: number[];
  history: string[];
  doneDate: string;
  streak: number;
}

export interface RoutineStep extends SyncRecord {
  id: number;
  text: string;
  done: boolean;
}

export interface Routine extends SyncRecord {
  id: number;
  name: string;
  steps: RoutineStep[];
}

export interface Note extends SyncRecord {
  id: number;
  title: string;
  body: string;
  category: string;
  pinned: boolean;
  url?: string | undefined;
  fileUri?: string | undefined;
  fileName?: string | undefined;
  fileMime?: string | undefined;
}

export interface StudySession extends SyncRecord {
  id: number;
  subject: string;
  topic: string;
  date: string;
  minutes: number;
  type: string;
  exam?: string;
}

export interface SyllabusItem extends SyncRecord {
  id: number;
  subject: string;
  topic: string;
  status: 'Not started' | 'In progress' | 'Completed';
  revisions: number;
  exam?: string;
}

export interface Transaction extends SyncRecord {
  id: number;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
}

export interface Budget extends SyncRecord {
  name: string;
  total: number;
  used: number;
}

export interface Resource extends SyncRecord {
  id: number;
  title: string;
  author: string;
  type: string;
  status: 'Want to Read' | 'Not started' | 'Reading' | 'Completed';
  rating: number | null;
  pinned: boolean;
  url?: string | undefined;
  fileUri?: string | undefined;
  fileName?: string | undefined;
  fileMime?: string | undefined;
}

export type GoalStep = RoutineStep;

export interface GoalTimelineItem {
  date: string;
  text: string;
}

export interface Goal extends SyncRecord {
  id: number;
  title: string;
  area: string;
  date: string;
  status: 'Not started' | 'Active' | 'Ongoing' | 'Completed';
  desc: string;
  subgoals: GoalStep[];
  timeline: GoalTimelineItem[];
}

export interface ProjectRecord extends SyncRecord {
  id: number;
  title: string;
  status: string;
  tasks: number;
  done: number;
  category?: string;
  date?: string;
  desc?: string;
  milestones?: GoalStep[];
  timeline?: GoalTimelineItem[];
}

export interface Investment extends SyncRecord {
  id: number;
  name: string;
  type: string;
  units: string;
  invested: number;
  currentValue: number;
  date: string;
}

export interface Asset extends SyncRecord {
  id: number;
  name: string;
  type: string;
  value: number;
}

export interface Liability extends SyncRecord {
  id: number;
  name: string;
  type: string;
  amount: number;
}

export interface Exam extends SyncRecord {
  name: string;
  date: string;
}

export interface FocusTimer {
  mode: 'countdown' | 'stopwatch';
  duration: number;
  remaining: number;
  running: boolean;
  startedAt: number | null;
  paused: boolean;
  exam?: string;
  subject?: string;
  topic?: string;
  customActivity?: string;
}

export interface SyncMeta {
  tombstones: Record<string, Record<string, number>>;
  preferenceStamps: Record<string, number>;
  scalarStamps: Record<string, number>;
  workspaceStamp: number;
}

export type Workspace = {
  tasks: Task[];
  habits: Habit[];
  routines: Routine[];
  notes: Note[];
  sessions: StudySession[];
  syllabus: SyllabusItem[];
  transactions: Transaction[];
  budgets: Budget[];
  resources: Resource[];
  goals: Goal[];
  projects: ProjectRecord[];
  investments: Investment[];
  assets: Asset[];
  liabilities: Liability[];
  exams: Exam[];
  subjects: string[];
  studyToday: number;
  studyWeek: number;
  timer: FocusTimer;
  _lifeosSync: SyncMeta;
};

export interface DashboardSummaries {
  tasks: boolean;
  study: boolean;
  habits: boolean;
  expenses?: boolean | undefined;
}

export type Preferences = {
  theme: ThemePreference;
  accent: AccentName;
  accentVersion: 2;
  density: 'compact' | 'comfortable' | 'spacious';
  font: 'small' | 'default' | 'large';
  name: string;
  motto: string;
  avatar: string;
  picture: string;
  hiddenModules: string[];
  summaries: DashboardSummaries;
  weekStart: 1;
  clock: '12' | '24';
  dateFormat: 'dmy' | 'mdy' | 'iso';
  budgetResetDay: number;
  studyTargetMins: number;
  progressStartDate?: string;
  sidebarCollapsed: boolean;
};

export type WorkspaceSnapshot = {
  workspace: Workspace;
  preferences: Preferences;
};

export interface SaveResult {
  saved: boolean;
  newRevision: number | null;
}

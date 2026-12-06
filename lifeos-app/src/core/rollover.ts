import type { Workspace } from './types';
import { addDays, dayKey } from './date-utils';

export interface RolloverResult {
  workspace: Workspace;
  changed: boolean;
}

/** Refreshes legacy date fields while retaining overdue records on native. */
export function rolloverWorkspace(source: Workspace, now = new Date()): RolloverResult {
  const workspace = JSON.parse(JSON.stringify(source)) as Workspace;
  const today = dayKey(now);
  const tomorrow = dayKey(addDays(1, now));
  let changed = false;
  for (const task of workspace.tasks) {
    if (!task.due && (task.date === 'today' || task.date === 'tomorrow')) {
      task.due = task.date === 'today' ? today : tomorrow;
      changed = true;
    }
  }
  for (const session of workspace.sessions) {
    if (session.date === 'Today') {
      session.date = '';
      changed = true;
    }
  }
  const firstExam = workspace.exams[0]?.name;
  if (firstExam) {
    for (const topic of workspace.syllabus)
      if (topic.exam === undefined) {
        topic.exam = firstExam;
        changed = true;
      }
    for (const session of workspace.sessions)
      if (session.exam === undefined) {
        session.exam = firstExam;
        changed = true;
      }
  }
  for (const task of workspace.tasks) {
    if (!task.due) continue;
    const nextDate =
      task.due < today
        ? 'none'
        : task.due === today
          ? 'today'
          : task.due === tomorrow
            ? 'tomorrow'
            : 'later';
    if (task.date !== nextDate) {
      task.date = nextDate;
      changed = true;
    }
  }
  return { workspace, changed };
}

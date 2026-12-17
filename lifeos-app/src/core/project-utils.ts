import type { ProjectRecord } from './types';

export const PROJECT_STATUSES = ['Planning', 'Active', 'On hold', 'Completed'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_CATEGORIES = ['App', 'Study', 'Career', 'Personal', 'Other'] as const;

export interface ProjectProgress {
  total: number;
  completed: number;
  percent: number;
}

export function projectProgress(project: ProjectRecord): ProjectProgress {
  const milestones = project.milestones ?? [];
  if (milestones.length > 0) {
    const total = milestones.length;
    const completed = milestones.filter((step) => step.done).length;
    return { total, completed, percent: Math.round((completed / total) * 100) };
  }
  const total = Math.max(0, Number(project.tasks) || 0);
  const completed = Math.min(total, Math.max(0, Number(project.done) || 0));
  return { total, completed, percent: total ? Math.round((completed / total) * 100) : 0 };
}

export function projectCounts(projects: ProjectRecord[]): {
  total: number;
  active: number;
  completed: number;
} {
  const completed = projects.filter((project) => project.status === 'Completed').length;
  return { total: projects.length, active: projects.length - completed, completed };
}

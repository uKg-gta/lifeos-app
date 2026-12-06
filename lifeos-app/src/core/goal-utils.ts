import type { Goal } from './types';

export interface GoalProgress {
  total: number;
  completed: number;
  percent: number;
}

export function goalProgress(goal: Goal): GoalProgress {
  const total = goal.subgoals.length;
  const completed = goal.subgoals.filter((step) => step.done).length;
  return { total, completed, percent: total ? Math.round((completed / total) * 100) : 0 };
}

export function goalCounts(goals: Goal[]): { total: number; active: number; completed: number } {
  const completed = goals.filter((goal) => goal.status === 'Completed').length;
  return { total: goals.length, active: goals.length - completed, completed };
}

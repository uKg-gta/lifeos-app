import type { Task } from './types';
import { priorityWeight } from './format-utils';

export type TaskBucket = 'today' | 'upcoming' | 'overdue' | 'completed' | 'none';

export function taskBucket(task: Pick<Task, 'status' | 'due' | 'date'>, today: string): TaskBucket {
  if (task.status === 'done') return 'completed';
  if (task.due) return task.due < today ? 'overdue' : task.due === today ? 'today' : 'upcoming';
  if (task.date === 'today') return 'today';
  if (task.date === 'tomorrow' || task.date === 'later') return 'upcoming';
  return 'none';
}

export function filterTasks(
  tasks: Task[],
  today: string,
  bucket: TaskBucket,
  query = '',
  priority = 'All',
): Task[] {
  const search = query.trim().toLowerCase();
  return tasks
    .filter((task) => taskBucket(task, today) === bucket)
    .filter((task) => (task.title + ' ' + task.category).toLowerCase().includes(search))
    .filter((task) => priority === 'All' || task.priority === priority)
    .sort(
      (left, right) =>
        priorityWeight(right.priority) - priorityWeight(left.priority) ||
        (left.due || '').localeCompare(right.due || ''),
    );
}

export function taskBucketCounts(tasks: Task[], today: string): Record<TaskBucket, number> {
  const counts: Record<TaskBucket, number> = {
    today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
    none: 0,
  };
  for (const task of tasks) counts[taskBucket(task, today)] += 1;
  return counts;
}

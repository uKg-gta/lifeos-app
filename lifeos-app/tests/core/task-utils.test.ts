import { describe, expect, it } from 'vitest';
import { filterTasks, taskBucket, taskBucketCounts } from '../../src/core/task-utils';
import { defaultWorkspace } from '../../src/core/workspace';

describe('task business rules', () => {
  it('places dated and relative tasks into the expected buckets', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 1,
        title: 'Overdue',
        date: 'later',
        due: '2026-12-05',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 2,
        title: 'Today',
        date: 'today',
        due: '2026-12-06',
        priority: 'Medium',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 3,
        title: 'Tomorrow',
        date: 'tomorrow',
        due: '2026-12-07',
        priority: 'Low',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 4,
        title: 'No date',
        date: 'none',
        due: '',
        priority: 'Low',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 5,
        title: 'Done',
        date: 'today',
        due: '2026-12-06',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'done',
      },
    ];
    expect(workspace.tasks.map((task) => taskBucket(task, '2026-12-06'))).toEqual([
      'overdue',
      'today',
      'upcoming',
      'none',
      'completed',
    ]);
    expect(taskBucketCounts(workspace.tasks, '2026-12-06')).toEqual({
      today: 1,
      upcoming: 1,
      overdue: 1,
      completed: 1,
      none: 1,
    });
  });

  it('searches title/category, filters priority and sorts high priority first', () => {
    const workspace = defaultWorkspace();
    workspace.tasks = [
      {
        id: 1,
        title: 'Read',
        date: 'today',
        due: '2026-12-06',
        priority: 'Low',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 2,
        title: 'Write essay',
        date: 'today',
        due: '2026-12-06',
        priority: 'High',
        category: 'Study',
        estimate: 0,
        status: 'todo',
      },
      {
        id: 3,
        title: 'Call',
        date: 'today',
        due: '2026-12-06',
        priority: 'Medium',
        category: 'Personal',
        estimate: 0,
        status: 'todo',
      },
    ];
    expect(
      filterTasks(workspace.tasks, '2026-12-06', 'today', ' study ', 'All').map((task) => task.id),
    ).toEqual([2, 1]);
    expect(
      filterTasks(workspace.tasks, '2026-12-06', 'today', '', 'High').map((task) => task.id),
    ).toEqual([2]);
  });
});

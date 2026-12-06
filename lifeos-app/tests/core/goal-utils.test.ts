import { describe, expect, it } from 'vitest';
import { goalCounts, goalProgress } from '../../src/core/goal-utils';
import { defaultWorkspace } from '../../src/core/workspace';

describe('goal progress', () => {
  it('calculates sub-goal completion and handles goals without steps', () => {
    const workspace = defaultWorkspace();
    workspace.goals = [
      {
        id: 1,
        title: 'UPSC',
        area: 'Study',
        date: '',
        status: 'Active',
        desc: '',
        subgoals: [
          { id: 1, text: 'Read', done: true },
          { id: 2, text: 'Revise', done: false },
        ],
        timeline: [],
      },
      {
        id: 2,
        title: 'Fitness',
        area: 'Health',
        date: '',
        status: 'Completed',
        desc: '',
        subgoals: [],
        timeline: [],
      },
    ];
    expect(goalProgress(workspace.goals[0]!)).toEqual({ total: 2, completed: 1, percent: 50 });
    expect(goalProgress(workspace.goals[1]!)).toEqual({ total: 0, completed: 0, percent: 0 });
    expect(goalCounts(workspace.goals)).toEqual({ total: 2, active: 1, completed: 1 });
  });
});

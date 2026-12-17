import { describe, expect, it } from 'vitest';
import { validateProjectInput } from '../../src/core/entry-validation';
import { projectCounts, projectProgress } from '../../src/core/project-utils';
import type { ProjectRecord } from '../../src/core/types';

function makeProject(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    id: 1,
    title: 'Ship LifeOS v1.1',
    status: 'Active',
    tasks: 0,
    done: 0,
    category: 'App',
    date: 'Jan 2027',
    desc: 'Short-term release milestones',
    milestones: [],
    timeline: [],
    ...overrides,
  };
}

describe('project-utils', () => {
  it('computes progress from milestones when present', () => {
    const project = makeProject({
      milestones: [
        { id: 1, text: 'Design UI', done: true },
        { id: 2, text: 'Build feature', done: true },
        { id: 3, text: 'Test APK', done: false },
      ],
    });
    expect(projectProgress(project)).toEqual({ total: 3, completed: 2, percent: 67 });
  });

  it('falls back to legacy tasks/done counters when milestones are empty', () => {
    const legacy = makeProject({ tasks: 4, done: 2, milestones: [] });
    expect(projectProgress(legacy)).toEqual({ total: 4, completed: 2, percent: 50 });
  });

  it('counts total, active, and completed projects', () => {
    const projects = [
      makeProject({ id: 1, status: 'Planning' }),
      makeProject({ id: 2, status: 'Active' }),
      makeProject({ id: 3, status: 'Completed' }),
    ];
    expect(projectCounts(projects)).toEqual({ total: 3, active: 2, completed: 1 });
  });

  it('validates project titles', () => {
    expect(validateProjectInput('   ')).toEqual({ ok: false, error: 'Enter a project name.' });
    expect(validateProjectInput('  Build portfolio  ')).toEqual({
      ok: true,
      value: { title: 'Build portfolio' },
    });
  });
});

import { describe, expect, it } from 'vitest';
import { normalizePreferences, normalizeWorkspace } from '../../src/core/workspace';

describe('LifeOS workspace normalization parity', () => {
  it('normalizes the existing collections without inventing UI-specific collections', () => {
    const workspace = normalizeWorkspace({
      tasks: [{ id: 1, title: 'Read', priority: 'High', status: 'done' }],
      habits: [{ id: 2, name: 'Walk', history: ['2026-12-05'] }],
      routines: [{ id: 3, name: 'Morning', steps: [{ id: 4, text: 'Water', done: true }] }],
      goals: [{ id: 5, title: 'Prepare', desc: 'Long-term', subgoals: [{ id: 6, text: 'Plan' }] }],
      projects: [{ id: 7, title: 'Legacy record', tasks: 4, done: 2 }],
      subjects: ['Polity', ' History '],
      timer: { mode: 'countdown', duration: 900, remaining: 500, running: true, startedAt: 1234 },
    });
    expect(workspace.tasks[0]).toMatchObject({ id: 1, title: 'Read', date: 'none', priority: 'High', status: 'done' });
    expect(workspace.routines[0]?.steps[0]).toMatchObject({ id: 4, text: 'Water', done: true });
    expect(workspace.goals[0]?.subgoals[0]).toMatchObject({ id: 6, text: 'Plan', done: false });
    expect(workspace.projects[0]).toMatchObject({ id: 7, title: 'Legacy record', tasks: 4, done: 2 });
    expect(workspace.subjects).toEqual(['Polity', ' History ']);
    expect(workspace.timer).toMatchObject({ running: true, startedAt: 1234, paused: false });
    expect(workspace.studyToday).toBe(0);
    expect(workspace.studyWeek).toBe(0);
  });

  it('normalizes custom study activity labels independently of syllabus links', () => {
    const workspace = normalizeWorkspace({
      sessions: [{ id: 8, subject: '', topic: 'Reading a personal book', date: '2026-12-05', minutes: 60, type: 'Reading', exam: '' }],
    });
    expect(workspace.sessions[0]).toMatchObject({
      subject: '',
      topic: 'Reading a personal book',
      minutes: 60,
      exam: '',
    });
  });

  it('scopes exam-related fields to their existing normalized shapes', () => {
    const workspace = normalizeWorkspace({
      exams: [{ name: 'UPSC', date: '2027-06-01' }, { name: '', date: '2027-01-01' }],
      syllabus: [{ id: 1, subject: 'Polity', topic: 'Constitution', exam: 'UPSC', status: 'Completed', revisions: 2 }],
    });
    expect(workspace.exams).toEqual([{ _lifeosUpdatedAt: 0, name: 'UPSC', date: '2027-06-01' }]);
    expect(workspace.syllabus[0]).toMatchObject({ exam: 'UPSC', status: 'Completed', revisions: 2 });
  });

  it('preserves appearance choices and legacy accent mappings', () => {
    const preferences = normalizePreferences({ theme: 'system', accent: 'coral', density: 'spacious', font: 'large', studyTargetMins: 210 });
    expect(preferences).toMatchObject({ theme: 'system', accent: 'orange', density: 'spacious', font: 'large', studyTargetMins: 210 });
  });
});

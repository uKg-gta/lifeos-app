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
    expect(workspace.tasks[0]).toMatchObject({
      id: 1,
      title: 'Read',
      date: 'none',
      priority: 'High',
      status: 'done',
    });
    expect(workspace.routines[0]?.steps[0]).toMatchObject({ id: 4, text: 'Water', done: true });
    expect(workspace.goals[0]?.subgoals[0]).toMatchObject({ id: 6, text: 'Plan', done: false });
    expect(workspace.projects[0]).toMatchObject({
      id: 7,
      title: 'Legacy record',
      tasks: 4,
      done: 2,
    });
    expect(workspace.subjects).toEqual(['Polity', ' History ']);
    expect(workspace.timer).toMatchObject({ running: true, startedAt: 1234, paused: false });
    expect(workspace.studyToday).toBe(0);
    expect(workspace.studyWeek).toBe(0);
  });

  it('normalizes custom study activity labels independently of syllabus links', () => {
    const workspace = normalizeWorkspace({
      sessions: [
        {
          id: 8,
          subject: '',
          topic: 'Reading a personal book',
          date: '2026-12-05',
          minutes: 60,
          type: 'Reading',
          exam: '',
        },
      ],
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
      exams: [
        { name: 'UPSC', date: '2027-06-01' },
        { name: '', date: '2027-01-01' },
      ],
      syllabus: [
        {
          id: 1,
          subject: 'Polity',
          topic: 'Constitution',
          exam: 'UPSC',
          status: 'Completed',
          revisions: 2,
        },
      ],
    });
    expect(workspace.exams).toEqual([{ _lifeosUpdatedAt: 0, name: 'UPSC', date: '2027-06-01' }]);
    expect(workspace.syllabus[0]).toMatchObject({
      exam: 'UPSC',
      status: 'Completed',
      revisions: 2,
    });
  });

  it('preserves appearance choices and legacy accent mappings', () => {
    const preferences = normalizePreferences({
      theme: 'system',
      accent: 'coral',
      density: 'spacious',
      font: 'large',
      studyTargetMins: 210,
    });
    expect(preferences).toMatchObject({
      theme: 'system',
      accent: 'orange',
      density: 'spacious',
      font: 'large',
      studyTargetMins: 210,
    });
  });

  it('preserves unknown fields across all 16 collections and a JSON save/reload roundtrip', () => {
    const fixture = {
      tasks: [{ id: 101, title: 'Task', customMetadata: { source: 'legacy' } }],
      habits: [{ id: 102, name: 'Habit', customMetadata: { source: 'legacy' } }],
      routines: [
        {
          id: 103,
          name: 'Routine',
          customMetadata: { source: 'legacy' },
          steps: [{ id: 104, text: 'Step', done: false, customStep: 'kept' }],
        },
      ],
      notes: [{ id: 105, title: 'Note', customMetadata: { source: 'legacy' } }],
      sessions: [{ id: 106, subject: 'Polity', customMetadata: { source: 'legacy' } }],
      syllabus: [
        { id: 107, subject: 'Polity', topic: 'Federalism', customMetadata: { source: 'legacy' } },
      ],
      transactions: [
        { id: 108, title: 'Expense', amount: 10, customMetadata: { source: 'legacy' } },
      ],
      budgets: [{ name: 'Monthly', total: 100, used: 20, customMetadata: { source: 'legacy' } }],
      resources: [{ id: 109, title: 'Book', customMetadata: { source: 'legacy' } }],
      goals: [
        {
          id: 110,
          title: 'Goal',
          customMetadata: { source: 'legacy' },
          subgoals: [{ id: 111, text: 'Subgoal', done: false, customStep: 'kept' }],
          timeline: [{ date: '2026-12-05', text: 'Milestone', customMilestone: 'kept' }],
        },
      ],
      projects: [{ id: 112, title: 'Project', customMetadata: { source: 'legacy' } }],
      investments: [{ id: 113, name: 'Fund', customMetadata: { source: 'legacy' } }],
      assets: [{ id: 114, name: 'Asset', customMetadata: { source: 'legacy' } }],
      liabilities: [{ id: 115, name: 'Loan', customMetadata: { source: 'legacy' } }],
      exams: [{ name: 'UPSC', date: '2027-06-01', customMetadata: { source: 'legacy' } }],
      subjects: ['Polity'],
      customWorkspaceField: { retained: true },
      timer: {
        mode: 'countdown',
        duration: 900,
        remaining: 400,
        running: false,
        startedAt: null,
        paused: true,
        customTimerField: 'retained',
      },
      _lifeosSync: {
        tombstones: { tasks: { 'i:999': 1234 } },
        preferenceStamps: { theme: 1200 },
        scalarStamps: { timer: 1100 },
        workspaceStamp: 1300,
      },
    };
    const firstPass = normalizeWorkspace(fixture);
    const reloaded = normalizeWorkspace(JSON.parse(JSON.stringify(firstPass)) as unknown);
    const collectionNames = [
      'tasks',
      'habits',
      'routines',
      'notes',
      'sessions',
      'syllabus',
      'transactions',
      'budgets',
      'resources',
      'goals',
      'projects',
      'investments',
      'assets',
      'liabilities',
      'exams',
    ] as const;
    for (const name of collectionNames) {
      expect(
        (reloaded[name][0] as unknown as { customMetadata?: { source?: string } }).customMetadata
          ?.source,
      ).toBe('legacy');
    }
    expect(reloaded.routines[0]?.steps[0]?.customStep).toBe('kept');
    expect(reloaded.goals[0]?.subgoals[0]?.customStep).toBe('kept');
    expect(
      (reloaded.goals[0]?.timeline[0] as unknown as { customMilestone?: string })?.customMilestone,
    ).toBe('kept');
    expect(reloaded.subjects).toEqual(['Polity']);
    expect(
      (reloaded as unknown as { customWorkspaceField: { retained: boolean } }).customWorkspaceField
        .retained,
    ).toBe(true);
    expect((reloaded.timer as unknown as { customTimerField: string }).customTimerField).toBe(
      'retained',
    );
    expect(reloaded._lifeosSync.tombstones.tasks?.['i:999']).toBe(1234);
    expect(reloaded._lifeosSync.preferenceStamps.theme).toBe(1200);
    expect(reloaded._lifeosSync.scalarStamps.timer).toBe(1100);
  });

  it('preserves unknown preference and nested summary fields while normalizing known settings', () => {
    const preferences = normalizePreferences({
      theme: 'light',
      customPreference: { migrated: true },
      summaries: { tasks: false, customSummary: 'retained' },
    });
    expect(
      (preferences as unknown as { customPreference: { migrated: boolean } }).customPreference
        .migrated,
    ).toBe(true);
    expect((preferences.summaries as unknown as { customSummary: string }).customSummary).toBe(
      'retained',
    );
    expect(preferences.summaries.tasks).toBe(false);
  });
});

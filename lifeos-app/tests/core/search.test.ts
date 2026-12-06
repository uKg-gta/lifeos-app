import { describe, expect, it } from 'vitest';
import { defaultWorkspace } from '../../src/core/workspace';
import { searchWorkspace } from '../../src/core/search';

describe('global workspace search', () => {
  it('returns no results for an empty or whitespace-only query', () => {
    const workspace = defaultWorkspace();
    workspace.tasks.push({
      id: 1,
      title: 'Read a chapter',
      date: 'today',
      due: '',
      priority: 'Medium',
      category: 'Study',
      estimate: 20,
      status: 'todo',
    });
    expect(searchWorkspace(workspace, '')).toEqual([]);
    expect(searchWorkspace(workspace, '   ')).toEqual([]);
  });

  it('searches task titles case-insensitively and trims the query', () => {
    const workspace = defaultWorkspace();
    workspace.tasks.push({
      id: 1,
      title: 'Read Polity',
      date: 'today',
      due: '',
      priority: 'High',
      category: 'Study',
      estimate: 30,
      status: 'todo',
    });
    expect(searchWorkspace(workspace, '  POLITY ')).toEqual([
      { key: 'task-1', title: 'Read Polity', category: 'Task', route: '/tasks' },
    ]);
  });

  it('searches note titles and body text', () => {
    const workspace = defaultWorkspace();
    workspace.notes.push({
      id: 2,
      title: 'Revision',
      body: 'Federalism and local government',
      category: 'Study',
      pinned: false,
    });
    expect(searchWorkspace(workspace, 'local government')[0]).toMatchObject({
      key: 'note-2',
      title: 'Revision',
      category: 'Note',
      route: '/notes',
    });
  });

  it('searches syllabus topics and subject names', () => {
    const workspace = defaultWorkspace();
    workspace.syllabus.push({
      id: 3,
      subject: 'Political Science',
      topic: 'Federalism',
      status: 'Not started',
      revisions: 0,
      exam: 'CUET PG',
    });
    expect(searchWorkspace(workspace, 'political science')[0]).toMatchObject({
      key: 'syllabus-3',
      title: 'Federalism',
      category: 'Syllabus',
      route: '/study',
    });
  });

  it('searches syllabus entries by their owning exam name', () => {
    const workspace = defaultWorkspace();
    workspace.syllabus.push({
      id: 30,
      subject: 'Political Science',
      topic: 'Federalism',
      status: 'Not started',
      revisions: 0,
      exam: 'CUET PG',
    });
    expect(searchWorkspace(workspace, 'cuet pg')[0]).toMatchObject({
      key: 'syllabus-30',
      title: 'Federalism',
      category: 'Syllabus',
      route: '/study',
    });
  });

  it('searches library titles and authors', () => {
    const workspace = defaultWorkspace();
    workspace.resources.push({
      id: 4,
      title: 'The Republic',
      author: 'Plato',
      type: 'Books',
      status: 'Reading',
      rating: null,
      pinned: false,
    });
    expect(searchWorkspace(workspace, 'plato')[0]).toMatchObject({
      key: 'resource-4',
      title: 'The Republic',
      category: 'Library',
      route: '/library',
    });
  });

  it('does not search finance records', () => {
    const workspace = defaultWorkspace();
    workspace.transactions.push({
      id: 5,
      title: 'Study subscription',
      amount: 499,
      type: 'expense',
      category: 'Study',
      date: '2026-12-05',
    });
    expect(searchWorkspace(workspace, 'subscription')).toEqual([]);
  });
});

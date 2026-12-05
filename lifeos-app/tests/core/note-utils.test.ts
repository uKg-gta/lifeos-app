import { describe, expect, it } from 'vitest';
import { filterNotes } from '../../src/core/note-utils';

describe('note search', () => {
  const notes = [
    { id: 1, title: 'Revision', body: 'Federalism notes', category: 'Study', pinned: false },
    { id: 2, title: 'Ideas', body: 'Project planning', category: 'Personal', pinned: true },
  ];
  it('searches title, body and category case-insensitively', () => {
    expect(filterNotes(notes, 'FEDERAL').map((item) => item.id)).toEqual([1]);
    expect(filterNotes(notes, 'personal').map((item) => item.id)).toEqual([2]);
  });
  it('sorts pinned notes first without dropping other notes', () => {
    expect(filterNotes(notes).map((item) => item.id)).toEqual([2, 1]);
  });
});

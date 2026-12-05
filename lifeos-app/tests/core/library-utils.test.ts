import { describe, expect, it } from 'vitest';
import { filterLibraryResources } from '../../src/core/library-utils';

describe('library filters', () => {
  const resources = [
    { id: 1, title: 'Book on polity', author: 'A', type: 'Book', status: 'To Read', rating: null, pinned: false },
    { id: 2, title: 'Lecture notes', author: 'B', type: 'Course', status: 'In Progress', rating: 4, pinned: true },
    { id: 3, title: 'History book', author: 'C', type: 'Book', status: 'Completed', rating: 5, pinned: false },
  ];
  it('searches title, author and type and applies type/status filters', () => {
    expect(filterLibraryResources(resources, 'B', 'All', 'All').map((item) => item.id)).toEqual([2]);
    expect(filterLibraryResources(resources, '', 'Book', 'Completed').map((item) => item.id)).toEqual([3]);
  });
  it('keeps pinned resources ahead of unpinned resources', () => {
    expect(filterLibraryResources(resources).map((item) => item.id)).toEqual([2, 1, 3]);
  });
});

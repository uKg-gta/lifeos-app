import type { Note } from './types';

export function filterNotes(notes: Note[], query = ''): Note[] {
  const search = query.trim().toLowerCase();
  return notes
    .filter((note) =>
      (note.title + ' ' + note.body + ' ' + note.category).toLowerCase().includes(search),
    )
    .sort((left, right) => Number(right.pinned) - Number(left.pinned));
}

import type { Workspace } from './types';

export type SearchRoute = '/tasks' | '/notes' | '/study' | '/library';
export type SearchCategory = 'Task' | 'Note' | 'Syllabus' | 'Library';

export interface WorkspaceSearchResult {
  key: string;
  title: string;
  category: SearchCategory;
  route: SearchRoute;
}

/** Matches the legacy LifeOS global-search scope. Finance is intentionally excluded. */
export function searchWorkspace(
  workspace: Pick<Workspace, 'tasks' | 'notes' | 'syllabus' | 'resources'>,
  rawQuery: string,
): WorkspaceSearchResult[] {
  const query = rawQuery.trim().toLocaleLowerCase();
  if (!query) return [];

  const results: WorkspaceSearchResult[] = [];
  for (const task of workspace.tasks) {
    if (task.title.toLocaleLowerCase().includes(query)) {
      results.push({
        key: `task-${task.id}`,
        title: task.title,
        category: 'Task',
        route: '/tasks',
      });
    }
  }
  for (const note of workspace.notes) {
    if (`${note.title} ${note.body}`.toLocaleLowerCase().includes(query)) {
      results.push({
        key: `note-${note.id}`,
        title: note.title,
        category: 'Note',
        route: '/notes',
      });
    }
  }
  for (const item of workspace.syllabus) {
    if (`${item.topic} ${item.subject} ${item.exam ?? ''}`.toLocaleLowerCase().includes(query)) {
      results.push({
        key: `syllabus-${item.id}`,
        title: item.topic || item.subject,
        category: 'Syllabus',
        route: '/study',
      });
    }
  }
  for (const resource of workspace.resources) {
    if (`${resource.title} ${resource.author}`.toLocaleLowerCase().includes(query)) {
      results.push({
        key: `resource-${resource.id}`,
        title: resource.title,
        category: 'Library',
        route: '/library',
      });
    }
  }
  return results;
}

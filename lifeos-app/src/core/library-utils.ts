import type { Resource } from './types';

export function filterLibraryResources(
  resources: Resource[],
  query = '',
  type = 'All',
  status = 'All',
): Resource[] {
  const search = query.trim().toLowerCase();
  return resources
    .filter((item) =>
      (item.title + ' ' + item.author + ' ' + item.type).toLowerCase().includes(search),
    )
    .filter((item) => type === 'All' || item.type === type)
    .filter((item) => status === 'All' || item.status === status)
    .sort((left, right) => Number(right.pinned) - Number(left.pinned));
}

import { useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  EmptyState,
  Field,
  Metric,
  Panel,
  RecordRow,
  Sheet,
  SwitchRow,
  TextButton,
} from '../../src/components/NativeUI';
import { createRecordId } from '../../src/core/sync-core';
import type { Resource } from '../../src/core/types';
import { filterLibraryResources } from '../../src/core/library-utils';
import { validateResourceInput } from '../../src/core/entry-validation';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';

const STATUSES: Resource['status'][] = ['Want to Read', 'Not started', 'Reading', 'Completed'];
const TYPES = ['Books', 'Articles', 'Research Papers', 'PDFs', 'Websites', 'Other'];

export default function LibraryScreen() {
  const resources = useLifeOSStore((state) => state.workspace.resources);
  const params = useLocalSearchParams<{ q?: string }>();
  const router = useRouter();
  const query = typeof params.q === 'string' ? params.q : '';
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [view, setView] = useState<'Cards' | 'List'>('Cards');
  const [editing, setEditing] = useState<Resource | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [type, setType] = useState('Books');
  const [status, setStatus] = useState<Resource['status']>('Want to Read');
  const [rating, setRating] = useState('');
  const [pinned, setPinned] = useState(false);
  const visible = useMemo(
    () => filterLibraryResources(resources, query, typeFilter, statusFilter),
    [resources, query, statusFilter, typeFilter],
  );
  const openForm = (item?: Resource) => {
    setEditing(item ?? null);
    setTitle(item?.title ?? '');
    setAuthor(item?.author ?? '');
    setType(item?.type ?? 'Books');
    setStatus(item?.status ?? 'Want to Read');
    setRating(item?.rating ? String(item.rating) : '');
    setPinned(item?.pinned ?? false);
    setOpen(true);
  };
  const saveResource = () => {
    const result = validateResourceInput(title);
    if (!result.ok) {
      Alert.alert('Title required', result.error);
      return;
    }
    void workspaceSync.updateWorkspace((w) => {
      const data = {
        title: result.value.title,
        author: author.trim(),
        type,
        status,
        rating: rating ? Number(rating) : null,
        pinned,
      };
      const existing = editing ? w.resources.find((item) => item.id === editing.id) : null;
      if (existing) Object.assign(existing, data);
      else w.resources.unshift({ id: createRecordId(), ...data });
    });
    setOpen(false);
  };
  const changeStatus = (item: Resource, next: Resource['status']) =>
    void workspaceSync.updateWorkspace((w) => {
      const row = w.resources.find((x) => x.id === item.id);
      if (row) row.status = next;
    });
  const togglePin = (item: Resource) =>
    void workspaceSync.updateWorkspace((w) => {
      const row = w.resources.find((x) => x.id === item.id);
      if (row) row.pinned = !row.pinned;
    });
  const deleteResource = (item: Resource) =>
    Alert.alert('Delete resource', `Remove “${item.title}” from your library?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const snapshot = JSON.parse(JSON.stringify(item)) as Resource;
          void workspaceSync.updateWorkspace((w) => {
            w.resources = w.resources.filter((x) => x.id !== snapshot.id);
          });
          useLifeOSStore.getState().showToast(`Removed “${snapshot.title}”.`, () => {
            void workspaceSync.updateWorkspace((w) => {
              if (!w.resources.some((x) => x.id === snapshot.id)) w.resources.push(snapshot);
            });
          });
        },
      },
    ]);

  return (
    <ScreenSurface
      title="Library"
      subtitle="Keep track of books, articles, papers, PDFs and other resources."
      right={<ActionButton label="+ Add resource" onPress={() => openForm()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric
          label="Reading"
          value={String(resources.filter((x) => x.status === 'Reading').length)}
        />
        <Metric
          label="Want to read"
          value={String(resources.filter((x) => x.status === 'Want to Read').length)}
        />
        <Metric
          label="Completed"
          value={String(resources.filter((x) => x.status === 'Completed').length)}
        />
      </View>
      <Panel title="Find a resource">
        <Field
          label="Search"
          value={query}
          onChangeText={(value) => router.setParams({ q: value })}
          placeholder="Title, author or type"
        />
        <ChoiceField
          label="Status"
          value={statusFilter}
          options={['All', ...STATUSES]}
          onChange={(v) => setStatusFilter(String(v))}
        />
        <ChoiceField
          label="Type"
          value={typeFilter}
          options={['All', ...TYPES]}
          onChange={(v) => setTypeFilter(String(v))}
        />
        <ChoiceField
          label="Layout"
          value={view}
          options={['Cards', 'List']}
          onChange={(v) => setView(v as 'Cards' | 'List')}
        />
      </Panel>
      <Panel title={`Resources · ${visible.length}`}>
        {visible.length ? (
          view === 'List' ? (
            visible.map((item) => (
              <RecordRow
                key={item.id}
                title={`${item.pinned ? '📌 ' : ''}${item.title}`}
                subtitle={[
                  `${item.author || 'Unknown author'}`,
                  item.type,
                  item.status,
                  item.rating ? `★ ${item.rating}/5` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 5 }}>
                    <ChoiceField
                      value={item.status}
                      options={STATUSES}
                      onChange={(v) => changeStatus(item, v as Resource['status'])}
                    />
                    <View style={{ flexDirection: 'row', gap: 9 }}>
                      <TextButton label="Edit" onPress={() => openForm(item)} />
                      <TextButton
                        label={item.pinned ? 'Unpin' : 'Pin'}
                        onPress={() => togglePin(item)}
                      />
                      <TextButton label="Delete" danger onPress={() => deleteResource(item)} />
                    </View>
                  </View>
                }
              />
            ))
          ) : (
            <View style={{ gap: 10 }}>
              {visible.map((item) => (
                <Panel key={item.id}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <BodyText
                        text={`${item.pinned ? '📌 ' : ''}${item.title}`}
                        strong
                        size={15}
                      />
                      <BodyText text={item.author || 'Unknown author'} muted size={11} />
                    </View>
                    <BodyText text={item.rating ? `★ ${item.rating}/5` : item.type} muted />
                  </View>
                  <ChoiceField
                    label="Reading status"
                    value={item.status}
                    options={STATUSES}
                    onChange={(v) => changeStatus(item, v as Resource['status'])}
                  />
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <TextButton label="Edit" onPress={() => openForm(item)} />
                    <TextButton
                      label={item.pinned ? 'Unpin' : 'Pin'}
                      onPress={() => togglePin(item)}
                    />
                    <TextButton label="Delete" danger onPress={() => deleteResource(item)} />
                  </View>
                </Panel>
              ))}
            </View>
          )
        ) : (
          <EmptyState
            text={
              query || statusFilter !== 'All' || typeFilter !== 'All'
                ? 'No resources match these filters.'
                : 'Your library is empty. Add a resource to begin.'
            }
          />
        )}
      </Panel>
      <Sheet
        visible={open}
        title={editing ? 'Edit resource' : 'Add resource'}
        onClose={() => setOpen(false)}
        onSave={saveResource}
      >
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Resource title" />
        <Field
          label="Author (optional)"
          value={author}
          onChangeText={setAuthor}
          placeholder="Author or source"
        />
        <ChoiceField
          label="Type"
          value={type}
          options={TYPES}
          onChange={(v) => setType(String(v))}
        />
        <ChoiceField
          label="Status"
          value={status}
          options={STATUSES}
          onChange={(v) => setStatus(v as Resource['status'])}
        />
        <ChoiceField
          label="Rating (optional)"
          value={rating || 'None'}
          options={['None', '1', '2', '3', '4', '5']}
          onChange={(v) => setRating(String(v) === 'None' ? '' : String(v))}
        />
        <SwitchRow label="Pin this resource" value={pinned} onChange={setPinned} />
      </Sheet>
    </ScreenSurface>
  );
}

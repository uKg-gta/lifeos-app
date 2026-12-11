import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  EmptyState,
  Field,
  Panel,
  RecordRow,
  Sheet,
  SwitchRow,
  TextButton,
} from '../../src/components/NativeUI';
import { createRecordId } from '../../src/core/sync-core';
import type { Note } from '../../src/core/types';
import { filterNotes } from '../../src/core/note-utils';
import { validateNoteInput } from '../../src/core/entry-validation';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';

const CATEGORIES = ['Personal', 'Study', 'Writing', 'Other'];
export default function NotesScreen() {
  const notes = useLifeOSStore((state) => state.workspace.notes);
  const params = useLocalSearchParams<{ q?: string; quickAdd?: string }>();
  const router = useRouter();
  const query = typeof params.q === 'string' ? params.q : '';
  const [editing, setEditing] = useState<Note | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('Personal');
  const [pinned, setPinned] = useState(false);
  const visible = useMemo(() => filterNotes(notes, query), [notes, query]);
  const openForm = useCallback(
    (item?: Note) => {
      setEditing(item ?? null);
      setTitle(item?.title ?? '');
      setBody(item?.body ?? '');
      setCategory(item?.category ?? 'Personal');
      setPinned(item?.pinned ?? false);
      setOpen(true);
    },
    [setEditing, setTitle, setBody, setCategory, setPinned, setOpen],
  );
  useEffect(() => {
    if (params.quickAdd !== 'note') return;
    const handle = setTimeout(() => {
      openForm();
      router.setParams({ quickAdd: undefined });
    }, 0);
    return () => clearTimeout(handle);
  }, [params.quickAdd, openForm, router]);

  const saveNote = () => {
    const result = validateNoteInput(title);
    if (!result.ok) {
      Alert.alert('Title required', result.error);
      return;
    }
    void workspaceSync.updateWorkspace((w) => {
      const data = { title: result.value.title, body, category, pinned };
      const current = editing ? w.notes.find((item) => item.id === editing.id) : null;
      if (current) Object.assign(current, data);
      else w.notes.unshift({ id: createRecordId(), ...data });
    });
    setOpen(false);
  };
  const togglePin = (note: Note) =>
    void workspaceSync.updateWorkspace((w) => {
      const item = w.notes.find((row) => row.id === note.id);
      if (item) item.pinned = !item.pinned;
    });
  const deleteNote = (note: Note) => {
    const snapshot = JSON.parse(JSON.stringify(note)) as Note;
    void workspaceSync.updateWorkspace((w) => {
      w.notes = w.notes.filter((item) => item.id !== snapshot.id);
    });
    useLifeOSStore.getState().showToast(`Deleted note “${snapshot.title}”.`, () => {
      void workspaceSync.updateWorkspace((w) => {
        if (!w.notes.some((item) => item.id === snapshot.id)) w.notes.unshift(snapshot);
      });
    });
  };

  return (
    <ScreenSurface
      title="Notes"
      subtitle="Capture thoughts, study notes and ideas."
      right={<ActionButton label="+ New note" onPress={() => openForm()} />}
    >
      <Panel title="Search notes">
        <Field
          label="Search"
          value={query}
          onChangeText={(value) => router.setParams({ q: value })}
          placeholder="Title, note text or category"
        />
      </Panel>
      <Panel title={`Notes · ${visible.length}`}>
        {visible.length ? (
          visible.map((note) => (
            <RecordRow
              key={note.id}
              title={`${note.pinned ? '📌 ' : ''}${note.title}`}
              subtitle={note.category}
              right={
                <View style={{ alignItems: 'flex-end', gap: 5 }}>
                  <TextButton label="Open / edit" onPress={() => openForm(note)} />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TextButton
                      label={note.pinned ? 'Unpin' : 'Pin'}
                      onPress={() => togglePin(note)}
                    />
                    <TextButton label="Delete" danger onPress={() => deleteNote(note)} />
                  </View>
                </View>
              }
            >
              {note.body ? (
                <View style={{ marginTop: 7 }}>
                  <BodyText text={note.body} muted />
                </View>
              ) : null}
            </RecordRow>
          ))
        ) : (
          <EmptyState
            text={
              query
                ? 'No notes match your search.'
                : 'No notes yet. Add one to keep an idea or thought.'
            }
          />
        )}
      </Panel>
      <Sheet
        visible={open}
        title={editing ? 'Edit note' : 'New note'}
        onClose={() => setOpen(false)}
        onSave={saveNote}
      >
        <Field
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="A thought to keep"
        />
        <Field
          label="Note"
          value={body}
          onChangeText={setBody}
          multiline
          placeholder="Write freely…"
        />
        <ChoiceField
          label="Category"
          value={category}
          options={CATEGORIES}
          onChange={(v) => setCategory(String(v))}
        />
        <SwitchRow label="Pin this note" value={pinned} onChange={setPinned} />
      </Sheet>
    </ScreenSurface>
  );
}

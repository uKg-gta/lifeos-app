import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  EmptyState,
  Field,
  Panel,
  SelectField,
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
import { TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const CATEGORIES = ['Personal', 'Study', 'Writing', 'Other'];
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|heic)$/i;
const TEXT_EXT_RE =
  /\.(txt|md|markdown|csv|json|xml|html?|css|js|ts|tsx|jsx|py|java|c|cpp|log|yml|yaml)$/i;

function isImageFile(mime?: string, name?: string, uri?: string): boolean {
  if (mime?.startsWith('image/')) return true;
  return IMAGE_EXT_RE.test(name || '') || IMAGE_EXT_RE.test(uri || '');
}

function isTextFile(mime?: string, name?: string, uri?: string): boolean {
  if (mime?.startsWith('text/') || mime === 'application/json') return true;
  return TEXT_EXT_RE.test(name || '') || TEXT_EXT_RE.test(uri || '');
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function NotesScreen() {
  const notes = useLifeOSStore((state) => state.workspace.notes);
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
  const params = useLocalSearchParams<{ q?: string; quickAdd?: string }>();
  const router = useRouter();
  const query = typeof params.q === 'string' ? params.q : '';

  const [editing, setEditing] = useState<Note | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('Personal');
  const [pinned, setPinned] = useState(false);
  const [url, setUrl] = useState('');
  const [fileUri, setFileUri] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileMime, setFileMime] = useState('');

  const [viewingNote, setViewingNote] = useState<Note | null>(null);
  const [showAttachment, setShowAttachment] = useState(false);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const visible = useMemo(() => filterNotes(notes, query), [notes, query]);

  const openForm = useCallback(
    (item?: Note) => {
      setEditing(item ?? null);
      setTitle(item?.title ?? '');
      setBody(item?.body ?? '');
      setCategory(item?.category ?? 'Personal');
      setPinned(item?.pinned ?? false);
      setUrl(item?.url ?? '');
      setFileUri(item?.fileUri ?? '');
      setFileName(item?.fileName ?? '');
      setFileMime(item?.fileMime ?? '');
      setOpen(true);
    },
    [
      setEditing,
      setTitle,
      setBody,
      setCategory,
      setPinned,
      setUrl,
      setFileUri,
      setFileName,
      setFileMime,
      setOpen,
    ],
  );

  useEffect(() => {
    if (params.quickAdd !== 'note') return;
    const handle = setTimeout(() => {
      openForm();
      router.setParams({ quickAdd: undefined });
    }, 0);
    return () => clearTimeout(handle);
  }, [params.quickAdd, openForm, router]);

  const openNoteViewer = (note: Note) => {
    setViewingNote(note);
    setShowAttachment(false);
    setPreviewText(null);
    setPreviewLoading(false);
  };

  const revealAttachment = (note: Note) => {
    setShowAttachment(true);
    if (!note.fileUri || !isTextFile(note.fileMime, note.fileName, note.fileUri)) return;
    setPreviewLoading(true);
    void FileSystem.readAsStringAsync(note.fileUri)
      .then((content) => setPreviewText(content.slice(0, 40000)))
      .catch(() => setPreviewText(null))
      .finally(() => setPreviewLoading(false));
  };

  const pickAttachment = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0]!;
      let storedUri = asset.uri;
      if (FileSystem.documentDirectory) {
        const dir = `${FileSystem.documentDirectory}notes/`;
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
        const safeName = (asset.name || 'attachment').replace(/[^a-zA-Z0-9._-]/g, '_');
        const target = `${dir}${Date.now()}_${safeName}`;
        await FileSystem.copyAsync({ from: asset.uri, to: target });
        storedUri = target;
      }
      setFileUri(storedUri);
      setFileName(asset.name || 'Attached file');
      setFileMime(asset.mimeType || '');
    } catch {
      Alert.alert('File unavailable', 'Could not attach that file. Please try again.');
    }
  };

  const saveNote = () => {
    const result = validateNoteInput(title);
    if (!result.ok) {
      Alert.alert('Title required', result.error);
      return;
    }
    const cleanUrl = url.trim() ? normalizeUrl(url) : undefined;
    void workspaceSync.updateWorkspace((w) => {
      const data = {
        title: result.value.title,
        body,
        category,
        pinned,
        url: cleanUrl,
        fileUri: fileUri || undefined,
        fileName: fileName || undefined,
        fileMime: fileMime || undefined,
      };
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
    if (viewingNote?.id === snapshot.id) setViewingNote(null);
    useLifeOSStore.getState().showToast('Note deleted.', () => {
      void workspaceSync.updateWorkspace((w) => {
        if (!w.notes.some((item) => item.id === snapshot.id)) w.notes.unshift(snapshot);
      });
    });
  };

  const openExternalLink = async (link: string) => {
    try {
      await Linking.openURL(normalizeUrl(link));
    } catch {
      Alert.alert('Could not open link', link);
    }
  };

  const openAttachedFile = async (note: Note) => {
    if (!note.fileUri) return;
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(note.fileUri, {
          ...(note.fileMime ? { mimeType: note.fileMime } : {}),
          dialogTitle: note.fileName || note.title,
        });
      } else {
        await Linking.openURL(note.fileUri);
      }
    } catch {
      Alert.alert('Could not open file', 'The attached file could not be opened on this device.');
    }
  };

  return (
    <ScreenSurface
      title="Notes for later."
      titleSize={34}
      subtitle="Capture quickly. Connect ideas when useful. No deep folder maze."
      right={<ActionButton label="+ New note" onPress={() => openForm()} />}
    >
      <View style={styles.toolbar}>
        <View style={[styles.pill, { backgroundColor: t.surface, borderColor: t.border }]}>
          <Text
            allowFontScaling
            style={{
              color: t.muted,
              fontSize: 11 * scale,
              fontFamily: TYPOGRAPHY.bodySemibold,
            }}
          >
            Pinned notes stay near the top
          </Text>
        </View>
        <TextInput
          allowFontScaling
          value={query}
          onChangeText={(value) => router.setParams({ q: value })}
          placeholder="Search notes…"
          accessibilityLabel="Search notes"
          placeholderTextColor={t.muted}
          style={[
            styles.searchInput,
            {
              color: t.text,
              backgroundColor: t.surface,
              borderColor: t.border,
              fontSize: 13 * scale,
              fontFamily: TYPOGRAPHY.body,
            },
          ]}
        />
      </View>

      {visible.length ? (
        <View style={styles.notesGrid}>
          {visible.map((note) => {
            const hasFile = Boolean(note.fileUri);
            const hasLink = Boolean(note.url);
            return (
              <View
                key={note.id}
                style={[styles.noteCard, { backgroundColor: t.surface, borderColor: t.border }]}
              >
                <View style={styles.cardHead}>
                  <View
                    style={[
                      styles.pill,
                      { backgroundColor: t.surfaceRaised, borderColor: t.border },
                    ]}
                  >
                    <Text
                      allowFontScaling
                      style={{
                        color: t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.bodySemibold,
                      }}
                    >
                      {note.category}
                    </Text>
                  </View>
                  <View style={styles.cardBadges}>
                    {hasFile ? (
                      <View
                        style={[
                          styles.pill,
                          { backgroundColor: t.surfaceRaised, borderColor: t.border },
                        ]}
                      >
                        <Text
                          allowFontScaling
                          style={{ color: t.muted, fontSize: 11 * scale, fontWeight: '600' }}
                        >
                          📎 File
                        </Text>
                      </View>
                    ) : null}
                    {hasLink ? (
                      <View
                        style={[
                          styles.pill,
                          { backgroundColor: t.surfaceRaised, borderColor: t.border },
                        ]}
                      >
                        <Text
                          allowFontScaling
                          style={{ color: t.muted, fontSize: 11 * scale, fontWeight: '600' }}
                        >
                          🔗 Link
                        </Text>
                      </View>
                    ) : null}
                    {note.pinned ? (
                      <View
                        style={[
                          styles.pill,
                          { backgroundColor: t.accentSoft, borderColor: t.accent },
                        ]}
                      >
                        <Text
                          allowFontScaling
                          style={{ color: t.accent, fontSize: 11 * scale, fontWeight: '600' }}
                        >
                          📌 Pinned
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open note ${note.title}`}
                  onPress={() => openNoteViewer(note)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
                >
                  <Text
                    allowFontScaling
                    style={{
                      color: t.text,
                      fontSize: 14 * scale,
                      fontFamily: TYPOGRAPHY.bodyBold,
                      fontWeight: '700',
                    }}
                  >
                    {note.title}
                  </Text>
                </Pressable>

                <View style={[styles.noteActions, { borderTopColor: t.border }]}>
                  <TextButton label="Edit" onPress={() => openForm(note)} />
                  <TextButton
                    label={note.pinned ? 'Unpin' : 'Pin'}
                    onPress={() => togglePin(note)}
                  />
                  <TextButton label="Delete" danger onPress={() => deleteNote(note)} />
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Panel>
          <EmptyState text="No notes match your search." />
        </Panel>
      )}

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
        <SelectField
          label="Category"
          value={category}
          options={CATEGORIES}
          onChange={setCategory}
        />
        <Field
          label="Link URL (optional)"
          value={url}
          onChangeText={setUrl}
          placeholder="https://example.com"
        />
        <View style={{ gap: 6 }}>
          <Text
            allowFontScaling
            style={[
              styles.fieldLabel,
              { color: t.muted, fontSize: 11 * scale, fontFamily: TYPOGRAPHY.bodyBold },
            ]}
          >
            Attached document (optional)
          </Text>
          {fileUri ? (
            <View
              style={[styles.fileBox, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}
            >
              <Text
                allowFontScaling
                numberOfLines={1}
                style={{
                  color: t.text,
                  fontSize: 13 * scale,
                  fontFamily: TYPOGRAPHY.bodySemibold,
                  flex: 1,
                }}
              >
                {`📎 ${fileName || 'Attached file'}`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove file"
                onPress={() => {
                  setFileUri('');
                  setFileName('');
                  setFileMime('');
                }}
              >
                <Text
                  allowFontScaling
                  style={{ color: t.danger, fontSize: 12 * scale, fontWeight: '700' }}
                >
                  Remove
                </Text>
              </Pressable>
            </View>
          ) : null}
          <ActionButton
            label={fileUri ? 'Replace file' : 'Choose file (any format)'}
            variant="secondary"
            onPress={() => void pickAttachment()}
          />
        </View>
        <SwitchRow label="Pin this note" value={pinned} onChange={setPinned} />
      </Sheet>

      <Sheet
        visible={Boolean(viewingNote)}
        title={viewingNote?.title ?? 'Note'}
        onClose={() => setViewingNote(null)}
      >
        {viewingNote ? (
          <View style={{ gap: 14 }}>
            <View style={styles.cardBadges}>
              <View
                style={[styles.pill, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}
              >
                <Text
                  allowFontScaling
                  style={{
                    color: t.muted,
                    fontSize: 11 * scale,
                    fontFamily: TYPOGRAPHY.bodySemibold,
                  }}
                >
                  {viewingNote.category}
                </Text>
              </View>
              {viewingNote.pinned ? (
                <View
                  style={[styles.pill, { backgroundColor: t.accentSoft, borderColor: t.accent }]}
                >
                  <Text
                    allowFontScaling
                    style={{ color: t.accent, fontSize: 11 * scale, fontWeight: '600' }}
                  >
                    📌 Pinned
                  </Text>
                </View>
              ) : null}
            </View>

            <View
              style={[
                styles.noteBodyBox,
                { backgroundColor: t.surfaceRaised, borderColor: t.border },
              ]}
            >
              <Text
                allowFontScaling
                style={{
                  color: viewingNote.body ? t.text : t.muted,
                  fontSize: 13 * scale,
                  lineHeight: 20 * scale,
                  fontFamily: TYPOGRAPHY.body,
                }}
              >
                {viewingNote.body || 'No note body.'}
              </Text>
            </View>

            {viewingNote.fileUri || viewingNote.url ? (
              !showAttachment ? (
                <ActionButton
                  label="View attachment"
                  variant="secondary"
                  onPress={() => revealAttachment(viewingNote)}
                />
              ) : (
                <View style={{ gap: 10 }}>
                  {viewingNote.fileUri ? (
                    isImageFile(viewingNote.fileMime, viewingNote.fileName, viewingNote.fileUri) ? (
                      <View style={{ gap: 8 }}>
                        <Image
                          source={{ uri: viewingNote.fileUri }}
                          resizeMode="contain"
                          style={[
                            styles.previewImage,
                            { backgroundColor: t.surfaceRaised, borderColor: t.border },
                          ]}
                        />
                        <ActionButton
                          label="Open file in viewer"
                          variant="secondary"
                          onPress={() => void openAttachedFile(viewingNote)}
                        />
                      </View>
                    ) : isTextFile(
                        viewingNote.fileMime,
                        viewingNote.fileName,
                        viewingNote.fileUri,
                      ) ? (
                      <View style={{ gap: 8 }}>
                        <View
                          style={[
                            styles.textPreviewBox,
                            { backgroundColor: t.surfaceRaised, borderColor: t.border },
                          ]}
                        >
                          <ScrollView nestedScrollEnabled style={{ maxHeight: 300 }}>
                            <Text
                              allowFontScaling
                              style={{
                                color: t.text,
                                fontSize: 12 * scale,
                                lineHeight: 19 * scale,
                                fontFamily: TYPOGRAPHY.body,
                              }}
                            >
                              {previewLoading
                                ? 'Loading preview…'
                                : (previewText ?? 'Could not read text preview.')}
                            </Text>
                          </ScrollView>
                        </View>
                        <ActionButton
                          label="Open file in viewer"
                          variant="secondary"
                          onPress={() => void openAttachedFile(viewingNote)}
                        />
                      </View>
                    ) : (
                      <View
                        style={[
                          styles.binaryBox,
                          { backgroundColor: t.surfaceRaised, borderColor: t.border },
                        ]}
                      >
                        <BodyText text={`📎 ${viewingNote.fileName || 'Attached file'}`} strong />
                        {viewingNote.fileMime ? (
                          <BodyText text={viewingNote.fileMime} muted size={11} />
                        ) : null}
                        <ActionButton
                          label="Open file"
                          onPress={() => void openAttachedFile(viewingNote)}
                        />
                      </View>
                    )
                  ) : null}

                  {viewingNote.url ? (
                    <View
                      style={[
                        styles.binaryBox,
                        { backgroundColor: t.surfaceRaised, borderColor: t.border },
                      ]}
                    >
                      <BodyText text="🔗 Linked resource" strong />
                      <BodyText text={viewingNote.url} muted size={12} />
                      <ActionButton
                        label="Open link"
                        onPress={() => void openExternalLink(viewingNote.url!)}
                      />
                    </View>
                  ) : null}
                </View>
              )
            ) : null}

            <ActionButton
              label="Edit note"
              variant="secondary"
              onPress={() => {
                const target = viewingNote;
                setViewingNote(null);
                openForm(target);
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    gap: 8,
  },
  pill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    minHeight: 42,
  },
  notesGrid: {
    gap: 12,
  },
  noteCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 15,
    gap: 10,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  noteActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  fieldLabel: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '700',
  },
  fileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noteBodyBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  previewImage: {
    width: '100%',
    height: 260,
    borderRadius: 12,
    borderWidth: 1,
  },
  textPreviewBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  binaryBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
});

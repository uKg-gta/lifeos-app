import { useMemo, useState } from 'react';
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
  Field,
  Metric,
  Panel,
  SelectField,
  Sheet,
  SwitchRow,
} from '../../src/components/NativeUI';
import { createRecordId } from '../../src/core/sync-core';
import type { Resource } from '../../src/core/types';
import { filterLibraryResources } from '../../src/core/library-utils';
import { validateResourceInput } from '../../src/core/entry-validation';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';

const STATUSES: Resource['status'][] = ['Want to Read', 'Not started', 'Reading', 'Completed'];
const TYPES = ['Books', 'Articles', 'Research Papers', 'PDFs', 'Websites', 'Other'];

const STATUS_FILTER_OPTIONS = [
  { value: 'All', label: 'All statuses' },
  ...STATUSES.map((value) => ({ value, label: value })),
];

const TYPE_FILTER_OPTIONS = [
  { value: 'All', label: 'All types' },
  ...TYPES.map((value) => ({ value, label: value })),
];

const RATING_OPTIONS = [
  { value: '', label: 'No rating' },
  { value: '1', label: '1 / 5' },
  { value: '2', label: '2 / 5' },
  { value: '3', label: '3 / 5' },
  { value: '4', label: '4 / 5' },
  { value: '5', label: '5 / 5' },
];

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|heic)$/i;
const TEXT_EXT_RE =
  /\.(txt|md|markdown|csv|json|xml|html?|css|js|ts|tsx|jsx|py|java|c|cpp|log|yml|yaml)$/i;

function isImageResource(mime?: string, name?: string, uri?: string): boolean {
  if (mime?.startsWith('image/')) return true;
  return IMAGE_EXT_RE.test(name || '') || IMAGE_EXT_RE.test(uri || '');
}

function isTextResource(mime?: string, name?: string, uri?: string): boolean {
  if (mime?.startsWith('text/') || mime === 'application/json') return true;
  return TEXT_EXT_RE.test(name || '') || TEXT_EXT_RE.test(uri || '');
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function LibraryScreen() {
  const resources = useLifeOSStore((state) => state.workspace.resources);
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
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
  const [url, setUrl] = useState('');
  const [fileUri, setFileUri] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileMime, setFileMime] = useState('');

  const [previewItem, setPreviewItem] = useState<Resource | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const visible = useMemo(
    () => filterLibraryResources(resources, query, typeFilter, statusFilter),
    [resources, query, statusFilter, typeFilter],
  );

  const openPreview = (item: Resource) => {
    setPreviewItem(item);
    setPreviewText(null);
    if (!item.fileUri || !isTextResource(item.fileMime, item.fileName, item.fileUri)) {
      setPreviewLoading(false);
      return;
    }
    setPreviewLoading(true);
    void FileSystem.readAsStringAsync(item.fileUri)
      .then((content) => setPreviewText(content.slice(0, 40000)))
      .catch(() => setPreviewText(null))
      .finally(() => setPreviewLoading(false));
  };

  const openForm = (item?: Resource) => {
    setEditing(item ?? null);
    setTitle(item?.title ?? '');
    setAuthor(item?.author ?? '');
    setType(item?.type ?? 'Books');
    setStatus(item?.status ?? 'Want to Read');
    setRating(item?.rating ? String(item.rating) : '');
    setPinned(item?.pinned ?? false);
    setUrl(item?.url ?? '');
    setFileUri(item?.fileUri ?? '');
    setFileName(item?.fileName ?? '');
    setFileMime(item?.fileMime ?? '');
    setOpen(true);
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
        const dir = `${FileSystem.documentDirectory}library/`;
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
        const safeName = (asset.name || 'resource').replace(/[^a-zA-Z0-9._-]/g, '_');
        const target = `${dir}${Date.now()}_${safeName}`;
        await FileSystem.copyAsync({ from: asset.uri, to: target });
        storedUri = target;
      }
      setFileUri(storedUri);
      setFileName(asset.name || 'Attached file');
      setFileMime(asset.mimeType || '');
      if (!title.trim() && asset.name) {
        setTitle(asset.name.replace(/\.[^.]+$/, ''));
      }
    } catch {
      Alert.alert('File unavailable', 'Could not attach that file. Please try again.');
    }
  };

  const saveResource = () => {
    const result = validateResourceInput(title);
    if (!result.ok) {
      Alert.alert('Title required', result.error);
      return;
    }
    const cleanUrl = url.trim() ? normalizeUrl(url) : undefined;
    void workspaceSync.updateWorkspace((w) => {
      const data = {
        title: result.value.title,
        author: author.trim(),
        type,
        status,
        rating: rating ? Number(rating) : null,
        pinned,
        url: cleanUrl,
        fileUri: fileUri || undefined,
        fileName: fileName || undefined,
        fileMime: fileMime || undefined,
      };
      const existing = editing ? w.resources.find((item) => item.id === editing.id) : null;
      if (existing) Object.assign(existing, data);
      else w.resources.unshift({ id: createRecordId(), ...data });
    });
    setOpen(false);
  };

  const changeStatus = (item: Resource, next: Resource['status']) => {
    void workspaceSync.updateWorkspace((w) => {
      const row = w.resources.find((x) => x.id === item.id);
      if (row) row.status = next;
    });
    useLifeOSStore.getState().showToast('Reading status updated.');
  };

  const deleteResource = (item: Resource) =>
    Alert.alert('Delete resource', `Delete “${item.title}” from your library?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const snapshot = JSON.parse(JSON.stringify(item)) as Resource;
          void workspaceSync.updateWorkspace((w) => {
            w.resources = w.resources.filter((x) => x.id !== snapshot.id);
          });
          if (previewItem?.id === snapshot.id) setPreviewItem(null);
          useLifeOSStore.getState().showToast('Resource deleted.', () => {
            void workspaceSync.updateWorkspace((w) => {
              if (!w.resources.some((x) => x.id === snapshot.id)) w.resources.push(snapshot);
            });
          });
        },
      },
    ]);

  const openExternalLink = async (link: string) => {
    try {
      await Linking.openURL(normalizeUrl(link));
    } catch {
      Alert.alert('Could not open link', link);
    }
  };

  const openAttachedFile = async (item: Resource) => {
    if (!item.fileUri) return;
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(item.fileUri, {
          ...(item.fileMime ? { mimeType: item.fileMime } : {}),
          dialogTitle: item.fileName || item.title,
        });
      } else {
        await Linking.openURL(item.fileUri);
      }
    } catch {
      Alert.alert('Could not open file', 'The attached file could not be opened on this device.');
    }
  };

  const hasAttachment = (item: Resource) => Boolean(item.fileUri || item.url);

  return (
    <ScreenSurface
      title="Keep good ideas close."
      titleSize={34}
      subtitle="Books, essays, papers and resources in one library. Reading status stays separate from study time."
      right={<ActionButton label="+ Add resource" onPress={() => openForm()} />}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric
          label="Currently reading"
          value={String(resources.filter((x) => x.status === 'Reading').length)}
          detail="Resources marked Reading"
        />
        <Metric
          label="Want to read"
          value={String(resources.filter((x) => x.status === 'Want to Read').length)}
          detail="Resources saved for later"
        />
        <Metric
          label="Completed"
          value={String(resources.filter((x) => x.status === 'Completed').length)}
          detail="Kept for reflection"
        />
      </View>

      <View style={styles.toolbar}>
        <View style={styles.filterRow}>
          <View style={styles.filterCol}>
            <SelectField
              value={statusFilter}
              options={STATUS_FILTER_OPTIONS}
              onChange={setStatusFilter}
            />
          </View>
          <View style={styles.filterCol}>
            <SelectField
              value={typeFilter}
              options={TYPE_FILTER_OPTIONS}
              onChange={setTypeFilter}
            />
          </View>
        </View>

        <View style={styles.searchRow}>
          <TextInput
            allowFontScaling
            value={query}
            onChangeText={(value) => router.setParams({ q: value })}
            placeholder="Search library…"
            accessibilityLabel="Search library"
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
          <View
            style={[styles.segmented, { backgroundColor: t.surface, borderColor: t.border }]}
            accessibilityRole="radiogroup"
            accessibilityLabel="Library layout"
          >
            {(['Cards', 'List'] as const).map((mode) => {
              const active = view === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityLabel={mode}
                  accessibilityState={{ selected: active }}
                  onPress={() => setView(mode)}
                  style={[
                    styles.segBtn,
                    active && { backgroundColor: t.surfaceRaised, borderColor: t.border },
                  ]}
                >
                  <Text
                    allowFontScaling
                    style={{
                      color: active ? t.text : t.muted,
                      fontSize: 12 * scale,
                      fontFamily: active ? TYPOGRAPHY.bodySemibold : TYPOGRAPHY.body,
                      fontWeight: active ? '600' : '500',
                    }}
                  >
                    {mode}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {visible.length ? (
        view === 'Cards' ? (
          <View style={styles.cardsGrid}>
            {visible.map((item) => (
              <View
                key={item.id}
                style={[styles.bookCard, { backgroundColor: t.surface, borderColor: t.border }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Preview ${item.title}`}
                  onPress={() => openPreview(item)}
                  style={({ pressed }) => [styles.cover, { opacity: pressed ? 0.85 : 1 }]}
                >
                  {hasAttachment(item) ? (
                    <View style={styles.attachBadge}>
                      <Text allowFontScaling style={styles.attachBadgeText}>
                        {item.fileUri ? '📎 File' : '🔗 Link'}
                      </Text>
                    </View>
                  ) : null}
                  <Text allowFontScaling numberOfLines={3} style={styles.coverTitle}>
                    {item.title}
                  </Text>
                </Pressable>

                <View style={styles.cardTopRow}>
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
                      {item.type}
                    </Text>
                  </View>
                  <View style={styles.iconActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit resource"
                      hitSlop={6}
                      onPress={() => openForm(item)}
                      style={styles.iconBtn}
                    >
                      <Text allowFontScaling style={{ color: t.muted, fontSize: 15 * scale }}>
                        ✎
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete resource"
                      hitSlop={6}
                      onPress={() => deleteResource(item)}
                      style={styles.iconBtn}
                    >
                      <Text allowFontScaling style={{ color: t.muted, fontSize: 18 * scale }}>
                        ×
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={{ gap: 2 }}>
                  <Text
                    allowFontScaling
                    style={{
                      color: t.text,
                      fontSize: 14 * scale,
                      fontFamily: TYPOGRAPHY.bodyBold,
                      fontWeight: '700',
                    }}
                  >
                    {`${item.pinned ? '📌 ' : ''}${item.title}`}
                  </Text>
                  {item.author ? (
                    <Text
                      allowFontScaling
                      style={{
                        color: t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.body,
                      }}
                    >
                      {item.author}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.statusRow}>
                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor:
                          item.status === 'Completed' ? 'rgba(16,185,129,0.14)' : t.surfaceRaised,
                      },
                    ]}
                  >
                    <Text
                      allowFontScaling
                      style={{
                        color: item.status === 'Completed' ? '#10b981' : t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.bodySemibold,
                        fontWeight: '600',
                      }}
                    >
                      {item.status}
                    </Text>
                  </View>
                  {item.rating ? (
                    <Text allowFontScaling style={{ color: t.accent, fontSize: 12 * scale }}>
                      {'★'.repeat(item.rating)}
                    </Text>
                  ) : null}
                </View>

                <SelectField
                  value={item.status}
                  options={STATUSES}
                  onChange={(next) => changeStatus(item, next as Resource['status'])}
                />
              </View>
            ))}
          </View>
        ) : (
          <Panel>
            <View style={{ gap: 2 }}>
              {visible.map((item, index) => (
                <View
                  key={item.id}
                  style={[
                    styles.listRow,
                    index > 0 && { borderTopWidth: 1, borderTopColor: t.border },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Preview ${item.title}`}
                    onPress={() => openPreview(item)}
                    style={{ flex: 1, minWidth: 0 }}
                  >
                    <Text
                      allowFontScaling
                      numberOfLines={1}
                      style={{
                        color: t.text,
                        fontSize: 13 * scale,
                        fontFamily: TYPOGRAPHY.bodySemibold,
                        fontWeight: '600',
                      }}
                    >
                      {`${item.pinned ? '📌 ' : ''}${item.title}`}
                    </Text>
                    <Text
                      allowFontScaling
                      numberOfLines={1}
                      style={{
                        color: t.muted,
                        fontSize: 11 * scale,
                        fontFamily: TYPOGRAPHY.body,
                        marginTop: 2,
                      }}
                    >
                      {[item.author, item.type, item.fileUri ? 'File' : item.url ? 'Link' : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </Pressable>
                  <View style={styles.listRight}>
                    <View style={{ width: 130 }}>
                      <SelectField
                        value={item.status}
                        options={STATUSES}
                        onChange={(next) => changeStatus(item, next as Resource['status'])}
                      />
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit resource"
                      hitSlop={6}
                      onPress={() => openForm(item)}
                      style={styles.iconBtn}
                    >
                      <Text allowFontScaling style={{ color: t.muted, fontSize: 15 * scale }}>
                        ✎
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Delete resource"
                      hitSlop={6}
                      onPress={() => deleteResource(item)}
                      style={styles.iconBtn}
                    >
                      <Text allowFontScaling style={{ color: t.muted, fontSize: 18 * scale }}>
                        ×
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </Panel>
        )
      ) : (
        <Panel>
          <View style={styles.emptyWrap}>
            <BodyText text="No resources match." muted />
            <ActionButton
              label="+ Add your first resource"
              variant="secondary"
              onPress={() => openForm()}
            />
          </View>
        </Panel>
      )}

      <Sheet
        visible={open}
        title={editing ? 'Edit resource' : 'Add library resource'}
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
        <SelectField label="Type" value={type} options={TYPES} onChange={setType} />
        <SelectField
          label="Status"
          value={status}
          options={STATUSES}
          onChange={(value) => setStatus(value as Resource['status'])}
        />
        <SelectField
          label="Rating (optional)"
          value={rating}
          options={RATING_OPTIONS}
          onChange={setRating}
        />
        <Field
          label="Link URL (optional)"
          value={url}
          onChangeText={setUrl}
          placeholder="https://example.com/article"
        />
        <View style={{ gap: 6 }}>
          <Text
            allowFontScaling
            style={[
              styles.fieldLabel,
              { color: t.muted, fontSize: 11 * scale, fontFamily: TYPOGRAPHY.bodyBold },
            ]}
          >
            Attached file (optional)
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
        <SwitchRow label="Pin this resource" value={pinned} onChange={setPinned} />
      </Sheet>

      <Sheet
        visible={Boolean(previewItem)}
        title={previewItem?.title ?? 'Preview'}
        onClose={() => setPreviewItem(null)}
      >
        {previewItem ? (
          <View style={{ gap: 14 }}>
            <BodyText
              text={[previewItem.author, previewItem.type, previewItem.status]
                .filter(Boolean)
                .join(' · ')}
              muted
              size={12}
            />

            {previewItem.fileUri ? (
              isImageResource(previewItem.fileMime, previewItem.fileName, previewItem.fileUri) ? (
                <View style={{ gap: 8 }}>
                  <Image
                    source={{ uri: previewItem.fileUri }}
                    resizeMode="contain"
                    style={[
                      styles.previewImage,
                      { backgroundColor: t.surfaceRaised, borderColor: t.border },
                    ]}
                  />
                  <ActionButton
                    label="Open file in viewer"
                    variant="secondary"
                    onPress={() => void openAttachedFile(previewItem)}
                  />
                </View>
              ) : isTextResource(
                  previewItem.fileMime,
                  previewItem.fileName,
                  previewItem.fileUri,
                ) ? (
                <View style={{ gap: 8 }}>
                  <View
                    style={[
                      styles.textPreviewBox,
                      { backgroundColor: t.surfaceRaised, borderColor: t.border },
                    ]}
                  >
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 320 }}>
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
                    onPress={() => void openAttachedFile(previewItem)}
                  />
                </View>
              ) : (
                <View
                  style={[
                    styles.binaryBox,
                    { backgroundColor: t.surfaceRaised, borderColor: t.border },
                  ]}
                >
                  <BodyText text={`📎 ${previewItem.fileName || 'Attached file'}`} strong />
                  {previewItem.fileMime ? (
                    <BodyText text={previewItem.fileMime} muted size={11} />
                  ) : null}
                  <ActionButton
                    label="Open file"
                    onPress={() => void openAttachedFile(previewItem)}
                  />
                </View>
              )
            ) : null}

            {previewItem.url ? (
              <View
                style={[
                  styles.binaryBox,
                  { backgroundColor: t.surfaceRaised, borderColor: t.border },
                ]}
              >
                <BodyText text="🔗 Linked resource" strong />
                <BodyText text={previewItem.url} muted size={12} />
                <ActionButton
                  label="Open link"
                  onPress={() => void openExternalLink(previewItem.url!)}
                />
              </View>
            ) : null}

            {!previewItem.fileUri && !previewItem.url ? (
              <View
                style={[
                  styles.binaryBox,
                  { backgroundColor: t.surfaceRaised, borderColor: t.border },
                ]}
              >
                <BodyText
                  text="No file or link attached yet. Edit this resource to attach any file or URL."
                  muted
                />
                <ActionButton
                  label="Add file or link"
                  variant="secondary"
                  onPress={() => {
                    const target = previewItem;
                    setPreviewItem(null);
                    openForm(target);
                  }}
                />
              </View>
            ) : null}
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
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterCol: {
    flex: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    minHeight: 42,
  },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  segBtn: {
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardsGrid: {
    gap: 12,
  },
  bookCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 15,
    gap: 10,
  },
  cover: {
    height: 110,
    borderRadius: 10,
    backgroundColor: '#1f2630',
    padding: 12,
    justifyContent: 'flex-end',
  },
  attachBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15,23,42,0.75)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  attachBadgeText: {
    color: '#e2e8f0',
    fontSize: 10,
    fontWeight: '600',
  },
  coverTitle: {
    color: '#e2e8f0',
    fontSize: 16,
    fontFamily: TYPOGRAPHY.heading,
    fontWeight: '700',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 30,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  listRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  emptyWrap: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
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
  previewImage: {
    width: '100%',
    height: 280,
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

import type { SaveResult, SyncMeta, WorkspaceSnapshot } from './types';

export const COLLECTIONS = [
  'tasks',
  'habits',
  'routines',
  'notes',
  'sessions',
  'syllabus',
  'transactions',
  'budgets',
  'resources',
  'goals',
  'projects',
  'investments',
  'assets',
  'liabilities',
  'exams',
  'subjects',
] as const;

export type CollectionName = (typeof COLLECTIONS)[number];
type JsonRecord = Record<string, unknown>;
type SyncSnapshot = {
  workspace?: JsonRecord;
  preferences?: JsonRecord;
};

const validTime = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const copy = <T>(value: T): T => (value == null ? value : (JSON.parse(JSON.stringify(value)) as T));

const equal = (left: unknown, right: unknown): boolean =>
  JSON.stringify(left) === JSON.stringify(right);
const asRecord = (value: unknown): JsonRecord =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export function createRecordId(random: () => number = Math.random): number {
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new Error('Invalid record ID entropy');
  }
  const id = Math.max(1, Math.floor(sample * Number.MAX_SAFE_INTEGER));
  if (!Number.isSafeInteger(id)) throw new Error('Unable to create a safe record ID');
  return id;
}

export function parseSaveResult(data: unknown): SaveResult {
  const row = Array.isArray(data) ? data[0] : data;
  const record = asRecord(row);
  if (typeof record.saved !== 'boolean') throw new Error('Unexpected workspace save response');
  const revision = record.new_revision == null ? null : Number(record.new_revision);
  if (record.saved && (!Number.isSafeInteger(revision) || (revision ?? 0) < 1)) {
    throw new Error('Workspace save returned an invalid revision');
  }
  return { saved: record.saved, newRevision: revision };
}

export function hasRevisionConflict(
  localRevision: number | string,
  remoteRevision: number | string,
): boolean {
  return Number(localRevision) !== Number(remoteRevision);
}

/** A delayed save response must never move the current revision backwards after Realtime advanced it. */
export function isStaleSaveAcknowledgement(
  currentRevision: number,
  acknowledgedRevision: number,
): boolean {
  return acknowledgedRevision < currentRevision;
}

export function recordKey(value: unknown): string {
  if (value !== null && typeof value === 'object') {
    const record = value as JsonRecord;
    if (record.id != null && record.id !== '') return `i:${String(record.id)}`;
    if (typeof record.name === 'string' && record.name) return `n:${record.name}`;
  }
  return `v:${String(value)}`;
}

function listMap(list: unknown): Map<string, unknown> {
  return new Map(asArray(list).map((item) => [recordKey(item), item]));
}

export function readSyncMeta(workspaceValue: unknown): SyncMeta {
  const raw = asRecord(asRecord(workspaceValue)._lifeosSync);
  const tombstones: Record<string, Record<string, number>> = {};
  for (const name of COLLECTIONS) {
    const source = asRecord(asRecord(raw.tombstones)[name]);
    const rows: Record<string, number> = {};
    for (const [key, value] of Object.entries(source)) {
      const time = validTime(value);
      if (time) rows[key] = time;
    }
    tombstones[name] = rows;
  }
  const numericMap = (sourceValue: unknown): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(asRecord(sourceValue))) {
      const time = validTime(value);
      if (time) out[key] = time;
    }
    return out;
  };
  return {
    tombstones,
    preferenceStamps: numericMap(raw.preferenceStamps),
    scalarStamps: numericMap(raw.scalarStamps),
    workspaceStamp: validTime(raw.workspaceStamp),
  };
}

function writeSyncMeta<T extends JsonRecord>(workspace: T, meta: SyncMeta): T {
  (workspace as JsonRecord)['_lifeosSync'] = meta;
  return workspace;
}

export function stampWorkspaceChanges<T extends JsonRecord>(
  previous: JsonRecord | null | undefined,
  workspace: T,
  timestamp = Date.now(),
): T {
  const meta = readSyncMeta(workspace);
  const old = previous ?? {};
  let changed = false;
  for (const name of COLLECTIONS) {
    const before = listMap(old[name]);
    const after = listMap(workspace[name]);
    for (const [key, item] of after) {
      const prior = before.get(key);
      if (item !== null && typeof item === 'object' && (!prior || !equal(prior, item))) {
        const record = item as JsonRecord;
        const previousTime = validTime(asRecord(prior)._lifeosUpdatedAt);
        record._lifeosUpdatedAt = Math.max(
          validTime(timestamp),
          previousTime + 1,
          validTime(meta.tombstones[name]?.[key]) + 1,
        );
        if (record._lifeosUpdatedAt === 0) record._lifeosUpdatedAt = 1;
        changed = true;
      }
      const itemTime = validTime(asRecord(item)._lifeosUpdatedAt);
      if (itemTime > validTime(meta.tombstones[name]?.[key])) delete meta.tombstones[name]?.[key];
    }
    for (const [key, prior] of before) {
      if (!after.has(key)) {
        const previousTime = validTime(asRecord(prior)._lifeosUpdatedAt);
        const rows = meta.tombstones[name] ?? (meta.tombstones[name] = {});
        rows[key] = Math.max(validTime(timestamp), previousTime + 1, validTime(rows[key]));
        changed = true;
      }
    }
    if (!equal(old[name] ?? [], workspace[name] ?? [])) changed = true;
  }
  if (!equal(old.timer, workspace.timer)) {
    meta.scalarStamps.timer = Math.max(
      validTime(timestamp),
      validTime(meta.scalarStamps.timer) + 1,
    );
    changed = true;
  }
  if (changed) meta.workspaceStamp = Math.max(validTime(timestamp), meta.workspaceStamp + 1);
  return writeSyncMeta(workspace, meta);
}

export function stampPreferenceChanges<T extends JsonRecord>(
  previous: JsonRecord | null | undefined,
  preferences: JsonRecord,
  workspace: T,
  timestamp = Date.now(),
): T {
  const meta = readSyncMeta(workspace);
  const old = previous ?? {};
  let changed = false;
  const keys = new Set([...Object.keys(old), ...Object.keys(preferences)]);
  for (const key of keys) {
    if (key === 'summaries') {
      const before = asRecord(old.summaries);
      const after = asRecord(preferences.summaries);
      for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (!equal(before[field], after[field])) {
          const stampKey = `summaries.${field}`;
          meta.preferenceStamps[stampKey] = Math.max(
            validTime(timestamp),
            validTime(meta.preferenceStamps[stampKey]) + 1,
          );
          changed = true;
        }
      }
    } else if (!equal(old[key], preferences[key])) {
      meta.preferenceStamps[key] = Math.max(
        validTime(timestamp),
        validTime(meta.preferenceStamps[key]) + 1,
      );
      changed = true;
    }
  }
  if (changed) meta.workspaceStamp = Math.max(validTime(timestamp), meta.workspaceStamp + 1);
  return writeSyncMeta(workspace, meta);
}

export function mergeSnapshots(
  baseValue: SyncSnapshot | null | undefined,
  localValue: SyncSnapshot | null | undefined,
  remoteValue: SyncSnapshot | null | undefined,
  options: {
    localFallbackTime?: number;
    remoteFallbackTime?: number;
    localPreferenceFallbackTime?: number;
    remotePreferenceFallbackTime?: number;
  } = {},
): WorkspaceSnapshot {
  const base = baseValue ?? {};
  const local = localValue ?? {};
  const remote = remoteValue ?? {};
  const baseWorkspace = asRecord(base.workspace);
  const localWorkspace = asRecord(local.workspace);
  const remoteWorkspace = asRecord(remote.workspace);
  const baseMeta = readSyncMeta(baseWorkspace);
  const localMeta = readSyncMeta(localWorkspace);
  const remoteMeta = readSyncMeta(remoteWorkspace);
  const mergedMeta = readSyncMeta({
    _lifeosSync: { tombstones: {}, preferenceStamps: {}, scalarStamps: {}, workspaceStamp: 0 },
  }) as SyncMeta & JsonRecord;

  for (const name of COLLECTIONS) {
    const all = new Map<string, unknown>();
    for (const item of [
      ...asArray(remoteWorkspace[name]),
      ...asArray(localWorkspace[name]),
      ...asArray(baseWorkspace[name]),
    ])
      all.set(recordKey(item), item);
    const baseMap = listMap(baseWorkspace[name]);
    const localMap = listMap(localWorkspace[name]);
    const remoteMap = listMap(remoteWorkspace[name]);
    const output: unknown[] = [];

    for (const key of all.keys()) {
      const baseItem = baseMap.get(key);
      const localItem = localMap.get(key);
      const remoteItem = remoteMap.get(key);
      const localChanged = !equal(localItem, baseItem);
      const remoteChanged = !equal(remoteItem, baseItem);
      let chosen: unknown;
      if (!localChanged) chosen = remoteItem;
      else if (!remoteChanged) chosen = localItem;
      else if (equal(localItem, remoteItem)) chosen = localItem;
      else {
        const localTime =
          localItem !== undefined
            ? validTime(asRecord(localItem)._lifeosUpdatedAt)
            : validTime(localMeta.tombstones[name]?.[key]) || validTime(options.localFallbackTime);
        const remoteTime =
          remoteItem !== undefined
            ? validTime(asRecord(remoteItem)._lifeosUpdatedAt)
            : validTime(remoteMeta.tombstones[name]?.[key]) ||
              validTime(options.remoteFallbackTime);
        chosen =
          localTime === 0 && remoteTime === 0
            ? localItem
            : localTime > remoteTime
              ? localItem
              : remoteItem;
      }
      const deleteAt = Math.max(
        validTime(localMeta.tombstones[name]?.[key]),
        validTime(remoteMeta.tombstones[name]?.[key]),
      );
      const chosenAt = validTime(asRecord(chosen)._lifeosUpdatedAt);
      if (chosen !== undefined && deleteAt > 0 && deleteAt >= chosenAt) {
        chosen = undefined;
        (mergedMeta.tombstones[name] ??= {})[key] = deleteAt;
      } else if (chosen !== undefined) {
        output.push(copy(chosen));
        if (deleteAt) (mergedMeta.tombstones[name] ??= {})[key] = deleteAt;
      } else if (deleteAt) {
        (mergedMeta.tombstones[name] ??= {})[key] = deleteAt;
      } else if (localChanged || remoteChanged) {
        const fallbackDeleteAt = Math.max(
          validTime(localMeta.workspaceStamp) || validTime(options.localFallbackTime),
          validTime(remoteMeta.workspaceStamp) || validTime(options.remoteFallbackTime),
        );
        if (fallbackDeleteAt) (mergedMeta.tombstones[name] ??= {})[key] = fallbackDeleteAt;
      }
    }

    const order = [...asArray(remoteWorkspace[name]), ...asArray(localWorkspace[name])].map(
      recordKey,
    );
    const rank = new Map(order.map((key, index) => [key, index]));
    output.sort(
      (left, right) =>
        (rank.get(recordKey(left)) ?? Number.MAX_SAFE_INTEGER) -
        (rank.get(recordKey(right)) ?? Number.MAX_SAFE_INTEGER),
    );

    const tombstoneSources = [
      mergedMeta.tombstones[name] ?? {},
      localMeta.tombstones[name] ?? {},
      remoteMeta.tombstones[name] ?? {},
    ];
    const tombstoneUnion: Record<string, number> = {};
    for (const source of tombstoneSources) {
      for (const [key, time] of Object.entries(source)) {
        tombstoneUnion[key] = Math.max(validTime(tombstoneUnion[key]), validTime(time));
      }
    }
    mergedMeta.tombstones[name] = tombstoneUnion;
    for (const item of output) {
      const key = recordKey(item);
      if (
        validTime(asRecord(item)._lifeosUpdatedAt) > validTime(mergedMeta.tombstones[name]?.[key])
      ) {
        delete mergedMeta.tombstones[name]?.[key];
      }
    }
    mergedMeta.tombstones[name] = Object.fromEntries(
      Object.entries(mergedMeta.tombstones[name] ?? {}).filter(([, time]) => validTime(time) > 0),
    );
    mergedMeta[`__list_${name}`] = output;
  }

  const arrayNames = new Set(
    [
      ...new Set([
        ...Object.keys(baseWorkspace),
        ...Object.keys(localWorkspace),
        ...Object.keys(remoteWorkspace),
      ]),
    ].filter(
      (key) =>
        Array.isArray(baseWorkspace[key]) ||
        Array.isArray(localWorkspace[key]) ||
        Array.isArray(remoteWorkspace[key]),
    ),
  );
  const outputWorkspace: JsonRecord = { ...remoteWorkspace, ...localWorkspace };
  for (const name of arrayNames) outputWorkspace[name] = mergedMeta[`__list_${name}`] ?? [];
  for (const name of COLLECTIONS) delete mergedMeta[`__list_${name}`];

  const scalarNames = new Set(
    [
      ...new Set([
        ...Object.keys(baseWorkspace),
        ...Object.keys(localWorkspace),
        ...Object.keys(remoteWorkspace),
      ]),
    ].filter((key) => key !== '_lifeosSync' && !arrayNames.has(key)),
  );
  for (const key of scalarNames) {
    const baseItem = baseWorkspace[key];
    const localItem = localWorkspace[key];
    const remoteItem = remoteWorkspace[key];
    const localChanged = !equal(localItem, baseItem);
    const remoteChanged = !equal(remoteItem, baseItem);
    if (!localChanged) outputWorkspace[key] = copy(remoteItem);
    else if (!remoteChanged) outputWorkspace[key] = copy(localItem);
    else if (equal(localItem, remoteItem)) outputWorkspace[key] = copy(localItem);
    else {
      const localTime =
        validTime(localMeta.scalarStamps[key]) ||
        validTime(localMeta.workspaceStamp) ||
        validTime(options.localFallbackTime);
      const remoteTime =
        validTime(remoteMeta.scalarStamps[key]) ||
        validTime(remoteMeta.workspaceStamp) ||
        validTime(options.remoteFallbackTime);
      outputWorkspace[key] = copy(localTime > remoteTime ? localItem : remoteItem);
    }
  }

  mergedMeta.preferenceStamps = { ...localMeta.preferenceStamps, ...remoteMeta.preferenceStamps };
  for (const key of new Set([
    ...Object.keys(localMeta.preferenceStamps),
    ...Object.keys(remoteMeta.preferenceStamps),
  ])) {
    mergedMeta.preferenceStamps[key] = Math.max(
      validTime(localMeta.preferenceStamps[key]),
      validTime(remoteMeta.preferenceStamps[key]),
    );
  }
  mergedMeta.scalarStamps = { ...localMeta.scalarStamps, ...remoteMeta.scalarStamps };
  for (const key of new Set([
    ...Object.keys(localMeta.scalarStamps),
    ...Object.keys(remoteMeta.scalarStamps),
  ])) {
    mergedMeta.scalarStamps[key] = Math.max(
      validTime(localMeta.scalarStamps[key]),
      validTime(remoteMeta.scalarStamps[key]),
    );
  }
  mergedMeta.workspaceStamp = Math.max(
    baseMeta.workspaceStamp,
    localMeta.workspaceStamp,
    remoteMeta.workspaceStamp,
    validTime(options.localFallbackTime),
    validTime(options.remoteFallbackTime),
  );
  outputWorkspace._lifeosSync = mergedMeta;

  const basePreferences = asRecord(base.preferences);
  const localPreferences = asRecord(local.preferences);
  const remotePreferences = asRecord(remote.preferences);
  const outputPreferences: JsonRecord = { ...remotePreferences, ...localPreferences };
  for (const key of new Set([
    ...Object.keys(basePreferences),
    ...Object.keys(localPreferences),
    ...Object.keys(remotePreferences),
  ])) {
    if (key === 'summaries') {
      const baseSummaries = asRecord(basePreferences.summaries);
      const localSummaries = asRecord(localPreferences.summaries);
      const remoteSummaries = asRecord(remotePreferences.summaries);
      const summary: JsonRecord = { ...remoteSummaries, ...localSummaries };
      for (const field of new Set([
        ...Object.keys(baseSummaries),
        ...Object.keys(localSummaries),
        ...Object.keys(remoteSummaries),
      ])) {
        const localChanged = !equal(localSummaries[field], baseSummaries[field]);
        const remoteChanged = !equal(remoteSummaries[field], baseSummaries[field]);
        if (!localChanged) summary[field] = copy(remoteSummaries[field]);
        else if (!remoteChanged) summary[field] = copy(localSummaries[field]);
        else if (!equal(localSummaries[field], remoteSummaries[field])) {
          const stampKey = `summaries.${field}`;
          const localTime =
            validTime(localMeta.preferenceStamps[stampKey]) ||
            validTime(options.localPreferenceFallbackTime);
          const remoteTime =
            validTime(remoteMeta.preferenceStamps[stampKey]) ||
            validTime(options.remotePreferenceFallbackTime) ||
            validTime(options.remoteFallbackTime);
          summary[field] = copy(
            localTime > remoteTime ? localSummaries[field] : remoteSummaries[field],
          );
        }
      }
      outputPreferences.summaries = summary;
    } else {
      const localChanged = !equal(localPreferences[key], basePreferences[key]);
      const remoteChanged = !equal(remotePreferences[key], basePreferences[key]);
      if (!localChanged) outputPreferences[key] = copy(remotePreferences[key]);
      else if (!remoteChanged) outputPreferences[key] = copy(localPreferences[key]);
      else if (!equal(localPreferences[key], remotePreferences[key])) {
        const localTime =
          validTime(localMeta.preferenceStamps[key]) ||
          validTime(options.localPreferenceFallbackTime);
        const remoteTime =
          validTime(remoteMeta.preferenceStamps[key]) ||
          validTime(options.remotePreferenceFallbackTime) ||
          validTime(options.remoteFallbackTime);
        outputPreferences[key] = copy(
          localTime > remoteTime ? localPreferences[key] : remotePreferences[key],
        );
      }
    }
  }

  return {
    workspace: outputWorkspace as unknown as WorkspaceSnapshot['workspace'],
    preferences: outputPreferences as unknown as WorkspaceSnapshot['preferences'],
  };
}

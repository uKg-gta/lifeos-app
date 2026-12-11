import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  EmptyState,
  Field,
  Panel,
  SwitchRow,
  TextButton,
} from '../../src/components/NativeUI';
import {
  defaultPreferences,
  defaultWorkspace,
  mergePreferences,
  normalizePreferences,
  normalizeWorkspace,
} from '../../src/core/workspace';
import type { Preferences, Workspace } from '../../src/core/types';
import {
  backupRecordCounts,
  mergeBackupWorkspace,
  parseBackupText,
} from '../../src/core/backup-utils';
import { workspaceSync } from '../../src/services/workspace-sync';
import { currentSnapshot, useLifeOSStore } from '../../src/store/lifeos-store';
import { ACCENT_NAMES } from '../../src/theme/tokens';
import type { ReminderCategory } from '../../src/core/reminders';
import { saveReminderSettings } from '../../src/services/reminder-settings';
import {
  ensureAndroidNotificationChannel,
  readAndroidNotificationPermission,
  refreshAndroidReminders,
  requestAndroidNotificationPermission,
} from '../../src/services/reminder-scheduler';
import { useThemeTokens } from '../../src/theme/use-theme';

const MODULES = [
  ['tasks', 'Tasks'],
  ['habits', 'Habits'],
  ['projects', 'Goals'],
  ['study', 'Study'],
  ['focus', 'Focus timer'],
  ['library', 'Library'],
  ['notes', 'Notes'],
  ['finance', 'Finance'],
  ['calendar', 'Calendar'],
] as const;
export default function SettingsScreen() {
  const preferences = useLifeOSStore((state) => state.preferences);
  const workspace = useLifeOSStore((state) => state.workspace);
  const userId = useLifeOSStore((state) => state.user?.id ?? null);
  const reminderSettings = useLifeOSStore((state) => state.reminderSettings);
  const setReminderSettings = useLifeOSStore((state) => state.setReminderSettings);
  const theme = useThemeTokens();
  const [notificationPermission, setNotificationPermission] = useState<{
    granted: boolean;
    canAskAgain: boolean;
    status: string;
  } | null>(null);
  const [reminderBusy, setReminderBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    void ensureAndroidNotificationChannel()
      .then(() => readAndroidNotificationPermission())
      .then((permission) => {
        if (active) setNotificationPermission(permission);
      })
      .catch(() => {
        if (active)
          setNotificationPermission({ granted: false, canAskAgain: false, status: 'unknown' });
      });
    return () => {
      active = false;
    };
  }, []);

  const persistReminderSettings = async (next: typeof reminderSettings) => {
    if (!userId) throw new Error('Sign in to save reminder preferences.');
    setReminderSettings(next);
    await saveReminderSettings(userId, next);
    await refreshAndroidReminders(workspace, preferences.studyTargetMins, next);
  };

  const enableReminders = async () => {
    if (!userId || reminderBusy) return;
    setReminderBusy(true);
    try {
      let permission = await readAndroidNotificationPermission();
      if (!permission.granted) permission = await requestAndroidNotificationPermission();
      setNotificationPermission(permission);
      if (!permission.granted) {
        Alert.alert(
          'Notifications not allowed',
          permission.canAskAgain
            ? 'Allow notifications in the Android permission prompt, then try again.'
            : 'Notification permission is blocked. Open Android settings and allow LifeOS notifications.',
          permission.canAskAgain
            ? [{ text: 'OK' }]
            : [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Open settings',
                  onPress: () => {
                    void Linking.openSettings();
                  },
                },
              ],
        );
        return;
      }
      await persistReminderSettings({ ...reminderSettings, enabled: true });
      Alert.alert('Reminders enabled', 'LifeOS will schedule reminders on this Android device.');
    } catch (error) {
      Alert.alert(
        'Could not enable reminders',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setReminderBusy(false);
    }
  };

  const saveReminderPreferences = async () => {
    if (!userId || reminderBusy) return;
    setReminderBusy(true);
    try {
      await persistReminderSettings(reminderSettings);
      Alert.alert('Preferences saved', 'Your Android reminder categories have been saved.');
    } catch (error) {
      Alert.alert(
        'Could not save preferences',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setReminderBusy(false);
    }
  };

  const turnOffReminders = async () => {
    if (!userId || reminderBusy) return;
    setReminderBusy(true);
    try {
      await persistReminderSettings({ ...reminderSettings, enabled: false });
      Alert.alert(
        'Reminders turned off',
        'Scheduled LifeOS reminders have been cancelled on this device.',
      );
    } catch (error) {
      Alert.alert(
        'Could not turn off reminders',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setReminderBusy(false);
    }
  };

  const updateReminderCategory = (category: ReminderCategory, enabled: boolean) => {
    setReminderSettings({
      ...reminderSettings,
      categories: { ...reminderSettings.categories, [category]: enabled },
    });
  };

  const [resetDay, setResetDay] = useState(String(preferences.budgetResetDay));
  const [targetHours, setTargetHours] = useState(
    String(Math.floor(preferences.studyTargetMins / 60)),
  );
  const [targetMinutes, setTargetMinutes] = useState(String(preferences.studyTargetMins % 60));
  const [busy, setBusy] = useState(false);
  const [backupCounts, setBackupCounts] = useState<Record<string, number> | null>(null);
  const [pendingBackup, setPendingBackup] = useState<{
    workspace: Workspace;
    preferences: Preferences;
    fileName: string;
  } | null>(null);

  const updatePreference = <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    void workspaceSync.updatePreferences((p) => {
      p[key] = value;
    });
  };
  const toggleModule = (id: string, visible: boolean) =>
    void workspaceSync.updatePreferences((p) => {
      p.hiddenModules = visible
        ? p.hiddenModules.filter((value) => value !== id)
        : [...new Set([...p.hiddenModules, id])];
    });
  const saveBudgetReset = () => {
    const value = Math.floor(Number(resetDay));
    if (!Number.isFinite(value) || value < 1 || value > 28) {
      Alert.alert('Invalid reset day', 'Choose a day from 1 to 28.');
      return;
    }
    void workspaceSync.updatePreferences((p) => {
      p.budgetResetDay = value;
    });
  };
  const saveTarget = () => {
    const hours = Math.floor(Number(targetHours || '0'));
    const mins = Math.floor(Number(targetMinutes || '0'));
    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(mins) ||
      hours < 0 ||
      hours > 24 ||
      mins < 0 ||
      mins > 59
    ) {
      Alert.alert('Invalid target', 'Enter hours (0–24) and minutes (0–59).');
      return;
    }
    const total = hours * 60 + mins;
    if (total < 5 || total > 1440) {
      Alert.alert('Invalid target', 'Set a daily study target between 5 minutes and 24 hours.');
      return;
    }
    void workspaceSync.updatePreferences((p) => {
      p.studyTargetMins = total;
    });
    useLifeOSStore.getState().showToast('Daily study target saved.');
  };
  const writeAndShareBackup = async (
    snapshot: ReturnType<typeof currentSnapshot>,
    label: string,
  ) => {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `lifeos-${label}-${timestamp}.json`;
    const payload = {
      app: 'LifeOS',
      backupVersion: 1,
      exportedAt: new Date().toISOString(),
      workspace: snapshot.workspace,
      preferences: snapshot.preferences,
    };
    const json = JSON.stringify(payload, null, 2);
    if (Platform.OS === 'web') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
      URL.revokeObjectURL(url);
      return;
    }
    const directory = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
    if (!directory) throw new Error('File storage is unavailable on this device.');
    const uri = directory + fileName;
    await FileSystem.writeAsStringAsync(uri, json, { encoding: FileSystem.EncodingType.UTF8 });
    if (!(await Sharing.isAvailableAsync()))
      throw new Error('File sharing is not available on this device.');
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: 'Save LifeOS backup',
    });
  };
  const exportBackup = async () => {
    setBusy(true);
    try {
      await writeAndShareBackup(currentSnapshot(), 'backup');
    } catch (error) {
      Alert.alert(
        'Backup export failed',
        error instanceof Error ? error.message : 'Could not export the workspace backup.',
      );
    } finally {
      setBusy(false);
    }
  };
  const importBackup = async () => {
    setBusy(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const raw = await FileSystem.readAsStringAsync(picked.assets[0].uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const parsed = parseBackupText(raw);
      if (!parsed) throw new Error('This does not look like a valid LifeOS backup.');
      const incoming = normalizeWorkspace(parsed.workspace);
      const incomingPreferences = normalizePreferences(parsed.preferences ?? {});
      const counts = backupRecordCounts(parsed.workspace);
      setBackupCounts(counts);
      setPendingBackup({
        workspace: incoming,
        preferences: incomingPreferences,
        fileName: picked.assets[0].name,
      });
    } catch (error) {
      Alert.alert(
        'Could not read backup',
        error instanceof Error ? error.message : 'The selected file could not be imported.',
      );
    } finally {
      setBusy(false);
    }
  };
  const applyBackup = (mode: 'replace' | 'merge') => {
    if (!pendingBackup || busy) return;
    const selected = pendingBackup;
    Alert.alert(
      mode === 'replace' ? 'Replace workspace?' : 'Merge backup?',
      mode === 'replace'
        ? 'LifeOS will first export a safety copy, then replace workspace records. Preferences are merged with the imported preferences.'
        : 'LifeOS will first export a safety copy. Matching records will be updated and new records added.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: mode === 'replace' ? 'Replace' : 'Merge',
          style: mode === 'replace' ? 'destructive' : 'default',
          onPress: () => {
            setBusy(true);
            const previous = currentSnapshot();
            void (async () => {
              try {
                await writeAndShareBackup(previous, 'before-restore');
                const nextSnapshot = {
                  workspace:
                    mode === 'replace'
                      ? selected.workspace
                      : mergeBackupWorkspace(previous.workspace, selected.workspace),
                  preferences: mergePreferences(previous.preferences, selected.preferences),
                };
                useLifeOSStore.getState().setSnapshot(nextSnapshot);
                await workspaceSync.markDirty();
                const saved = await workspaceSync.flushCloud();
                if (!saved) {
                  useLifeOSStore.getState().setSnapshot(previous);
                  await workspaceSync.markDirty();
                  await workspaceSync.flushCloud();
                  Alert.alert(
                    'Restore not confirmed',
                    'The previous workspace has been restored. The backup was not applied.',
                  );
                  return;
                }
                setPendingBackup(null);
                setBackupCounts(null);
                Alert.alert(
                  'Backup restored',
                  mode === 'replace'
                    ? 'The workspace has been replaced from the selected backup.'
                    : 'New records have been merged; matching records were updated.',
                );
              } catch (error) {
                useLifeOSStore.getState().setSnapshot(previous);
                await workspaceSync.markDirty();
                Alert.alert(
                  'Restore failed',
                  error instanceof Error
                    ? error.message
                    : 'Your previous workspace has been restored.',
                );
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ],
    );
  };
  const resetPreferences = () =>
    Alert.alert(
      'Reset preferences?',
      'Appearance, profile and planning preferences will return to defaults. Workspace records will remain unchanged.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset preferences',
          style: 'destructive',
          onPress: () =>
            void workspaceSync.updatePreferences((p) => Object.assign(p, defaultPreferences())),
        },
      ],
    );
  const resetWorkspace = () =>
    Alert.alert(
      'Reset workspace?',
      'This permanently clears all workspace records from the synced workspace. Preferences remain unchanged. Export a backup first if you may need these records.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              'Final confirmation',
              'Delete tasks, habits, notes, goals, study records, finance records and all other workspace data?',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete workspace',
                  style: 'destructive',
                  onPress: () => {
                    if (busy) return;
                    setBusy(true);
                    const previous = currentSnapshot();
                    useLifeOSStore.getState().setSnapshot({
                      workspace: defaultWorkspace(),
                      preferences: previous.preferences,
                    });
                    void workspaceSync
                      .markDirty()
                      .then(() => workspaceSync.flushCloud())
                      .then((saved) => {
                        if (saved) {
                          Alert.alert(
                            'Workspace reset',
                            'The empty workspace was saved to your account. Your preferences were kept.',
                          );
                          return;
                        }
                        useLifeOSStore.getState().setSnapshot(previous);
                        return workspaceSync.markDirty().then(() => {
                          Alert.alert(
                            'Reset not confirmed',
                            'The previous workspace has been restored on this device. Reconnect and retry.',
                          );
                        });
                      })
                      .catch((error: unknown) => {
                        useLifeOSStore.getState().setSnapshot(previous);
                        void workspaceSync.markDirty();
                        Alert.alert(
                          'Reset failed',
                          error instanceof Error
                            ? error.message
                            : 'The previous workspace was restored.',
                        );
                      })
                      .finally(() => setBusy(false));
                  },
                },
              ],
            ),
        },
      ],
    );

  return (
    <ScreenSurface
      title="Settings"
      subtitle="Appearance, workspace preferences, module visibility and backups."
    >
      <Panel
        title="Push notifications"
        right={
          <View
            style={{
              borderRadius: 20,
              paddingHorizontal: 10,
              paddingVertical: 4,
              backgroundColor: theme.surfaceRaised,
            }}
          >
            <BodyText
              text={
                Platform.OS !== 'android'
                  ? 'Android only'
                  : reminderSettings.enabled && notificationPermission?.granted
                    ? 'Enabled'
                    : notificationPermission?.status === 'denied'
                      ? 'Permission denied'
                      : 'Not enabled'
              }
              size={10}
              strong
            />
          </View>
        }
      >
        {Platform.OS === 'android' ? (
          <>
            <BodyText
              text="Reminders are scheduled locally on this Android device using your latest synced workspace. They do not use browser push."
              muted
            />
            <SwitchRow
              label="Tasks · due-date reminders"
              value={reminderSettings.categories.tasks}
              onChange={(value) => updateReminderCategory('tasks', value)}
            />
            <SwitchRow
              label="Study · daily study target"
              value={reminderSettings.categories.study}
              onChange={(value) => updateReminderCategory('study', value)}
            />
            <SwitchRow
              label="Habits · daily check-in"
              value={reminderSettings.categories.habits}
              onChange={(value) => updateReminderCategory('habits', value)}
            />
            <SwitchRow
              label="Exams · countdown reminders"
              value={reminderSettings.categories.exams}
              onChange={(value) => updateReminderCategory('exams', value)}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <ActionButton
                label={reminderBusy ? 'Working…' : 'Enable on this device'}
                onPress={() => void enableReminders()}
                disabled={reminderBusy || !userId}
              />
              <ActionButton
                label="Save preferences"
                variant="secondary"
                onPress={() => void saveReminderPreferences()}
                disabled={reminderBusy || !userId}
              />
              <ActionButton
                label="Turn off"
                variant="danger"
                onPress={() => void turnOffReminders()}
                disabled={reminderBusy || !userId || !reminderSettings.enabled}
              />
            </View>
            {notificationPermission &&
            !notificationPermission.granted &&
            notificationPermission.status === 'denied' &&
            !notificationPermission.canAskAgain ? (
              <ActionButton
                label="Open Android notification settings"
                variant="secondary"
                onPress={() => void Linking.openSettings()}
              />
            ) : null}
            <BodyText
              text="Reminder slots follow the original dispatcher: tasks and study at 8 AM, 3 PM and 10 PM; habits and exams at 8 AM. Exam reminders cover the next seven days."
              muted
              size={11}
            />
          </>
        ) : (
          <BodyText
            text={
              Platform.OS === 'web'
                ? 'Reminders run in the Android app. Browser reminders are not configured in this native port.'
                : 'Local reminders are currently available in the Android app.'
            }
            muted
          />
        )}
      </Panel>
      <Panel title="Appearance">
        <ChoiceField
          label="Theme"
          value={preferences.theme}
          options={['dark', 'light', 'system']}
          onChange={(v) => updatePreference('theme', v as Preferences['theme'])}
        />
        <ChoiceField
          label="Accent colour"
          value={preferences.accent}
          options={ACCENT_NAMES}
          onChange={(v) => updatePreference('accent', v as Preferences['accent'])}
        />
        <ChoiceField
          label="Density"
          value={preferences.density}
          options={['compact', 'comfortable', 'spacious']}
          onChange={(v) => updatePreference('density', v as Preferences['density'])}
        />
        <ChoiceField
          label="Font size"
          value={preferences.font}
          options={['small', 'default', 'large']}
          onChange={(v) => updatePreference('font', v as Preferences['font'])}
        />
      </Panel>
      <Panel title="Date and time">
        <ChoiceField
          label="Clock"
          value={preferences.clock}
          options={['12', '24']}
          onChange={(v) => updatePreference('clock', v as '12' | '24')}
        />
        <ChoiceField
          label="Date format"
          value={preferences.dateFormat}
          options={['dmy', 'mdy', 'iso']}
          onChange={(v) => updatePreference('dateFormat', v as Preferences['dateFormat'])}
        />
        <BodyText text="Calendar weeks start on Monday." muted size={11} />
      </Panel>
      <Panel title="Finance and study">
        <Field
          label="Budget cycle reset day (1–28)"
          value={resetDay}
          onChangeText={setResetDay}
          keyboardType="numeric"
        />
        <ActionButton label="Save budget reset day" onPress={saveBudgetReset} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Daily study target (hours)"
              value={targetHours}
              onChangeText={setTargetHours}
              keyboardType="numeric"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Daily study target (minutes)"
              value={targetMinutes}
              onChangeText={setTargetMinutes}
              keyboardType="numeric"
            />
          </View>
        </View>
        <ActionButton label="Save study target" onPress={saveTarget} />
      </Panel>
      <Panel title="Dashboard summaries">
        <SwitchRow
          label="Today's tasks"
          value={preferences.summaries.tasks}
          onChange={(v) => updatePreference('summaries', { ...preferences.summaries, tasks: v })}
        />
        <SwitchRow
          label="Study progress"
          value={preferences.summaries.study}
          onChange={(v) => updatePreference('summaries', { ...preferences.summaries, study: v })}
        />
        <SwitchRow
          label="Habits"
          value={preferences.summaries.habits}
          onChange={(v) => updatePreference('summaries', { ...preferences.summaries, habits: v })}
        />
      </Panel>
      <Panel title="Module visibility">
        <BodyText
          text="Hidden modules remain in your workspace. Their data is not deleted."
          muted
          size={11}
        />
        {MODULES.map(([id, label]) => (
          <SwitchRow
            key={id}
            label={label}
            value={!preferences.hiddenModules.includes(id)}
            onChange={(visible) => toggleModule(id, visible)}
          />
        ))}
      </Panel>
      <Panel title="Backup and restore">
        <BodyText
          text="Export a JSON copy of the whole workspace. Import validates the file and shows its record counts before you merge or replace."
          muted
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <ActionButton
            label={busy ? 'Working…' : 'Export backup'}
            disabled={busy}
            onPress={() => void exportBackup()}
          />
          <ActionButton
            label={busy ? 'Working…' : 'Import backup'}
            variant="secondary"
            disabled={busy}
            onPress={() => void importBackup()}
          />
        </View>
        {pendingBackup ? (
          <>
            <BodyText text={`Validated backup: ${pendingBackup.fileName}`} strong />
            <BodyText
              text={`Imported ${Object.values(backupCounts ?? {}).reduce((a, b) => a + b, 0)} records across ${Object.keys(backupCounts ?? {}).length} categories. Current workspace: ${workspace.tasks.length} tasks, ${workspace.habits.length} habits.`}
              muted
            />
            <ActionButton
              label="Merge new records (keep existing)"
              onPress={() => applyBackup('merge')}
            />
            <ActionButton
              label="Replace entire workspace"
              variant="danger"
              onPress={() => applyBackup('replace')}
            />
            <TextButton
              label="Cancel restore"
              onPress={() => {
                setPendingBackup(null);
                setBackupCounts(null);
              }}
            />
          </>
        ) : (
          <EmptyState text="No backup selected." />
        )}
      </Panel>
      <Panel title="Reset options">
        <BodyText
          text="Resetting preferences leaves your records untouched. Resetting the workspace requires two confirmations and a confirmed cloud save; otherwise the previous local snapshot is restored."
          muted
        />
        <ActionButton label="Reset preferences" variant="secondary" onPress={resetPreferences} />
        <ActionButton
          label="Reset workspace"
          variant="danger"
          disabled={busy}
          onPress={resetWorkspace}
        />
      </Panel>
    </ScreenSurface>
  );
}

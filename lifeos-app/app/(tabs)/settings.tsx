import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import {
  ActionButton,
  BodyText,
  ChoiceField,
  DatePickerField,
  Field,
  Panel,
  SelectField,
  SwitchRow,
} from '../../src/components/NativeUI';
import { defaultWorkspace } from '../../src/core/workspace';
import type { Preferences } from '../../src/core/types';
import { workspaceSync } from '../../src/services/workspace-sync';
import { currentSnapshot, useLifeOSStore } from '../../src/store/lifeos-store';
import { ACCENT_NAMES, TYPOGRAPHY } from '../../src/theme/tokens';
import type { ReminderCategory } from '../../src/core/reminders';
import { saveReminderSettings } from '../../src/services/reminder-settings';
import {
  ensureAndroidNotificationChannel,
  readAndroidNotificationPermission,
  refreshAndroidReminders,
  requestAndroidNotificationPermission,
} from '../../src/services/reminder-scheduler';
import { useAppUpdate } from '../../src/components/AppUpdateProvider';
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
  ['calendar', 'Progress'],
] as const;

function ordinalDay(n: number): string {
  if (n >= 11 && n <= 13) return `${n}th of each month`;
  const mod = n % 10;
  const suffix = mod === 1 ? 'st' : mod === 2 ? 'nd' : mod === 3 ? 'rd' : 'th';
  return `${n}${suffix} of each month`;
}

const RESET_DAY_OPTIONS = Array.from({ length: 28 }, (_, index) => {
  const day = index + 1;
  return { value: String(day), label: ordinalDay(day) };
});

function formatTargetLabel(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export default function SettingsScreen() {
  const preferences = useLifeOSStore((state) => state.preferences);
  const workspace = useLifeOSStore((state) => state.workspace);
  const userId = useLifeOSStore((state) => state.user?.id ?? null);
  const reminderSettings = useLifeOSStore((state) => state.reminderSettings);
  const setReminderSettings = useLifeOSStore((state) => state.setReminderSettings);
  const t = useThemeTokens();
  const appUpdate = useAppUpdate();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;

  const [notificationPermission, setNotificationPermission] = useState<{
    granted: boolean;
    canAskAgain: boolean;
    status: string;
  } | null>(null);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [targetHours, setTargetHours] = useState(
    String(Math.floor(preferences.studyTargetMins / 60)),
  );
  const [targetMinutes, setTargetMinutes] = useState(String(preferences.studyTargetMins % 60));
  const [busy, setBusy] = useState(false);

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

  const resetWorkspace = () =>
    Alert.alert(
      'Reset workspace?',
      'Permanently clear records in your cloud workspace on all devices. Preferences remain unchanged.',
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

  const pushBadgeText =
    Platform.OS !== 'android'
      ? 'Android only'
      : reminderSettings.enabled && notificationPermission?.granted
        ? 'Enabled'
        : notificationPermission?.status === 'denied'
          ? 'Permission denied'
          : 'Not enabled';

  return (
    <ScreenSurface
      title="Settings"
      titleSize={34}
      subtitle="Make LifeOS fit your day. Your preferences and records sync to your private cloud workspace."
    >
      <Panel title="Appearance">
        <BodyText text="A consistent look across LifeOS" muted size={12} />
        <ChoiceField
          label="Theme"
          value={preferences.theme}
          options={['system', 'dark', 'light']}
          onChange={(v) => updatePreference('theme', v as Preferences['theme'])}
        />
        <ChoiceField
          label="Interface density"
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
        <ChoiceField
          label="Accent colour"
          value={preferences.accent}
          options={ACCENT_NAMES}
          onChange={(v) => updatePreference('accent', v as Preferences['accent'])}
        />
        <BodyText text="Changes highlights, active navigation and buttons." muted size={11} />
      </Panel>

      <Panel title="Workspace">
        <BodyText text="Keep navigation relevant without deleting anything" muted size={12} />
        <View style={{ gap: 2 }}>
          <BodyText text="Sidebar modules" strong />
          <BodyText
            text="Dashboard and Settings always stay visible. Hiding a module never deletes its records."
            muted
            size={12}
          />
        </View>
        {MODULES.map(([id, label]) => (
          <SwitchRow
            key={id}
            label={label}
            value={!preferences.hiddenModules.includes(id)}
            onChange={(visible) => toggleModule(id, visible)}
          />
        ))}
        <View style={[styles.subHead, { borderTopColor: t.border }]}>
          <Text
            allowFontScaling
            style={{
              color: t.text,
              fontSize: 15 * scale,
              fontFamily: TYPOGRAPHY.bodyBold,
              fontWeight: '700',
            }}
          >
            Dashboard summaries
          </Text>
        </View>
        <SwitchRow
          label="Today's tasks"
          value={preferences.summaries.tasks}
          onChange={(v) => updatePreference('summaries', { ...preferences.summaries, tasks: v })}
        />
        <SwitchRow
          label="Today's expenses"
          value={preferences.summaries.expenses !== false}
          onChange={(v) => updatePreference('summaries', { ...preferences.summaries, expenses: v })}
        />
        <SwitchRow
          label="Today's habits"
          value={preferences.summaries.habits}
          onChange={(v) => updatePreference('summaries', { ...preferences.summaries, habits: v })}
        />
      </Panel>

      <Panel title="Time & planning">
        <BodyText text="Date, study target, and progress preferences" muted size={12} />
        <View style={{ gap: 4 }}>
          <Text allowFontScaling style={[styles.label, { color: t.muted, fontSize: 11 * scale }]}>
            Week starts
          </Text>
          <View
            style={[
              styles.readonlyBox,
              { backgroundColor: t.surfaceRaised, borderColor: t.border },
            ]}
          >
            <BodyText text="Monday" muted />
          </View>
          <BodyText text="Monday is used throughout LifeOS." muted size={11} />
        </View>

        <ChoiceField
          label="Clock format"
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

        <View style={{ gap: 8 }}>
          <View style={styles.targetHeader}>
            <Text allowFontScaling style={[styles.label, { color: t.muted, fontSize: 11 * scale }]}>
              Daily study target
            </Text>
            <Text
              allowFontScaling
              style={{
                color: t.text,
                fontSize: 12 * scale,
                fontFamily: TYPOGRAPHY.bodyBold,
                fontWeight: '700',
              }}
            >
              {formatTargetLabel(preferences.studyTargetMins)}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field
                label="Hours"
                value={targetHours}
                onChangeText={setTargetHours}
                keyboardType="numeric"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Minutes"
                value={targetMinutes}
                onChangeText={setTargetMinutes}
                keyboardType="numeric"
              />
            </View>
          </View>
          <ActionButton label="Save target" variant="secondary" onPress={saveTarget} />
          <BodyText text="Customisable · drives your weekly study target" muted size={11} />
        </View>

        <View style={{ gap: 6 }}>
          <DatePickerField
            label="Progress year start date"
            value={preferences.progressStartDate || `${new Date().getFullYear()}-01-01`}
            onChange={(val) => updatePreference('progressStartDate', val)}
          />
          <BodyText
            text="Sets the starting date of your 1-year Progress trend (defaults to 1 Jan)."
            muted
            size={11}
          />
          {preferences.progressStartDate ? (
            <ActionButton
              label="Reset to 1 Jan"
              variant="secondary"
              onPress={() => updatePreference('progressStartDate', '')}
            />
          ) : null}
        </View>

        <SelectField
          label="Monthly budget reset"
          value={String(preferences.budgetResetDay)}
          options={RESET_DAY_OPTIONS}
          onChange={(val) => updatePreference('budgetResetDay', Number(val))}
        />
        <BodyText
          text="Income and budget cycle run from this date through the day before the next reset."
          muted
          size={11}
        />
      </Panel>

      <Panel
        title="Push notifications"
        right={
          <View style={[styles.pill, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}>
            <BodyText text={pushBadgeText} size={10} strong />
          </View>
        }
      >
        <BodyText text="Reminders from LifeOS, even when it is closed" muted size={12} />
        {Platform.OS === 'android' ? (
          <>
            <BodyText
              text="Choose which reminders LifeOS can send to this device. Reminders are scheduled locally using your synced workspace."
              muted
            />
            <SwitchRow
              label="Tasks · due-date reminders"
              value={reminderSettings.categories.tasks}
              onChange={(value) => updateReminderCategory('tasks', value)}
            />
            <SwitchRow
              label="Study · daily study prompt"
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
              text="Reminder times: 1:00 PM & 5:00 PM for pending tasks and study; 10:00 AM & 2:00 PM for habits; 8:00 AM for exams. Active study timers stay live in your notification shade."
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

      <Panel
        title="App updates"
        right={
          <View style={[styles.pill, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}>
            <BodyText
              text={
                appUpdate.currentVersionCode > 0
                  ? `v${appUpdate.currentVersion} · Build ${appUpdate.currentVersionCode}`
                  : `v${appUpdate.currentVersion}`
              }
              size={10}
              strong
            />
          </View>
        }
      >
        <BodyText
          text="Check GitHub Releases for newer signed Android preview builds and install them directly inside LifeOS."
          muted
          size={12}
        />
        {Platform.OS === 'android' ? (
          <>
            {appUpdate.availableUpdate ? (
              <BodyText
                text={`Update available: ${appUpdate.availableUpdate.title} (Build ${appUpdate.availableUpdate.versionCode}).`}
                strong
                size={13}
              />
            ) : appUpdate.checkError ? (
              <BodyText text={appUpdate.checkError} muted size={12} />
            ) : appUpdate.lastCheckedAt ? (
              <BodyText
                text="You are on the latest available Android preview build."
                muted
                size={12}
              />
            ) : (
              <BodyText
                text="Automatic update checks run when LifeOS opens on Android."
                muted
                size={12}
              />
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <ActionButton
                label={appUpdate.checking ? 'Checking…' : 'Check for updates'}
                variant="secondary"
                disabled={appUpdate.checking}
                onPress={() => void appUpdate.checkNow({ silent: false })}
              />
              {appUpdate.availableUpdate ? (
                <ActionButton
                  label={`Install Build ${appUpdate.availableUpdate.versionCode}`}
                  onPress={appUpdate.openUpdateModal}
                />
              ) : null}
            </View>
          </>
        ) : (
          <BodyText text="In-app APK updates are available in the Android app." muted size={12} />
        )}
      </Panel>

      <Panel
        title="Cloud storage"
        right={
          <View style={[styles.pill, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}>
            <BodyText text="Cloud" size={10} strong />
          </View>
        }
      >
        <BodyText text="Your workspace syncs to your signed-in account" muted size={12} />
        <BodyText
          text="LifeOS keeps a copy on this device for offline use and syncs it to your cloud workspace when connected. Sign in with the same Google account on other devices to share entries."
          muted
        />
        <View style={[styles.notice, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}>
          <BodyText
            text="You can keep adding and changing entries offline. They sync when this device reconnects."
            muted
            size={12}
          />
        </View>
        <View style={[styles.resetRow, { borderTopColor: t.border }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <BodyText text="Reset workspace" strong />
            <BodyText
              text="Permanently clear records in your cloud workspace on all devices."
              muted
              size={12}
            />
          </View>
          <ActionButton
            label="Reset workspace"
            variant="danger"
            disabled={busy}
            onPress={resetWorkspace}
          />
        </View>
      </Panel>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  subHead: {
    paddingTop: 14,
    marginTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontWeight: '700',
  },
  readonlyBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  targetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  notice: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resetRow: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

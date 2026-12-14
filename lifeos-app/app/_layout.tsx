import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { AppUpdateProvider } from '../src/components/AppUpdateProvider';
import { supabase } from '../src/services/supabase';
import { workspaceSync } from '../src/services/workspace-sync';
import { useLifeOSStore } from '../src/store/lifeos-store';
import { useThemeTokens } from '../src/theme/use-theme';
import { dayKey } from '../src/core/date-utils';
import { createRecordId } from '../src/core/sync-core';
import {
  applyFocusTimerNotificationAction,
  focusTimerSeconds,
  resolveExpiredFocusTimer,
} from '../src/core/focus-utils';
import { formatMinutes } from '../src/core/format-utils';
import { rolloverWorkspace } from '../src/core/rollover';
import {
  DEFAULT_REMINDER_SETTINGS,
  reminderScheduleFingerprint,
  resolveNotificationRoute,
} from '../src/core/reminders';
import { loadReminderSettings } from '../src/services/reminder-settings';
import {
  cancelFocusCompletionNotification,
  refreshAndroidReminders,
  scheduleFocusCompletionNotification,
} from '../src/services/reminder-scheduler';
import {
  consumePendingFocusTimerActions,
  dismissFocusTimerNotification,
  subscribeFocusTimerNotificationActions,
  syncFocusTimerNotification,
} from '../src/services/focus-timer-notification';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const router = useRouter();
  const activationKey = useRef<string | null>(null);
  const lastReminderSignature = useRef<string | null>(null);
  const handledNotificationId = useRef<string | null>(null);
  const actionDrainQueue = useRef<Promise<void>>(Promise.resolve());
  const theme = useThemeTokens();
  const userId = useLifeOSStore((state) => state.user?.id ?? null);
  const workspace = useLifeOSStore((state) => state.workspace);
  const studyTargetMins = useLifeOSStore((state) => state.preferences.studyTargetMins);
  const reminderSettings = useLifeOSStore((state) => state.reminderSettings);
  const focusTimer = useLifeOSStore((state) => state.workspace.timer);
  const isReady = useLifeOSStore((state) => state.isReady);
  const [loadedReminderUserId, setLoadedReminderUserId] = useState<string | null>(null);

  const drainFocusNotificationActions = useCallback((): Promise<void> => {
    if (Platform.OS !== 'android') return Promise.resolve();
    const run = actionDrainQueue.current.then(async () => {
      if (!useLifeOSStore.getState().isReady) return;
      const pending = await consumePendingFocusTimerActions();
      if (!pending.length) return;
      let loggedMinutes: number | null = null;
      await workspaceSync.updateWorkspace((w) => {
        for (const action of pending) {
          const outcome = applyFocusTimerNotificationAction(w.timer, action, createRecordId());
          if (!outcome.changed) continue;
          Object.assign(w.timer, outcome.nextTimer);
          if (outcome.session) {
            w.sessions.unshift(outcome.session);
            loggedMinutes = outcome.session.minutes;
          }
        }
      });
      if (loggedMinutes !== null) {
        useLifeOSStore.getState().showToast(`Session saved · ${formatMinutes(loggedMinutes)}.`);
        void workspaceSync.flushCloud();
      }
    });
    actionDrainQueue.current = run.catch(() => undefined);
    return run;
  }, []);

  useEffect(() => {
    let mounted = true;
    const handleSession = async (
      session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session'],
    ) => {
      if (!mounted) return;
      if (session?.user) {
        const userId = session.user.id;
        if (activationKey.current === userId) return;
        activationKey.current = userId;
        try {
          await workspaceSync.activate(session.user);
        } finally {
          if (activationKey.current === userId) activationKey.current = null;
        }
      } else {
        activationKey.current = null;
        const currentUser = useLifeOSStore.getState().user;
        if (currentUser) await workspaceSync.deactivate();
        if (mounted) {
          useLifeOSStore.getState().resetSignedOut();
          useLifeOSStore.getState().setReady(true);
        }
      }
    };

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      void handleSession(session);
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        useLifeOSStore.getState().setReady(true);
        useLifeOSStore.getState().setSync('error', error.message);
        return;
      }
      void handleSession(data.session);
    });
    const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      void workspaceSync.setOnline(
        state.isConnected !== false && state.isInternetReachable !== false,
      );
    });
    const appStateSubscription =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', (state) => {
            if (state === 'active') {
              void supabase.auth.startAutoRefresh();
              void workspaceSync.handleAppResume();
            } else {
              void workspaceSync.handleAppBackground().finally(() => {
                void supabase.auth.stopAutoRefresh();
              });
            }
          });
    if (Platform.OS !== 'web' && AppState.currentState === 'active') {
      void supabase.auth.startAutoRefresh();
    }

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
      unsubscribeNetInfo();
      appStateSubscription?.remove();
      if (Platform.OS !== 'web') void supabase.auth.stopAutoRefresh();
      void workspaceSync.deactivate();
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded) void SplashScreen.hideAsync();
  }, [fontsLoaded]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void loadReminderSettings(userId).then((settings) => {
      if (!active) return;
      useLifeOSStore.getState().setReminderSettings(settings);
      setLoadedReminderUserId(userId);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (!userId || !isReady || loadedReminderUserId !== userId) {
      if (lastReminderSignature.current !== 'disabled') {
        lastReminderSignature.current = 'disabled';
        void refreshAndroidReminders(workspace, studyTargetMins, DEFAULT_REMINDER_SETTINGS);
      }
      return;
    }
    const signature = `${userId}:${reminderScheduleFingerprint(workspace, studyTargetMins, reminderSettings)}`;
    if (lastReminderSignature.current === signature) return;
    lastReminderSignature.current = signature;
    void refreshAndroidReminders(workspace, studyTargetMins, reminderSettings).catch(
      () => undefined,
    );
  }, [userId, isReady, loadedReminderUserId, workspace, studyTargetMins, reminderSettings]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (!userId || !isReady) {
      dismissFocusTimerNotification();
      return;
    }
    syncFocusTimerNotification(focusTimer);
  }, [userId, isReady, focusTimer]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !userId || !isReady) return;
    const unsubscribe = subscribeFocusTimerNotificationActions(() => {
      void drainFocusNotificationActions();
    });
    return unsubscribe;
  }, [userId, isReady, drainFocusNotificationActions]);

  useEffect(() => {
    if (
      Platform.OS !== 'android' ||
      !userId ||
      !isReady ||
      focusTimer.mode !== 'countdown' ||
      !focusTimer.running ||
      !focusTimer.startedAt
    ) {
      void cancelFocusCompletionNotification().catch(() => undefined);
      return;
    }
    const elapsed = Math.floor((Date.now() - focusTimer.startedAt) / 1000);
    const remaining = Math.max(0, focusTimer.remaining - elapsed);
    if (remaining > 0) void scheduleFocusCompletionNotification(remaining).catch(() => undefined);
    else void cancelFocusCompletionNotification().catch(() => undefined);
  }, [
    userId,
    isReady,
    focusTimer.mode,
    focusTimer.running,
    focusTimer.startedAt,
    focusTimer.remaining,
  ]);

  useEffect(() => {
    if (!isReady) return;
    const completeIfExpired = () => {
      const current = useLifeOSStore.getState();
      if (!current.isReady) return;
      const resolution = resolveExpiredFocusTimer(
        current.workspace.timer,
        Date.now(),
        createRecordId(),
      );
      if (!resolution.completed) return;
      let logged = false;
      void workspaceSync
        .updateWorkspace((w) => {
          const latest = resolveExpiredFocusTimer(w.timer, Date.now(), resolution.session.id);
          if (!latest.completed) return;
          logged = true;
          w.sessions.unshift(latest.session);
          Object.assign(w.timer, latest.nextTimer);
        })
        .then(() => {
          if (logged) {
            useLifeOSStore
              .getState()
              .showToast(`Focus session completed · ${formatMinutes(resolution.session.minutes)}.`);
          }
        });
    };

    const reconcileFocusState = () => {
      void drainFocusNotificationActions().finally(completeIfExpired);
    };

    reconcileFocusState();
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const activeTimer = useLifeOSStore.getState().workspace.timer;
    if (activeTimer.running && activeTimer.mode === 'countdown' && activeTimer.startedAt !== null) {
      const remainingSeconds = focusTimerSeconds(activeTimer, Date.now());
      if (remainingSeconds > 0) {
        timeoutHandle = setTimeout(reconcileFocusState, remainingSeconds * 1000 + 250);
      }
    }
    const appStateSub =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', (state) => {
            if (state === 'active') reconcileFocusState();
          });
    return () => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      appStateSub?.remove();
    };
  }, [
    isReady,
    focusTimer.mode,
    focusTimer.running,
    focusTimer.startedAt,
    focusTimer.remaining,
    drainFocusNotificationActions,
  ]);

  useEffect(() => {
    if (Platform.OS === 'web' || !isReady || !userId) return;
    let pendingTimeout: ReturnType<typeof setTimeout> | null = null;
    const handleResponse = (
      response: Notifications.NotificationResponse | null,
      deferForColdStart: boolean,
    ) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handledNotificationId.current === id) return;
      const data = response.notification.request.content.data as
        Record<string, unknown> | undefined;
      const route = resolveNotificationRoute(data);
      if (!route) return;
      handledNotificationId.current = id;
      if (deferForColdStart) {
        pendingTimeout = setTimeout(() => router.push(route), 0);
      } else {
        router.push(route);
      }
    };
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => handleResponse(response, true))
      .catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleResponse(response, false);
    });
    return () => {
      if (pendingTimeout) clearTimeout(pendingTimeout);
      sub.remove();
    };
  }, [router, isReady, userId]);

  useEffect(() => {
    let lastCheckedDay = '';
    const checkDay = () => {
      if (!useLifeOSStore.getState().isReady) return;
      const today = dayKey();
      const checkKey = `${useLifeOSStore.getState().user?.id ?? 'signed-out'}:${today}`;
      if (checkKey === lastCheckedDay) return;
      lastCheckedDay = checkKey;
      const result = rolloverWorkspace(useLifeOSStore.getState().workspace, new Date());
      if (result.changed)
        void workspaceSync.updateWorkspace((workspace) => {
          Object.assign(workspace, result.workspace);
        });
      const current = useLifeOSStore.getState();
      if (current.user && Platform.OS === 'android') {
        lastReminderSignature.current = `${current.user.id}:${reminderScheduleFingerprint(current.workspace, current.preferences.studyTargetMins, current.reminderSettings)}`;
        void refreshAndroidReminders(
          current.workspace,
          current.preferences.studyTargetMins,
          current.reminderSettings,
        ).catch(() => undefined);
      }
    };
    checkDay();
    const interval = setInterval(checkDay, 30000);
    const appStateSubscription =
      Platform.OS === 'web'
        ? null
        : AppState.addEventListener('change', (state) => {
            if (state === 'active') {
              checkDay();
              const current = useLifeOSStore.getState();
              if (current.user && Platform.OS === 'android') {
                lastReminderSignature.current = `${current.user.id}:${reminderScheduleFingerprint(current.workspace, current.preferences.studyTargetMins, current.reminderSettings)}`;
                void refreshAndroidReminders(
                  current.workspace,
                  current.preferences.studyTargetMins,
                  current.reminderSettings,
                ).catch(() => undefined);
              }
            }
          });
    const onVisibilityChange = () => {
      if (document.hidden) {
        void workspaceSync.handleAppBackground();
      } else {
        checkDay();
        void workspaceSync.handleAppResume();
        const current = useLifeOSStore.getState();
        if (current.user && Platform.OS === 'android')
          void refreshAndroidReminders(
            current.workspace,
            current.preferences.studyTargetMins,
            current.reminderSettings,
          ).catch(() => undefined);
      }
    };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(interval);
      appStateSubscription?.remove();
      if (Platform.OS === 'web')
        document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppUpdateProvider>
          <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.background },
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="(tabs)" />
          </Stack>
        </AppUpdateProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

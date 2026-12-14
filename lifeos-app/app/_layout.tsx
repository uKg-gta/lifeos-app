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
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../src/services/supabase';
import { workspaceSync } from '../src/services/workspace-sync';
import { useLifeOSStore } from '../src/store/lifeos-store';
import { useThemeTokens } from '../src/theme/use-theme';
import { dayKey } from '../src/core/date-utils';
import { rolloverWorkspace } from '../src/core/rollover';
import { DEFAULT_REMINDER_SETTINGS } from '../src/core/reminders';
import { loadReminderSettings } from '../src/services/reminder-settings';
import {
  cancelFocusCompletionNotification,
  refreshAndroidReminders,
  scheduleFocusCompletionNotification,
} from '../src/services/reminder-scheduler';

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
  const activationKey = useRef<string | null>(null);
  const theme = useThemeTokens();
  const userId = useLifeOSStore((state) => state.user?.id ?? null);
  const workspace = useLifeOSStore((state) => state.workspace);
  const studyTargetMins = useLifeOSStore((state) => state.preferences.studyTargetMins);
  const reminderSettings = useLifeOSStore((state) => state.reminderSettings);
  const focusTimer = useLifeOSStore((state) => state.workspace.timer);
  const isReady = useLifeOSStore((state) => state.isReady);
  const [loadedReminderUserId, setLoadedReminderUserId] = useState<string | null>(null);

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
      void refreshAndroidReminders(workspace, studyTargetMins, DEFAULT_REMINDER_SETTINGS);
      return;
    }
    void refreshAndroidReminders(workspace, studyTargetMins, reminderSettings).catch(
      () => undefined,
    );
  }, [userId, isReady, loadedReminderUserId, workspace, studyTargetMins, reminderSettings]);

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
      if (current.user && Platform.OS === 'android')
        void refreshAndroidReminders(
          current.workspace,
          current.preferences.studyTargetMins,
          current.reminderSettings,
        ).catch(() => undefined);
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
              if (current.user && Platform.OS === 'android')
                void refreshAndroidReminders(
                  current.workspace,
                  current.preferences.studyTargetMins,
                  current.reminderSettings,
                ).catch(() => undefined);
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
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

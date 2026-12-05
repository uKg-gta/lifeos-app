import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import NetInfo from '@react-native-community/netinfo';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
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

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  const activationKey = useRef<string | null>(null);
  const theme = useThemeTokens();

  useEffect(() => {
    let mounted = true;
    const handleSession = async (session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']) => {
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
      void workspaceSync.setOnline(state.isConnected !== false && state.isInternetReachable !== false);
    });
    const appStateSubscription = Platform.OS === 'web'
      ? null
      : AppState.addEventListener('change', (state) => {
          if (state === 'active') void supabase.auth.startAutoRefresh();
          else void supabase.auth.stopAutoRefresh();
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
    let lastCheckedDay = '';
    const checkDay = () => {
      if (!useLifeOSStore.getState().isReady) return;
      const today = dayKey();
      const checkKey = `${useLifeOSStore.getState().user?.id ?? 'signed-out'}:${today}`;
      if (checkKey === lastCheckedDay) return;
      lastCheckedDay = checkKey;
      const result = rolloverWorkspace(useLifeOSStore.getState().workspace, new Date());
      if (result.changed) void workspaceSync.updateWorkspace((workspace) => { Object.assign(workspace, result.workspace); });
    };
    checkDay();
    const interval = setInterval(checkDay, 30000);
    const appStateSubscription = Platform.OS === 'web' ? null : AppState.addEventListener('change', (state) => { if (state === 'active') checkDay(); });
    const onVisibilityChange = () => { if (!document.hidden) checkDay(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(interval);
      appStateSubscription?.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);


  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

import { Feather } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { signInWithGoogle } from '../src/services/auth';
import { workspaceSync } from '../src/services/workspace-sync';
import { useLifeOSStore } from '../src/store/lifeos-store';
import { useThemeTokens } from '../src/theme/use-theme';
import { SyncIndicator } from '../src/components/SyncIndicator';

export default function EntryScreen() {
  const user = useLifeOSStore((state) => state.user);
  const isReady = useLifeOSStore((state) => state.isReady);
  const syncStatus = useLifeOSStore((state) => state.syncStatus);
  const syncMessage = useLifeOSStore((state) => state.syncMessage);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const theme = useThemeTokens();

  if (user && isReady) return <Redirect href="/home" />;
  if (!isReady) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} size="large" />
        <Text style={[styles.loading, { color: theme.muted }]}>
          {user ? 'Opening your saved workspace…' : 'Restoring your LifeOS session…'}
        </Text>
        {user && syncStatus === 'error' ? (
          <>
            <Text accessibilityRole="alert" style={[styles.error, { color: theme.danger }]}>
              {syncMessage}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void workspaceSync.activate(user)}
              style={[styles.retry, { borderColor: theme.borderStrong }]}
            >
              <Text style={[styles.retryText, { color: theme.text }]}>Retry connection</Text>
            </Pressable>
          </>
        ) : null}
      </View>
    );
  }

  const signIn = async () => {
    setWorking(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign-in could not be completed.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <View style={[styles.page, { backgroundColor: theme.background }]}>
      <View style={styles.top}>
        <SyncIndicator />
      </View>
      <View style={styles.content}>
        <View style={[styles.logo, { backgroundColor: theme.accent }]}>
          <Text style={styles.logoText}>L</Text>
        </View>
        <Text style={[styles.title, { color: theme.text }]}>LifeOS</Text>
        <Text style={[styles.kicker, { color: theme.accent }]}>YOUR PERSONAL COMMAND CENTRE</Text>
        <Text style={[styles.subtitle, { color: theme.muted }]}>
          Plan your day, organise your studies, protect your focus, and keep your personal workspace
          in sync.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={signIn}
          disabled={working}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.accent, opacity: pressed || working ? 0.8 : 1 },
          ]}
        >
          {working ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Feather name="log-in" size={18} color="#fff" />
          )}
          <Text style={styles.buttonText}>{working ? 'Connecting…' : 'Continue with Google'}</Text>
        </Pressable>
        {error ? (
          <Text accessibilityRole="alert" style={[styles.error, { color: theme.danger }]}>
            {error}
          </Text>
        ) : null}
        <Text style={[styles.privacy, { color: theme.muted }]}>
          Your existing LifeOS workspace is loaded from your account. No new workspace is created on
          sign-in.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 22, justifyContent: 'center' },
  top: { position: 'absolute', top: 20, right: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12 },
  loading: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  content: { width: '100%', maxWidth: 420, alignSelf: 'center', alignItems: 'center', gap: 15 },
  logo: { width: 58, height: 58, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  logoText: { color: '#fff', fontSize: 31, fontFamily: 'PlusJakartaSans_700Bold' },
  title: { fontSize: 38, fontFamily: 'PlusJakartaSans_700Bold', letterSpacing: -1 },
  kicker: { fontSize: 10, letterSpacing: 2, fontFamily: 'Inter_600SemiBold' },
  subtitle: {
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    marginBottom: 10,
  },
  button: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 22,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  buttonText: { color: '#fff', fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  error: {
    textAlign: 'center',
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    maxWidth: 360,
    lineHeight: 19,
  },
  retry: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  privacy: {
    textAlign: 'center',
    maxWidth: 360,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 8,
    fontFamily: 'Inter_400Regular',
  },
});

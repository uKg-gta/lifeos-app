import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { supabase } from './supabase';
import { workspaceSync } from './workspace-sync';
import { useLifeOSStore } from '../store/lifeos-store';

let googleConfigured = false;

function configureGoogleSignIn(): void {
  if (googleConfigured) return;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!webClientId)
    throw new Error('Google sign-in is not configured: add the Web OAuth client ID.');
  GoogleSignin.configure({
    webClientId,
    offlineAccess: false,
    ...(Platform.OS === 'ios' && iosClientId ? { iosClientId } : {}),
  });
  googleConfigured = true;
}

interface GoogleSignInResponseShape {
  type?: 'success' | 'cancelled' | string;
  data?: { idToken?: string | null } | null;
  idToken?: string | null;
  user?: { idToken?: string | null } | null;
}

export async function signInWithGoogle(): Promise<void> {
  if (Platform.OS === 'web') {
    const redirectTo =
      typeof window !== 'undefined' ? window.location?.href.split('#')[0] : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        ...(redirectTo ? { redirectTo } : {}),
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
    return;
  }

  configureGoogleSignIn();
  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }
  const response = await GoogleSignin.signIn();
  const normalized = response as unknown as GoogleSignInResponseShape;
  if (normalized.type === 'cancelled') return;
  const idToken = normalized.data?.idToken ?? normalized.idToken ?? normalized.user?.idToken;
  if (!idToken)
    throw new Error(
      'Google did not return an ID token. Check the Android and Web OAuth client configuration.',
    );
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
  if (error) throw error;
}

export async function signOutLifeOS(): Promise<void> {
  const saved = await workspaceSync.flushCloud();
  if (!saved && useLifeOSStore.getState().syncStatus !== 'synced') {
    throw new Error(
      'Sign-out paused because changes are not confirmed in the cloud. Reconnect and retry.',
    );
  }
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
  if (Platform.OS !== 'web') {
    try {
      await GoogleSignin.signOut();
    } catch {
      // Supabase sign-out succeeded; a provider-side cached selection is safe to retain.
    }
  }
  await workspaceSync.deactivate();
  useLifeOSStore.getState().resetSignedOut();
}

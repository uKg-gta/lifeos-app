import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signInWithGoogle, signOutLifeOS } from '../../src/services/auth';

const mocks = vi.hoisted(() => ({
  platformOS: 'android',
  googleConfigure: vi.fn(),
  googleHasPlayServices: vi.fn(),
  googleSignIn: vi.fn(),
  googleSignOut: vi.fn(),
  signInWithIdToken: vi.fn(),
  signInWithOAuth: vi.fn(),
  supabaseSignOut: vi.fn(),
  flushCloud: vi.fn(),
  deactivate: vi.fn(),
  resetSignedOut: vi.fn(),
  syncStatus: 'synced',
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mocks.platformOS;
    },
  },
}));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: mocks.googleConfigure,
    hasPlayServices: mocks.googleHasPlayServices,
    signIn: mocks.googleSignIn,
    signOut: mocks.googleSignOut,
  },
}));
vi.mock('../../src/services/supabase', () => ({
  supabase: {
    auth: {
      signInWithIdToken: mocks.signInWithIdToken,
      signInWithOAuth: mocks.signInWithOAuth,
      signOut: mocks.supabaseSignOut,
    },
  },
}));
vi.mock('../../src/services/workspace-sync', () => ({
  workspaceSync: { flushCloud: mocks.flushCloud, deactivate: mocks.deactivate },
}));
vi.mock('../../src/store/lifeos-store', () => ({
  useLifeOSStore: {
    getState: () => ({ syncStatus: mocks.syncStatus, resetSignedOut: mocks.resetSignedOut }),
  },
}));

describe('LifeOS authentication adapters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID', 'lifeos-test.apps.googleusercontent.com');
    mocks.platformOS = 'android';
    mocks.syncStatus = 'synced';
    mocks.googleHasPlayServices.mockResolvedValue(undefined);
    mocks.googleSignIn.mockResolvedValue({
      type: 'success',
      data: { idToken: 'test-google-id-token' },
    });
    mocks.signInWithIdToken.mockResolvedValue({ error: null });
    mocks.signInWithOAuth.mockResolvedValue({ error: null });
    mocks.supabaseSignOut.mockResolvedValue({ error: null });
    mocks.googleSignOut.mockResolvedValue(undefined);
    mocks.flushCloud.mockResolvedValue(true);
    mocks.deactivate.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('exchanges a native Google ID token with Supabase without an embedded browser', async () => {
    await signInWithGoogle();

    expect(mocks.googleConfigure).toHaveBeenCalledWith({
      webClientId: 'lifeos-test.apps.googleusercontent.com',
      offlineAccess: false,
    });
    expect(mocks.googleHasPlayServices).toHaveBeenCalledWith({
      showPlayServicesUpdateDialog: true,
    });
    expect(mocks.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'google',
      token: 'test-google-id-token',
    });
    expect(mocks.signInWithOAuth).not.toHaveBeenCalled();
  });

  it('uses standard Supabase OAuth redirect on the web build', async () => {
    mocks.platformOS = 'web';
    await signInWithGoogle();

    expect(mocks.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { queryParams: { prompt: 'select_account' } },
    });
    expect(mocks.googleSignIn).not.toHaveBeenCalled();
    expect(mocks.signInWithIdToken).not.toHaveBeenCalled();
  });

  it('blocks sign-out when local edits cannot be confirmed in the cloud', async () => {
    mocks.flushCloud.mockResolvedValue(false);
    mocks.syncStatus = 'offline';

    await expect(signOutLifeOS()).rejects.toThrow('Sign-out paused');
    expect(mocks.supabaseSignOut).not.toHaveBeenCalled();
    expect(mocks.deactivate).not.toHaveBeenCalled();
  });

  it('flushes and signs out locally without deleting the cloud workspace', async () => {
    await signOutLifeOS();

    expect(mocks.flushCloud).toHaveBeenCalledOnce();
    expect(mocks.supabaseSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(mocks.googleSignOut).toHaveBeenCalledOnce();
    expect(mocks.deactivate).toHaveBeenCalledOnce();
    expect(mocks.resetSignedOut).toHaveBeenCalledOnce();
  });
});

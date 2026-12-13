import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import { ActionButton, BodyText, Field, Panel } from '../../src/components/NativeUI';
import { supabase } from '../../src/services/supabase';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { TYPOGRAPHY } from '../../src/theme/tokens';
import { useThemeTokens } from '../../src/theme/use-theme';
import { formatTime } from '../../src/core/date-utils';
import { normalizeProfileText } from '../../src/core/profile-utils';

const ALPHABET_AVATARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function normalizedLetterAvatar(raw: string): string {
  const clean = raw.trim().toUpperCase();
  return ALPHABET_AVATARS.includes(clean) ? clean : '';
}

export default function ProfileScreen() {
  const preferences = useLifeOSStore((state) => state.preferences);
  const user = useLifeOSStore((state) => state.user);
  const syncStatus = useLifeOSStore((state) => state.syncStatus);
  const syncMessage = useLifeOSStore((state) => state.syncMessage);
  const lastSyncedAt = useLifeOSStore((state) => state.lastSyncedAt);
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;

  const [name, setName] = useState(preferences.name);
  const [motto, setMotto] = useState(preferences.motto);
  const [avatar, setAvatar] = useState(() => normalizedLetterAvatar(preferences.avatar));
  const [working, setWorking] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);

  const saveProfile = () => {
    void workspaceSync.updatePreferences((p) => {
      p.name = normalizeProfileText(name, 60);
      p.motto = normalizeProfileText(motto, 120);
      p.avatar = avatar;
    });
    useLifeOSStore.getState().showToast('Profile saved.');
  };

  const choosePicture = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      const mime = asset.mimeType ?? 'image/jpeg';
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mime)) {
        Alert.alert('Unsupported picture', 'Choose a JPEG, PNG, WebP or GIF image.');
        return;
      }
      let outputMime = 'image/jpeg';
      let base64: string | undefined;
      try {
        const resized = await manipulateAsync(asset.uri, [{ resize: { width: 256 } }], {
          compress: 0.8,
          format: SaveFormat.JPEG,
          base64: true,
        });
        base64 = resized.base64;
      } catch {
        outputMime = mime;
        base64 = await FileSystem.readAsStringAsync(asset.uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
      }
      if (!base64) {
        Alert.alert('Picture could not be added', 'Could not read image data.');
        return;
      }
      if (base64.length > 350000) {
        Alert.alert(
          'Picture too large',
          'Choose a smaller image. The profile picture limit is about 250 KB.',
        );
        return;
      }
      void workspaceSync.updatePreferences((p) => {
        p.picture = `data:${outputMime};base64,${base64}`;
      });
    } catch (error) {
      Alert.alert(
        'Picture could not be added',
        error instanceof Error ? error.message : 'Please try another image.',
      );
    }
  };

  const removePicture = () =>
    void workspaceSync.updatePreferences((p) => {
      p.picture = '';
    });

  const syncNow = () => {
    if (syncBusy) return;
    setSyncBusy(true);
    void workspaceSync
      .flushCloud()
      .then((ok) => (ok ? workspaceSync.syncNow() : undefined))
      .finally(() => setSyncBusy(false));
  };

  const reloadFromCloud = () =>
    Alert.alert(
      'Reload from cloud',
      'Replace unsynced local changes with the latest workspace saved in Supabase?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reload cloud',
          style: 'destructive',
          onPress: () => {
            if (syncBusy) return;
            setSyncBusy(true);
            void workspaceSync.reloadFromCloud().finally(() => setSyncBusy(false));
          },
        },
      ],
    );

  const syncStatusLabel =
    syncStatus === 'synced'
      ? 'Synced'
      : syncStatus === 'syncing'
        ? 'Syncing…'
        : syncStatus === 'offline'
          ? 'Offline'
          : 'Sync attention needed';
  const lastSyncedLabel = lastSyncedAt
    ? `Last synced at ${formatTime(new Date(lastSyncedAt), preferences.clock)}`
    : 'Not synced yet this session';

  const signOut = () =>
    Alert.alert(
      'Sign out of LifeOS',
      'Your saved workspace stays in your account. LifeOS will first confirm that pending changes are saved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => {
            if (working) return;
            setWorking(true);
            void workspaceSync
              .flushCloud()
              .then(async (saved) => {
                if (!saved) {
                  Alert.alert(
                    'Sign-out paused',
                    'The latest changes could not be confirmed in the cloud. Your workspace remains loaded. Reconnect and retry.',
                  );
                  return;
                }
                const { error } = await supabase.auth.signOut({ scope: 'local' });
                if (error) Alert.alert('Could not sign out', error.message);
              })
              .catch((error: unknown) => {
                Alert.alert(
                  'Could not sign out',
                  error instanceof Error ? error.message : 'Please retry.',
                );
              })
              .finally(() => setWorking(false));
          },
        },
      ],
    );

  return (
    <ScreenSurface
      title="Profile & account"
      titleSize={34}
      subtitle="Your personal identity and account controls, separate from workspace settings."
    >
      <Panel title="Your profile">
        <BodyText
          text="Your profile is part of your synced workspace preferences."
          muted
          size={12}
        />

        <View style={styles.profileHeader}>
          {preferences.picture ? (
            <Image
              source={{ uri: preferences.picture }}
              accessibilityLabel="Profile picture"
              style={styles.avatarCircle}
            />
          ) : avatar ? (
            <View
              accessibilityLabel={`Avatar ${avatar}`}
              style={[styles.avatarCircle, { backgroundColor: t.accent }]}
            >
              <Text allowFontScaling style={styles.avatarLetter}>
                {avatar}
              </Text>
            </View>
          ) : (
            <View
              accessibilityLabel="LifeOS logo avatar"
              style={[styles.avatarCircle, styles.lifeosLogoCircle, { borderColor: t.accent }]}
            >
              <Text allowFontScaling style={[styles.lifeosLogoLetter, { color: t.accent }]}>
                L
              </Text>
            </View>
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              allowFontScaling
              style={{
                color: t.text,
                fontSize: 18 * scale,
                fontFamily: TYPOGRAPHY.bodyBold,
                fontWeight: '700',
              }}
            >
              {name.trim() || 'Your workspace'}
            </Text>
            <BodyText text={motto.trim() || 'Personal workspace'} muted size={12} />
          </View>
        </View>

        <Field label="Display name" value={name} onChangeText={setName} placeholder="Your name" />
        <Field
          label="Personal motto (optional)"
          value={motto}
          onChangeText={setMotto}
          placeholder="A short guiding principle"
        />

        <View style={[styles.sectionDivider, { borderTopColor: t.border }]}>
          <BodyText text="Profile picture" strong />
          <BodyText
            text="Upload a picture or choose an alphabet avatar. Images are resized and compressed before saving."
            muted
            size={12}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            <ActionButton
              label="Choose photo"
              variant="secondary"
              onPress={() => void choosePicture()}
            />
            {preferences.picture ? (
              <ActionButton label="Remove picture" variant="secondary" onPress={removePicture} />
            ) : null}
          </View>
        </View>

        <View style={{ gap: 8 }}>
          <View style={styles.alphaHead}>
            <BodyText text="Alphabet avatar" strong />
            <BodyText
              text={
                avatar ? `Selected: ${avatar} (tap again for LifeOS logo)` : 'Default: LifeOS logo'
              }
              muted
              size={11}
            />
          </View>
          <View style={styles.alphaGrid}>
            {ALPHABET_AVATARS.map((letter) => {
              const selected = avatar === letter;
              return (
                <Pressable
                  key={letter}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${letter} avatar`}
                  accessibilityState={{ selected }}
                  onPress={() => setAvatar((current) => (current === letter ? '' : letter))}
                  style={[
                    styles.alphaBtn,
                    {
                      backgroundColor: selected ? t.accent : t.surfaceRaised,
                      borderColor: selected ? t.accent : t.border,
                    },
                  ]}
                >
                  <Text
                    allowFontScaling
                    style={{
                      color: selected ? '#fff' : t.text,
                      fontSize: 13 * scale,
                      fontFamily: TYPOGRAPHY.bodyBold,
                      fontWeight: '700',
                    }}
                  >
                    {letter}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <ActionButton label="Save profile" onPress={saveProfile} />
      </Panel>

      <Panel
        title="Sync"
        right={
          <View style={[styles.pill, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}>
            <BodyText text={syncStatusLabel} size={10} strong />
          </View>
        }
      >
        <BodyText text={lastSyncedLabel} strong size={13} />
        <BodyText text={`${syncMessage}. Background sync is always on.`} muted size={12} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <ActionButton
            label={syncBusy ? 'Syncing…' : 'Sync now'}
            disabled={syncBusy || !user}
            onPress={syncNow}
          />
          {syncStatus === 'error' ? (
            <ActionButton
              label="Reload from cloud"
              variant="danger"
              disabled={syncBusy || !user}
              onPress={reloadFromCloud}
            />
          ) : null}
        </View>
      </Panel>

      <Panel
        title="Login & account"
        right={
          <View style={[styles.pill, { backgroundColor: t.surfaceRaised, borderColor: t.border }]}>
            <BodyText text={user ? 'Connected' : 'Not signed in'} size={10} strong />
          </View>
        }
      >
        <BodyText text="Google sign-in and cloud-sync status" muted size={12} />
        <BodyText
          text={user?.email ?? 'Sign in with Google to sync this workspace across devices.'}
          strong={Boolean(user?.email)}
          muted={!user?.email}
        />
        <ActionButton
          label={working ? 'Signing out…' : 'Sign out'}
          variant="danger"
          disabled={working}
          onPress={signOut}
        />
      </Panel>
    </ScreenSurface>
  );
}

const styles = StyleSheet.create({
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 4,
  },
  avatarCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: '#fff',
    fontSize: 24,
    fontWeight: '700',
    fontFamily: TYPOGRAPHY.bodyBold,
  },
  lifeosLogoCircle: {
    backgroundColor: '#151821',
    borderWidth: 2,
  },
  lifeosLogoLetter: {
    fontSize: 30,
    fontWeight: '800',
    fontFamily: TYPOGRAPHY.bodyBold,
  },
  sectionDivider: {
    gap: 4,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  alphaHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  alphaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  alphaBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});

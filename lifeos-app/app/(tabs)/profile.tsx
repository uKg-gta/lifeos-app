import { useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { ScreenSurface } from '../../src/components/ScreenSurface';
import { ActionButton, BodyText, ChoiceField, Field, Panel } from '../../src/components/NativeUI';
import { supabase } from '../../src/services/supabase';
import { workspaceSync } from '../../src/services/workspace-sync';
import { useLifeOSStore } from '../../src/store/lifeos-store';
import { useThemeTokens } from '../../src/theme/use-theme';
import { normalizeProfileText } from '../../src/core/profile-utils';

const AVATARS = ['UG', 'U', 'L', '⭐', '◉', '📚', '🎯', '🌱'];
export default function ProfileScreen() {
  const preferences = useLifeOSStore((state) => state.preferences);
  const user = useLifeOSStore((state) => state.user);
  const theme = useThemeTokens();
  const [name, setName] = useState(preferences.name);
  const [motto, setMotto] = useState(preferences.motto);
  const [avatar, setAvatar] = useState(preferences.avatar || 'UG');
  const [working, setWorking] = useState(false);
  const saveProfile = () => {
    void workspaceSync.updatePreferences((p) => {
      p.name = normalizeProfileText(name, 60);
      p.motto = normalizeProfileText(motto, 120);
      p.avatar = avatar;
    });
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
      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      if (base64.length > 350000) {
        Alert.alert(
          'Picture too large',
          'Choose a smaller image. The profile picture limit is about 250 KB.',
        );
        return;
      }
      void workspaceSync.updatePreferences((p) => {
        p.picture = `data:${mime};base64,${base64}`;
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
    <ScreenSurface title="Profile" subtitle="Your identity and personal workspace details.">
      <Panel title="Profile preview">
        <View style={{ alignItems: 'center', paddingVertical: 12, gap: 9 }}>
          {preferences.picture ? (
            <Image
              source={{ uri: preferences.picture }}
              style={{ width: 76, height: 76, borderRadius: 38 }}
            />
          ) : (
            <View
              style={{
                width: 76,
                height: 76,
                borderRadius: 38,
                backgroundColor: theme.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>{avatar}</Text>
            </View>
          )}
          <Text style={{ color: theme.text, fontSize: 20, fontWeight: '800' }}>
            {name.trim() || 'Your workspace'}
          </Text>
          <BodyText text={motto || 'Personal workspace'} muted />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <ActionButton
            label="Choose picture"
            variant="secondary"
            onPress={() => void choosePicture()}
          />
          {preferences.picture ? (
            <ActionButton label="Remove picture" variant="danger" onPress={removePicture} />
          ) : null}
        </View>
      </Panel>
      <Panel title="Profile details">
        <Field label="Display name" value={name} onChangeText={setName} placeholder="Your name" />
        <Field
          label="Motto"
          value={motto}
          onChangeText={setMotto}
          placeholder="A line that keeps you focused"
        />
        <ChoiceField
          label="Avatar"
          value={avatar}
          options={AVATARS}
          onChange={(v) => setAvatar(String(v))}
        />
        <ActionButton label="Save profile" onPress={saveProfile} />
      </Panel>
      <Panel title="Account">
        <BodyText text={user?.email ?? 'Not signed in'} strong />
        <BodyText
          text="Your LifeOS workspace is linked to this account and synced through the existing Supabase backend."
          muted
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

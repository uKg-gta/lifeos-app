import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useLifeOSStore } from '../store/lifeos-store';
import { useThemeTokens } from '../theme/use-theme';

export function SyncIndicator({ compact = false }: { compact?: boolean }) {
  const status = useLifeOSStore((state) => state.syncStatus);
  const message = useLifeOSStore((state) => state.syncMessage);
  const theme = useThemeTokens();
  const icon =
    status === 'synced'
      ? 'check-circle'
      : status === 'syncing'
        ? 'refresh-cw'
        : status === 'offline'
          ? 'wifi-off'
          : 'alert-circle';
  const color = status === 'error' ? theme.danger : status === 'synced' ? theme.mint : theme.muted;
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Sync status: ${message}`}
      style={styles.row}
    >
      <Feather name={icon} size={14} color={color} />
      {compact ? null : (
        <Text numberOfLines={1} style={[styles.label, { color: theme.muted }]}>
          {status === 'synced'
            ? 'Synced'
            : status === 'syncing'
              ? 'Syncing'
              : status === 'offline'
                ? 'Offline'
                : 'Sync error'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontFamily: 'Inter_500Medium', fontSize: 12 },
});

import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useThemeTokens } from '../theme/use-theme';
import { TYPOGRAPHY } from '../theme/tokens';

interface ScreenSurfaceProps extends PropsWithChildren {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}
export function ScreenSurface({ title, subtitle, right, children }: ScreenSurfaceProps) {
  const theme = useThemeTokens();
  const compact = theme.density === 'compact';
  const spacious = theme.density === 'spacious';
  const fontScale = theme.font === 'large' ? 1.12 : theme.font === 'small' ? 0.92 : 1;
  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.background }]}
      contentContainerStyle={[
        styles.content,
        { padding: compact ? 15 : spacious ? 28 : 22, gap: compact ? 12 : spacious ? 24 : 18 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text
            accessibilityRole="header"
            allowFontScaling
            style={[styles.title, { color: theme.text, fontSize: 30 * fontScale }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              allowFontScaling
              style={[styles.subtitle, { color: theme.muted, fontSize: 14 * fontScale }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}
export function InfoCard({ title, description }: { title: string; description: string }) {
  const theme = useThemeTokens();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text
        accessibilityRole="header"
        allowFontScaling
        style={[styles.cardTitle, { color: theme.text }]}
      >
        {title}
      </Text>
      <Text allowFontScaling style={[styles.cardDescription, { color: theme.muted }]}>
        {description}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 22, paddingBottom: 38, gap: 18 },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 4,
  },
  headingCopy: { flex: 1, gap: 5 },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontFamily: TYPOGRAPHY.displayExtraBold,
  },
  subtitle: { fontSize: 14, lineHeight: 21, fontFamily: TYPOGRAPHY.body },
  card: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '700', fontFamily: 'PlusJakartaSans_700Bold' },
  cardDescription: { fontSize: 13, lineHeight: 20, fontFamily: 'Inter_400Regular' },
});

import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useThemeTokens } from '../theme/use-theme';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { FadeRise } from './Motion';

interface ScreenSurfaceProps extends PropsWithChildren {
  title: string;
  subtitle?: string;
  titleSize?: number;
  headerExtra?: ReactNode;
  right?: ReactNode;
}
export function ScreenSurface({
  title,
  subtitle,
  titleSize = 32,
  headerExtra,
  right,
  children,
}: ScreenSurfaceProps) {
  const theme = useThemeTokens();
  const compact = theme.density === 'compact';
  const spacious = theme.density === 'spacious';
  const fontScale = theme.font === 'large' ? 1.12 : theme.font === 'small' ? 0.92 : 1;
  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: theme.background }]}
      contentContainerStyle={[
        styles.content,
        {
          padding: compact ? 14 : spacious ? SPACING.xxl : SPACING.lg,
          gap: compact ? SPACING.md : spacious ? SPACING.xl : 16,
        },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <FadeRise distance={10} style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text
            accessibilityRole="header"
            allowFontScaling
            style={[
              styles.title,
              {
                color: theme.text,
                fontSize: titleSize * fontScale,
                lineHeight: Math.round(titleSize * fontScale * 1.12),
              },
            ]}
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
          {headerExtra ? <View style={styles.headerExtra}>{headerExtra}</View> : null}
        </View>
        {right}
      </FadeRise>
      <FadeRise
        delay={45}
        distance={12}
        style={{ gap: compact ? SPACING.md : spacious ? SPACING.xl : 16 }}
      >
        {children}
      </FadeRise>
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
  content: { padding: SPACING.lg, paddingBottom: 38, gap: 16 },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginBottom: SPACING.xs,
  },
  headingCopy: { flex: 1, gap: 5 },
  headerExtra: { marginTop: 10, alignItems: 'flex-start' },
  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontFamily: TYPOGRAPHY.displayExtraBold,
  },
  subtitle: { fontSize: 14, lineHeight: 21, fontFamily: TYPOGRAPHY.body },
  card: {
    borderWidth: 1,
    borderRadius: RADII.large,
    padding: SPACING.lg,
    gap: SPACING.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', fontFamily: TYPOGRAPHY.display },
  cardDescription: { fontSize: 14, lineHeight: 21, fontFamily: TYPOGRAPHY.body },
});

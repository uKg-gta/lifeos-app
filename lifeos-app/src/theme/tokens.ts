import type { AccentName, ThemePreference } from '../core/types';

export const ACCENT_NAMES: AccentName[] = [
  'gold',
  'green',
  'orange',
  'grey',
  'royal-blue',
  'rose-pink',
  'crimson-red',
  'teal',
];

const darkAccents: Record<AccentName, string> = {
  gold: '#B89A62',
  green: '#789681',
  orange: '#B17F68',
  grey: '#89939E',
  'royal-blue': '#7189AA',
  'rose-pink': '#B1849B',
  'crimson-red': '#A66F75',
  teal: '#57958D',
};

const lightAccents: Record<AccentName, string> = {
  gold: '#8A6B35',
  green: '#456B53',
  orange: '#92563F',
  grey: '#586575',
  'royal-blue': '#496483',
  'rose-pink': '#87566F',
  'crimson-red': '#87474F',
  teal: '#286F68',
};

export interface ThemeTokens {
  mode: 'dark' | 'light';
  background: string;
  surface: string;
  surfaceRaised: string;
  surfaceHighest: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  accentTint: string;
  accentBorder: string;
  mint: string;
  danger: string;
  warning: string;
}

export function resolveTheme(
  theme: ThemePreference,
  systemScheme: 'dark' | 'light' | null,
  accent: AccentName,
): ThemeTokens {
  const mode = theme === 'system' ? (systemScheme ?? 'dark') : theme;
  const accentColor = mode === 'dark' ? darkAccents[accent] : lightAccents[accent];
  if (mode === 'light') {
    return {
      mode,
      background: '#f3f5f9',
      surface: '#ffffff',
      surfaceRaised: '#edf1f7',
      surfaceHighest: '#e2e8f0',
      border: 'rgba(15, 23, 42, 0.08)',
      borderStrong: 'rgba(15, 23, 42, 0.18)',
      text: '#0f172a',
      muted: '#5b6778',
      accent: accentColor,
      accentSoft: `${accentColor}20`,
      accentTint: `${accentColor}14`,
      accentBorder: `${accentColor}38`,
      mint: '#047857',
      danger: '#b91c1c',
      warning: '#92400e',
    };
  }
  return {
    mode,
    background: '#101216',
    surface: '#171b22',
    surfaceRaised: '#1f2530',
    surfaceHighest: '#28303e',
    border: 'rgba(255, 255, 255, 0.07)',
    borderStrong: 'rgba(255, 255, 255, 0.15)',
    text: '#f5f7fb',
    muted: '#8c96a8',
    accent: accentColor,
    accentSoft: `${accentColor}26`,
    accentTint: `${accentColor}1a`,
    accentBorder: `${accentColor}48`,
    mint: '#10b981',
    danger: '#f87171',
    warning: '#f59e0b',
  };
}

export const TYPOGRAPHY = {
  display: 'PlusJakartaSans_700Bold',
  heading: 'PlusJakartaSans_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  displayExtraBold: 'PlusJakartaSans_700Bold',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADII = {
  small: 12,
  medium: 16,
  large: 20,
  xlarge: 24,
  pill: 999,
} as const;

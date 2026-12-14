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
      background: '#F6F4EE',
      surface: '#FFFFFF',
      surfaceRaised: '#EFECE4',
      surfaceHighest: '#E3DFD4',
      border: 'rgba(34, 29, 20, 0.085)',
      borderStrong: 'rgba(34, 29, 20, 0.19)',
      text: '#1B1915',
      muted: '#6C665C',
      accent: accentColor,
      accentSoft: `${accentColor}20`,
      accentTint: `${accentColor}12`,
      accentBorder: `${accentColor}42`,
      mint: '#047857',
      danger: '#b91c1c',
      warning: '#92400e',
    };
  }
  return {
    mode,
    background: '#0D0E11',
    surface: '#15171C',
    surfaceRaised: '#1E2128',
    surfaceHighest: '#292D36',
    border: 'rgba(236, 228, 214, 0.085)',
    borderStrong: 'rgba(236, 228, 214, 0.19)',
    text: '#F5F2EB',
    muted: '#9A958C',
    accent: accentColor,
    accentSoft: `${accentColor}28`,
    accentTint: `${accentColor}18`,
    accentBorder: `${accentColor}50`,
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
  displayExtraBold: 'PlusJakartaSans_800ExtraBold',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 18,
  xl: 22,
  xxl: 26,
} as const;

export const RADII = {
  small: 12,
  medium: 16,
  large: 22,
  xlarge: 26,
  pill: 999,
} as const;

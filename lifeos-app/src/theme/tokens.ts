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
      background: '#f8fafc',
      surface: '#ffffff',
      surfaceRaised: '#eef2f7',
      surfaceHighest: '#e2e8f0',
      border: 'rgba(15, 23, 42, 0.16)',
      borderStrong: 'rgba(15, 23, 42, 0.28)',
      text: '#0f172a',
      muted: '#475569',
      accent: accentColor,
      accentSoft: `${accentColor}1f`,
      mint: '#047857',
      danger: '#b91c1c',
      warning: '#92400e',
    };
  }
  return {
    mode,
    background: '#111315',
    surface: '#14171f',
    surfaceRaised: '#1b1f2a',
    surfaceHighest: '#222836',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    text: '#f6f8fb',
    muted: '#8b95a5',
    accent: accentColor,
    accentSoft: `${accentColor}1f`,
    mint: '#10b981',
    danger: '#f87171',
    warning: '#f59e0b',
  };
}

export const TYPOGRAPHY = {
  display: 'PlusJakartaSans_800ExtraBold',
  heading: 'PlusJakartaSans_800ExtraBold',
  body: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemibold: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  displayExtraBold: 'PlusJakartaSans_800ExtraBold',
};

export const RADII = { small: 10, medium: 14, large: 18, pill: 999 } as const;

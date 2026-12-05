import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useLifeOSStore } from '../store/lifeos-store';
import { resolveTheme } from './tokens';

export function useThemeTokens() {
  const preference = useLifeOSStore((state) => state.preferences.theme);
  const accent = useLifeOSStore((state) => state.preferences.accent);
  const system = useColorScheme();
  return useMemo(() => resolveTheme(preference, system, accent), [preference, system, accent]);
}

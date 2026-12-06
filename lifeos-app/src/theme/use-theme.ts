import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useLifeOSStore } from '../store/lifeos-store';
import { resolveTheme } from './tokens';

export function useThemeTokens() {
  const preference = useLifeOSStore((state) => state.preferences.theme);
  const accent = useLifeOSStore((state) => state.preferences.accent);
  const density = useLifeOSStore((state) => state.preferences.density);
  const font = useLifeOSStore((state) => state.preferences.font);
  const system = useColorScheme();
  return useMemo(
    () => ({ ...resolveTheme(preference, system, accent), density, font }),
    [preference, system, accent, density, font],
  );
}

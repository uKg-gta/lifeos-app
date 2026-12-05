import { Feather } from '@expo/vector-icons';
import { usePathname, useRouter, Slot } from 'expo-router';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type PressableStateCallbackType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLifeOSStore } from '../store/lifeos-store';
import { useThemeTokens } from '../theme/use-theme';
import { SyncIndicator } from './SyncIndicator';

const NAV_ITEMS = [
  { path: '/home', label: 'Home', icon: 'home' as const },
  { path: '/tasks', label: 'Tasks', icon: 'check-square' as const },
  { path: '/habits', label: 'Habits', icon: 'repeat' as const },
  { path: '/projects', label: 'Goals', icon: 'target' as const },
  { path: '/calendar', label: 'Calendar', icon: 'calendar' as const },
  { path: '/study', label: 'Study', icon: 'book-open' as const },
  { path: '/focus', label: 'Focus', icon: 'clock' as const },
  { path: '/notes', label: 'Notes', icon: 'file-text' as const },
  { path: '/finance', label: 'Finance', icon: 'pie-chart' as const },
  { path: '/library', label: 'Library', icon: 'bookmark' as const },
  { path: '/settings', label: 'Settings', icon: 'sliders' as const },
  { path: '/profile', label: 'Profile', icon: 'user' as const },
];
const PHONE_ITEMS = ['/home', '/tasks', '/study', '/focus'];

export function AppShell() {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const theme = useThemeTokens();
  const hiddenModules = useLifeOSStore((state) => state.preferences.hiddenModules);
  const visibleItems = NAV_ITEMS.filter((item) => !hiddenModules.includes(item.path.slice(1)));
  const active = visibleItems.find((item) => pathname.endsWith(item.path))?.path ?? '/home';

  const go = (path: string) => {
    setMoreOpen(false);
    router.push(path as never);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]} edges={['top', 'left', 'right', 'bottom']}>
      <View style={[styles.topbar, { borderBottomColor: theme.border }]}>
        <View style={styles.brand}>
          <View style={[styles.logo, { backgroundColor: theme.accent }]}><Text style={styles.logoLetter}>L</Text></View>
          <View>
            <Text style={[styles.brandName, { color: theme.text }]}>LifeOS</Text>
            <Text style={[styles.brandSub, { color: theme.muted }]}>PERSONAL COMMAND CENTRE</Text>
          </View>
        </View>
        <SyncIndicator />
      </View>

      <View style={styles.body}>
        {isWide ? (
          <View style={[styles.sidebar, { borderRightColor: theme.border, backgroundColor: theme.background }]}>
            <ScrollView contentContainerStyle={styles.navList}>
              <Text style={[styles.navCaption, { color: theme.muted }]}>WORKSPACE</Text>
              {visibleItems.map((item) => (
                <NavItem key={item.path} {...item} active={active === item.path} onPress={() => go(item.path)} />
              ))}
            </ScrollView>
          </View>
        ) : null}
        <View style={styles.content}><Slot /></View>
      </View>

      {!isWide ? (
        <View style={[styles.bottomBar, { borderTopColor: theme.border, backgroundColor: theme.surface }]}>
          {PHONE_ITEMS.filter((path) => visibleItems.some((item) => item.path === path)).map((path) => {
            const item = NAV_ITEMS.find((nav) => nav.path === path);
            if (!item) return null;
            return <PhoneNavItem key={path} item={item} selected={active === path} onPress={() => go(path)} />;
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="More sections" onPress={() => setMoreOpen(true)} style={styles.phoneItem}>
            <Feather name="grid" size={20} color={theme.muted} />
            <Text style={[styles.phoneLabel, { color: theme.muted }]}>More</Text>
          </Pressable>
        </View>
      ) : null}

      <Modal visible={moreOpen} transparent animationType="slide" onRequestClose={() => setMoreOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setMoreOpen(false)}>
          <Pressable onPress={(event) => event.stopPropagation()} style={[styles.moreSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.borderStrong }]} />
            <Text style={[styles.sheetTitle, { color: theme.text }]}>All sections</Text>
            <View style={styles.moreGrid}>
              {visibleItems.filter((item) => !PHONE_ITEMS.includes(item.path)).map((item) => (
                <Pressable key={item.path} accessibilityRole="button" onPress={() => go(item.path)} style={[styles.moreItem, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}>
                  <Feather name={item.icon} size={19} color={theme.accent} />
                  <Text style={[styles.moreLabel, { color: theme.text }]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function NavItem({ label, icon, active, onPress }: {
  path: string; label: string; icon: keyof typeof Feather.glyphMap; active: boolean; onPress: () => void;
}) {
  const theme = useThemeTokens();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
      style={({ hovered, pressed }: PressableStateCallbackType & { hovered?: boolean }) => [styles.navItem, { backgroundColor: active ? theme.accentSoft : hovered || pressed ? theme.surfaceRaised : 'transparent' }]}>
      <Feather name={icon} size={18} color={active ? theme.accent : theme.muted} />
      <Text style={[styles.navLabel, { color: active ? theme.text : theme.muted, fontFamily: active ? 'Inter_600SemiBold' : 'Inter_500Medium' }]}>{label}</Text>
    </Pressable>
  );
}

function PhoneNavItem({ item, selected, onPress }: {
  item: (typeof NAV_ITEMS)[number]; selected: boolean; onPress: () => void;
}) {
  const theme = useThemeTokens();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={styles.phoneItem}>
      <Feather name={item.icon} size={20} color={selected ? theme.accent : theme.muted} />
      <Text style={[styles.phoneLabel, { color: selected ? theme.accent : theme.muted }]}>{item.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topbar: { height: 66, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 19, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { height: 36, width: 36, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  logoLetter: { color: '#fff', fontSize: 20, fontWeight: '800', fontFamily: 'PlusJakartaSans_700Bold' },
  brandName: { fontSize: 16, lineHeight: 20, fontFamily: 'PlusJakartaSans_700Bold' },
  brandSub: { fontSize: 9, letterSpacing: 1.1, fontFamily: 'Inter_600SemiBold' },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sidebar: { width: 248, borderRightWidth: StyleSheet.hairlineWidth, padding: 14 },
  navList: { gap: 4, paddingBottom: 18 },
  navCaption: { fontSize: 10, fontFamily: 'Inter_600SemiBold', letterSpacing: 1.3, marginHorizontal: 10, marginTop: 12, marginBottom: 8 },
  navItem: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 11, paddingHorizontal: 12 },
  navLabel: { fontSize: 13 },
  content: { flex: 1, minWidth: 0 },
  bottomBar: { height: 64, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingBottom: 4 },
  phoneItem: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 4 },
  phoneLabel: { fontSize: 10, fontFamily: 'Inter_500Medium' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  moreSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, paddingBottom: 34, gap: 18 },
  sheetHandle: { width: 44, height: 4, borderRadius: 3, alignSelf: 'center' },
  sheetTitle: { fontSize: 20, fontFamily: 'PlusJakartaSans_700Bold' },
  moreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moreItem: { width: '31%', minHeight: 82, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 },
  moreLabel: { fontSize: 11, textAlign: 'center', fontFamily: 'Inter_500Medium' },
});

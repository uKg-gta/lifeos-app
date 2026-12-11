import { Feather } from '@expo/vector-icons';
import { usePathname, useRouter, Slot } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLifeOSStore } from '../store/lifeos-store';
import { useThemeTokens } from '../theme/use-theme';
import { TYPOGRAPHY } from '../theme/tokens';
import { searchWorkspace } from '../core/search';
import { toggledTheme } from '../core/profile-utils';
import { SyncIndicator } from './SyncIndicator';
import { workspaceSync } from '../services/workspace-sync';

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
const QUICK_ADD_ITEMS = [
  { type: 'task', label: 'Task', route: '/tasks' },
  { type: 'note', label: 'Note', route: '/notes' },
  { type: 'expense', label: 'Expense', route: '/finance' },
  { type: 'study', label: 'Study session', route: '/study' },
  { type: 'habit', label: 'Habit entry', route: '/habits' },
] as const;

export function AppShell() {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const theme = useThemeTokens();
  const workspace = useLifeOSStore((state) => state.workspace);
  const sidebarCollapsed = useLifeOSStore((state) => state.preferences.sidebarCollapsed);
  const searchResults = searchWorkspace(workspace, searchQuery);
  const hiddenModules = useLifeOSStore((state) => state.preferences.hiddenModules);
  const toast = useLifeOSStore((state) => state.toast);
  const clearToast = useLifeOSStore((state) => state.clearToast);

  useEffect(() => {
    if (!toast) return undefined;
    const handle = setTimeout(() => {
      clearToast();
    }, 5500);
    return () => clearTimeout(handle);
  }, [toast, clearToast]);
  const visibleItems = NAV_ITEMS.filter((item) => !hiddenModules.includes(item.path.slice(1)));
  const active = visibleItems.find((item) => pathname.endsWith(item.path))?.path ?? '/home';

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const typing = Boolean(
        target &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)),
      );
      if (event.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        if (quickAddOpen) setQuickAddOpen(false);
        if (moreOpen) setMoreOpen(false);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchQuery('');
        setSearchOpen(true);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        setQuickAddOpen(true);
      } else if (event.key === '/' && !typing) {
        event.preventDefault();
        setSearchQuery('');
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, quickAddOpen, moreOpen]);

  const openQuickAdd = (route: string, type: string) => {
    setQuickAddOpen(false);
    router.push({ pathname: route, params: { quickAdd: type } } as never);
  };
  const toggleTheme = () => {
    void workspaceSync.updatePreferences((prefs) => {
      prefs.theme = toggledTheme(theme.mode);
    });
  };
  const toggleSidebar = () => {
    void workspaceSync.updatePreferences((prefs) => {
      prefs.sidebarCollapsed = !prefs.sidebarCollapsed;
    });
  };

  const go = (path: string, query?: string) => {
    setMoreOpen(false);
    if (query !== undefined) router.push({ pathname: path, params: { q: query } } as never);
    else router.push(path as never);
  };

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.background }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <View
        style={[
          styles.topbar,
          {
            borderBottomColor: theme.border,
            paddingHorizontal: width < 360 ? 8 : width < 420 ? 12 : 19,
          },
        ]}
      >
        <View style={styles.brand}>
          <View style={[styles.logo, { backgroundColor: theme.accent }]}>
            <Text style={styles.logoLetter}>L</Text>
          </View>
          <View>
            <Text style={[styles.brandName, { color: theme.text }]}>LifeOS</Text>
            {width >= 420 ? (
              <Text style={[styles.brandSub, { color: theme.muted }]}>PERSONAL COMMAND CENTRE</Text>
            ) : null}
          </View>
        </View>
        <View style={[styles.topbarActions, width < 360 && styles.compactTopbarActions]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quick add"
            onPress={() => setQuickAddOpen(true)}
            style={[
              styles.searchButton,
              { borderColor: theme.border, backgroundColor: theme.surface },
            ]}
          >
            <Feather name="plus" size={19} color={theme.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              theme.mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
            }
            onPress={toggleTheme}
            style={[
              styles.searchButton,
              { borderColor: theme.border, backgroundColor: theme.surface },
            ]}
          >
            <Feather name={theme.mode === 'dark' ? 'sun' : 'moon'} size={18} color={theme.text} />
          </Pressable>
          {isWide ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onPress={toggleSidebar}
              style={[
                styles.searchButton,
                { borderColor: theme.border, backgroundColor: theme.surface },
              ]}
            >
              <Feather
                name={sidebarCollapsed ? 'chevrons-right' : 'chevrons-left'}
                size={18}
                color={theme.text}
              />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search LifeOS"
            onPress={() => {
              setSearchQuery('');
              setSearchOpen(true);
            }}
            style={[
              styles.searchButton,
              { borderColor: theme.border, backgroundColor: theme.surface },
            ]}
          >
            <Feather name="search" size={19} color={theme.text} />
          </Pressable>
          <SyncIndicator compact={width < 360} />
        </View>
      </View>

      <View style={styles.body}>
        {isWide ? (
          <View
            style={[
              styles.sidebar,
              {
                width: sidebarCollapsed ? 76 : 248,
                borderRightColor: theme.border,
                backgroundColor: theme.background,
              },
            ]}
          >
            <ScrollView contentContainerStyle={styles.navList}>
              {!sidebarCollapsed ? (
                <Text style={[styles.navCaption, { color: theme.muted }]}>WORKSPACE</Text>
              ) : null}
              {visibleItems.map((item) => (
                <NavItem
                  key={item.path}
                  {...item}
                  collapsed={sidebarCollapsed}
                  active={active === item.path}
                  onPress={() => go(item.path)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}
        <View style={styles.content}>
          <Slot />
        </View>
      </View>

      {!isWide ? (
        <View
          style={[
            styles.bottomBar,
            { borderTopColor: theme.border, backgroundColor: theme.surface },
          ]}
        >
          {PHONE_ITEMS.filter((path) => visibleItems.some((item) => item.path === path)).map(
            (path) => {
              const item = NAV_ITEMS.find((nav) => nav.path === path);
              if (!item) return null;
              return (
                <PhoneNavItem
                  key={path}
                  item={item}
                  selected={active === path}
                  onPress={() => go(path)}
                />
              );
            },
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More sections"
            accessibilityState={{ expanded: moreOpen }}
            onPress={() => setMoreOpen(true)}
            style={styles.phoneItem}
          >
            <View
              style={[
                styles.phonePill,
                { backgroundColor: moreOpen ? theme.accentSoft : 'transparent' },
              ]}
            >
              <Feather name="grid" size={19} color={moreOpen ? theme.accent : theme.muted} />
            </View>
            <Text style={[styles.phoneLabel, { color: moreOpen ? theme.text : theme.muted }]}>
              More
            </Text>
          </Pressable>
        </View>
      ) : null}

      <Modal
        visible={moreOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMoreOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setMoreOpen(false)}>
          <Pressable
            accessibilityViewIsModal
            accessibilityLabel="All sections"
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.moreSheet,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: theme.borderStrong }]} />
            <Text accessibilityRole="header" style={[styles.sheetTitle, { color: theme.text }]}>
              All sections
            </Text>
            <View style={styles.moreGrid}>
              {visibleItems
                .filter((item) => !PHONE_ITEMS.includes(item.path))
                .map((item) => (
                  <Pressable
                    key={item.path}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    onPress={() => go(item.path)}
                    style={[
                      styles.moreItem,
                      { backgroundColor: theme.surfaceRaised, borderColor: theme.border },
                    ]}
                  >
                    <Feather name={item.icon} size={19} color={theme.accent} />
                    <Text style={[styles.moreLabel, { color: theme.text }]}>{item.label}</Text>
                  </Pressable>
                ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={searchOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSearchOpen(false)}
      >
        <Pressable style={styles.searchBackdrop} onPress={() => setSearchOpen(false)}>
          <Pressable
            accessibilityViewIsModal
            accessibilityLabel="Search LifeOS"
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.searchPanel,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.searchHeader}>
              <Text accessibilityRole="header" style={[styles.sheetTitle, { color: theme.text }]}>
                Search LifeOS
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close search"
                onPress={() => setSearchOpen(false)}
                style={styles.searchClose}
              >
                <Feather name="x" size={20} color={theme.muted} />
              </Pressable>
            </View>
            <TextInput
              accessibilityLabel="Search tasks, notes, study and library"
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Search tasks, notes, study…"
              placeholderTextColor={theme.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              style={[
                styles.searchInput,
                {
                  color: theme.text,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceRaised,
                },
              ]}
            />
            <Text style={[styles.searchHint, { color: theme.muted }]}>
              Finance is excluded from global search.
            </Text>
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.searchResults}>
              {searchResults.length ? (
                searchResults.map((result) => (
                  <Pressable
                    key={result.key}
                    accessibilityRole="button"
                    onPress={() => {
                      setSearchOpen(false);
                      go(result.route, searchQuery);
                    }}
                    style={[styles.searchResult, { borderBottomColor: theme.border }]}
                  >
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text
                        numberOfLines={2}
                        style={[styles.searchResultTitle, { color: theme.text }]}
                      >
                        {result.title}
                      </Text>
                      <Text style={[styles.searchResultType, { color: theme.muted }]}>
                        {result.category}
                      </Text>
                    </View>
                    <Feather name="arrow-up-right" size={17} color={theme.muted} />
                  </Pressable>
                ))
              ) : (
                <Text style={[styles.searchEmpty, { color: theme.muted }]}>
                  {searchQuery.trim() ? 'No matching records.' : 'Start typing to search.'}
                </Text>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal
        visible={quickAddOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickAddOpen(false)}
      >
        <Pressable style={styles.searchBackdrop} onPress={() => setQuickAddOpen(false)}>
          <Pressable
            accessibilityViewIsModal
            accessibilityLabel="Quick add"
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.quickAddPanel,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.searchHeader}>
              <Text accessibilityRole="header" style={[styles.sheetTitle, { color: theme.text }]}>
                Quick add
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close quick add"
                onPress={() => setQuickAddOpen(false)}
                style={styles.searchClose}
              >
                <Feather name="x" size={20} color={theme.muted} />
              </Pressable>
            </View>
            <Text style={{ color: theme.muted, fontSize: 12, fontFamily: TYPOGRAPHY.body }}>
              Choose what you want to add.
            </Text>
            {QUICK_ADD_ITEMS.map((item) => (
              <Pressable
                key={item.type}
                accessibilityRole="button"
                accessibilityLabel={`Add ${item.label}`}
                onPress={() => openQuickAdd(item.route, item.type)}
                style={[
                  styles.quickAddItem,
                  { borderColor: theme.border, backgroundColor: theme.surfaceRaised },
                ]}
              >
                <Text
                  style={{
                    color: theme.text,
                    fontWeight: '600',
                    fontFamily: TYPOGRAPHY.bodySemibold,
                  }}
                >
                  {item.label}
                </Text>
                <Feather name="arrow-right" size={16} color={theme.accent} />
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
      {toast ? (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.toastBar,
            {
              backgroundColor: theme.surfaceRaised,
              borderColor: theme.borderStrong,
              bottom: isWide ? 20 : 76,
            },
          ]}
        >
          <Text numberOfLines={2} style={[styles.toastText, { color: theme.text }]}>
            {toast.message}
          </Text>
          {toast.onUndo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Undo"
              onPress={() => {
                const action = toast.onUndo;
                clearToast();
                action?.();
              }}
              style={[
                styles.toastUndoBtn,
                { backgroundColor: theme.accentSoft, borderColor: theme.accent },
              ]}
            >
              <Text style={[styles.toastUndoText, { color: theme.accent }]}>Undo</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss notification"
            onPress={clearToast}
            style={styles.toastCloseBtn}
          >
            <Feather name="x" size={16} color={theme.muted} />
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function NavItem({
  label,
  icon,
  active,
  onPress,
  collapsed,
}: {
  path: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
  active: boolean;
  onPress: () => void;
  collapsed: boolean;
}) {
  const theme = useThemeTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.navItem,
        {
          justifyContent: collapsed ? 'center' : 'flex-start',
          backgroundColor: active
            ? theme.accentSoft
            : pressed
              ? theme.surfaceRaised
              : 'transparent',
        },
      ]}
    >
      <Feather name={icon} size={18} color={active ? theme.accent : theme.muted} />
      {!collapsed ? (
        <Text
          style={[
            styles.navLabel,
            {
              color: active ? theme.text : theme.muted,
              fontFamily: active ? TYPOGRAPHY.bodySemibold : TYPOGRAPHY.bodyMedium,
            },
          ]}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

function PhoneNavItem({
  item,
  selected,
  onPress,
}: {
  item: (typeof NAV_ITEMS)[number];
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useThemeTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.phoneItem}
    >
      <View
        style={[styles.phonePill, { backgroundColor: selected ? theme.accentSoft : 'transparent' }]}
      >
        <Feather name={item.icon} size={19} color={selected ? theme.accent : theme.muted} />
      </View>
      <Text
        style={[
          styles.phoneLabel,
          {
            color: selected ? theme.text : theme.muted,
            fontFamily: selected ? TYPOGRAPHY.bodySemibold : TYPOGRAPHY.bodyMedium,
          },
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topbar: {
    height: 66,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 19,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topbarActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  compactTopbarActions: { gap: 4 },
  searchButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { height: 36, width: 36, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  logoLetter: { color: '#fff', fontSize: 18, fontWeight: '700', fontFamily: TYPOGRAPHY.display },
  brandName: { fontSize: 16, lineHeight: 20, fontFamily: 'PlusJakartaSans_700Bold' },
  brandSub: { fontSize: 9, letterSpacing: 1.1, fontFamily: TYPOGRAPHY.bodySemibold },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  sidebar: { borderRightWidth: StyleSheet.hairlineWidth, padding: 10 },
  navList: { gap: 4, paddingBottom: 18 },
  navCaption: {
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 1.3,
    marginHorizontal: 10,
    marginTop: 12,
    marginBottom: 8,
  },
  navItem: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 11,
    paddingHorizontal: 12,
  },
  navLabel: { fontSize: 13 },
  content: { flex: 1, minWidth: 0 },
  bottomBar: {
    height: 70,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 6,
  },
  phoneItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4 },
  phonePill: {
    width: 52,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneLabel: { fontSize: 11, fontFamily: TYPOGRAPHY.bodyMedium },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  searchBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 16,
    paddingTop: 74,
  },
  searchPanel: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '78%',
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 10,
  },
  quickAddPanel: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    gap: 10,
  },
  toastBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: 480,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    zIndex: 100,
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontFamily: TYPOGRAPHY.bodyMedium,
  },
  toastUndoBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastUndoText: {
    fontSize: 12,
    fontFamily: TYPOGRAPHY.bodyBold,
  },
  toastCloseBtn: {
    minHeight: 36,
    minWidth: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickAddItem: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  searchClose: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    fontSize: 15,
  },
  searchHint: { fontSize: 11 },
  searchResults: { flexGrow: 0 },
  searchResult: {
    minHeight: 53,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchResultTitle: { fontSize: 14, fontWeight: '600', fontFamily: TYPOGRAPHY.bodySemibold },
  searchResultType: { fontSize: 11 },
  searchEmpty: { paddingVertical: 20, textAlign: 'center', fontSize: 13 },
  moreSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 34,
    gap: 18,
  },
  sheetHandle: { width: 44, height: 4, borderRadius: 3, alignSelf: 'center' },
  sheetTitle: { fontSize: 20, fontFamily: 'PlusJakartaSans_700Bold' },
  moreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moreItem: {
    width: '31%',
    minHeight: 82,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
  },
  moreLabel: { fontSize: 11, textAlign: 'center', fontFamily: 'Inter_500Medium' },
});
